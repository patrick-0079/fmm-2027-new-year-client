// Only runs inside the isolated loopback fixture in session.mjs.
import assert from 'node:assert/strict'
const send = (c, op, body = {}) => c.send({ type: 'property', cmd: { op, ...body } })
const get = (c, op, test = () => true) => c.wait((m) => m.type === 'property' && m.op === op && test(m))
const table = (c, test) => get(c, 'table', test)
const play = (c, test = () => true) => table(c, (m) => m.play && test(m))
const invite = (c, op, body = {}) => c.send({ type: 'roomInvite', cmd: { op, ...body } })
const leave = async (c, key) => {
  send(c, 'leave', { key })
  await c.wait((m) => m.type === 'zone' && m.fromProperty)
}
export async function propertyChecks({ login, connect }, password) {
  const clients = []
  try {
    for (let i = 1; i <= 6; i++) {
      const c = await connect(await login('snow_' + i, password))
      clients.push(c)
      assert.equal(c.welcome.property, true)
      c.pose({ x: i, y: 0, z: 4, grounded: true, crouching: false, yaw: 0 })
      invite(c, 'presence', { available: true })
    }
    const [a, b, c, d, e, f] = clients
    send(a, 'build', { rules: { seats: 7 } })
    await get(a, 'notice')
    send(a, 'build', {
      rules: {
        seats: 6,
        map: 'meadow',
        minutes: 15,
        cash: 5000,
        teams: true,
        cards: 'party',
        inflation: 'fast',
      },
    })
    const r = await table(a)
    const { key, code } = r
    assert.equal(r.rules.fill, false)
    assert.equal(r.seats.length, 6)
    send(a, 'ready', { key, epoch: r.epoch, yes: true })
    await get(a, 'notice')
    invite(a, 'send', { game: 'property', key, to: b.welcome.id })
    const offer = await b.wait((m) => m.type === 'roomInvite' && m.op === 'offer')
    assert.equal(offer.code, code)
    invite(b, 'reply', { token: offer.token, yes: true })
    const seated = await table(b)
    assert.equal(seated.key, key)
    assert.equal(seated.seats[1].ready, false)
    send(c, 'join', { code })
    await table(c)
    send(d, 'join')
    await table(d)
    invite(b, 'send', { game: 'property', key, to: e.welcome.id })
    const other = await e.wait((m) => m.type === 'roomInvite' && m.op === 'offer')
    invite(e, 'reply', { token: other.token, yes: true })
    await table(e)
    send(f, 'join', { code })
    const full = await table(f)
    for (const player of clients) send(player, 'ready', { key, epoch: full.epoch, yes: true })
    const hands = await Promise.all(clients.map((q) => play(q)))
    const first = hands[0]
    for (const [i, h] of hands.entries()) {
      assert.equal(h.self, i)
      assert.equal(h.board.tiles.length, 56)
      assert.equal(h.board.map, 'meadow')
      assert.equal(h.play.hand.length, 3)
      assert.equal(h.play.players[i].team, i % 2)
      assert(h.play.players.every((p) => p.cash === 5000 && !('hand' in p)))
      assert(h.seats.every((s) => s.piece?.dress && s.piece.art.length === 5 && !s.bot))
      assert.deepEqual(h.play.players, first.play.players)
      assert.equal(h.play.choices.length > 0, i === first.play.turn)
      assert(!JSON.stringify(h).includes('snow_'))
    }
    console.log(
      'OK property: verified host settings, 6 authenticated seats, two inviters, random and code, unanimous ready, clothes, private hands'
    )
    const me = first.play.turn,
      rival = (me + 1) % 6
    const act = { key, hand: first.number, step: first.play.step, choice: 0 }
    send(clients[rival], 'act', act)
    await get(clients[rival], 'notice')
    send(clients[me], 'act', { ...act, choice: 9999 })
    await get(clients[me], 'notice')
    send(clients[me], 'act', act)
    send(clients[me], 'act', act)
    const movement = await Promise.all(clients.map((q) => play(q, (h) => h.play.motion.seq === 1)))
    await get(clients[me], 'notice')
    for (const h of movement) {
      assert.deepEqual(h.play.motion, movement[0].play.motion)
      assert.equal(h.play.motion.dice.length, 1)
      assert.equal(h.board, undefined)
    }
    // Reconnect the first seat whenever it isn't the thrower. Keep testing
    // the subsequent build on seat zero, including its replacement socket.
    const id = me === 0 ? 2 : 0,
      token = clients[id].token
    await clients[id].close()
    await play(clients[me], (h) => h.seats[id].away)
    clients[id] = await connect(token)
    assert.equal(clients[id].welcome.inProperty, true)
    const rejoined = await play(clients[id])
    assert.equal(rejoined.self, id)
    assert.deepEqual(rejoined.board, first.board)
    assert.deepEqual(rejoined.play.hand, hands[id].play.hand)
    assert(!rejoined.seats[id].away)
    await leave(clients[me], key)
    await play(clients[id], (h) => h.seats[me].away && h.seats[me].bot)
    send(clients[me], 'join', { code })
    await get(clients[me], 'notice')
    console.log(
      'OK property: invalid target, out-of-turn and duplicate rolls rejected, path identical, reconnect and permanent substitute'
    )
    for (const [i, q] of clients.entries()) if (i !== me) await leave(q, key)
    const host = clients[0]
    assert.equal(host.ws.readyState, 1)
    send(host, 'build', { rules: { seats: 4, map: 'ice', fill: true, cards: 'off', minutes: 0 } })
    const alone = await table(host, (h) => h.key !== key)
    send(host, 'ready', { key: alone.key, epoch: alone.epoch, yes: true })
    const g = await play(host, (h) => h.key === alone.key)
    assert.equal(g.board.tiles.length, 44)
    assert.equal(g.seats.filter((s) => s.bot).length, 3)
    assert.equal(g.play.end, null)
    assert.deepEqual(g.play.hand, [])
    send(host, 'options', { key: g.key, hand: g.number, rent: false, guard: false, auto: true })
    await play(
      host,
      (h) => h.key === g.key && h.play.players[0].auto && !h.play.autoRent && !h.play.autoGuard
    )
    await play(host, (h) => h.key === g.key && h.play.motion.seq > 0)
    await leave(host, g.key)
    console.log('OK property: 1+3 local seats, infinite clock, items off, bot decisions and preferences')
  } finally {
    await Promise.allSettled(clients.map((c) => c.close()))
  }
}
