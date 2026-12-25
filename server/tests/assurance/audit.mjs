// Make an account read inconclusive in a disposable database, without
// revoking live accounts. No debug endpoint, time manipulation or test build.
import { lab, assert, sleep, say, where, room, watch, elapsed, until } from './harness.mjs'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
const f = await lab({ notify: true, healthSecs: 2 })
const results = {}
let db
const me = (c) => f.api.call('/api/me', { token: c.token })
const checkWindow = async (c) => {
  const probe = await me(c)
  return probe.status === 503
}
try {
  for (let n = 0; n < 7; n++) f.add(n)
  await f.start()
  const [a, b, c, d, viewer, u, admin] = await Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => f.play(i)))
  db = f.db()
  const ref = await room('doudizhu', [b, c, d], { fill: false })
  await watch(viewer, ref)
  const current = b.table
  await until(() => f.guard('status').db?.capacity === 1024, 'guard ready')
  const shelf = () => f.guard('status')
  const t = performance.now()
  db.exec('ALTER TABLE accounts RENAME TO temporarily_unavailable')
  await until(() => checkWindow(a), 'auth must go into indeterminate state')
  results.auditDetectMs = elapsed(t)
  const locked = performance.now()
  const response = await f.api.call('/api/ticket', { token: a.token, body: {} })
  assert.equal(response.status, 503)
  assert(Number(response.headers.get('retry-after')) >= 1)
  await sleep(80)
  const before = [...f.clients].map((p) => p.bytes)
  for (const p of f.clients) {
    p.send({ type: 'ping', ts: 90 })
    p.send({ type: 'players' })
  }
  a.send({ type: 'rename', seq: 16, name: '不可提交' })
  say(u, 'mahjong', 'create', { fill: true, private: false })
  await sleep(1380)
  assert.equal(f.clients.size, 7)
  assert(
    [...f.clients].every((p, i) => p.ws.readyState === 1 && before[i] === p.bytes),
    'application frame crossed the hold'
  )
  const sample = shelf()
  assert.equal(sample.db.verified, false)
  assert.equal(sample.critical, true)
  const grant = performance.now()
  db.exec('BEGIN IMMEDIATE;ALTER TABLE temporarily_unavailable RENAME TO accounts')
  db.prepare('UPDATE accounts SET enabled=0,revision=revision+1 WHERE id=?').run(admin.welcome.id)
  db.exec('COMMIT')
  assert.equal(await admin.closed, 4001)
  await a.wait((m) => m.type === 'service' && m.reset)
  results.revalidatedMs = elapsed(grant)
  results.heldMs = elapsed(locked)
  assert.equal((await me(admin)).status, 401)
  assert.equal((await me(a)).status, 200)
  assert.equal(db.prepare('SELECT COUNT(*) n FROM players WHERE nickname=?').get('不可提交').n, 0)
  assert.equal(u.table, undefined)
  assert(!a.messages.some((v) => v.type === 'pong' && v.ts === 90))
  assert.equal(f.clients.size, 6)
  a.send({ type: 'ping', ts: 91 })
  await a.wait((m) => m.type === 'pong' && m.ts === 91)
  assert.equal(b.table.key, current.key)
  assert.equal(b.table.play.step, current.play.step)
  await until(() => b.table.play.deadline > current.play.deadline, 'game clock resumes')
  const extension = b.table.play.deadline - current.play.deadline
  assert(extension >= 1200 && extension < results.heldMs + 550)
  results.clockShiftMs = extension
  // Prevent false commits and check durable recovery after a transaction-level fault.
  db.exec(
    "CREATE TRIGGER deny_save BEFORE UPDATE OF nickname ON players BEGIN SELECT RAISE(ROLLBACK,'deny'); END"
  )
  const bad = await a.request({ type: 'rename', name: '冬日花火' })
  assert(bad.error && !bad.name)
  assert(!u.messages.some((v) => v.type === 'renamed' && v.name === '冬日花火'))
  db.exec('DROP TRIGGER deny_save')
  const ok = await a.request({ type: 'rename', name: '花火归来' })
  assert.equal(ok.name, '花火归来')
  await u.wait((m) => m.type === 'renamed' && m.name === ok.name)
  assert.equal(
    db.prepare('SELECT version FROM profile_revisions WHERE player=?').get(a.welcome.id).version,
    1
  )
  const incident = f.file + '.before.incident.jsonl'
  await until(() => existsSync(incident), 'incident snapshot')
  assert.equal(statSync(incident).mode & 0o077, 0)
  assert(f.guard('backup').accepted)
  await until(() => shelf().maintenance?.backupOk === true, 'verified backup')
  assert(!shelf().db.stopped)
  assert(shelf().worker.ageMs.every((v) => v < 1000))
  assert(f.guard('timeline').length > 0)
  assert(f.guard('events').length > 0)
  assert(f.guard('network').ws)
  assert(f.guard('threads').cpu.threads.some((t) => t.role === 'fmm-sqlite'))
  assert(f.guard('db').writer.capacity === 1024)
  // If the source remains unknowable the WS never resumes, then ends safely.
  db.exec('ALTER TABLE accounts RENAME TO temporarily_unavailable')
  await until(() => checkWindow(a), 'second auth hold')
  const lost = performance.now()
  const probe = setInterval(() => {
    for (const p of f.clients) p.send({ type: 'ping', ts: 922 })
  }, 120)
  try {
    const codes = await Promise.all([...f.clients].map((p) => p.closed))
    assert(codes.length === 6 && codes.every((n) => n === 1013))
  } finally {
    clearInterval(probe)
  }
  results.continuousFailureDisconnectMs = elapsed(lost)
  assert(results.continuousFailureDisconnectMs >= 9600 && results.continuousFailureDisconnectMs < 11500)
  db.exec('ALTER TABLE temporarily_unavailable RENAME TO accounts')
  await until(async () => (await me(a)).status === 200, 'audit recovery')
  const returned = await f.enter(a.session)
  assert.equal(returned.welcome.name, ok.name)
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check, 'ok')
  await until(() => existsSync(f.file + '.after.incident.jsonl'), 'after snapshot', 34000)
  const data = [
    JSON.stringify(f.logs()),
    ...['before', 'after'].map((p) => readFileSync(f.file + '.' + p + '.incident.jsonl', 'utf8')),
  ]
  const outbox = f.file + '.notices'
  const notices = readdirSync(outbox).map((n) => readFileSync(join(outbox, n), 'utf8'))
  assert(notices.length > 0 && notices.length <= 64)
  assert(notices.some((s) => JSON.parse(s).severity === 'resolved'))
  data.push(...notices)
  for (const s of data) {
    assert(!f.hasTestSecret(s))
    for (const key of [
      a.token,
      a.session.resume,
      'fixture0',
      '花火归来',
      '旅者',
      '不可提交',
      'visibleHands',
      '"choices"',
      '"password"',
      '"proof"',
    ])
      assert(!s.includes(key), 'sensitive output')
  }
  console.log(
    'OK failed audit holds all protected frames, individual revoke, recovery, closed on timeout, backup, redaction',
    JSON.stringify(results)
  )
} finally {
  db?.close()
  await f.clean()
}
