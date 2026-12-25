// Real process, temporary accounts and an isolated SQLite file. No production
// address, session, password or archive is accepted as input.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { driver } from '../../client/tests/driver.mjs'

const root = mkdtempSync(join(tmpdir(), 'fmm-local-rollback-'))
const binary = resolve(process.argv[2] ?? 'target/release/fmm-game')
const reserved = createServer().listen(0, '127.0.0.1')
await once(reserved, 'listening')
const port = reserved.address().port
reserved.close()
const env = {
  ...process.env,
  PORT: String(port),
  FMM_BIND: '127.0.0.1',
  FMM_CAPACITY: '10',
  FMM_DB: join(root, 'game.sqlite'),
  FMM_METRICS: 'seconds',
  FMM_BACKUPS: join(root, 'backup'),
  FMM_CLIENT_ORIGINS: 'http://localhost:4390',
  FMM_GAME_PAUSES: '[]',
  FMM_LOG_DIR: join(root, 'diagnostics'),
}
delete env.FMM_CERT
delete env.FMM_KEY
const { login, call, connect } = driver('http://127.0.0.1:' + port, env.FMM_CLIENT_ORIGINS)
const password = randomBytes(24).toString('hex')
const admin = (...args) =>
  execFileSync(binary, ['account', ...args], { env, input: password, encoding: 'utf8', timeout: 8000 })
const users = new Set()
let proc
async function until(test, why, ms = 6800) {
  const end = performance.now() + ms
  while (!(await test())) {
    if (performance.now() > end) throw new Error(why)
    await delay(20)
  }
}
async function start() {
  proc = spawn(binary, ['serve'], { env, stdio: ['ignore', 'ignore', 'inherit'] })
  await until(async () => {
    assert.equal(proc.exitCode, null)
    try {
      return (await call('/api/me')).status === 401
    } catch {
      return false
    }
  }, 'startup')
}
async function stop() {
  if (proc?.exitCode === null) {
    const exit = once(proc, 'exit')
    proc.kill('SIGTERM')
    const [status] = await exit
    assert.equal(status, 0, 'stop must drain all writes')
  }
}
async function play(token, seen = []) {
  const c = await connect(token, (m) => {
    if (m.type !== 'positions') seen.push(m)
  })
  users.add(c)
  c.closed.then(() => users.delete(c))
  c.pose({ x: 0, y: 0, z: 5, yaw: 1, crouching: false, grounded: true })
  return c
}
const find = (c, category, id) => c.request({ type: 'find', category, id })
const launch = (c) =>
  c.go({
    type: 'launch',
    flight: { item: 'sakura', pos: { x: 0, y: 0, z: 1 }, velocity: { x: 0, y: 0, z: 0 }, seed: 0, yaw: 0 },
  })
