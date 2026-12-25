// Disposable Podman pair, split resource budgets, one local loopback.
// Syntax: node tests/perf/run-cage.mjs RUNNER OUT SUITE BUILD SECONDS CASES WARMUP
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const [runner, out, suite, bin, seconds, scenes, warm] = process.argv.slice(2)
assert(/^[a-z0-9-]+$/.test(suite) && /^(base-[a-z0-9-]+|winter-live)$/.test(bin))
assert(/^[a-z0-9,-]+$/.test(scenes) && /^\d+$/.test(seconds) && /^\d+$/.test(warm))
const id = 'fmm-local-' + randomBytes(8).toString('hex')
const inputs = resolve(runner),
  output = resolve(out)
const connection = process.env.FMM_TEST_CONNECTION ? ['--connection', process.env.FMM_TEST_CONNECTION] : []
function pm(args, fail = true) {
  const r = spawnSync('podman', [...connection, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 10485760,
  })
  if (r.error) throw r.error
  if (fail && r.status !== 0) throw Error((r.stderr || r.stdout).slice(-2000))
  return r
}
const info = (key) => readFileSync(join(output, key), 'utf8').trim()
const hash = (file) =>
  createHash('sha256')
    .update(readFileSync(join(inputs, file)))
    .digest('hex')
assert(!existsSync(output))
mkdirSync(output, { recursive: true })
copyFileSync(fileURLToPath(new URL('cage.sh', import.meta.url)), join(output, 'cage.sh'))
const common = ['--pull=never', '--cpus=2', '--memory=4g']
const opts = ['ubuntu:26.10', 'bash', '/measure/cage.sh']
const begin = performance.now()
let owner
try {
  owner = pm([
    'run',
    '--detach',
    '--name',
    id,
    '--network=none',
    '--cpuset-cpus=2,3',
    ...common,
    '-v',
    inputs + ':/qa:ro',
    '-v',
    output + ':/measure',
    '-v',
    '/shared',
    ...opts,
    'service',
    bin,
  ]).stdout.trim()
  assert(/^[0-9a-f]{64}$/.test(owner))
  const reply = pm(
    [
      'run',
      '--rm',
      '--name',
      id + '-driver',
      '--network=container:' + owner,
      '--pid=container:' + owner,
      '--cpuset-cpus=6,7',
      ...common,
      '--volumes-from',
      owner,
      ...opts,
      'clients',
      bin,
      suite,
      seconds,
      scenes,
      warm,
    ],
    false
  )
  writeFileSync(join(output, 'driver.log'), reply.stdout + reply.stderr)
  if (reply.status !== 0) throw Error((reply.stderr + reply.stdout).slice(-1050))
  assert.equal(pm(['wait', owner]).stdout.trim(), '0')
  assert.equal(info('done'), 'ok')
  assert(info('server.txt').includes(hash(bin)))
  assert(info('conditions.txt').includes(hash(bin)) && info('conditions.txt').includes(hash(suite + '.tar')))
  assert(/200000 100000\s+4294967296\s+2-3/.test(info('server.txt')))
  assert(/200000 100000\s+4294967296\s+6-7/.test(info('conditions.txt')))
  assert(/oom_kill 0/.test(info('kernel.txt')))
  const rows = info('runs.jsonl')
    .split('\n')
    .map((line) => JSON.parse(line))
  assert.equal(rows.map((r) => r.name).join(','), scenes)
  for (const r of rows) {
    assert.equal(r.dropped + r.lost + r.conflicts + r.rejected + r.internal.errors, 0)
    console.log(
      bin,
      r.name,
      r.peers,
      'CPU%',
      r.cpu,
      'MiB',
      r.rssEndMiB,
      'Mbps',
      r.combinedLoopbackMbps,
      'RTT P99',
      r.rttMs.p99
    )
  }
  writeFileSync(
    join(output, 'run.json'),
    JSON.stringify({
      scenes,
      bin,
      seconds: Number(seconds),
      warm: Number(warm),
      elapsed: (performance.now() - begin) / 1e3,
      suite,
      sha256: hash(bin),
      suiteSha256: hash(suite + '.tar'),
    })
  )
} finally {
  if (owner && /^[0-9a-f]{64}$/.test(owner)) {
    const logs = pm(['logs', owner], false)
    writeFileSync(join(output, 'service.log'), logs.stdout + logs.stderr)
    pm(['rm', '-f', '-v', owner], false)
  }
}
