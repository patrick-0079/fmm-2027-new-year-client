// npm run load [-- seconds players] · Real loopback WebSockets. Only the child runs the game server.
import { strict as assert } from 'node:assert'
import { fork, execFileSync } from 'node:child_process'
import { createServer } from 'node:net'
import { dirname } from 'node:path'
import { setDefaultCACertificates } from 'node:tls'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir, cpus } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { joinGame, identity, origin, provision } from './fixture.mjs'

const secure = process.argv.includes('--tls')
const idle = process.argv.includes('--idle')
// Linux loopback counts both traffic directions once in TX. Includes TLS and
// TCP/IP headers, plus any unrelated local traffic during this short sample.
function loopback() {
  try {
    return Number(readFileSync('/sys/class/net/lo/statistics/tx_bytes', 'utf8').trim())
  } catch {
    return undefined
  }
}
const count = Number((process.argv[2] === '--server' ? process.argv[4] : process.argv[3]) ?? 50)
assert.ok(Number.isInteger(count) && count >= 1 && count <= 100, 'Use 1–100 clients')
const round = (n) => Math.round(n * 1000) / 1000
function summary(values) {
  assert.ok(values.length > 0, 'No samples')
  values.sort((a, b) => a - b)
  const percentile = (fraction) => round(values[Math.ceil(values.length * fraction) - 1])
  return { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99), max: percentile(1) }
}

async function serve(dbPath) {
  const { start } = await import('../src/index.mjs')
  let cpu, begin, previous, before, rss, peak
  const durations = [],
    intervals = []
  function onTick(ms) {
    if (!cpu) return
    const at = performance.now() - ms
    durations.push(ms)
    if (previous) intervals.push(at - previous)
    previous = at
    peak = Math.max(peak, process.memoryUsage.rss())
  }
  const config = { port: 0 }
  if (secure) {
    const probe = createServer().listen(0, '127.0.0.1')
    await once(probe, 'listening')
    config.port = probe.address().port
    await new Promise((done) => probe.close(done))
    config.bind = '127.0.0.1'
    config.publicOrigin = 'https://127.0.0.1:' + config.port
    config.clientOrigins = [config.publicOrigin]
    config.tls = { cert: join(dirname(dbPath), 'cert.pem'), key: join(dirname(dbPath), 'key.pem') }
  }
  const server = await start({ ...config, dbPath, capacity: count, onTick })
  process.once('disconnect', () => server.close())
  process.on('message', (command) => {
    if (command === 'begin') {
      before = server.stats()
      peak = rss = process.memoryUsage.rss()
      begin = performance.now()
      cpu = process.cpuUsage()
      process.send('ready')
    } else if (command === 'end') {
      const elapsed = performance.now() - begin
      const { user, system } = process.cpuUsage(cpu)
      cpu = null
      const after = server.stats()
      process.send({
        online: after.online,
        cpuPercentOfOneCore: round((user + system) / (elapsed * 10)),
        rssMiB: {
          start: round(rss / 2 ** 20),
          peak: round(peak / 2 ** 20),
          end: round(process.memoryUsage.rss() / 2 ** 20),
        },
        ticks: durations.length,
        tickHz: round((durations.length * 1000) / elapsed),
        tickWorkMs: summary(durations),
        tickIntervalMs: summary(intervals),
        snapshots: after.snapshots - before.snapshots,
        dropped: after.dropped - before.dropped,
        queuePeakBytes: after.peakQueue,
      })
    }
  })
  process.send(server.port)
}

// Measure rolling peaks at the receiving clients. A local scheduler can deliver two
// nearby snapshots inside one window. These are observed bursts, not link capacity.
function rollingPeak(width) {
  let events = [],
    sum = 0,
    peak = 0,
    first = 0
  return {
    add(at, bytes) {
      events.push({ at, bytes })
      sum += bytes
      while (events[first].at <= at - width) sum -= events[first++].bytes
      peak = Math.max(peak, sum)
      if (first >= 4096) {
        events = events.slice(first)
        first = 0
      }
    },
    mbps: () => round((peak * 8) / (width * 1000)),
  }
}

