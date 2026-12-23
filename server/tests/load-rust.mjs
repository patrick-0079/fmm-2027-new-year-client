// Linux loopback only. Run in a private network namespace with a disposable
// certificate for 127.0.0.1 and NODE_EXTRA_CA_CERTS pointing at that certificate.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import { DatabaseSync } from 'node:sqlite'
import { driver } from '../../client/tests/driver.mjs'
import { watchProcess } from './resources.mjs'

const count = Number(process.argv[3] || 50),
  seconds = Number(process.argv[4] || 30)
assert(
  Number.isInteger(count) &&
    count > 0 &&
    count <= 80 &&
    Number.isInteger(seconds) &&
    seconds >= 3 &&
    seconds <= 180
)
// With no fifth argument the test stays in the main garden. For a meadow
// run, split players evenly between clusters separated by more than 150 m.
const groups = Number(process.argv[5] || 0)
assert(Number.isInteger(groups) && groups >= 0 && groups <= count)
const field = groups > 0
const group = (i) => i % Math.max(1, groups)
const site = (i) => ({
  x: (field ? 340000000 + group(i) * 340 : 0) + (i % 10) - 5,
  z: (field ? -550000000 : 0) + Math.floor(i / 10),
})
const expected = Array.from({ length: count }, (_, i) =>
  Array.from({ length: count }, (_, j) => j).filter((j) => group(i) === group(j))
)
const targets = expected.reduce((n, row) => n + row.length, 0)
const bin = resolve(process.argv[2] || 'target/release/fmm-game')
const tmp = mkdtempSync(join(tmpdir(), 'garden-'))
const origin = 'https://localhost'
const port = 18972
const env = {
  ...process.env,
  FMM_DB: join(tmp, 'game.sqlite'),
  FMM_HOST_ACCOUNT: 'test_host',
  FMM_CLIENT_ORIGINS: origin,
  FMM_CAPACITY: String(count),
  FMM_BIND: '127.0.0.1',
  PORT: String(port),
}
assert(env.FMM_CERT && env.FMM_KEY && env.NODE_EXTRA_CA_CERTS)
const { call, login, connect } = driver('https://127.0.0.1:' + port, origin)
const lo = () => Number(readFileSync('/sys/class/net/lo/statistics/tx_bytes', 'utf8'))
const round = (v) => Math.round(v * 1000) / 1000
const durations = []
const clients = []
const password = randomBytes(21).toString('hex')
let service
try {
  for (let i = 0; i <= count; i++) {
    execFileSync(bin, ['account', 'add', 'test_' + i, '访客' + i, '--password-stdin'], {
      env,
      input: password,
      timeout: 10000,
    })
  }
  service = spawn(bin, ['serve'], { env, stdio: ['ignore', 'ignore', 'inherit'] })
  let ready = false
  for (let i = 0; i < 100; i++) {
    try {
      if ((await call('/api/me')).status === 401) {
        ready = true
        break
      }
    } catch {}
    await wait(50)
  }
  assert(ready)
  let measuring = false,
    frames = 0,
    bytes = 0,
    effects = 0,
    inputs = 0,
    fireFrames = 0
  const received = Array.from({ length: count }, () => new Set())
  const seen = Array.from({ length: count }, () => new Set())
  const logins = watchProcess(service.pid)
  for (let i = 0; i < count; i++) {
    const token = await login('test_' + i, password)
    const c = await connect(token, (packet, n) => {
      if (!measuring) return
      if (packet.type === 'positions') {
        frames++
        bytes += n
        assert.equal(packet.meadow, field)
        for (const p of packet.positions) received[i].add(p.id)
      }
      const receive = (id) => {
        assert(!seen[i].has(id), 'duplicate launch')
        seen[i].add(id)
        effects++
        durations.push(Date.now() - packet.at)
      }
      if (packet.type === 'volley') {
        fireFrames++
        for (const [id, event] of packet.shots) {
          assert.equal(event.type, 'launch')
          assert.equal(event.spent, undefined)
          if (id !== clients[i].welcome.id) receive(id)
        }
      } else if ((packet.type === 'event' || packet.type === 'result') && packet.event?.type === 'launch') {
        fireFrames++
        receive(packet.type === 'result' ? clients[i].welcome.id : packet.id)
      }
    })
    clients.push(c)
  }
  const loginResources = logins()
  assert.equal(new Set(clients.map((c) => c.welcome.profile.dress.badge)).size, count)
  assert.equal(
    (await call('/api/ticket', { body: {}, token: await login('test_' + count, password) })).status,
    409
  )
  if (field) {
    for (const id of ['ribbon', 'silver', 'stone']) {
      const collected = await Promise.all(
        clients.map((c) => c.request({ type: 'find', category: 'pieces', id }))
      )
      assert(collected.every((r) => !r.error))
    }
    await Promise.all(
      clients.map((c, i) => {
        c.pose({ ...site(i), y: 0, yaw: 0, grounded: true, crouching: false }, true)
        return c.wait((q) => q.type === 'zone' && q.meadow)
      })
    )
  }
  await wait(400)
  const resources = watchProcess(service.pid)
  const tx = lo(),
    begin = performance.now(),
    bursts = []
  measuring = true
  for (let step = 0; step < seconds * 20; step++) {
    for (const [i, c] of clients.entries()) {
      const still = step < 20
      const yaw = still ? 0 : ((i * 2.4 + step * 0.11) % (2 * Math.PI)) - Math.PI
      const radius = still ? 0 : 0.65
      const { x, z } = site(i)
      c.pose(
        {
          x: x + radius * Math.sin(yaw),
          y: 0,
          z: z + radius * Math.cos(yaw),
          yaw,
          grounded: true,
          crouching: false,
        },
        field
      )
      inputs++
      if (step === 5)
        bursts.push(
          c.go({
            type: 'launch',
            flight: {
              item: 'sakura',
              pos: { x, y: 0.013, z: z - 2.68 },
              velocity: { x: 0, y: 0, z: 0 },
              yaw: 0,
              seed: i,
            },
          })
        )
    }
    if (step === 5) Promise.all(bursts).catch(() => {})
    await wait(Math.max(0, begin + (step + 1) * 50 - performance.now()))
  }
  measuring = false
  const elapsed = (performance.now() - begin) / 1000
  const loopMbps = round(((lo() - tx) * 8) / elapsed / 1e6)
  const game = resources()
  const results = await Promise.all(bursts)
  assert(results.every((r) => r.spent?.[1] === 7))
  assert.equal(effects, targets)
  for (const [i, set] of seen.entries()) {
    const ids = new Set(expected[i].map((j) => clients[j].welcome.id))
    assert.deepEqual(set, ids)
    if (field) ids.delete(clients[i].welcome.id)
    assert.deepEqual(received[i], ids)
  }
  // During the first stationary second the server coalesces identical positions.
  const observers = field ? expected.filter((row) => row.length > 1).length : count
  const perClient = frames / (observers || 1)
  assert(
    observers ? perClient >= (seconds - 1) * 10 - 3 && perClient <= seconds * 10 + 1 : frames === 0,
    'unexpected frames: ' + perClient
  )
  const db = new DatabaseSync(env.FMM_DB, { readOnly: true })
  const saved = db.prepare("SELECT COUNT(*) AS n FROM players WHERE json_extract(stock,'$.sakura')=7").get().n
  db.close()
  assert.equal(saved, count)
  durations.sort((a, b) => a - b)
  console.log(
    JSON.stringify({
      version: 'fmm-v3',
      count,
      inputs,
      elapsed: round(elapsed),
      frames,
      map: field ? 'meadow' : 'main',
      groups,
      neighbours: round(targets / count - 1),
      meanSnapshot: frames ? round(bytes / frames) : 0,
      effects,
      fireFrames,
      saved,
      p95ms: durations[Math.ceil(durations.length * 0.95) - 1],
      loopMbps,
      loginResources,
      game,
    })
  )
} finally {
  for (const c of clients) c.ws.terminate()
  if (service && service.exitCode === null) {
    const ended = once(service, 'exit')
    service.kill('SIGTERM')
    await ended
  }
  rmSync(tmp, { recursive: true, force: true })
}
