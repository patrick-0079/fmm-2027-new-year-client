// Linux integration harness. No external address or database argument is accepted.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync, statSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { DatabaseSync } from 'node:sqlite'
import { driver } from '../../../client/tests/driver.mjs'

export { assert, sleep }
export function elapsed(t) {
  return Math.round(10 * (performance.now() - t)) / 10
}
export async function until(check, label, timeout = 7000) {
  const t = performance.now()
  for (;;) {
    const value = await check()
    if (value) return value
    if (elapsed(t) > timeout) throw Error('timed out: ' + label)
    await sleep(15)
  }
}
export const say = (c, type, op, fields = {}) => c.send({ type, cmd: { op, ...fields } })
export const where = (type, op) => (v) => v.type === type && (!op || v.op === op)
export const pose = (c, x = 1) => c.pose({ x, y: 0, z: 4, yaw: 0.375, grounded: true, crouching: false })
export const countSeats = { mahjong: 4, doudizhu: 3, property: 4, snow: 4 }
export const games = Object.keys(countSeats)

export async function lab(config = {}, capacity = 80) {
  const bin = resolve(process.argv[2] || 'target/release/fmm-game')
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const port = listener.address().port
  listener.close()
  const root = mkdtempSync(join(tmpdir(), 'fmm-final-check-'))
  const file = join(root, 'studio.sqlite')
  const log = join(root, 'log')
  const origin = 'http://localhost:4390'
  const cfg = join(root, 'guard.json')
  const env = {
    PATH: process.env.PATH,
    LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
    TMPDIR: root,
    PORT: String(port),
    FMM_BIND: '127.0.0.1',
    FMM_CAPACITY: String(capacity),
    FMM_DB: file,
    FMM_CLIENT_ORIGINS: origin,
    FMM_BACKUPS: join(root, 'backup'),
    FMM_LOG_DIR: log,
    FMM_GAME_PAUSES: '[]',
    FMM_GUARD_CONFIG: cfg,
    FMM_METRICS: 'seconds',
    FMM_WORKERS: '1',
    FMM_MAHJONG: '1',
    FMM_DOUDIZHU: '1',
    FMM_SNOW: '1',
    FMM_PROPERTY: '1',
  }
  const api = driver('http://127.0.0.1:' + port, origin)
  const secret = randomBytes(26).toString('hex')
  const name = (n) => 'fixture' + n
  const ledger = {}
  const clients = new Set()
  let child = null,
    stderr = ''
  const invoke = (args, input) =>
    execFileSync(bin, args, { input, encoding: 'utf8', timeout: 9000, env, stdio: ['pipe', 'pipe', 'pipe'] })
  const guard = (...args) => JSON.parse(invoke(['guard', ...args]))
  const admin = (action, n, ...extras) => invoke(['account', action, name(n), ...extras])
  function add(n) {
    invoke(['account', 'add', name(n), '旅者' + n, '--password-stdin'], secret)
  }
  function configure(data) {
    writeFileSync(cfg, JSON.stringify(data), { mode: 0o600 })
  }
  configure(config)
  async function start() {
    assert(!child, 'instance running')
    stderr = ''
    const begin = performance.now()
    child = spawn(bin, ['serve'], { env, stdio: ['ignore', 'ignore', 'pipe'] })
    child.stderr.on('data', (v) => {
      stderr = (stderr + v).slice(-4096)
    })
    await until(
      async () => {
        assert(child.exitCode === null && child.signalCode === null, 'startup failed')
        try {
          return (await api.call('/api/login', { method: 'HEAD' })).status === 204
        } catch {
          return false
        }
      },
      'service ready',
      32500
    )
    return elapsed(begin)
  }
  async function stop(signal = 'SIGTERM', normal = true) {
    if (!child) return
    const t = performance.now()
    if (child.exitCode === null && child.signalCode === null) {
      const exit = once(child, 'exit')
      assert(child.kill(signal))
      const [status, killed] = await exit
      if (signal === 'SIGKILL') assert.equal(killed, 'SIGKILL')
      else if (normal) assert.equal(status, 0, 'failed stop')
    }
    child = null
    return elapsed(t)
  }
  function db(suffix = '') {
    const db = new DatabaseSync(file + suffix)
    db.exec('PRAGMA busy_timeout=2000')
    return db
  }
  function logs() {
    if (!existsSync(join(log, 'game')) || !statSync(join(log, 'game')).isDirectory()) return []
    return readdirSync(join(log, 'game'))
      .filter((n) => n.startsWith('events.jsonl'))
      .flatMap((n) =>
        readFileSync(join(log, 'game', n), 'utf8')
          .trim()
          .split('\n')
          .flatMap((line) => {
            try {
              return [JSON.parse(line)]
            } catch {
              return []
            }
          })
      )
      .sort((a, b) => a.ts - b.ts)
  }
  async function login(n) {
    const proof = await api.challenge(name(n), secret)
    const session = await api.post('login', proof)
    assert(typeof session.token === 'string' && typeof session.resume === 'string')
    return session
  }
  async function enter(session) {
    const tracker = { messages: [], frames: [], bytes: 0 }
    const c = await api.connect(session.token, (m, n) => {
      tracker.bytes += n
      tracker.messages.push(m)
      if (tracker.messages.length > 600) tracker.messages.shift()
      if (m.op === 'table' || m.op === 'start') tracker.table = m
      if (m.op === 'frame') {
        tracker.frame = m
        tracker.frames.push(performance.now())
      }
      if (m.type === 'zone') {
        tracker.table = null
        tracker.frame = null
      }
      if (m.type === 'service' && m.limits) tracker.limits = m.limits
    })
    Object.assign(tracker, c, { session })
    tracker.limits ??= tracker.welcome.service
    clients.add(tracker)
    tracker.closed.then(
      () => clients.delete(tracker),
      () => clients.delete(tracker)
    )
    if (
      !tracker.welcome.inSnow &&
      !tracker.welcome.inMahjong &&
      !tracker.welcome.inDoudizhu &&
      !tracker.welcome.inProperty
    )
      pose(tracker)
    say(tracker, 'snow', 'options', { allow: true, busy: false })
    return tracker
  }
  async function play(i) {
    return enter(await login(i))
  }
  async function recover(session) {
    const changed = await api.post('login', { resume: session.resume })
    assert(changed.token !== session.token && changed.resume !== session.resume, 'credential did not rotate')
    return enter(changed)
  }
  async function rejected(session) {
    const r = await api.call('/api/login', { body: { resume: session.resume } })
    assert.equal(r.status, 401, 'expired or replaced recovery ticket was accepted')
  }
  async function level(v) {
    const granted = guard('protect', String(v))
    assert(granted.accepted)
    const raw = v === 'auto' ? 255 : v === 'observe' ? 254 : v
    return until(
      () => {
        const s = guard('status')
        return s.service?.manual === raw && s
      },
      'policy ' + v,
      3500
    )
  }
  async function clean() {
    await Promise.allSettled([...clients].map((c) => c.close()))
    try {
      await stop()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
  return {
    api,
    root,
    file,
    bin,
    cfg,
    log,
    env,
    ledger,
    add,
    db,
    logs,
    start,
    stop,
    clean,
    configure,
    guard,
    admin,
    login,
    enter,
    play,
    recover,
    rejected,
    level,
    clients,
    stderr: () => stderr,
    proc: () => child,
    hasTestSecret: (s) => s.includes(secret),
  }
}
export async function room(game, players, { fill = true, privateRoom = false, map = 'town' } = {}) {
  const [host, ...rest] = players
  if (game === 'snow')
    say(host, game, 'create', {
      mode: 'team',
      teamSize: 2,
      map: 1,
      rounds: 0,
      private: privateRoom,
      fill: false,
    })
  else if (game === 'property')
    say(host, game, 'build', { rules: { map, seats: 4, fill }, private: privateRoom })
  else say(host, game, 'create', { fill, private: privateRoom })
  const t = await until(() => host.table?.type === game && host.table, 'create ' + game)
  const { key, code } = t
  if (game === 'snow') say(host, game, 'ready', { key })
  for (const c of rest) {
    say(c, 'arcade', 'enter', { ...(privateRoom ? {} : { key }), code, game, watch: false })
    await until(() => c.table?.key === key, 'seat ' + game)
    if (game === 'snow') say(c, game, 'ready', { key })
  }
  if (game === 'snow') {
    if (fill && players.length < 4)
      say(host, 'arcade', 'fill', { key, game, epoch: players.length, enabled: true })
    await until(
      () => players.every((p) => p.frame && p.frame.players.length === (fill ? 4 : players.length)),
      'snow frames'
    )
  } else {
    await until(
      () => players.every((p) => p.table.seats.filter(Boolean).length === players.length),
      'seat convergence'
    )
    for (const c of players) say(c, game, 'ready', { key, epoch: c.table.epoch, yes: true })
    await until(() => players.every((p) => p.table.play), 'deal ' + game)
  }
  return { key, code, game }
}
export async function watch(c, ref) {
  say(c, 'arcade', 'enter', { ...ref, watch: true })
  await c.wait(where('arcade', 'watching'))
  await until(() => c.table?.key === ref.key, 'observer')
}
