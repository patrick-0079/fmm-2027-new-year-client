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
    for (const x of [c, d]) order(x, 'queue', { mode: 'duel' })
    const second = await start([c, d], 'duel')
    assert.notEqual(key, second)
    await guest.wait((m) => m.type === 'leave' && m.id === a.welcome.id)
    const inventory = a.welcome.profile.stock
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
    const prior = group.map((x) => x.log.filter((v) => v.op === 'start').length)
    for (const x of group.slice(0, 3)) {
      order(x, 'queue', { mode: 'team' })
      await next(x, 'lobby', (m) => m.queue === 'team')
    }
    order(d, 'lobby')
    assert.equal((await next(d, 'lobby')).counts.team, 3)
    assert.deepEqual(
      group.map((x) => x.log.filter((v) => v.op === 'start').length),
      prior
    )
    order(d, 'queue', { mode: 'team' })
    const team = await start(group, 'team')
    assert.deepEqual(
      c.log.findLast((m) => m.op === 'start').players.map((p) => p.team),
      [1, 2, 1, 2]
    )
    await leave(group, team)
    order(a, 'queue', { mode: 'free' })
    const free = (await next(a, 'start')).key
    order(a, 'ready', { key: free })
    await until(() => a.state()?.phase === 5, 'solo warmup')
    order(c, 'queue', { mode: 'free' })
    assert.equal((await next(c, 'start')).key, free)
    order(c, 'ready', { key: free })
    await until(() => a.state().phase === 2, 'live free-for-all')
    const left = a.state().left
    order(d, 'queue', { mode: 'free' })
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
    order(guest, 'queue', { mode: 'duel' })
    const warm = (await next(guest, 'start')).key
    order(guest, 'ready', { key: warm })
    await until(() => guest.state()?.phase === 5, 'warmup from meadow')
    await guest.close()
    const meadow = await enter(guest.token)
    assert(meadow.welcome.returnTo.meadow)
    assert.equal(meadow.welcome.returnTo.pose.x, field.x)
    assert.equal((await next(meadow, 'start')).key, warm)
    order(meadow, 'ready', { key: warm })
    await until(() => meadow.state()?.phase === 5, 'warmup after reconnect')
    const [home] = await leave([meadow], warm)
    assert(home.meadow)
    order(a, 'queue', { mode: 'practice' })
    const bot = await start([a], 'practice')
    assert.equal(a.state().players[1].id, 0)
    await leave([a], bot)
    order(a, 'queue', { mode: 'team' })
    await next(a, 'lobby', (m) => m.queue === 'team')
    order(a, 'cancel')
    await next(a, 'lobby', (m) => m.queue === null)
    await a.close()
    const backAgain = await enter(a.token)
    assert.deepEqual(backAgain.welcome.profile.stock, inventory)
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
  const join = (c, teamSize) => order(c, 'queue', { mode: 'team', teamSize })
  const cancel = async (c) => {
    order(c, 'cancel')
    await next(c, 'lobby', (m) => m.queue === null && m.teamSize === null)
  }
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
      join(a, n)
      assert.match((await next(a, 'notice')).message, /2 到 5/)
    }
    order(a, 'queue', { mode: 'free', teamSize: 3 })
    assert.match((await next(a, 'notice')).message, /只有红蓝团战/)
    // One person in each queue must never trigger a 2v2 or add an extra seat.
    for (const [i, n] of sizes.entries()) {
      join(clients[i], n)
      await next(clients[i], 'lobby', (m) => m.teamSize === n)
    }
    join(a, 5)
    const same = await next(a, 'lobby')
    assert.equal(same.teamSize, 2)
    assert.deepEqual(same.teamCounts, [1, 1, 1, 1])
    await clients[3].close()
    await delay(150)
    order(clients[1], 'lobby')
    assert.deepEqual((await next(clients[1], 'lobby')).teamCounts, [1, 1, 1, 0])
    clients[3] = await seat(clients[3].token, 3)
    await Promise.all(clients.slice(0, 3).map(cancel))
    for (const n of sizes) {
      await delay(1050)
      const group = clients.slice(0, n * 2)
      for (let i = 0; i < group.length - 1; i++) {
        join(group[i], n)
        const state = await next(group[i], 'lobby')
        assert.equal(state.queue, 'team')
        assert.equal(state.teamSize, n)
        assert.deepEqual(
          state.teamCounts,
          sizes.map((s) => (s === n ? i + 1 : 0))
        )
      }
      const last = group.at(-1)
      order(last, 'lobby')
      const almost = await next(last, 'lobby')
      assert.equal(almost.teamCounts[n - 2], 2 * n - 1)
      assert.equal(almost.queue, null)
      join(last, n)
      const starts = await Promise.all(group.map((c) => next(c, 'start')))
      const key = starts[0].key
      for (const start of starts) {
        assert.equal(start.key, key)
        assert.equal(start.mode, 'team')
        assert.deepEqual(
          start.players.map((p) => p.id),
          group.map((c) => c.welcome.id)
        )
        assert.deepEqual(
          start.players.map((p) => p.team),
          group.map((_, i) => (i % 2) + 1)
        )
      }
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
      'OK 2v2 to 5v5: invalid sizes, exclusive queues, disconnect and cancel, ready quorum, sides and 10-player reconnect'
    )
  } finally {
    await Promise.all(clients.map((c) => c.close().catch(() => {})))
  }
}
