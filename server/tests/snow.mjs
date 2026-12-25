// Runs against a private loopback room with freshly created test accounts.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { snowInput } from '../../client/src/wire.ts'

const order = (c, op, body = {}) => c.send({ type: 'snow', cmd: { op, ...body } })
const pose = (x) => ({ x, y: 0, z: 10, yaw: 0, grounded: true, crouching: false })
const next = (c, op, ok = () => true) => c.wait((m) => m.type === 'snow' && m.op === op && ok(m))
async function until(predicate, title, ms = 6000) {
  const start = Date.now()
  while (!predicate()) {
    if (Date.now() - start > ms) throw Error('snowball timeout: ' + title)
    await delay(16)
  }
}
export async function snowChecks(
  { login, connect },
  password,
  names = ['snow_1', 'snow_2', 'snow_3', 'snow_4', 'snow_5']
) {
  const live = new Set()
  async function enter(token, x = 0) {
    const log = []
    const c = await connect(token, (m) => {
      log.push(m)
      if (log.length > 500) log.shift()
    })
    assert.equal(c.welcome.snow, true)
    c.log = log
    c.state = () => log.findLast((m) => m.op === 'frame')
    live.add(c)
    c.pose(pose(x))
    order(c, 'options', { allow: true, busy: false })
    return c
  }
  async function start(players, mode) {
    const rounds = await Promise.all(players.map((c) => next(c, 'start')))
    const key = rounds[0].key
    assert(rounds.every((r) => r.key === key && r.mode === mode))
    for (const c of players) order(c, 'ready', { key })
    await until(() => players.every((c) => c.state()?.key === key && c.state().phase === 1), 'ready ' + mode)
    return key
  }
  async function leave(players, key) {
    for (const c of players) order(c, 'quit', { key })
    return Promise.all(players.map((c) => c.wait((m) => m.type === 'zone' && m.fromSnow)))
  }
  try {
    const users = []
    for (const [i, u] of names.entries()) users.push(await enter(await login(u, password), i === 4 ? 18 : i))
    const [a, b, c, d, guest] = users
    order(a, 'lobby')
    const nearby = (await next(a, 'lobby')).nearby.map((p) => p.id)
    assert(nearby.includes(b.welcome.id))
    assert(!nearby.includes(guest.welcome.id))
    order(guest, 'invite', { player: a.welcome.id })
    assert.match((await next(guest, 'notice')).message, /12 米/)
    order(c, 'options', { allow: false, busy: false })
    order(c, 'lobby')
    await next(c, 'lobby')
    order(d, 'invite', { player: c.welcome.id })
    assert.match((await next(d, 'notice')).message, /暂时无法/)
    order(c, 'options', { allow: true, busy: false })
    order(c, 'lobby')
    await next(c, 'lobby')
    order(d, 'invite', { player: c.welcome.id })
    const decline = await next(c, 'invite')
    order(guest, 'answer', { key: decline.key, yes: true })
    assert.match((await next(guest, 'notice')).message, /失效/)
    order(c, 'answer', { key: decline.key, yes: false })
    assert.match((await next(d, 'notice')).message, /婉拒/)
    order(d, 'invite', { player: c.welcome.id })
    assert.match((await next(d, 'notice')).message, /刚刚/)
    order(a, 'invite', { player: b.welcome.id })
    const invite = await next(b, 'invite')
    order(b, 'answer', { key: invite.key, yes: true })
    const key = await start([a, b], 'duel')
    order(c, 'create', { mode: 'duel', map: 2, rounds: 3 })
    await until(() => c.log.some((m) => m.op === 'start'), 'create a second duel')
    order(d, 'join', { mode: 'duel' })
    const second = await start([c, d], 'duel')
    assert.notEqual(key, second)
    const other = c.log.findLast((m) => m.op === 'start')
    assert.equal(other.rounds, 3)
    assert.equal(other.map, 2)
    assert(other.code >= 100000 && other.code <= 999999)
    await delay(290)
    guest.send({ type: 'players' })
    const { people } = await guest.wait((m) => m.type === 'players')
    assert.equal(people.length, 5)
    assert(people.every((row) => row.length === 5 && row[4] > 0 && !JSON.stringify(row).includes('snow_')))
    assert.equal(people.find(([id]) => id === c.welcome.id)[2], '琉灯夜市')
    assert(!JSON.stringify(people).includes(String(other.code)))
    await guest.wait((m) => m.type === 'leave' && m.id === a.welcome.id)
    assert.equal(a.welcome.profile.stock, undefined)
    assert.match((await a.go({ type: 'use', item: 'sparkler' })).error, /雪场/)
    a.pose(pose(6))
    await until(() => a.state()?.phase === 2, 'countdown')
    guest.ws.send(snowInput(key, 1, 128, Math.PI / 2, 0.285))
    c.ws.send(snowInput(key, 1, 128, Math.PI / 2, 0.285))
    await delay(110)
    assert.equal(a.state().balls.length, 0)
    a.ws.send(snowInput(key, 1, 128, Math.PI / 2, 0.285))
    await until(() => b.state()?.players[1].hp === 4, 'first hit')
    assert.equal(a.state().players[0].hits, 1)
    assert.equal(c.state().players[0].hits, 0)
    assert(!guest.log.some((m) => m.op === 'frame' || m.op === 'start'))
    assert(!a.log.some((m) => m.op === 'frame' && m.key === second))
    await b.close()
    await until(() => a.state()?.phase === 3, 'pause')
    const returning = await enter(b.token)
    assert(returning.welcome.inSnow)
    assert.deepEqual(returning.welcome.peers, [])
    assert.equal((await next(returning, 'start')).key, key)
    order(returning, 'ready', { key })
    await until(() => returning.state()?.phase === 2, 'reconnect')
    assert.equal(returning.state().players[1].hp, 4)

    for (let seq = 2; seq <= 5; seq++) {
      await delay(1200)
      a.ws.send(snowInput(key, seq, 128, Math.PI / 2, 0.285))
    }
    const [ra, rb] = await Promise.all([next(a, 'result'), next(returning, 'result')])
    assert.deepEqual(ra, rb)
    assert.deepEqual(ra.winners, [a.welcome.id])
    assert.equal(ra.reason, 'score')
    assert.equal(returning.state().players[0].hits, 5)
    for (const x of [a, returning]) order(x, 'again', { key })
    const rematch = await start([a, returning], 'duel')
    assert.notEqual(rematch, key)
    assert.equal(returning.state().players[1].hp, 5)
    a.ws.send(snowInput(key, 10, 129, Math.PI / 2, 0))
    await delay(200)
    assert.equal(a.state().players[0].ack, 0)
    const [back] = await leave([a, returning], rematch)
    assert(!back.meadow && back.peers.some((q) => q.id === guest.welcome.id))
    assert(!back.peers.some((q) => q.id === d.welcome.id))
    assert(!c.log.some((m) => m.op === 'frame' && m.key !== second))
    await leave([c, d], second)
    const group = [a, returning, c, d]
    order(a, 'create', { mode: 'team', teamSize: 2, rounds: 5, map: 1 })
    const host = await next(a, 'start')
    const team = host.key
    order(a, 'ready', { key: team })
    await next(a, 'frame', (m) => m.key === team && m.phase === 5)
    order(guest, 'join', { mode: 'free', code: host.code })
    assert.match((await next(guest, 'notice')).message, /模式/)
    for (const x of group.slice(1)) {
      order(x, 'join', { mode: 'team', code: host.code })
      const start = await next(x, 'start')
      assert.equal(start.map, 1)
      assert.equal(start.rounds, 5)
      assert.equal(start.key, team)
      order(x, 'ready', { key: team })
    }
    await next(a, 'frame', (m) => m.key === team && m.phase === 1)
    assert.deepEqual(
      d.log.findLast((m) => m.op === 'start').players.map((p) => p.team),
      [1, 2, 1, 2]
    )
    await leave([c], team)
    const underdog = await next(a, 'frame', (m) => m.key === team && m.players[2].gone)
    assert.equal(underdog.players[0].hp, 6)
    assert.equal(underdog.players[0].maxHp, 6)
    assert.equal(underdog.players[1].maxHp, 5)
    await leave([a, returning, d], team)
    order(a, 'create', { mode: 'free', rounds: 0 })
    const free = (await next(a, 'start')).key
    order(a, 'ready', { key: free })
    await until(() => a.state()?.phase === 5, 'solo warmup')
    order(c, 'join', { mode: 'free' })
    assert.equal((await next(c, 'start')).key, free)
    order(c, 'ready', { key: free })
    await until(() => a.state().phase === 2, 'live free-for-all')
    const left = a.state().left
    order(d, 'join', { mode: 'free' })
    assert.equal((await next(d, 'start')).key, free)
    order(d, 'ready', { key: free })
    await until(() => a.state().players.length === 3 && a.state().players[2].shield > 0, 'midgame join')
    assert(a.state().left <= left)
    assert.equal(a.state().phase, 2)
    await leave([a, c, d], free)

    for (const id of ['ribbon', 'silver', 'stone']) {
      assert(!(await guest.request({ type: 'find', category: 'pieces', id })).error)
    }
    const field = { ...pose(1700000.125), z: -1500000.75 }
    guest.pose(field, true)
    await guest.wait((m) => m.type === 'zone' && m.meadow)
    order(guest, 'create', { mode: 'duel', rounds: 7 })
    const warm = (await next(guest, 'start')).key
    order(guest, 'ready', { key: warm })
    await until(() => guest.state()?.phase === 5, 'warmup from meadow')
    await guest.close()
    const meadow = await enter(guest.token)
    assert(meadow.welcome.returnTo.meadow)
    assert.equal(meadow.welcome.returnTo.pose.x, field.x)
    // The last human disconnected. Retain the return coordinate, never
    // an empty rink (or an all-bot simulation) after that point.
    assert.equal(meadow.welcome.inSnow, false)
    meadow.pose(field, true)
    const home=await meadow.wait((m)=>m.type==='zone')
    assert(home.meadow)
    order(a, 'create', { mode: 'practice', rounds: 1, map: 4 })
    const bot = await start([a], 'practice')
    assert.equal(a.state().players[1].id, 0)
    order(c, 'join', { mode: 'practice', code: a.log.findLast((m) => m.op === 'start').code })
    const coop = await next(c, 'start')
    assert.equal(coop.key, bot)
    assert.deepEqual(
      coop.players.map((p) => p.team),
      [1, 2, 1]
    )
    order(c, 'ready', { key: bot })
    await leave([a, c], bot)
    order(a, 'join', { mode: 'team' })
    assert.match((await next(a, 'notice')).message, /暂无/)
    await a.close()
    const backAgain = await enter(a.token)
    assert.equal(backAgain.welcome.profile.stock, undefined)
    assert(!backAgain.welcome.inSnow)
    console.log(
      'OK snow: invitations, privacy, live duel & rejoin, synchronized damage, replay, team, free-for-all, practice and inventory isolation'
    )
  } finally {
    await Promise.all([...live].map((c) => c.close().catch(() => {})))
  }
}

