// Isolated Linux integration test, using a new private directory and real
// browser-compatible OPAQUE records. No connection to the live game database.
import { strict as assert } from 'node:assert'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { snowChecks, teamChecks } from './snow.mjs'
import { meadowChecks } from './meadow.mjs'
import { mahjongChecks } from './mahjong.mjs'
import { doudizhuChecks } from './doudizhu.mjs'
import { roomInviteChecks } from './room-invites.mjs'
import { propertyChecks } from './property.mjs'
import { apiFrame, apiValue, media, seal } from '../../client/src/binary.ts'
import { driver } from '../../client/tests/driver.mjs'
import { command, move, crc32 } from '../../client/src/wire.ts'
import { PictureCache } from '../../client/src/art.ts'
const bin = resolve(process.argv[2] || 'target/release/fmm-game')
const temp = mkdtempSync(join(tmpdir(), 'fmm-session-'))
const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = listener.address().port
listener.close()
const origin = 'http://localhost:4390'
const { call, post, login, challenge, ticket, dial, connect } = driver('http://127.0.0.1:' + port, origin)
const env = {
  ...process.env,
  FMM_DB: join(temp, 'game.sqlite'),
  FMM_BACKUPS: join(temp, 'backups'),
  FMM_LOG_DIR: join(temp, 'logs'),
  FMM_BIND: '127.0.0.1',
  FMM_CLIENT_ORIGINS: origin,
  FMM_CAPACITY: '2',
  PORT: String(port),
}
env.FMM_MEADOW_SEED = '123456'
delete env.FMM_CERT
delete env.FMM_KEY
const password = randomBytes(20).toString('hex')
const run = (args, input) =>
  execFileSync(bin, args, { env, input, encoding: 'utf8', timeout: 8000, stdio: ['pipe', 'pipe', 'pipe'] })
const add = (account, name) =>
  run(['account', 'add', account, ...(name ? [name] : []), '--password-stdin'], password)
