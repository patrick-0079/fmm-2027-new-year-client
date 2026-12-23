// Runs against a private loopback room, with five freshly created test ids.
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