async function measure(players, seconds, child) {
  const burst = rollingPeak(100),
    second = rollingPeak(1000)
  let sent = 0,
    received = 0,
    frames = 0,
    inputs = 0,
    fired = 0,
    effects = 0
  let snapshotBytes = 0
  const payload = 8 + 10 * count
  const errors = [],
    acknowledgements = [],
    effectAges = []
  const socketBytes = (field) => players.reduce((sum, p) => sum + p.transport[field], 0)
  function send(ws, message) {
    const data = JSON.stringify(message)
    sent += Buffer.byteLength(data)
    ws.send(data)
  }
  child.send('begin')
  await once(child, 'message', { signal: AbortSignal.timeout(5000) })
  const incoming = socketBytes('bytesRead'),
    outgoing = socketBytes('bytesWritten')
  const lo = loopback()
  const start = performance.now()
  for (const p of players) {
    p.origin = p.welcome.players.find((me) => me.id === p.welcome.id)
    p.key = randomUUID()
    p.seen = new Set()
    p.frames = 0
    p.ws.on('message', (data, binary) => {
      const at = performance.now()
      burst.add(at, data.length)
      second.add(at, data.length)
      received += data.length
      if (binary) {
        if (data.length < 8 || data.length > payload || (data.length - 8) % 10)
          errors.push('bad snapshot size ' + data.length)
        snapshotBytes += data.length
        frames++
        p.frames++
      } else {
        const msg = JSON.parse(data)
        if (msg.type === 'effect' && msg.item === 'sakura') {
          effects++
          effectAges.push(Date.now() - msg.at)
          p.seen.add(msg.id)
        } else if (msg.type === 'result' && msg.key === p.key && msg.ok && msg.stock.sakura === 7) {
          fired++
          acknowledgements.push(at - p.launched)
        } else errors.push(msg.error ?? msg.type)
      }
    })
  }
  for (let step = 0; step < seconds * 20; step++) {
    // Follow an absolute schedule. Let everyone launch from an unobstructed spawn
    // before circling, so blocked fireworks don't artificially lower fan-out.
    const remaining = start + step * 50 - performance.now()
    if (remaining > 0) await sleep(remaining)
    const still = step < 20
    for (const [i, p] of players.entries()) {
      assert.equal(p.ws.readyState, p.ws.OPEN, 'Player disconnected')
      const yaw = still || idle ? 0 : ((i * 2.4 + step * 0.11) % (2 * Math.PI)) - Math.PI
      if (!idle || step % 40 === 0) {
        const radius = idle || still ? 0 : 0.65
        send(p.ws, {
          type: 'pose',
          x: round(p.origin.x + radius * Math.sin(yaw)),
          y: p.origin.y,
          z: round(p.origin.z + radius * Math.cos(yaw)),
          yaw: +yaw.toFixed(5),
          crouching: false,
          grounded: true,
        })
        inputs++
      }
      if (step === 5) {
        p.launched = performance.now()
        send(p.ws, {
          type: 'use',
          item: 'sakura',
          key: p.key,
          first: false,
          pitch: -0.106,
          flight: { pos: [p.origin.x, p.origin.y + 0.013, p.origin.z - 2.68], yaw: 0 },
        })
      }
    }
  }
  await sleep(Math.max(0, start + seconds * 1000 - performance.now()))
  const ms = performance.now() - start
  for (const p of players) p.ws.removeAllListeners('message')
  const loEnd = loopback()
  const wsDown = socketBytes('bytesRead') - incoming
  const wsUp = socketBytes('bytesWritten') - outgoing
  child.send('end')
  const [server] = await once(child, 'message', { signal: AbortSignal.timeout(5000) })
  const mbps = (bytes) => round((bytes * 8) / (ms * 1000))
  const counts = players.map((p) => p.frames)
  const report = {
    seconds: round(ms / 1000),
    idle,
    loopbackTotalMbps: lo != null && loEnd != null ? mbps(loEnd - lo) : undefined,
    clients: count,
    inputs,
    inputHzPerClient: round((inputs * 1000) / (ms * count)),
    frames,
    snapshotHzPerClient: round((frames * 1000) / (ms * count)),
    snapshotsPerClient: { min: Math.min(...counts), max: Math.max(...counts) },
    fullSnapshotBytes: payload,
    meanSnapshotBytes: round(snapshotBytes / frames),
    fired,
    effectDeliveries: effects,
    launchRoundTripMs: acknowledgements.length ? summary(acknowledgements) : null,
    effectAgeAtReceiptMs: effectAges.length ? summary(effectAges) : null,
    applicationMbps: {
      in: mbps(sent),
      out: mbps(received),
      snapshotsOut: mbps(snapshotBytes),
      peakOut100ms: burst.mbps(),
      peakOut1s: second.mbps(),
    },
    // Includes WebSocket framing/masks. No HTTP upgrade, TLS, IP or TCP headers.
    webSocketMbps: { in: mbps(wsUp), out: mbps(wsDown) },
    server,
  }
  console.log(JSON.stringify(report, null, 2))
  assert.deepEqual(errors.slice(0, 3), [])
  assert.equal(server.online, count)
  assert.equal(server.dropped, 0)
  assert.equal(fired, count)
  assert.equal(effects, count * count)
  assert.ok(players.every((p) => p.seen.size === count))
  assert.ok(
    counts.every((n) => n >= seconds * 9 && n <= seconds * 11),
    'Unexpected snapshot rate'
  )
}