// Drive a real round through input packets only. No fake hits, clocks or test-only
// routes. Each observer parses its own WebSocket and retains the exact wire frames.
async function teamCombat(group, key, full) {
  const [a, b] = group
  const logs = group.map((c) => {
    const log = { frames: [], impacts: [] }
    c.observe((m, packet) => {
      if (m.key !== key || log.result) return
      if (m.op === 'result') log.result = m
      if (m.op !== 'frame' || (m.phase !== 2 && m.phase !== 4)) return
      log.frames.push(packet)
      log.latest = m
      if (m.impacts.length) log.impacts.push(m)
      const p = m.players[1]
      if (p.lost === 1 && p.hp === 5 && p.shield > 0) log.revived ??= m
    })
    return log
  })
  let seq = 0
  const heartbeat = setInterval(() => {
    for (const c of group) c.send({ type: 'ping', ts: ++seq })
  }, 2500)
  try {
    await until(() => logs.every((l) => l.latest?.phase === 2), 'team kickoff')
    // Send twice inside one second, but outside the throw cooldown. The second
    // ball must hit a shield. Only five of the six shots may damage the target.
    for (const [i, ms] of [0, 720, 1250, 1300, 1400, 1550].entries()) {
      if (ms) await delay(ms)
      a.ws.send(snowInput(key, i + 1, 128, Math.PI / 2, 0.285))
    }
    await until(() => logs.every((l) => l.impacts.length >= 6), 'all six collisions')
    for (const { impacts } of logs) {
      assert.deepEqual(
        impacts.map((m) => m.players[1].hp),
        [4, 4, 3, 2, 1, 0]
      )
      assert.deepEqual(
        impacts.map((m) => m.players[0].hits),
        [1, 1, 2, 3, 4, 5]
      )
      assert.deepEqual(
        impacts.map((m) => m.impacts[0].kind),
        [2, 1, 2, 2, 2, 3]
      )
      for (const [i, m] of impacts.entries()) {
        assert.equal(m.impacts.length, 1)
        assert.equal(m.impacts[0].owner, a.welcome.id)
        assert.equal(m.impacts[0].target, b.welcome.id)
        assert(m.players[1].shield > 0)
        assert(m.players.slice(2).every((p) => p.hp === 5))
        assert.deepEqual([m.red, m.blue], [Number(i === 5), 0])
      }
    }
    await until(() => logs.every((l) => l.revived), 'team respawn')
    for (const log of logs) assert.deepEqual(log.revived, logs[0].revived)
    if (full) {
      await until(() => logs.every((l) => l.result), 'full team result', 95000)
      const winners = group.filter((_, i) => i % 2 === 0).map((c) => c.welcome.id)
      for (const { result, latest } of logs) {
        assert.deepEqual(result, logs[0].result)
        assert.equal(result.reason, 'time')
        assert.equal(result.elapsed, 90000)
        assert.deepEqual(result.winners, winners)
        assert.deepEqual([latest.phase, latest.red, latest.blue], [4, 1, 0])
      }
    }
    const count = full ? logs[0].frames.length : Math.min(...logs.map((l) => l.frames.length))
    assert(count > (full ? 1600 : 150))
    for (const { frames } of logs.slice(1)) {
      if (full) assert.equal(frames.length, count)
      for (let i = 0; i < count; i++)
        assert(frames[i].equals(logs[0].frames[i]), 'mismatched team frame ' + i)
    }
    console.log(
      'OK 5v5: ' +
        count +
        ' byte-identical frames for all 10 players, 6 collisions, shield, 5 hits, KO, respawn' +
        (full ? ', final score and winners' : '')
    )
  } finally {
    clearInterval(heartbeat)
    for (const c of group) c.observe(undefined)
  }
}