let db
try {
  for (const [id, nick] of ['小雪', '暖阳', '月光', '元气'].entries())
    admin('add', 'guest' + id, nick, '--password-stdin')
  await start()
  db = new DatabaseSync(env.FMM_DB)
  db.exec('PRAGMA busy_timeout=4000')
  const count = (id) => db.prepare('SELECT count(*) n FROM finds WHERE player=?').get(id).n
  const names = () =>
    db
      .prepare('SELECT nickname FROM players ORDER BY id')
      .all()
      .map((r) => r.nickname)
  const [one, two, three, four] = await Promise.all([0, 1, 2, 3].map((i) => login('guest' + i, password)))
  const seen = []
  let a = await play(one)
  const b = await play(two, seen)
  const c = await play(three)
  let d = await play(four)
  const id = a.welcome.id
  assert.equal(count(id), 0)
  assert.equal((await find(a, 'stamps', 'fox')).pending, true)
  assert.equal((await find(a, 'stamps', 'fox')).pending, true)
  assert.equal(count(id), 0)
  assert.equal((await find(a, 'secrets', 'choir')).pending, undefined)
  assert.equal(count(id), 1, 'permanent unlock must already be committed')
  const begin = performance.now()
  const saved = await a.wait((m) => m.type === 'saved')
  assert.deepEqual(saved.items, [['stamps', 'fox']])
  assert(performance.now() - begin >= 4400)
  assert.equal(count(id), 2)
  assert.equal((await find(a, 'stamps', 'fox')).pending, undefined)
  console.log('OK coalesced duplicates, 5s flush and reliable wardrobe unlock')
  // Hold an external write lock while the real writer is doing a critical
  // change. The unblocked connection must still be able to play.
  db.exec('BEGIN IMMEDIATE')
  const rename = a.request({ type: 'rename', name: '候鸟' })
  const delayPings = []
  for (let i = 0; i < 12; i++) {
    const started = performance.now()
    b.send({ type: 'ping', ts: i })
    await b.wait((m) => m.type === 'pong' && m.ts === i)
    delayPings.push(performance.now() - started)
    await delay(30)
  }
  assert(!seen.some((m) => m.type === 'renamed'))
  assert(!names().includes('候鸟'))
  assert(!(await launch(b)).error)
  assert(Math.max(...delayPings) < 250, 'unrelated connection blocked on SQLite')
  db.exec('COMMIT')
  assert.equal((await rename).name, '候鸟')
  await b.wait((m) => m.type === 'renamed' && m.name === '候鸟')
  assert(names().includes('候鸟'))
  console.log(
    'OK no early broadcast, unrelated pings during disk lock max ms',
    Math.max(...delayPings).toFixed(2)
  )
  // Delayed old-generation completion. Replace the token *after* admission
  // and before the old write completes. The new login loads via the same FIFO.
  db.exec('BEGIN IMMEDIATE')
  a.send({ type: 'rename', name: '归来', seq: 30 })
  await delay(100)
  const token = await login('guest0', password)
  assert.equal((await call('/api/me', { token: one })).status, 401)
  const replacement = play(token)
  await delay(60)
  db.exec('COMMIT')
  assert.equal(await a.closed, 4001)
  a = await replacement
  assert.equal(a.welcome.name, '归来')
  assert(!seen.some((m) => m.type === 'renamed' && m.name === '归来'), 'no detached session broadcast')
  assert.equal(db.prepare('SELECT version FROM profile_revisions WHERE player=?').get(id).version, 3)
  const concurrent = await Promise.all([a, b].map((c) => c.request({ type: 'rename', name: '共享名' })))
  assert.equal(concurrent.filter((r) => r.name === '共享名').length, 1)
  assert.equal(names().filter((n) => n === '共享名').length, 1)
  console.log('OK old-generation receipt ignored, committed data reloaded, concurrent nickname unique')
  // A database trigger simulates a temporary storage fault. A second item
  // accepted during the failed flush must not be erased by the first reply.
  db.exec(
    "CREATE TRIGGER blocked BEFORE INSERT ON finds WHEN NEW.category='stamps' BEGIN SELECT RAISE(ROLLBACK,'test'); END"
  )
  const oldEpoch = d.welcome.epoch
  const dId = d.welcome.id
  assert((await find(d, 'stamps', 'wreath')).pending)
  await d.close()
  d = await play(four)
  assert.equal(d.welcome.epoch, oldEpoch)
  assert.deepEqual(d.welcome.pending, [['stamps', 'wreath']])
  assert(d.welcome.profile.collection.stamps.includes('wreath'))
  assert.equal(count(dId), 0)
  admin('clear-progress', 'guest3')
  assert.equal(await d.closed, 4001)
  d = await play(await login('guest3', password))
  assert.notEqual(d.welcome.epoch, oldEpoch)
  assert.deepEqual(d.welcome.pending, [])
  assert.equal(d.welcome.profile.collection.stamps?.length ?? 0, 0)
  const before = Date.now()
  assert((await find(c, 'stamps', 'apple')).pending)
  await delay(6200)
  assert((await find(c, 'stamps', 'tree')).pending)
  assert.equal(count(c.welcome.id), 0)
  await delay(Math.max(0, before + 30400 - Date.now()))
  const refused = await find(c, 'stamps', 'bell')
  assert.match(refused.error, /积压/)
  assert.equal(count(c.welcome.id), 0)
  assert((await find(c, 'stamps', 'apple')).pending)
  assert(!(await find(c, 'pieces', 'ribbon')).error)
  assert.equal(count(c.welcome.id), 1, 'critical save permitted during dirty backpressure')
  db.exec('DROP TRIGGER blocked')
  await until(() => count(c.welcome.id) === 3, 'retry drained', 8700)
  const recovered = await c.wait((m) => m.type === 'saved')
  assert.deepEqual(recovered.items.map((x) => x[1]).sort(), ['apple', 'tree'])
  assert.equal(count(dId), 0, 'stale epoch revived')
  assert((await find(c, 'stamps', 'bell')).pending)
  assert.equal((await find(c, 'stamps', 'bell')).pending, true)
  await stop()
  assert.equal(count(c.welcome.id), 4, 'graceful shutdown must drain latest finds')
  assert.equal(count(dId), 0)
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  const dir = join(env.FMM_LOG_DIR, 'game')
  const logs = readdirSync(dir)
    .filter((f) => f.startsWith('events.jsonl'))
    .flatMap((f) => readFileSync(join(dir, f), 'utf8').trim().split('\n'))
    .filter(Boolean)
    .map((l) => JSON.parse(l))
  assert(logs.some((m) => m.event === 'progress.lag'))
  assert(!JSON.stringify(logs).includes(password))
  assert(!JSON.stringify(logs).includes(one))
  assert(!JSON.stringify(logs).includes('guest3'))
  const samples = logs.filter((m) => m.event === 'service.metrics')
  assert(samples.some((m) => m.data.count.DirtyRetries > 0))
  assert(samples.some((m) => m.data.count.DirtyStale > 0))
  console.log('OK reset, precommit reconnect, retry, oldest >10s alarm, 30s backpressure and graceful drain')
  await start()
  const restored = await play(await login('guest2', password))
  assert.deepEqual(restored.welcome.profile.collection.stamps.sort(), ['apple', 'bell', 'tree'])
  assert.deepEqual(restored.welcome.pending, [])
  assert((await launch(restored)).error.includes('普通烟花'))
  await delay(Math.max(0, restored.welcome.fireReady[0] - Date.now() + 6))
  assert(!(await launch(restored)).error)
  const renewed = await play(await login('guest2', password))
  assert((await launch(renewed)).error.includes('普通烟花'))
  await renewed.close()
  console.log('OK committed progress survives restart, startup and replacement maintain cooldown')
} finally {
  db?.close()
  for (const c of users) c.ws.terminate()
  await stop()
  rmSync(root, { recursive: true, force: true })
}