async function load(seconds) {
  assert.ok(Number.isInteger(seconds) && seconds >= 3 && seconds <= 3600, 'Use 3–3600 whole seconds')
  const tmp = await mkdtempDisposable(join(tmpdir(), 'fmm-load-'))
  const dbPath = join(tmp.path, 'load.sqlite')
  const users = Array.from({ length: count + 1 }, (_, i) => identity(i))
  if (secure) {
    const tls = { cert: join(tmp.path, 'cert.pem'), key: join(tmp.path, 'key.pem') }
    const openssl =
      process.env.OPENSSL ||
      'openssl'

    execFileSync(
      openssl,
      [
        'req',
        '-new',
        '-newkey',
        'ec',
        '-pkeyopt',
        'ec_paramgen_curve:prime256v1',
        '-nodes',
        '-x509',
        '-days',
        '1',
        '-subj',
        '/CN=127.0.0.1',
        '-addext',
        'subjectAltName=IP:127.0.0.1',
        '-keyout',
        tls.key,
        '-out',
        tls.cert,
      ],
      { stdio: 'pipe' }
    )

    setDefaultCACertificates([readFileSync(tls.cert, 'utf8')])
  }
  await provision(dbPath, ...users)
  const child = fork(new URL(import.meta.url), [
    '--server',
    dbPath,
    String(count),
    ...(secure ? ['--tls'] : []),
  ])
  const players = []
  try {
    const [port] = await once(child, 'message', { signal: AbortSignal.timeout(15000) })
    const base = secure ? 'https://127.0.0.1:' + port : origin(port)
    const started = performance.now()
    // Authenticate against the server with the production login and rate limits.
    for (let i = 0; i < count; i += 4) {
      await Promise.all(
        Array.from({ length: Math.min(4, count - i) }, async (_, j) => {
          players.push(await joinGame(base, users[i + j]))
        })
      )
    }
    const looks = new Set(
      players.map(({ welcome }) => {
        assert.ok(welcome.first && welcome.stock.sakura === 8)
        return welcome.players.find((p) => p.id === welcome.id).look
      })
    )
    assert.equal(looks.size, count)
    const joinTime = round((performance.now() - started) / 1000)
    await assert.rejects(joinGame(base, users[count]), /4003/)
    console.log(
      JSON.stringify({
        transport: secure ? 'wss' : 'ws',
        node: process.version,
        cpu: cpus()[0].model,
        loginAndJoinSeconds: joinTime,
        distinctLooks: looks.size,
        fullRoomRefused: true,
      })
    )
    await measure(players, seconds, child)
  } finally {
    for (const p of players) p.ws.terminate()
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit')
      const kill = setTimeout(() => child.kill(), 5000)
      if (child.connected) child.disconnect()
      await exited
      clearTimeout(kill)
    }
    await tmp.remove()
  }
}

if (process.send && process.argv[2] === '--server') await serve(process.argv[3])
else await load(Number(process.argv[2] ?? 30))
