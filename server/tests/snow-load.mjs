// Run only in an isolated Linux network namespace, using its own throwaway
// localhost certificate and database. All measurements refer to the child.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import { driver } from '../../client/tests/driver.mjs'
import { snowInput } from '../../client/src/wire.ts'
import { watchProcess } from './resources.mjs'
const bin = resolve(process.argv[2] || 'target/release/fmm-game')
const seconds = Number(process.argv[3] || 20)
assert(Number.isInteger(seconds) && seconds >= 5 && seconds <= 45)
assert.deepEqual(readdirSync('/sys/class/net'), ['lo'])
const origin = 'https://localhost',
  port = 18972
const { login, connect, call } = driver('https://127.0.0.1:' + port, origin)
const password = randomBytes(20).toString('hex')
const tmp = mkdtempSync(join(tmpdir(), 'snow-'))
const env = {
  ...process.env,
  PORT: String(port),
  FMM_DB: join(tmp, 'game.sqlite'),
  FMM_CLIENT_ORIGINS: origin,
  FMM_HOST_ACCOUNT: 'snow_host',
  FMM_CAPACITY: '80',
  FMM_BIND: '127.0.0.1',
  FMM_SNOW: '1',
}
assert(env.FMM_CERT && env.FMM_KEY && env.NODE_EXTRA_CA_CERTS)
const network = () => Number(readFileSync('/sys/class/net/lo/statistics/tx_bytes', 'utf8'))
const round = (n) => Math.round(n * 100) / 100
function stats(v) {
  v.sort((a, b) => a - b)
  const p = (q) => round(v[Math.max(0, Math.ceil(v.length * q) - 1)])
  return { n: v.length, p50: p(0.5), p95: p(0.95), p99: p(0.99), max: p(1) }
}
// Rotate through ordinary starting stock for both mixed runs. Inventory and
// the account-wide two-second cooldown stay enabled throughout the test.
const rockets = [
  'sakura',
  'comet',
  'willow',
  'frost',
  'peony',
  'saturn',
  'butterfly',
  'digits',
  'bluewhale',
  'medusa',
  'airmail',
  'lucky',
  'chime',
  'nebula',
]
const clients = []
let service,
  measuring = false,
  combatants = 0,
  packets,
  impacts,
  latencies,
  intervals,
  bytes,
  digests,
  fire,
  positions,
  issues
