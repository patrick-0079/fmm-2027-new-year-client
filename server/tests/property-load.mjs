// Offline-only load generator. Run in an isolated Linux network namespace
// with a fresh localhost test certificate. See doc/multiplayer/小游戏联机与压测.md.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import { driver } from '../../client/tests/driver.mjs'
import { watchProcess } from './resources.mjs'

const bin = resolve(process.argv[2] || 'target/release/fmm-game')
const seconds = Number(process.argv[3] || 60)
assert(Number.isInteger(seconds) && seconds >= 10 && seconds <= 300)
assert.deepEqual(readdirSync('/sys/class/net'), ['lo'])
assert(process.env.FMM_CERT && process.env.FMM_KEY && process.env.NODE_EXTRA_CA_CERTS)
const origin = 'https://localhost'
const { login, connect, call } = driver('https://127.0.0.1:18762', origin)
const password = randomBytes(20).toString('hex')
const folder = mkdtempSync(join(tmpdir(), 'stars-'))
const env = {
  ...process.env,
  PORT: '18762',
  FMM_BIND: '127.0.0.1',
  FMM_PROPERTY: '1',
  FMM_DB: join(folder, 'local.sqlite'),
  FMM_LOG_DIR: join(folder, 'logs'),
  FMM_BACKUPS: join(folder, 'bak'),
  FMM_CLIENT_ORIGINS: origin,
  FMM_CAPACITY: '80',
}
const round = (n) => Math.round(n * 1000) / 1000
const bytes = () => Number(readFileSync('/sys/class/net/lo/statistics/tx_bytes', 'utf8'))
function dist(a) {
  a.sort((x, y) => x - y)
  const val = (q) => round(a[Math.max(0, Math.ceil(q * a.length) - 1)])
  return { n: a.length, p50: val(0.5), p95: val(0.95), p99: val(0.99), max: val(1) }
}
const users = []
let server,
  measuring = false,
  scheduling = false,
  metrics
