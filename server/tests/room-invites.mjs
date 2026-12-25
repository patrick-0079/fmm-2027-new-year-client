// Exercise the same authenticated WebSocket commands as the browser. Run
// against the temporary fixture from session.mjs, with all three games on.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
const pose = (x) => ({ x, y: 0, z: 10, yaw: 0, grounded: true, crouching: false })
const order = (c, type, op, body = {}) => c.send({ type, cmd: { op, ...body } })
const invite = (c, op, body = {}) => order(c, 'roomInvite', op, body)
const next = (c, type, op, test = () => true) => c.wait((m) => m.type === type && m.op === op && test(m))
const message = (c, op, test) => next(c, 'roomInvite', op, test)
const end = (c, q) => message(c, 'end', (m) => m.token === q.token)
const list = (c, r) => {
  invite(c, 'list', r)
  return message(c, 'list')
}
const who = (c) => c.welcome.id
const room = ({ type: game, key }) => ({ game, key })
const presence = (c, available) => invite(c, 'presence', { available })
const reply = (c, q, yes) => invite(c, 'reply', { token: q.token, yes })
const player = (result, c) => result.people.find((p) => p.id === who(c))
const sync = async (c) => {
  c.send({ type: 'ping', ts: 3 })
  await c.wait((m) => m.type === 'pong')
}
async function send(a, b, r) {
  invite(a, 'send', { ...r, to: who(b) })
  const sent = await message(a, 'list')
  assert(player(sent, b)?.token, 'the sender should see an outstanding invitation')
  const offer = await message(b, 'offer')
  assert.equal(offer.game, r.game)
  assert.equal(offer.key, r.key)
  assert.equal(offer.code, sent.code)
  assert.equal(offer.token, player(sent, b).token)
  assert.equal(offer.name, a.welcome.name)
  return offer
}
async function join(a, b, r) {
  const q = await send(a, b, r)
  reply(b, q, true)
  const joined = await next(b, r.game, r.game === 'snow' ? 'start' : 'table', (m) => m.key === r.key)
  assert.equal(joined.code, q.code)
  await Promise.all([end(a, q), end(b, q)])
  if (r.game !== 'snow') {
    assert.equal(joined.play, null)
    assert(!joined.seats.some((s) => s?.ready), 'acceptance never votes to start a hand')
  }
  return joined
}
async function leave(c, r) {
  order(c, r.game, r.game === 'snow' ? 'quit' : 'leave', { key: r.key })
  await c.wait((m) => m.type === 'zone' && (m.fromSnow || m.fromMahjong || m.fromDoudizhu))
}
export async function roomInviteChecks({ connect, login }, password) {
  const clients = []
  try {
    for (let i = 1; i <= 5; i++) {
      const c = await connect(await login('snow_' + i, password))
      clients.push(c)
      assert.equal(c.welcome.roomInvites, true)
      c.pose(pose([0, 12, 12.125, 2, 3][i - 1]))
      order(c, 'snow', 'options', { allow: true, busy: false })
      if (i !== 4) presence(c, true)
    }
    const [a, b, c, d, e] = clients
    for (const id of ['ribbon', 'silver', 'stone'])
      assert(!(await e.request({ type: 'find', category: 'pieces', id })).error)
    e.pose(pose(3), true)
    await e.wait((m) => m.type === 'zone' && m.meadow)
    await Promise.all(clients.map(sync))
    order(a, 'mahjong', 'create')
    const mj = room(await next(a, 'mahjong', 'table'))
    const initial = await list(a, mj)
    assert.equal(initial.free, 3)
    assert.deepEqual(
      initial.people.map((p) => p.id),
      [who(b)],
      '12m inclusive, same world, opted in'
    )
    assert.deepEqual(Object.keys(initial.people[0]).sort(), ['id', 'name', 'retry'])
    invite(d, 'list', mj)
    await message(d, 'closed')
    invite(a, 'list', { ...mj, game: 'doudizhu' })
    await message(a, 'closed')
    order(d, 'snow', 'invite', { player: who(b) })
    const duel = await next(b, 'snow', 'invite')
    assert(!player(await list(a, mj), b))
    order(b, 'snow', 'answer', { key: duel.key, yes: false })
    await next(d, 'snow', 'notice')
    presence(d, true)
    await sync(d)
    const q = await send(a, b, mj)
    // Neither a different connection nor the inviter may accept on b's behalf.
    invite(d, 'cancel', { token: q.token })
    reply(d, q, true)
    await end(d, q)
    reply(a, q, true)
    await end(a, q)
    order(c, 'snow', 'invite', { player: who(b) })
    await next(c, 'snow', 'notice')
    assert.equal(player(await list(a, mj), b).token, q.token)
    reply(b, q, true)
    const second = await next(b, 'mahjong', 'table')
    assert.equal(second.key, mj.key)
    assert.equal(second.seats.filter(Boolean).length, 2)
    assert(second.seats.every((s) => !s?.ready))
    await end(b, q)
    reply(b, q, true)
    assert.match((await end(b, q)).message, /失效/)
    await delay(1050)
    const declined = await send(b, d, mj)
    reply(d, declined, false)
    await end(b, declined)
    assert(player(await list(b, mj), d).retry > declined.until)
    invite(b, 'send', { ...mj, to: who(d) })
    assert.match((await message(b, 'notice')).message, /刚刚/)
    assert(!player(await message(b, 'list'), d).token)
    const far = await send(a, d, mj)
    d.pose(pose(13))
    await sync(d)
    reply(d, far, true)
    await end(a, far)
    assert.equal((await list(a, mj)).free, 2)
    c.pose(pose(3))
    await sync(c)
    const cancel = await send(a, c, mj)
    invite(a, 'cancel', { token: cancel.token })
    assert.match((await end(c, cancel)).message, /撤回/)
    reply(c, cancel, true)
    await end(c, cancel)
    await join(b, c, mj)
    await Promise.all([a, b, c].map((v) => leave(v, mj)))
    console.log(
      'OK room invites: proximity, game and identity checks, exclusive 1v1, same-table non-host, decline, cooldown, cancellation, movement and replay'
    )
    await delay(1050)
    e.pose(pose(3))
    await e.wait((m) => m.type === 'zone' && !m.meadow)
    d.pose(pose(4))
    await sync(d)
    order(a, 'doudizhu', 'create')
    const dd = room(await next(a, 'doudizhu', 'table'))
    await join(a, b, dd)
    const last = await send(b, e, dd)
    assert.equal((await list(a, dd)).remaining, 0)
    invite(a, 'send', { ...dd, to: who(e) })
    await message(a, 'notice')
    assert(!player(await message(a, 'list'), e))
    invite(b, 'send', { ...dd, to: who(c) })
    assert.match((await message(b, 'notice')).message, /足够/)
    await message(b, 'list')
    order(d, 'doudizhu', 'join', { code: last.code })
    const full = await next(d, 'doudizhu', 'table')
    assert.equal(full.seats.filter(Boolean).length, 3)
    reply(e, last, true)
    await end(e, last)
    invite(b, 'list', dd)
    await message(b, 'closed')
    assert(!full.seats.some((s) => s.ready))
    await Promise.all([a, b, d].map((v) => leave(v, dd)))
    console.log('OK room invites: shared pending budget, manual join takes the last seat, no auto-ready')
    await delay(1050)
    // Another lobby suppresses 1v1 duels. Explicit room consent is separate.
    order(b, 'snow', 'options', { allow: false, busy: true })
    await sync(b)
    for (const mode of ['team', 'duel', 'practice', 'free']) {
      order(a, 'snow', 'create', { mode, rounds: 1, map: 1, ...(mode === 'team' ? { teamSize: 2 } : {}) })
      const start = await next(a, 'snow', 'start')
      const r = room(start)
      order(a, 'snow', 'ready', { key: r.key })
      assert.equal((await list(a, r)).free, { team: 3, duel: 1, practice: 1, free: 7 }[mode])
      const joined = await join(a, b, r)
      assert.equal(joined.mode, mode)
      order(b, 'snow', 'ready', { key: r.key })
      if (mode === 'team') {
        const left = await send(b, c, r)
        await leave(b, r)
        await end(c, left)
        reply(c, left, true)
        await end(c, left)
        assert.equal((await list(a, r)).free, 3)
      } else await leave(b, r)
      await leave(a, r)
      await delay(1050)
    }
    console.log('OK room invites: snow team, duel, practice and free-for-all, inviter exit')
    order(e, 'mahjong', 'create')
    const final = room(await next(e, 'mahjong', 'table'))
    const expiring = await send(e, d, final)
    await delay(15350)
    assert.match((await end(e, expiring)).message, /过期/)
    reply(d, expiring, true)
    await end(d, expiring)
    await sync(d)
    assert.equal((await list(e, final)).free, 3)
    console.log('OK room invites: real 15s expiry and stale reply')
    const guests = [a, b, c]
    const offers = await Promise.all(guests.map((g) => send(e, g, final)))
    assert.equal(new Set(offers.map((q) => q.token)).size, 3)
    assert.equal((await list(e, final)).remaining, 0)
    const members = [e, ...guests]
    const filled = members.map((v) =>
      next(v, 'mahjong', 'table', (m) => m.key === final.key && m.seats.every(Boolean))
    )
    // All replies go out before awaiting any of their responses.
    guests.forEach((g, i) => reply(g, offers[i], true))
    const frames = await Promise.all(filled)
    assert.equal(new Set(frames.map((f) => f.self)).size, 4)
    for (const frame of frames) {
      assert.equal(frame.play, null)
      assert.equal(frame.code, offers[0].code)
      assert.deepEqual(frame.seats, frames[0].seats)
      assert(frame.seats.every((s) => !s.ready))
    }
    await Promise.all(members.map((v) => leave(v, final)))
    console.log(
      'OK room invites: three simultaneous replies, four distinct seats, same roster, no ready votes'
    )
  } finally {
    await Promise.all(clients.map((c) => c.close()))
  }
}
