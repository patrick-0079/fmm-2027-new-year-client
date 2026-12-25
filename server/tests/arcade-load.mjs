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
import { split, reference, startCage } from './perf/cage.mjs'
import { driver } from '../../client/tests/driver.mjs'
import { snowInput } from '../../client/src/wire.ts'
import { loginWave } from './perf/login-wave.mjs'
import { Bursts } from './perf/bursts.mjs'
import { Ledger } from './perf/order.mjs'
import { meter, round, dist, attach } from './perf/samples.mjs'
import { WorldLoad } from './perf/world.mjs'
import { reopen } from './perf/reopen.mjs'
import { spool } from './perf/samples.mjs'
const warm = Number(process.env.FMM_WARMUP ?? 0)
assert(Number.isInteger(warm) && warm >= 0 && warm < 90)

const bin = resolve(process.argv[2] || 'target/release/fmm-game')
const seconds = Number(process.argv[3] || 60)
assert(Number.isInteger(seconds) && seconds >= 10 && seconds <= 3700)
assert.deepEqual(readdirSync('/sys/class/net'), ['lo'])
assert(process.env.FMM_CERT && process.env.FMM_KEY && process.env.NODE_EXTRA_CA_CERTS)
const origin = 'https://localhost'
const { login, connect, call } = driver('https://127.0.0.1:18762', origin)
const password = randomBytes(20).toString('hex')
const folder = mkdtempSync(join(split ? '/shared' : tmpdir(), 'stars-'))
const env = {
  ...process.env,
  PORT: '18762',
  FMM_METRICS: 'seconds',
  FMM_BIND: '127.0.0.1',
  FMM_PROPERTY: '1',
  FMM_SNOW: '1',
  FMM_MAHJONG: '1',
  FMM_DOUDIZHU: '1',
  FMM_GAME_PAUSES: '[]',
  FMM_DB: join(folder, 'local.sqlite'),
  FMM_LOG_DIR: join(folder, 'logs'),
  FMM_BACKUPS: join(folder, 'bak'),
  FMM_CLIENT_ORIGINS: origin,
  FMM_CAPACITY: '80',
}
let server
async function until(fn, label) {
  const t = performance.now()
  while (!fn()) {
    if (performance.now() - t > 15000) throw Error('timeout waiting for ' + label)
    await wait(25)
  }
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

// Eighty real, authenticated binary clients. Only the vacant game seats
// are simulated on the server. In cage mode the generator has its own quota.
const max = { mahjong: 4, doudizhu: 3, property: 6, snow: 10 }
const names = Object.keys(max)
const createRooms = (game, n, human, capacity = human, viewers = 0) =>
  Array.from({ length: n }, () => ({ game, human, capacity, viewers }))
const plans = {
  saves: () => [],
  'saves-snow': () => createRooms('snow', 2, 10),
  wardrobe: () => [],
  ...Object.fromEntries(
    ['scatter', 'crowd', 'fire', 'rush'].flatMap((g) => [50, 80].map((n) => [g + n, () => []]))
  ),
  blend: () =>
    [
      ...createRooms('snow', 2, 10, 10, 1),
      ...createRooms('mahjong', 3, 4),
      ...createRooms('doudizhu', 4, 3),
      ...createRooms('property', 3, 4),
    ].map((r, i) => ({ ...r, viewers: [0, 2, 5, 9].includes(i) ? 1 : 0 })),
  blend50: () => [
    ...createRooms('snow', 1, 10, 10, 1),
    ...createRooms('mahjong', 2, 4, 4, 1),
    ...createRooms('doudizhu', 2, 3),
    ...createRooms('property', 2, 4, 4, 1),
  ],
  stable: () => plans.blend(),
  login: () => createRooms('snow', 4, 10),
  packed: () => createRooms('mahjong', 1, 4, 4, 76),
  'property-packed': () => createRooms('property', 1, 4, 4, 76),
  'snow-packed': () => createRooms('snow', 1, 4, 4, 76),
  mahjong: () => createRooms('mahjong', 20, 4),
  doudizhu: () => [...createRooms('doudizhu', 25, 3), ...createRooms('doudizhu', 1, 3, 3, 2)],
  snow: () => createRooms('snow', 8, 10),
  property: () => createRooms('property', 20, 4),
  mixed: () => [
    ...createRooms('mahjong', 4, 4, 4, 1),
    ...createRooms('doudizhu', 5, 3, 3, 1),
    ...createRooms('property', 4, 4, 6, 1),
    ...createRooms('snow', 2, 8, 10, 2),
  ],
  directory: () => createRooms('property', 40, 1, 6),
  'directory-live': () => createRooms('snow', 40, 1, 10),
  duel: () => createRooms('snow', 40, 2, 2),
  ...Object.fromEntries(
    names.flatMap((g) => [
      [g + '-bots', () => createRooms(g, 80, 1, max[g])],
      [g + '-watch', () => createRooms(g, 1, 1, max[g], 79)],
    ])
  ),
}
const selected = process.argv[4]?.split(',') ?? [
  'mahjong',
  'doudizhu',
  'property',
  'snow',
  'mixed',
  'directory',
  'duel',
]
assert(
  selected.every((v) => Object.hasOwn(plans, v)),
  'unknown load case'
)
function choose(t) {
  const { play: p, self, type } = t
  if (type === 'doudizhu') {
    if (p.turn !== self) return
    if (p.landlord === null) return { op: 'bid', value: 3 }
    if (p.tips.length) return { op: 'play', cards: p.tips[0] }
    return { op: 'pass' }
  }
  if (!p.choices?.length) return
  let choice
  if (type === 'mahjong') {
    for (const k of ['ron', 'tsumo', 'riichi', 'pon', 'chi', 'pass']) {
      choice = p.choices.findIndex((a) => a.kind === k)
      if (choice >= 0) break
    }
    if (choice < 0) choice = p.choices.findLastIndex((a) => a.kind === 'discard')
  } else {
    choice =
      ['buy', 'upgrade', 'guard', 'card', 'roll', 'road', 'wish', 'item', 'skip']
        .map((k) => p.choices.findIndex((a) => a.op === k))
        .find((i) => i >= 0) ?? 0
  }
  assert(choice >= 0)
  return { op: 'act', choice }
}
const command = (u, cmd) => u.send({ type: u.room.game, cmd })
const extra = (u, cmd) => u.send({ type: 'arcade', cmd })
const ready = (u, t) => command(u, { op: 'ready', key: t.key, epoch: t.epoch, yes: true })
async function scenario(name) {
  const users = [],
    rooms = plans[name]()
  const n = name.endsWith('50') ? 50 : 80
  const initial = name === 'login' ? 40 : n
  const hostTraffic = ['directory', 'directory-live'].includes(name)
  const nWorld = hostTraffic ? 0 : initial - rooms.reduce((a, b) => a + b.human + b.viewers, 0)
  const world = new WorldLoad(name, nWorld)
  const bursts = new Bursts(name, seconds)
  const ledger = new Ledger(),
    logins = [],
    jobs = []
  const idle = name === 'directory'
  const long = name === 'stable'
  const churn = { cycles: 0, reopened: 0, returned: 0, ejected: 0 }
  const rotations = []
  let harvest
  let running = false,
    measure = false
  const time = [],
    responses = [],
    intervals = [],
    visits = [],
    counters = {},
    issues = []
  const activeTicks = [],
    arrivals = [],
    breakTicks = [],
    longIntervals = {}
  let sentBytes = 0
  let frames = 0,
    actions = 0,
    hits = 0,
    received = 0,
    lost = 0,
    conflicts = 0,
    actuated = 0,
    rounds = 0,
    listings = 0
  function accepted(u, t) {
    const { key, number, play: p } = t
    if (!running || u.watch || u.room.rotating) return
    if (!p) {
      if (t.report && !t.seats[t.self]?.ready && u.next !== t.epoch) {
        u.next = t.epoch
        if (u.host && measure) rounds++
        clearTimeout(u.task)
        u.task = setTimeout(() => {
          if (running && u.table?.epoch === t.epoch && !u.table?.play) ready(u, t)
        }, 380)
      }
      return
    }
    const step = p.step
    const id = number + '/' + step
    if (u.pending === id || u.used === id) return
    const choice = choose(t)
    if (!choice) return
    u.pending = id
    clearTimeout(u.task)
    u.task = setTimeout(
      () => {
        u.pending = null
        if (!running || u.table?.play?.step !== step || u.table.number !== number) return
        if (measure) {
          actions++
          u.reply = {
            at: performance.now(),
            step,
            number,
            phase: p.phase,
            count: p.phase === 'meteor' ? p.players[t.self].count : null,
          }
        }
        u.used = id
        command(u, { key, hand: number, step, ...choice })
      },
      124 + ((t.self + u.index + step) % 5) * 29
    )
  }
  function receive(u, m, n, raw) {
    if (long && u.room?.rotating) {
      if (m.type === 'arcade' && m.op === 'left') {
        u.exited = true
      }
      if (m.type === 'zone') {
        assert(!u.released, 'duplicate exit')
        u.released = true
        u.table = u.frame = null
      }
    }
    if (m.op === 'frame' || m.op === 'table') ledger.receive(u, m, raw)
    world.receive(u, m, measure)
    bursts.receive(u, m)
    if (measure) {
      received += n
      if (m.type === 'pong' && m.ts === u.ping) time.push(performance.now() - u.stamp)
      if (m.type === 'arcade' && m.op === 'list') {
        listings++
        if (u.check && u.check.request === m.request) {
          assert(!m.rooms.some((r) => r.key === u.check.key), 'retired lobby row')
          u.check.ok = true
        } else if (m.rooms.length !== rooms.length) conflicts++
        if (u.query === m.request) visits.push(performance.now() - u.asked)
      }
    }
    if (m.op === 'notice' && !running) console.error('preparation', u.index, m.type, m.message)
    if (m.op === 'notice' && running) {
      if (issues.length < 2) console.error('unexpected notice', m.type, m.message)
      issues.push([u.index, m.type, m.message])
    }
    if (m.type === 'zone' && u.table && running) {
      lost++
      u.table = null
    }
    if (m.op === 'start') {
      u.table = m
      if (!u.watch) command(u, { op: 'ready', key: m.key })
    } else if (m.op === 'frame') {
      u.frame = m
      if (measure) {
        const arrival = performance.now()
        if (u.last) {
          const gap = m.at - u.last
          intervals.push(gap)
          if (u.lastPhase === 2 && m.phase === 2) {
            activeTicks.push(gap)
            arrivals.push(arrival - u.lastArrival)
          }
          if (u.lastPhase === 6 && m.phase === 6) breakTicks.push(gap)
          if (gap > 100) {
            const label = u.lastPhase + '->' + m.phase
            longIntervals[label] = (longIntervals[label] ?? 0) + 1
          }
        }
        u.last = m.at
        u.lastPhase = m.phase
        u.lastArrival = arrival
        hits += m.impacts.length
        frames++
        u.count++
      }
    } else if (m.op === 'table') {
      if (
        u.reply &&
        (m.personal ||
          !m.play ||
          u.reply.number !== m.number ||
          u.reply.step !== m.play.step ||
          (u.reply.phase === 'meteor' && !m.play.choices?.length))
      ) {
        responses.push(performance.now() - u.reply.at)
        actuated++
        u.reply = null
      }
      u.table = m
      if (m.play) {
        if (measure) {
          u.count++
          counters[m.type] = (counters[m.type] ?? 0) + 1
        }
      }
      accepted(u, m)
    }
  }
  const wave = name === 'login' ? loginWave() : undefined
  const joinOne = async (i, late = false) => {
    const start = performance.now()
    const u = { ping: 0, query: 0, index: i, count: 0 }
    const token = await (late ? wave.enter(i, password) : login('stars' + i, password))
    Object.assign(u, await connect(token, (m, n, b) => receive(u, m, n, b)))
    const send = u.ws.send.bind(u.ws)
    u.ws.send = (bytes, ...args) => {
      assert(typeof bytes !== 'string')
      if (measure) sentBytes += bytes.length
      return send(bytes, ...args)
    }
    u.send({ type: 'snow', cmd: { op: 'options', allow: true, busy: false } })
    users.push(u)
    if (late) logins.push(performance.now() - start)
  }
  let stopped = false
  async function finish() {
    measure = running = false
    for (const u of users) {
      clearTimeout(u.task)
      u.ws.terminate()
    }
    await wave?.close()
    if (server && server.exitCode === null) {
      const end = once(server, 'exit')
      server.kill('SIGTERM')
      const [status] = await end
      assert.equal(status, 0, 'server shutdown')
    }
    stopped = true
  }
  try {
    server = split
      ? await startCage(env.FMM_DB)
      : spawn(bin, ['serve'], { env, stdio: ['ignore', 'ignore', 'inherit'] })
    await untilAsync()
    for (let i = 0; i < initial; i++) await joinOne(i)
    let k = 0
    const combatants = [],
      readers = []
    for (const [index, r] of rooms.entries()) {
      const { game, human, capacity, viewers } = r
      assert(k + human + viewers <= 80)
      r.seats = users.slice(k, k + human)
      k += human
      r.fans = users.slice(k, k + viewers)
      k += viewers
      for (const u of r.seats) {
        u.room = r
        if (game === 'snow') combatants.push(u)
      }
      for (const u of r.fans) {
        u.room = r
        u.watch = true
      }
      const a = r.seats[0]
      a.host = true
      r.mode = capacity === 2 ? 'duel' : 'team'
      const fill = human === 1 && capacity > 1 && !idle
      if (game === 'snow')
        command(a, {
          op: 'create',
          mode: r.mode,
          teamSize: capacity > 2 ? capacity / 2 : undefined,
          map: index % 5,
          rounds: 0,
          ...(fill ? { fill } : {}),
        })
      else if (game === 'property')
        command(a, {
          op: 'build',
          rules: {
            seats: capacity,
            map: ['town', 'meadow', 'ice'][index % 3],
            fill,
            cards: fill ? 'party' : 'normal',
          },
        })
      else command(a, { op: 'create', fill })
      await until(() => a.table, 'serial creation')
    }
    if (hostTraffic) readers.push(...users.slice(k))
    else await world.setup(users.slice(k))
    await until(() => rooms.every((r) => r.seats[0].table), 'create ' + name)
    for (const r of rooms) {
      const t = r.seats[0].table
      for (const u of r.seats.slice(1)) {
        command(u, { op: 'join', code: t.code, ...(r.game === 'snow' ? { mode: r.mode } : {}) })
        await until(() => u.table, 'ordered seat')
      }
    }
    await until(
      () =>
        rooms.every((r) =>
          r.seats.every(
            (u) => u.table && (r.game === 'snow' || u.table.seats.filter(Boolean).length === r.human)
          )
        ),
      'enter'
    )
    for (const r of rooms) {
      if (!idle && r.capacity > r.human && r.human !== 1) {
        const t = r.seats[0].table
        extra(r.seats[0], {
          op: 'fill',
          game: r.game,
          enabled: true,
          key: t.key,
          epoch: r.game === 'snow' ? r.human : t.epoch,
        })
      }
    }
    await until(
      () =>
        rooms.every(
          (r) => idle || r.game === 'snow' || r.human === r.capacity || r.seats.every((u) => u.table.fill)
        ),
      'bot switch'
    )
    running = true
    if (!idle) for (const r of rooms) if (r.game !== 'snow') for (const u of r.seats) ready(u, u.table)
    await until(
      () =>
        rooms.every(
          (r) =>
            idle ||
            r.seats.every((u) =>
              r.game === 'snow'
                ? u.frame?.phase === 2 && u.frame.players.length === r.capacity
                : u.table?.play
            )
        ),
      'start all ' + name
    )
    for (const r of rooms) {
      const { key, code } = r.seats[0].table
      for (const u of r.fans) extra(u, { op: 'enter', game: r.game, key, code, watch: true })
    }
    await until(
      () => rooms.every((r) => r.fans.every((u) => (r.game === 'snow' ? u.frame : u.table?.watch))),
      'watch'
    )
    await wait(1080)
    const open = readers.length > 0
    let late = 0,
      watch,
      start
    let clock = performance.now(),
      maxDriverLateness = 0,
      sequence = 0
    const commandRows = []
    for (let i = -warm * 20; i < seconds * 20; i++) {
      if (i === 0) {
        if (long) harvest = spool(env, server.pid)
        watch = meter(server.pid)
        ledger.begin(rooms)
        start = performance.now()
        clock = start
        measure = true
      }
      const now = performance.now()
      if (measure) {
        const drift = now - clock - i * 50
        if (drift > 50) late++
        maxDriverLateness = Math.max(maxDriverLateness, drift)
      }
      if (name === 'login' && i === 40) {
        const start = performance.now()
        jobs.push(
          Promise.all(Array.from({ length: 40 }, (_, idx) => joinOne(40 + idx, true))).then(() =>
            commandRows.push(round(performance.now() - start))
          )
        )
      }
      if (long && i >= 0) {
        const period = seconds >= 600 ? 180 : 20
        if (i % (period * 20) === Math.floor(period / 2) * 20 && i < (seconds - 8) * 20) {
          const n = churn.cycles++
          for (const g of names) {
            const options = rooms.filter((r) => r.game === g)
            const r = options[n % options.length]
            const run = reopen(r, n, ledger, { until, command, extra, ready, accepted }).then((v) => {
              churn.reopened += v.rooms
              churn.returned += v.returned
              churn.ejected += v.ejected
            })
            rotations.push(run)
          }
        }
      }
      world.step(sequence, measure)
      bursts.step(world.players, i)
      if (i % 20 === 0)
        for (const u of users) {
          u.stamp = performance.now()
          u.send({ type: 'ping', ts: ++u.ping })
        }
      // Stagger directory polls over 1.8s, matching the browser.
      if (open)
        for (const u of readers)
          if ((i + u.index) % 36 === 0) {
            u.asked = performance.now()
            extra(u, { op: 'list', game: rooms[0].game, request: ++u.query })
          }
      for (const u of combatants) {
        if (u.room.rotating) continue
        const a = u.index * 0.53 + ((sequence * 0.102) % (2 * Math.PI))
        const flags = 1 | 16 | (sequence % 32 === 0 ? 64 : 0) | (sequence % 13 === 1 ? 128 : 0)
        u.ws.send(
          snowInput(u.table.key, (sequence % 65535) + 1, flags, a, 0.41 + 0.37 * Math.cos(sequence + u.index))
        )
      }
      sequence++
      await wait(Math.max(0, clock + ((i < 0 ? warm * 20 : 0) + i + 1) * 50 - performance.now()))
    }
    if (long) {
      await Promise.all(rotations)
      assert.equal(churn.reopened, 4 * churn.cycles)
      assert(churn.reopened >= 4)
    }
    await bursts.done()
    const data = watch()
    measure = running = false
    ledger.close()
    const duration = data.report.seconds
    await Promise.all(jobs)
    for (const u of users) {
      clearTimeout(u.task)
    }
    await until(
      () => !ledger.tracked.size && world.delivered === world.expect && actions === actuated,
      'full fanout'
    )
    const stream = ledger.check()
    const garden = await world.finish()
    const dropped = users.filter((u) => u.ws.readyState !== 1).length
    if (dropped)
      console.error(
        'WS closure codes',
        users.filter((u) => u.ws.readyState !== 1).map((u) => u.ws._closeCode),
        'driver stall ms',
        maxDriverLateness
      )
    await finish()
    const internal = attach(data, name, env, server.pid, harvest?.())
    const report = {
      name,
      warm,
      ...bursts.check(world.players, env.FMM_DB),
      ...(long ? { churn } : {}),
      peers: users.length,
      world: nWorld,
      rooms: rooms.length,
      ...data.report,
      players: rooms.reduce((s, r) => s + r.human, 0),
      bots: idle ? 0 : rooms.reduce((s, r) => s + r.capacity - r.human, 0),
      viewers: rooms.reduce((s, r) => s + r.viewers, 0),
      browsing: readers.length,
      upPayloadMbps: round((8 * sentBytes) / duration / 1e6),
      downPayloadMbps: round((8 * received) / duration / 1e6),
      rttMs: dist(time),
      actionReplyMs: dist(responses),
      loginMs: dist(logins),
      loginWaveMs: commandRows[0],
      directoryMs: dist(visits),
      perPlayerFrames: combatants.length ? dist(combatants.map((u) => u.count / duration)) : null,
      updateIntervalMs: dist(intervals),
      activeUpdateMs: dist(activeTicks),
      activeArrivalMs: dist(arrivals),
      breakUpdateMs: dist(breakTicks),
      longIntervals,
      ...garden,
      states: counters,
      actions,
      actuated,
      rounds,
      frames,
      hits,
      listings,
      ...stream,
      conflicts,
      dropped,
      lost,
      late,
      maxDriverLateness: round(maxDriverLateness),
      rejected: issues.length,
      internal,
    }
    console.log(JSON.stringify(report))
    assert.equal(dropped + conflicts + lost + issues.length + internal.errors, 0, name + ' integrity')
    assert.equal(report.peers, n)
    if (wave) {
      assert.equal(logins.length, 40)
      assert(maxDriverLateness < 250, 'load generator stalled during the match')
    }
    assert.equal(actions, actuated, 'every action must be acknowledged')
    if (!reference) {
      assert.equal(internal.peaks.online, n)
      assert.equal(internal.peaks.viewers, report.viewers)
      assert.equal(internal.peaks.bots, report.bots)
      assert.equal(internal.totals.SendOverflow + internal.totals.SlowWrites, 0)
      for (const issue of [
        'DbErrors',
        'DbRejected',
        'AuthHold',
        'ArchiveFailure',
        'DirtyRejected',
        'UnexpectedClose',
        'RoomEviction',
        'RejectedAdmission',
      ]) {
        assert.equal(internal.totals[issue], 0, issue + ' during ' + name)
      }
    } else {
      assert.equal(internal.telemetry, 'external-only')
      assert.equal(report.bots + report.viewers, 0)
    }
    assert(time.length >= initial * (seconds - 1))
    if (open) assert(listings >= readers.length * Math.floor(seconds / 1.8))
    if (combatants.length) assert(combatants.every((u) => u.count > 0))
    if (!idle && rooms.some((r) => r.game !== 'snow')) assert(actions > 0)
    return report
  } finally {
    if (!stopped) await finish()
  }
}
try {
  const maxUsers = selected.every((n) => n.endsWith('50')) ? 50 : 80
  for (let i = 0; i < maxUsers; i++)
    execFileSync(bin, ['account', 'add', 'stars' + i, '星愿' + i, '--password-stdin'], {
      env,
      input: password,
      timeout: 8000,
      stdio: ['pipe', 'ignore', 'inherit'],
    })
  for (const name of selected) {
    if (['saves', 'saves-snow', 'wardrobe'].includes(name)) {
      const db = env.FMM_DB
      env.FMM_DB = join(folder, name + '.sqlite')
      const { copyFileSync } = await import('node:fs')
      copyFileSync(db, env.FMM_DB)
      try {
        await scenario(name)
      } finally {
        env.FMM_DB = db
      }
    } else await scenario(name)
  }
} finally {
  rmSync(folder, { recursive: true, force: true })
}