async function until(fn, label) {
  const t = performance.now()
  while (!fn()) {
    if (performance.now() - t > 15000) throw Error('timeout waiting for ' + label)
    await wait(25)
  }
}
const order = (u, cmd) => u.send({ type: 'property', cmd })
function react(u, m, n) {
  if (measuring) {
    metrics.input += n
    if (m.type === 'pong' && u.ping === m.ts) metrics.latency.push(performance.now() - u.stamp)
  }
  if (m.type === 'zone') u.table = null
  if (m.type !== 'property') return
  if (m.op === 'notice') {
    throw Error(m.message)
  }
  if (m.op !== 'table') return
  const { play: p, self, key, number } = m
  u.table = m
  if (!p) return
  // All participants begin at the first deal, with an ordered WebSocket
  // per seat. During a meteor shower each player picks a card using the
  // same action token. Distinct broadcasts can validly share that token.
  const serial = ++u.frame
  if (measuring) {
    metrics.states++
    if (u.sent && p.step !== u.sent.step) {
      metrics.answer.push(performance.now() - u.sent.at)
      u.sent = null
    }
    const id = key + '/' + number + '/' + serial
    const known = metrics.frames.get(id)
    const { choices, hand, autoRent, autoGuard, shieldFirst, ...publicFields } = p
    const common = JSON.stringify([m.at, m.seats, publicFields])
    if (known) {
      metrics.compared++
      if (known !== common) metrics.mismatch++
    } else metrics.frames.set(id, common)
    if (self === 0 && u.previous?.step === p.step && u.previous.common !== common) {
      metrics.repeated[p.phase] = (metrics.repeated[p.phase] ?? 0) + 1
    }
    u.previous = { step: p.step, common }
  }
  if (!scheduling || !p.choices.length || u.step === p.step || p.players[self].auto) return
  u.step = p.step
  const choice =
    ['buy', 'upgrade', 'guard', 'card', 'roll', 'road', 'wish', 'item', 'skip']
      .map((op) => p.choices.findIndex((c) => c.op === op))
      .find((i) => i >= 0) ?? 0
  u.timer = setTimeout(
    () => {
      if (!scheduling || u.table?.key !== key || u.table.play?.step !== p.step) return
      if (measuring) {
        metrics.actions++
        if (p.phase !== 'meteor') u.sent = { step: p.step, at: performance.now() }
      }
      order(u, { op: 'act', key, hand: number, step: p.step, choice })
    },
    110 + ((self + p.step) % 5) * 27
  )
}
async function scene(size, fill) {
  const hosts = users.filter((_, i) => i % size === 0)
  const cap = fill ? 6 : size
  const digits = ['town', 'meadow', 'ice']
  hosts.forEach((u, i) =>
    order(u, {
      op: 'build',
      rules: { map: digits[i % 3], minutes: 30, seats: cap, fill, cards: fill ? 'party' : 'normal' },
    })
  )
  await until(() => hosts.every((u) => u.table), 'build')
  for (const [i, u] of users.entries())
    if (i % size) order(u, { op: 'join', code: hosts[Math.floor(i / size)].table.code })
  await until(() => users.every((u) => u.table?.seats.filter(Boolean).length === size), 'seat')
  assert.equal(new Set(users.map((u) => u.table.code)).size, hosts.length)
  scheduling = true
  for (const u of users) {
    const { key, epoch } = u.table
    order(u, { op: 'ready', key, epoch, yes: true })
  }
  await until(() => users.every((u) => u.table?.play), 'begin')
  await wait(2000)
  metrics = {
    actions: 0,
    states: 0,
    latency: [],
    answer: [],
    input: 0,
    frames: new Map(),
    mismatch: 0,
    compared: 0,
    repeated: {},
  }
  const first = hosts.map((u) => u.table.play.motion.seq)
  const startBytes = bytes(),
    watch = watchProcess(server.pid),
    t = performance.now()
  measuring = true
  for (let i = 0; i < seconds; i++) {
    for (const u of users) {
      u.stamp = performance.now()
      u.send({ type: 'ping', ts: ++u.ping })
    }
    await wait(Math.max(0, t + (i + 1) * 1000 - performance.now()))
  }
  measuring = false
  scheduling = false
  const data = watch(),
    span = (performance.now() - t) / 1000
  const moves = hosts.map((u, i) => u.table.play.motion.seq - first[i])
  const lost = users.filter((u) => u.ws.readyState !== 1).length
  const report = {
    peers: users.length,
    rooms: hosts.length,
    playersPerRoom: size,
    bots: hosts.length * (cap - size),
    seconds: round(span),
    cpu: data.cpu,
    peak1s: data.maxOneSecond,
    rssStartMiB: data.start.rss,
    rssEndMiB: data.end.rss,
    highWaterMiB: data.end.highWater,
    combinedLoopbackMbps: round(((bytes() - startBytes) * 8) / span / 1e6),
    downPayloadMbps: round((metrics.input * 8) / span / 1e6),
    rttMs: dist(metrics.latency),
    actionReplyMs: dist(metrics.answer),
    movesPerRoom: dist(moves),
    states: metrics.states,
    actions: metrics.actions,
    lost,
    compared: metrics.compared,
    multiUpdateSteps: metrics.repeated,
    conflicts: metrics.mismatch,
  }
  console.log(JSON.stringify(report))
  assert.equal(lost + metrics.mismatch, 0)
  if (!fill) assert(metrics.compared >= 0.68 * metrics.states)
  assert(metrics.latency.length >= users.length * (seconds - 1) && metrics.actions > 0)
  assert(Math.min(...moves) > 0)
  for (const u of users) {
    clearTimeout(u.timer)
    u.frame = 0
    u.previous = null
    u.step = undefined
    u.sent = null
    order(u, { op: 'leave', key: u.table.key })
  }
  await until(() => users.every((u) => u.table === null), 'leave')
  await wait(650)
}
try {
  for (let i = 0; i < 80; i++)
    execFileSync(bin, ['account', 'add', 'stars' + i, '星愿' + i, '--password-stdin'], {
      env,
      input: password,
      timeout: 8000,
      stdio: ['pipe', 'ignore', 'inherit'],
    })
  server = spawn(bin, ['serve'], { env, stdio: ['ignore', 'ignore', 'inherit'] })
  await untilAsync()
  for (let i = 0; i < 80; i++) {
    const u = { ping: 0, frame: 0 }
    Object.assign(u, await connect(await login('stars' + i, password), (m, n) => react(u, m, n)))
    users.push(u)
  }
  if (process.argv[4] !== 'filled') await scene(4, false)
  if (process.argv[4] !== 'groups') await scene(1, true)
} finally {
  scheduling = false
  for (const u of users) {
    clearTimeout(u.timer)
    u.ws.terminate()
  }
  if (server && server.exitCode === null) {
    const end = once(server, 'exit')
    server.kill('SIGTERM')
    await end
  }
  rmSync(folder, { recursive: true, force: true })
}
async function untilAsync() {
  for (let i = 0; i < 140; i++) {
    if (server.exitCode !== null) throw Error('service stopped')
    try {
      if ((await call('/api/me')).status === 401) return
    } catch {}
    await wait(60)
  }
  throw Error('server failed to become ready')
}
