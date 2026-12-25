// Foreground runner, no scheduling, no network outside an isolated container.
// node final-run.mjs <assets> <evidence> <suite> <base-...> [exact plan id ...]
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, readFileSync, writeFileSync, mkdirSync, appendFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { finalPlan } from './final-plan.mjs'
const [assets, dest, suite, final, ...requested] = process.argv.slice(2)
assert(/^base-[a-z0-9-]+$/.test(final) && /^[a-z0-9-]+$/.test(suite))
const root = resolve(dest),
  runner = resolve(assets)
mkdirSync(root, { recursive: true })
const script = fileURLToPath(new URL('./run-cage.mjs', import.meta.url))
const entries = finalPlan()
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const sources = ['cage.sh', 'run-cage.mjs', 'final-plan.mjs', 'final-run.mjs']
const paths = Object.fromEntries(
  sources.map((name) => [name, fileURLToPath(new URL('./' + name, import.meta.url))])
)
for (const name of [
  'winter-live',
  final,
  'winter-wire.tar',
  suite + '.tar',
  'modules.tar',
  'node',
  'openssl',
])
  paths[name] = join(runner, name)
const hashes = Object.fromEntries(Object.entries(paths).map(([k, v]) => [k, sha(v)]))
assert.equal(hashes['winter-live'], '1c6d9cd57baaff9268483aabbf7ff785bf23ff96eb1ab7c3026d88bca836f0e1')
const layout = { suite, final, hashes, entries }
const plan = join(root, 'plan.json')
if (existsSync(plan))
  assert.deepEqual(JSON.parse(readFileSync(plan)), layout, 'suite/source drift during formal run')
else writeFileSync(plan, JSON.stringify(layout, null, 2) + '\n', { flag: 'wx' })
const read = (file) => JSON.parse(readFileSync(file))
function verify(e, dir) {
  const data = read(join(dir, 'run.json')),
    binary = e.target === 'final' ? final : 'winter-live'
  assert.equal(data.scenes, e.scene)
  assert.equal(data.seconds, e.seconds)
  assert.equal(data.warm, e.warm)
  assert.equal(data.bin, binary)
  assert.equal(data.suiteSha256, hashes[suite + '.tar'])
  assert.equal(data.sha256, hashes[binary])
  const row = read(join(dir, 'runs.jsonl'))
  assert.equal(row.name, e.scene)
  assert(row.seconds >= e.seconds - 0.1)
  assert.equal(row.actions, row.actuated)
  assert.equal(row.conflicts + row.lost + row.dropped + row.rejected + row.internal.errors, 0)
  assert(statSync(join(dir, e.scene + '.json.gz')).size > 0)
  return row
}
function progress(data) {
  const rec = { at: new Date().toISOString(), ...data }
  const line = JSON.stringify(rec)
  appendFileSync(join(root, 'ledger.jsonl'), line + '\n')
  console.log(line)
}
const todo = requested.length
  ? requested.map((id) => {
      const item = entries.find((e) => e.id === id)
      assert(item, id)
      return item
    })
  : entries
for (const e of todo) {
  const dir = join(root, e.id)
  if (existsSync(dir)) {
    // Never overwrite a partial or failed try. Preserve it separately for
    // diagnosis before requesting a fresh run of this exact case.
    verify(e, dir)
    continue
  }
  const binary = e.target === 'final' ? final : 'winter-live'
  for (const key of [binary, 'cage.sh', 'run-cage.mjs', suite + '.tar'])
    assert.equal(sha(paths[key]), hashes[key])
  progress({ id: e.id, event: 'begin' })
  const child = spawn(
    process.execPath,
    [script, runner, dir, suite, binary, String(e.seconds), e.scene, String(e.warm)],
    { stdio: 'inherit', windowsHide: true }
  )
  const [code, signal] = await once(child, 'exit')
  if (code !== 0) {
    progress({ id: e.id, event: 'failed', code, signal })
    process.exitCode = 1
    break
  }
  const row = verify(e, dir)
  progress({ id: e.id, event: 'verified', cpu: row.cpu, mbps: row.combinedLoopbackMbps, p99: row.rttMs.p99 })
}