async function until(f, label) {
  const t = performance.now()
  while (!f()) {
    if (performance.now() - t > 12500) throw Error('timeout ' + label)
    await wait(32)
  }
}
function received(c, m, n, packet) {
  if (m.op === 'start') {
    if (c.round !== undefined) throw Error('overlapping rounds')
    c.round = m.key
    c.code = m.code
    c.send({ type: 'snow', cmd: { op: 'ready', key: m.key } })
  }
  if (m.op === 'frame') {
    assert.equal(c.round, m.key)
    c.phase = m.phase
    if (measuring) {
      assert(c.index < combatants)
      if (c.last) intervals.push(m.at - c.last)
      c.last = m.at
      packets++
      c.frames++
      impacts += m.impacts.length
      const id = m.key + '-' + m.at
      // Compare every byte including projectiles, impact coordinates and shield timers.
      const prev = digests.get(id)
      if (prev && !prev.equals(packet)) issues++
      else if (!prev) digests.set(id, packet)
    }
  }
  if (m.type === 'zone' && m.fromSnow) {
    c.round = undefined
    c.phase = -1
  }
  if (!measuring) return
  bytes += n
  if (m.type === 'volley') {
    assert(c.index >= combatants)
    fire += m.shots.length
  }
  if (m.type === 'positions') {
    assert(c.index >= combatants)
    positions++
  }
  if (m.type === 'pong' && c.ping === m.ts) latencies.push(performance.now() - c.stamp)
}
async function fill(total) {
  for (let i = clients.length; i < total; i++) {
    const c = { index: i, phase: -1, ping: 0, launched: 0 }
    const api = await connect(await login('snow' + i, password), (m, n, packet) => received(c, m, n, packet))
    Object.assign(c, api)
    c.send({ type: 'snow', cmd: { op: 'options', allow: true, busy: false } })
    clients.push(c)
  }
}
const pose = (i, t) => ({
  x: (i % 10) - 5 + Math.sin(t),
  y: 0,
  z: 6 + Math.floor(i / 10) + Math.cos(t),
  yaw: t,
  grounded: true,
  crouching: false,
})
async function scenario(mode, active, teamSize) {
  combatants = active
  const count = clients.length,
    ice = clients.slice(0, active)
  for (const c of clients) {
    c.last = 0
    c.frames = 0
    c.pose(pose(c.index, 0))
  }
  const slots = mode === 'team' ? teamSize * 2 : { free: 8, duel: 2, practice: 1 }[mode]
  const hosts = ice.filter((_, i) => i % slots === 0)
  for (const c of hosts)
    c.send({ type: 'snow', cmd: { op: 'create', mode, rounds: 0, ...(mode === 'team' ? { teamSize } : {}) } })
  await until(() => hosts.every((c) => c.round !== undefined), 'allocate rooms')
  for (const [i, c] of ice.entries())
    if (i % slots)
      c.send({ type: 'snow', cmd: { op: 'join', mode, code: hosts[Math.floor(i / slots)].code } })
  await until(() => ice.every((c) => c.phase === 2), 'join ' + mode)
  const rooms = new Set(ice.map((c) => c.round)).size
  assert.equal(rooms, Math.ceil(active / slots))
  if (mode === 'team') {
    for (const id of new Set(ice.map((c) => c.round)))
      assert.equal(ice.filter((c) => c.round === id).length, slots)
  }
  await wait(350)
  packets = impacts = bytes = fire = positions = issues = 0
  latencies = []
  intervals = []
  digests = new Map()
  const resources = watchProcess(service.pid),
    tx = network(),
    start = performance.now()
  const launches = []
  measuring = true
  for (let step = 0; step < seconds * 20; step++) {
    for (const [i, c] of clients.entries()) {
      const angle = i * 0.47 + step * 0.105
      if (i < active) {
        const flags = 1 | 16 | (step % 32 === 0 ? 64 : 0) | (step % 13 === 1 ? 128 : 0)
        c.ws.send(snowInput(c.round, step + 1, flags, angle, 0.41 + Math.cos(i + step) * 0.37))
      } else {
        const p = pose(i, angle)
        c.pose(p)
        if (step % 43 === 1)
          launches.push(
            c.go({
              type: 'launch',
              flight: {
                item: rockets[c.launched++ % rockets.length],
                pos: { x: p.x, y: 0.013, z: p.z - 2.68 },
                velocity: { x: 0, y: 0, z: 0 },
                yaw: 0,
                seed: i * 1000 + step,
              },
            })
          )
      }
      if (step % 20 === 9) {
        c.stamp = performance.now()
        c.send({ type: 'ping', ts: ++c.ping })
      }
    }
    await wait(Math.max(0, start + (step + 1) * 50 - performance.now()))
  }
  measuring = false
  const proc = resources(),
    elapsed = (performance.now() - start) / 1000
  const link = round(((network() - tx) * 8) / 1e6 / elapsed)
  const lost = clients.filter((c) => c.ws.readyState !== 1).length
  const replies = await Promise.all(launches)
  const failures = replies.filter((v) => v.error).length
  if (failures) console.error([...new Set(replies.map((x) => x.error).filter(Boolean))])
  const metrics = {
    mode,
    teamSize,
    count,
    active,
    rooms,
    seconds: round(elapsed),
    cpu: proc.cpu,
    peakCpu: proc.maxOneSecond,
    rss: proc.end.rss,
    pss: proc.end.pss,
    linkMbps: link,
    downPayloadMbps: round((bytes * 8) / elapsed / 1e6),
    fps: round(packets / active / elapsed),
    minFrames: Math.min(...ice.map((c) => c.frames)),
    impacts,
    positions,
    fire,
    failures,
    lag: stats(latencies),
    update: stats(intervals),
    lost,
    issues,
  }
  console.log(JSON.stringify(metrics))
  assert.equal(lost + issues + failures, 0)
  assert(metrics.fps >= 19 && latencies.length >= count * (seconds - 1))
  if (count > active) assert(fire > 0 && positions > 0)
  for (const c of ice) c.send({ type: 'snow', cmd: { op: 'quit', key: c.round } })
  await until(() => ice.every((c) => c.round === undefined), 'home')
  await wait(650)
}
try {
  for (let i = 0; i < 80; i++)
    execFileSync(bin, ['account', 'add', 'snow' + i, '雪人' + i, '--password-stdin'], {
      env,
      input: password,
      timeout: 8000,
    })
  service = spawn('taskset', ['-c', '0', bin, 'serve'], { env, stdio: ['ignore', 'ignore', 'inherit'] })
  for (let i = 0; i < 110; i++) {
    try {
      if ((await call('/api/me')).status === 401) break
    } catch {}
    await wait(45)
  }
  const teamsOnly = process.argv[4] === 'teams'
  await fill(50)
  if (!teamsOnly) {
    await scenario('duel', 50)
    await scenario('free', 50)
    await scenario('free', 24)
  }
  await scenario('team', 50, 5)
  await fill(80)
  for (const size of [2, 3, 4, 5]) await scenario('team', 80 - (80 % (size * 2)), size)
  if (!teamsOnly) {
    await scenario('duel', 80)
    await scenario('free', 80)
    await scenario('free', 40)
    await scenario('practice', 80)
  }
  console.log('READY')
} finally {
  for (const c of clients) c.ws.terminate()
  if (service && service.exitCode === null) {
    const end = once(service, 'exit')
    service.kill('SIGTERM')
    await end
  }
  rmSync(tmp, { recursive: true, force: true })
}