export async function teamChecks({ login, connect }, password) {
  const clients = []
  const create = (c, teamSize) => order(c, 'create', { mode: 'team', teamSize, map: 0, rounds: 1 })
  const sizes = [2, 3, 4, 5]
  async function seat(token, x) {
    let observe
    const c = await connect(token, (m, _, packet) => observe?.(m, packet))
    c.observe = (listener) => {
      observe = listener
    }
    c.pose(pose(x))
    order(c, 'options', { allow: true, busy: false })
    return c
  }
  try {
    for (let i = 0; i < 10; i++) clients.push(await seat(await login('snow_' + (i + 1), password), i))
    const a = clients[0]
    for (const n of [0, 1, 6, 100]) {
      create(a, n)
      assert.match((await next(a, 'notice')).message, /2 到 5/)
    }
    order(a, 'create', { mode: 'free', rounds: 1, teamSize: 3 })
    assert.match((await next(a, 'notice')).message, /只有团战/)
    const separate = await Promise.all(
      sizes.map(async (n, i) => {
        create(clients[i], n)
        return next(clients[i], 'start')
      })
    )
    assert.equal(new Set(separate.map((r) => r.code)).size, 4)
    for (const [i, r] of separate.entries()) {
      assert.equal(r.teamSize, sizes[i])
      order(clients[i], 'quit', { key: r.key })
      await clients[i].wait((m) => m.type === 'zone' && m.fromSnow)
    }
    for (const n of sizes) {
      await delay(1050)
      const group = clients.slice(0, n * 2)
      create(a, n)
      const { key, code } = await next(a, 'start')
      for (const c of group.slice(1)) {
        order(c, 'join', { mode: 'team', code })
        const start = await next(c, 'start')
        assert.equal(start.key, key)
        assert.equal(start.players.length, group.indexOf(c) + 1)
        assert.deepEqual(
          start.players.map((p) => p.team),
          group.slice(0, start.players.length).map((_, i) => 1 + (i % 2))
        )
      }
      const last = group.at(-1)
      for (const u of group.slice(0, -1)) order(u, 'ready', { key })
      await next(
        a,
        'frame',
        (m) => m.key === key && m.phase === 0 && m.players.filter((p) => p.ready).length === 2 * n - 1
      )
      order(last, 'ready', { key })
      const ready = await Promise.all(
        group.map((c) => next(c, 'frame', (m) => m.key === key && m.phase === 1))
      )
      for (const f of ready) {
        assert.equal(f.players.length, n * 2)
        assert(
          f.players.every(
            (p, i) => p.ready && p.hp === 5 && p.ammo === 3 && (i % 2 === 0 ? p.x < 0 : p.x > 0)
          )
        )
      }
      if (n === 5) {
        await last.close()
        await next(a, 'frame', (m) => m.key === key && m.phase === 3)
        const returning = await seat(last.token, 9)
        group[9] = clients[9] = returning
        assert(returning.welcome.inSnow)
        const rejoin = await next(returning, 'start')
        assert.equal(rejoin.key, key)
        assert.equal(rejoin.players.length, 10)
        assert.equal(rejoin.players[9].team, 2)
        order(returning, 'ready', { key })
        await next(
          returning,
          'frame',
          (m) => m.key === key && [1, 2].includes(m.phase) && m.players.every((p) => p.ready)
        )
        await teamCombat(group, key, process.argv.includes('--full-match'))
      }
      for (const u of group) order(u, 'quit', { key })
      await Promise.all(group.map((c) => c.wait((m) => m.type === 'zone' && m.fromSnow)))
    }
    console.log(
      'OK 2v2 to 5v5: invalid sizes, isolated rooms, room codes, ready quorum, sides and 10-player reconnect'
    )
  } finally {
    await Promise.all(clients.map((c) => c.close().catch(() => {})))
  }
}