let proc
async function start() {
  proc = spawn(bin, ['serve'], { env, stdio: ['ignore', 'ignore', 'inherit'] })
  for (let i = 0; i < 120; i++) {
    if (proc.exitCode !== null) throw Error('server exited')
    try {
      if ((await call('/api/me')).status === 401) return
    } catch {}
    await delay(30)
  }
  throw Error('server did not start')
}
async function stop() {
  if (!proc || proc.exitCode !== null) return
  const exit = once(proc, 'exit')
  proc.kill('SIGTERM')
  await exit
}
const pose = { x: 0, y: 0, z: 5, yaw: 2.137, crouching: false, grounded: true }
const flight = (item) => ({
  type: 'launch',
  flight: { item, pos: { x: 0, y: 0, z: 1 }, velocity: { x: 0, y: 0, z: 0 }, seed: 12, yaw: 0.5 },
})
async function rejected(key, from) {
  const ws = dial(key, from)
  const result = await new Promise((resolve, reject) => {
    ws.once('unexpected-response', (_req, res) => {
      res.resume()
      resolve(res.statusCode)
    })
    ws.once('open', () => reject(Error('unexpected upgrade')))
    ws.once('error', reject)
  })
  ws.on('error', () => {})
  ws.terminate()
  return result
}
try {
  add('test_host', '来宾甲')
  add('test_guest', '来客')
  // Simulate an already provisioned v3 database from the prior service.
  const legacy = new DatabaseSync(env.FMM_DB)
  legacy.exec(`ALTER TABLE players DROP COLUMN last_dress; ALTER TABLE players DROP COLUMN art;
    DROP TABLE account_perks; ALTER TABLE players DROP COLUMN wardrobe; ALTER TABLE players DROP COLUMN last_large;
    ALTER TABLE auth_state ADD COLUMN host_account TEXT NOT NULL DEFAULT 'test_host'; PRAGMA user_version=3`)
  legacy.close()
  assert.match(run(['check']), /账号 2，角色 0/)
  const untouched = new DatabaseSync(env.FMM_DB, { readOnly: true })
  assert.equal(untouched.prepare('PRAGMA user_version').get().user_version, 3)
  untouched.close()
  await start()
  const probe = await call('/api/login', { method: 'HEAD' })
  assert.equal(probe.status, 204)
  assert.equal(probe.headers.get('x-fmm-protocol'), 'fmm-v5')
  assert.equal(await probe.text(), '')
  add('test_extra', '阿星')
  assert.throws(() => add('test_extra', '重名'))
  add('test_free_name', '芙芙')
  assert.throws(() => run(['account', 'grant', 'test_guest', 'not_a_perk']))
  assert.throws(() => run(['account', 'grant', 'missing', 'cow']))
  for (const item of ['cow', 'starlight']) run(['account', 'grant', 'test_host', item])
  assert.match(run(['account', 'perks', 'test_host']), /cow.*starlight/)
  assert.equal(run(['account', 'perks', 'test_guest']).trim(), '无')
  assert.equal((await call('/api/login', { from: 'https://untrusted.invalid', body: {} })).status, 403)
  for (const path of [
    '/',
    '/index.html',
    '/login',
    '/main.js',
    '/app.css',
    '/api/register',
    '/api/ticket',
    '/api/logout',
    '/api/me',
    '/ws',
  ]) {
    const response = await call(path, {
      ...(path.includes('ticket') || path.includes('logout') ? { body: {} } : {}),
    })
    assert.equal(response.status, 401, path)
    assert.doesNotMatch(response.headers.get('content-type') || '', /html|javascript|css/)
  }
  assert.equal(
    (await call('/api/ticket', { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'POST' } }))
      .status,
    204
  )
  await assert.rejects(login('test_guest', password + 'x'))
  const proof = await challenge('test_guest', password)
  const { token } = await post('login', proof)
  assert.equal((await call('/api/login', { body: proof })).status, 401)
  for (const path of ['/', '/index.html', '/login', '/main.js', '/app.css', '/api/register']) {
    assert.equal((await call(path, { token })).status, 404)
  }
  const me = await call('/api/me', { token })
  assert.equal(me.headers.get('content-type'), media)
  assert.equal(typeof (await apiValue(me)).name, 'string')
  const flipped = apiFrame({})
  flipped[1] ^= 1
  for (const body of [
    new TextEncoder().encode('{}'),
    flipped,
    seal(Uint8Array.of(0x60, 0x80, 0x80, 0, 0, 0, 0)),
    apiFrame({ smuggled: true }),
  ]) {
    const r = await call('/api/logout', { token, body })
    assert.equal(r.status, 400)
    assert.equal(typeof (await apiValue(r)).error, 'string')
  }
  assert.equal(
    (await call('/api/ticket', { token, body: {}, headers: { 'Content-Type': 'application/json' } })).status,
    400
  )
  assert.equal((await call('/api/login', { body: flipped })).status, 400)
  console.log('OK binary API, rejected JSON, bad CRC, unknown and trailing fields without logging out')
  const key = await ticket(token)
  assert.equal(await rejected(key, 'https://untrusted.invalid'), 403)
  const old = dial(key)
  await once(old, 'open')
  old.close()
  await once(old, 'close')
  assert.equal(await rejected(key), 401)
  console.log('OK origin, no frontend, OPAQUE, single-use challenge and ticket')
  const a = await connect(token)
  const seen = []
  const b = await connect(await login('test_host', password), (m) => {
    if (m.event?.type === 'launch') seen.push(m)
  })
  assert.equal(a.welcome.profile.stock, undefined)
  assert.equal(b.welcome.profile.stock, undefined)
  assert.notEqual(a.welcome.profile.dress.badge, b.welcome.profile.dress.badge)
  assert.equal(a.welcome.starlight, false)
  assert.equal(b.welcome.starlight, true)
  assert.equal(b.welcome.peers[0].starlight, false)
  const joinedPeer = await a.wait((q) => q.type === 'join' && q.peer.id === b.welcome.id)
  assert.equal(joinedPeer.peer.starlight, true)
  assert.equal(joinedPeer.peer.account, undefined)
  assert(!a.welcome.profile.suits.includes('cow'))
  assert(b.welcome.profile.suits.includes('cow'))
  for (const cli of [a, b]) {
    const { suits, unlocks } = cli.welcome.profile
    assert.equal(suits.length, new Set(suits).size)
    assert(suits.length <= 8 && suits.filter((k) => !['tide', 'berry', 'cow'].includes(k)).length >= 5)
    assert.deepEqual(unlocks, [])
  }
  assert.equal(b.welcome.peers[0].profile, undefined)
  assert.equal(b.welcome.peers[0].stock, undefined)
  assert.equal(b.welcome.peers[0].collection, undefined)
  assert.equal(b.welcome.peers[0].account, undefined)
  const extra = await login('test_extra', password)
  assert.equal((await call('/api/ticket', { token: extra, body: {} })).status, 409)
  a.pose(pose)
  b.pose(pose)
  const pos = await b.wait((q) => q.type === 'positions' && q.positions.some((i) => i.id === a.welcome.id))
  assert(Math.abs(pos.positions.find((i) => i.id === a.welcome.id).pose.yaw - pose.yaw) < 0.0001)
  a.pose({ ...pose, x: -0.1, yaw: -2.71, crouching: true })
  await b.wait(
    (q) =>
      q.type === 'positions' &&
      q.positions.some(
        (i) => i.id === a.welcome.id && i.pose.x === -0.1 && i.pose.crouching && i.pose.yaw < -2.709
      )
  )
  a.send({ type: 'ping', ts: 201 })
  assert(Math.abs((await a.wait((q) => q.type === 'pong')).at - Date.now()) < 1000)
  assert((await a.go({ type: 'dress', dress: b.welcome.profile.dress })).error)
  assert((await a.go({ type: 'gesture', kind: 'wave', actor: 99 })).error)
  assert((await a.go({ type: 'launch', flight: { ...flight('sakura').flight, item: 'invalid' } })).error)
  const denied = structuredClone(a.welcome.profile.dress)
  denied.look.top = 'cow'
  assert.match((await a.go({ type: 'dress', dress: denied })).error, /不能穿戴/)
  for (const kind of ['wave', 'spin', 'soar', 'heart', 'cheer', 'bow', 'laugh', 'kowtow', 'punch', 'shy']) {
    assert(!(await a.go({ type: 'gesture', kind })).error, kind)
    await b.wait((q) => q.event?.type === 'gesture' && q.event.kind === kind)
  }
  const db = new DatabaseSync(env.FMM_DB)
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 4)
  assert(
    !db
      .prepare("PRAGMA table_info('auth_state')")
      .all()
      .some((c) => c.name === 'host_account')
  )
  db.exec(
    "CREATE TRIGGER fail_write AFTER UPDATE OF last_fire ON players BEGIN SELECT RAISE(ROLLBACK,'test'); END"
  )
  // The armed trigger will abort any old per-shot SQL write.
  await delay(Math.max(0, ...a.welcome.fireReady.map((t) => t - Date.now() + 5)))
  const invalid = flight('sakura')
  invalid.flight.pos.x = 50
  const lost = await a.go(invalid)
  assert.match(lost.error, /无法执行/)
  assert.equal(lost.spent, undefined)
  assert.equal(lost.event, undefined)
  assert.equal(db.prepare('SELECT last_fire FROM players WHERE id=?').get(a.welcome.id).last_fire, 0)
  b.send({ type: 'ping', ts: 345 })
  await b.wait((q) => q.type === 'pong' && q.ts === 345)
  assert.equal(seen.length, 0, 'failed shot must not broadcast')
  const paid = await a.go(flight('sakura'))
  assert(!paid.error)
  assert.equal(paid.spent, undefined)
  assert.equal(db.prepare('SELECT last_fire FROM players WHERE id=?').get(a.welcome.id).last_fire, 0)
  db.exec(
    "CREATE TRIGGER fail_large AFTER UPDATE OF last_large ON players BEGIN SELECT RAISE(ROLLBACK,'test'); END"
  )
  console.log('OK failed shot did not broadcast or consume cooldown, valid shot bypasses SQLite')
  const effect = await b.wait((q) => q.type === 'event' && q.event.type === 'launch')
  assert.equal(effect.id, a.welcome.id)
  assert.equal(effect.spent, undefined)
  assert((await a.go(flight('willow'))).error.includes('普通烟花'))
  assert((await a.go({ type: 'use', item: 'sparkler' })).error.includes('普通烟花'))
  assert(!(await b.go(flight('willow'))).error)
  const big = await a.go(flight('bluewhale'))
  assert(!big.error, big.error)
  assert.equal(db.prepare('SELECT last_large FROM players WHERE id=?').get(a.welcome.id).last_large, 0)
  db.exec('DROP TRIGGER fail_write; DROP TRIGGER fail_large')
  db.close()
  assert.match((await a.go(flight('medusa'))).error, /大型烟花每 2 秒/)
  const snow = await a.go(flight('snowball'))
  assert(!snow.error)
  assert.match((await a.go(flight('snowball'))).error, /雪球/)
  assert(!(await a.go({ type: 'use', item: 'palace' })).error)
  await a.close()
  const c = await connect(token)
  c.pose(pose)
  assert((await c.go(flight('sakura'))).error.includes('普通烟花'))
  assert.equal(c.welcome.profile.stock, undefined)
  assert.deepEqual(c.welcome.profile.suits, a.welcome.profile.suits)
  assert.deepEqual(c.welcome.fireReady, [paid.at + 1000, big.at + 2000, snow.at + 240])
  assert.match((await c.go(flight('airmail'))).error, /大型烟花每 2 秒/)
  const failedSave = new DatabaseSync(env.FMM_DB)
  failedSave.exec("CREATE TRIGGER fail_find AFTER INSERT ON finds BEGIN SELECT RAISE(ROLLBACK,'test'); END")
  const noPiece = await c.request({ type: 'find', category: 'pieces', id: 'silver' })
  assert.match(noPiece.error, /存档失败/)
  assert.equal(failedSave.prepare('SELECT count(*) n FROM finds WHERE player=?').get(c.welcome.id).n, 0)
  failedSave.exec(
    "DROP TRIGGER fail_find; CREATE TRIGGER fail_name AFTER UPDATE OF nickname ON players BEGIN SELECT RAISE(ROLLBACK,'test'); END"
  )
  const noName = await b.request({ type: 'rename', name: '测试名' })
  assert.match(noName.error, /存档失败/)
  assert.equal(noName.name, undefined)
  assert.equal(failedSave.prepare('SELECT count(*) n FROM profile_revisions WHERE version<>0').get().n, 0)
  failedSave.exec('DROP TRIGGER fail_name')
  failedSave.close()
  assert(!(await c.request({ type: 'find', category: 'pieces', id: 'silver' })).error)
  assert(!(await c.request({ type: 'find', category: 'pieces', id: 'silver' })).error)
  assert((await c.request({ type: 'find', category: 'pieces', id: 'invented' })).error)
  assert((await c.request({ type: 'rename', name: '芙芙' })).error)
  assert((await c.request({ type: 'rename', name: '123456' })).error)
  assert.equal((await c.request({ type: 'rename', name: '冬青' })).name, '冬青')
  assert.equal((await b.wait((q) => q.type === 'renamed')).name, '冬青')
  const dress = structuredClone(c.welcome.profile.dress)
  dress.form.stature = 104
  dress.look.designs.top = { pattern: 'wave', base: 0xabc123, thread: 0xff22ee, pixels: { 0: 3, 255: 9934 } }
  const cache = new PictureCache()
  const broken = new DatabaseSync(env.FMM_DB)
  broken.exec(
    "CREATE TRIGGER fail_dress AFTER UPDATE OF dress ON players BEGIN SELECT RAISE(ROLLBACK,'test'); END"
  )
  const failed = await c.go({ type: 'dress', dress })
  assert.match(failed.error, /存档失败/)
  assert.equal(failed.dressReady, 0)
  broken.exec('DROP TRIGGER fail_dress')
  broken.close()
  const success = await c.go({ type: 'dress', dress })
  assert(!success.error)
  assert.equal(success.dressReady, success.at + 5000)
  assert.deepEqual(success.event.dress.look.designs.top.pixels, {})
  const published = await b.wait((m) => m.type === 'event' && m.event.type === 'dress')
  assert.deepEqual(published.event, success.event)
  assert.equal(published.art.filter(Boolean).length, 1)
  const base = cache.observe(published.id, published.event.dress, published.art, 0)
  assert.deepEqual(base.look.designs.top.pixels, {})
  b.send({ type: 'art', wants: cache.requests(1) })
  const image = await b.wait((m) => m.type === 'picture')
  assert.deepEqual(cache.receive(image), dress)
  const blocked = await c.go({ type: 'dress', dress: c.welcome.profile.dress })
  assert.match(blocked.error, /5 秒/)
  assert.equal(blocked.dressReady, success.dressReady)
  const bDress = structuredClone(b.welcome.profile.dress)
  bDress.form.stature = 103
  bDress.look.head = 'cow'
  bDress.look.designs.top = structuredClone(dress.look.designs.top)
  assert(!(await b.go({ type: 'dress', dress: bDress })).error)
  const seat = Object.entries(JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url))).seats)[0]
  const [seatKey, p] = seat
  b.pose({ ...pose, ...p })
  c.pose({ ...pose, ...p })
  assert(!(await b.go({ type: 'sit', key: seatKey })).error)
  assert((await c.go({ type: 'sit', key: seatKey })).error)
  assert(!(await b.go({ type: 'rise' })).error)
  assert(!(await c.go({ type: 'sit', key: seatKey })).error)
  assert(!(await c.go({ type: 'rise' })).error)
  c.pose(pose)
  console.log(
    'OK binary deltas, privacy, appearances, collection, name, seats, cooldown across items and reconnect'
  )
  await delay(2040)
  assert(!(await c.go(flight('willow'))).error)
  const oldTicket = await ticket(token)
  const pending = await challenge('test_guest', password)
  run(['account', 'disable', 'test_guest'])
  assert.equal(await c.closed, 4001)
  assert.equal(await rejected(oldTicket), 401)
  assert.equal((await call('/api/login', { body: pending })).status, 401)
  assert.equal((await call('/api/me', { token })).status, 401)
  await assert.rejects(login('test_guest', password))
  run(['account', 'enable', 'test_guest'])
  const again = await connect(await login('test_guest', password))
  assert.deepEqual(again.welcome.profile.collection.pieces, ['silver'])
  assert.deepEqual(again.welcome.profile.dress, dress)
  assert.equal(again.welcome.dressReady, success.dressReady)
  if (Date.now() < success.dressReady - 150)
    assert.match((await again.go({ type: 'dress', dress: c.welcome.profile.dress })).error, /5 秒/)
  await delay(Math.max(0, success.dressReady - Date.now() + 10))
  const unchanged = await again.go({ type: 'dress', dress })
  assert.match(unchanged.error, /已穿戴/)
  assert.equal(unchanged.dressReady, success.dressReady)
  const clear = structuredClone(dress)
  clear.look.designs.top.pixels = {}
  const removed = await again.go({ type: 'dress', dress: clear })
  assert(!removed.error)
  const erased = await b.wait((m) => m.type === 'pattern' && m.id === again.welcome.id)
  assert.equal(erased.event, undefined)
  assert.deepEqual(erased.art, [0, 0, 0, 0, 0])
  console.log(
    'OK migrated archive, transactional dress, client-only pixels, revision deletion, cooldown and retry'
  )
  const reset = password + 'NEW'
  run(['account', 'reset', 'test_guest', '--password-stdin'], reset)
  assert.equal(await again.closed, 4001)
  await assert.rejects(login('test_guest', password))
  const latest = await login('test_guest', reset)
  const active = await connect(latest)
  assert.equal(active.welcome.name, '冬青')
  const together = command({ type: 'go', seq: 1, command: flight('snowball') }, move(pose))
  active.ws.send(together)
  assert.equal((await active.wait((m) => m.type === 'result' && m.seq === 1)).event.flight.item, 'snowball')
  const damaged = command({ type: 'ping', ts: 12 })
  damaged[1] ^= 1
  active.ws.send(damaged)
  assert.equal(await active.closed, 4009)
  const malformed = await connect(latest)
  const bad = command({ type: 'go', seq: 1, command: { type: 'dress', dress } })
  bad[3] = 91
  new DataView(bad.buffer).setUint32(bad.length - 4, crc32(bad.subarray(0, -4)), true)
  malformed.ws.send(bad)
  assert.equal(await malformed.closed, 4009)
  const text = await connect(latest)
  text.ws.send('{"type":"ping"}')
  assert.equal(await text.closed, 4009)
  const logged = await connect(latest)
  await post('logout', {}, latest)
  assert.equal(await logged.closed, 4001)
  run(['account', 'grant', 'test_host', 'cow'])
  b.send({ type: 'ping', ts: 400 })
  await b.wait((m) => m.type === 'pong' && m.ts === 400)
  run(['account', 'revoke', 'test_host', 'cow'])
  assert.equal(await b.closed, 4001)
  const revoked = await connect(await login('test_host', password))
  assert(revoked.welcome.starlight)
  assert(!revoked.welcome.profile.suits.includes('cow'))
  assert.notEqual(revoked.welcome.profile.dress.look.head, 'cow')
  assert.deepEqual(revoked.welcome.profile.dress.look.designs.top, bDress.look.designs.top)
  run(['account', 'revoke', 'test_host', 'starlight'])
  assert.equal(await revoked.closed, 4001)
  console.log('OK grant before creation, independent perks, revoke, custom art preserved')
  const backup = run(['backup']).trim()
  assert(existsSync(backup))
  await stop()
  assert.match(run(['check']), /存档完整性检查通过/)
  const corruptArchive = new DatabaseSync(env.FMM_DB)
  corruptArchive.exec("UPDATE players SET wardrobe='[1]'")
  corruptArchive.close()
  assert.throws(() => run(['check']), /角色存档检查失败/)
  env.FMM_DB = backup
  assert.match(run(['check']), /存档完整性检查通过/)
  await start()
  const restored = await connect(await login('test_guest', reset))
  assert.equal(restored.welcome.profile.stock, undefined)
  assert.equal(restored.welcome.first, false)
  assert.equal(restored.welcome.dressReady, removed.dressReady)
  assert.deepEqual(restored.welcome.profile.dress, clear)
  await restored.close()
  await meadowChecks({ login, connect }, password)
  await stop()
  env.FMM_DB = join(temp, 'snow.sqlite')
  env.FMM_CAPACITY = '5'
  env.FMM_SNOW = '1'
  for (let i = 1; i <= 5; i++) add('snow_' + i, '雪人' + i)
  await start()
  await snowChecks({ login, connect }, password)
  await stop()
  env.FMM_MAHJONG = '1'
  env.FMM_DOUDIZHU = '1'
  await start()
  await roomInviteChecks({ login, connect }, password)
  await stop()
  await start()
  await mahjongChecks({ login, connect }, password)
  await stop()
  await start()
  await doudizhuChecks({ login, connect }, password)
  await stop()
  env.FMM_CAPACITY = '10'
  for (let i = 6; i <= 10; i++) add('snow_' + i, '雪人' + i)
  env.FMM_PROPERTY = '1'
  await start()
  await propertyChecks({ login, connect }, password)
  await stop()
  await start()
  await teamChecks({ login, connect }, password)
  await stop()
  env.FMM_SNOW = '0'
  env.FMM_PROPERTY = '0'
  env.FMM_MAHJONG = '0'
  env.FMM_DOUDIZHU = '0'
  await start()
  const normal = await connect(await login('snow_1', password))
  assert.equal(normal.welcome.snow, false)
  assert.equal(normal.welcome.mahjong, false)
  assert.equal(normal.welcome.doudizhu, false)
  assert.equal(normal.welcome.property, false)
  normal.send({ type: 'property', cmd: { op: 'build', rules: {} } })
  normal.send({ type: 'doudizhu', cmd: { op: 'create' } })
  normal.send({ type: 'mahjong', cmd: { op: 'create' } })
  normal.send({ type: 'snow', cmd: { op: 'options', allow: true, busy: false } })
  normal.send({ type: 'snow', cmd: { op: 'create', mode: 'practice', rounds: 1 } })
  assert(!(await normal.go({ type: 'gesture', kind: 'wave' })).error)
  await normal.close()
  await stop()
  const log = readFileSync(join(env.FMM_LOG_DIR, 'game', 'events.jsonl'), 'utf8')
  const rows = log
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  for (const name of [
    'login.failed',
    'login.ok',
    'ws.open',
    'ws.close',
    'storage.failed',
    'fire.rejected',
    'account.change',
    'pvp.create',
    'pvp.close',
    'mahjong.enter',
    'mahjong.start',
    'mahjong.leave',
    'mahjong.finish',
    'doudizhu.enter',
    'doudizhu.start',
    'doudizhu.leave',
    'doudizhu.finish',
    'service.stopped',
  ])
    assert(
      rows.some((row) => row.event === name),
      name
    )
  for (const secret of [
    password,
    token,
    key,
    'test_guest',
    'test_host',
    '来客',
    '冬青',
    '127.0.0.1',
    'registration',
    'proof',
    'challenge',
  ])
    assert(!log.includes(secret), 'private material logged')
  console.log('OK private structured logs, failures, PvP and access audit')
  console.log('OK snow disabled, authenticated garden still playable')
  console.log('OK live disable, enable, reset, logout, CRC corruption, invalid text, backup/restore')
} finally {
  await stop()
  rmSync(temp, { recursive: true, force: true })
}
