// Runs only in session.mjs's isolated instance with authenticated test accounts.
import assert from 'node:assert/strict'
import { setTimeout as pause } from 'node:timers/promises'
import { identify, beats } from '../../client/src/doudizhu/rules.ts'

const send = (c, op, fields = {}) => c.send({ type: 'doudizhu', cmd: { op, ...fields } })
const ready = (c, yes = true) => send(c, 'ready', { key: c.t.key, epoch: c.t.epoch, yes })
const turn = (c, op, fields = {}) =>
  send(c, op, { key: c.t.key, hand: c.t.number, step: c.t.play.step, ...fields })
const wait = async (f, where) => {
  const end = Date.now() + 6500
  while (!f()) {
    if (Date.now() > end) throw Error('doudizhu timeout: ' + where)
    await pause(12)
  }
}
const occupied = (c) => c.t?.seats.filter(Boolean).length
const zero = [0, 0, 0]
function checkScores(players, points, report = null, reset = false) {
  for (const { t } of players) {
    assert.deepEqual(t.report, report)
    assert.equal(t.scoreReset ?? false, reset)
    assert.deepEqual(
      t.seats.map((s) => s?.points ?? null),
      points
    )
  }
}
async function leave(c) {
  const zone = c.wait((m) => m.type === 'zone' && m.fromDoudizhu)
  send(c, 'leave', { key: c.t.key })
  await zone
  c.t = null
}
async function join(others, c) {
  const { key, code, epoch } = others[0].t
  send(c, 'join', { code })
  await wait(
    () => c.t?.key === key && c.t.epoch !== epoch && others.every((p) => p.t.epoch === c.t.epoch),
    'roster change'
  )
  assert.equal(occupied(c), others.length + 1)
  assert(c.t.seats.every((s) => !s || !s.ready))
}
async function deal(players, number, points) {
  for (const p of players) ready(p)
  await wait(() => players.every((p) => p.t.number === number && p.t.play), 'deal ' + number)
  checkScores(players, points)
}
async function finish(players, opening) {
  const [observer] = players
  const number = observer.t.number
  for (let n = 0; n < 164 && !observer.t.report; n++) {
    await wait(() => players.every((p) => p.t.play?.step === observer.t.play?.step), 'synchronised turn')
    if (observer.t.report) break
    const g = observer.t.play
    const who = players.find((p) => p.t.self === g.turn)
    assert(g.recent.length <= 6)
    for (const p of players) {
      assert.equal(p.t.play.cards.length, g.counts[p.t.self])
      assert.deepEqual(p.t.play.recent, g.recent)
      if (p !== who) assert.deepEqual(p.t.play.tips, [])
    }
    if (!who) {
      assert.equal(observer.t.seats[g.turn].control, 'bot')
    } else if (g.landlord === null) {
      // A one-point base cannot cancel the first hand's three-point base,
      // even after doubling. Every returning seat has a score to reset.
      turn(who, 'bid', { value: g.base === 0 ? 1 : 0 })
    } else {
      const mine = who.t.play
      const target = g.lead === null ? null : g.moves[g.lead].shape
      for (const cards of mine.tips) {
        const shape = identify(cards)
        assert(shape && beats(shape, target))
        assert(cards.every((id) => mine.cards.includes(id)))
      }
      if (!mine.tips.length) assert(target)
      if (mine.tips.length) turn(who, 'play', { cards: mine.tips[0] })
      else turn(who, 'pass')
    }
    await wait(() => observer.t.play?.step !== g.step, 'advance')
    await pause(96)
  }
  await wait(() => players.every((p) => p.t.report), 'settlement')
  const r = observer.t.report
  assert.equal(r.number, number)
  assert.equal(
    r.delta.reduce((x, y) => x + y),
    0
  )
  assert.deepEqual(
    r.points,
    r.delta.map((d, i) => opening[i] + d)
  )
  assert.equal(Math.abs(r.delta[r.landlord]), 2 * r.base * r.multiple)
  assert.equal(r.left[r.winner].length, 0)
  for (const p of players) {
    assert.deepEqual(p.t.report, r)
    assert(p.t.seats.every((s) => !s || !s.ready))
  }
  return r
}
async function rejected(c, attempt) {
  const n = c.denied
  attempt()
  await wait(() => c.denied > n, 'reject invalid action')
}
export async function doudizhuChecks({ login, connect }, password) {
  const all = [],
    players = []
  async function open(token) {
    const c = { denied: 0 }
    Object.assign(
      c,
      await connect(token, (m) => {
        if (m.type !== 'doudizhu') return
        if (m.op === 'table') c.t = m
        if (m.op === 'notice') c.denied++
        if (m.op === 'lobby') c.lobby = m
      })
    )
    all.push(c)
    assert.equal(c.welcome.doudizhu, true)
    return c
  }
  try {
    for (let n = 1; n <= 5; n++) players.push(await open(await login('snow_' + n, password)))
    const [a, b, c, guest, tiles] = players
    players.length = 3
    tiles.send({ type: 'mahjong', cmd: { op: 'create' } })
    const mahjong = await tiles.wait((m) => m.type === 'mahjong' && m.op === 'table')
    await rejected(b, () => send(b, 'join', { code: mahjong.code }))
    await rejected(b, () => send(b, 'join'))
    send(a, 'create')
    await wait(() => occupied(a) === 1, 'create')
    const { code, key, epoch } = a.t
    assert.match(String(code), /^[1-9]\d{5}$/)
    assert.notEqual(mahjong.code, code)
    await rejected(a, () => ready(a))
    send(b, 'join')
    await wait(() => occupied(b) === 2, 'random join')
    send(c, 'join', { code })
    await wait(() => players.every((p) => occupied(p) === 3), 'numbered join')
    checkScores(players, zero)
    await rejected(guest, () => send(guest, 'join', { code }))
    await rejected(a, () => send(a, 'ready', { key, epoch, yes: true }))
    guest.send({ type: 'players' })
    const directory = await guest.wait((m) => m.type === 'players')
    assert.equal(directory.people.filter((s) => s[2] === '花火斗地主').length, 3)
    assert(!JSON.stringify(directory).includes(String(code)))
    ready(a)
    ready(b)
    await wait(() => a.t.seats.filter((s) => s.ready).length === 2, 'two ready')
    assert(!a.t.play)
    ready(b, false)
    ready(c)
    await wait(() => !a.t.seats[1].ready && a.t.seats[2].ready, 'cancel confirmation')
    assert(!a.t.play)
    await pause(1050)
    ready(b)
    await wait(() => players.every((p) => p.t.play), 'deal')
    checkScores(players, zero)
    const bidder = a.t.play.turn
    const hidden = players.flatMap((p) => p.t.play.cards)
    assert.equal(new Set(hidden).size, 51)
    for (const [i, p] of players.entries()) {
      const h = p.t.play
      assert.equal(p.t.self, i)
      assert.equal(h.cards.length, 17)
      assert.equal(h.bottom, null)
      assert.equal(h.landlord, null)
      assert.deepEqual(h.tips, [])
      assert.deepEqual(h.counts, [17, 17, 17])
      assert.equal(h.hands, undefined)
      assert.equal(h.deck, undefined)
    }
    const other = players[(bidder + 1) % 3]
    await rejected(other, () => turn(other, 'bid', { value: 3 }))
    turn(players[bidder], 'bid', { value: 1 })
    await wait(() => other.t.play.base === 1, 'opening bid')
    await rejected(other, () => turn(other, 'bid', { value: 1 }))
    turn(other, 'bid', { value: 3 })
    const boss = (bidder + 1) % 3
    await wait(() => players.every((p) => p.t.play.landlord === boss), 'winning bid')
    const bottom = other.t.play.bottom
    assert.deepEqual(
      [...hidden, ...bottom].sort((x, y) => x - y),
      Array.from({ length: 54 }, (_, i) => i)
    )
    assert.equal(other.t.play.cards.length, 20)
    assert(bottom.every((id) => other.t.play.cards.includes(id)))
    const hand = other.t.play.cards
    await other.close()
    const friend = players[bidder]
    await wait(() => friend.t.seats[boss].away, 'disconnect')
    const owner = (players[boss] = await open(other.token))
    assert.equal(owner.welcome.inDoudizhu, true)
    assert.deepEqual(owner.welcome.peers, [])
    await wait(() => owner.t?.play, 'restore')
    assert.deepEqual(owner.t.play.cards, hand)
    send(friend, 'leave', { key })
    await friend.wait((m) => m.type === 'zone' && m.fromDoudizhu)
    send(friend, 'lobby')
    await wait(() => friend.lobby?.back === code, 'reserved')
    friend.send({ type: 'mahjong', cmd: { op: 'create' } })
    const blocked = await friend.wait((m) => m.type === 'mahjong' && m.op === 'notice')
    assert.match(blocked.message, /托管/)
    send(friend, 'return')
    await wait(() => players.every((p) => p.t.seats.every((s) => !s.away)), 'return')
    await rejected(owner, () => turn(owner, 'pass'))
    await rejected(owner, () => turn(owner, 'play', { cards: [hand[0], hand[0]] }))
    await rejected(owner, () => turn(owner, 'play', { cards: [friend.t.play.cards[0]] }))
    await rejected(owner, () => turn(owner, 'play', { step: owner.t.play.step - 1, cards: [hand[0]] }))
    assert.deepEqual(owner.t.play.cards, hand)
    await pause(1050)
    const step = owner.t.play.step
    turn(owner, 'play', { cards: [hand.at(-1)] })
    await wait(() => players.every((p) => p.t.play.step > step), 'opening card')
    assert.equal(owner.t.play.cards.length, 19)
    const away = (boss + 1) % 3
    const disconnected = players[away]
    await disconnected.close()
    await wait(() => owner.t.play.step >= step + 2 && owner.t.seats[away].away, 'server auto-play')
    const back = (players[away] = await open(disconnected.token))
    assert(back.welcome.inDoudizhu)
    await wait(() => back.t?.play && players.every((p) => !p.t.seats[away].away), 'return after auto-play')
    const r = await finish(players, zero)
    assert.equal(r.landlord, boss)
    assert(r.points.some((n) => n < 0))
    checkScores(players, r.points, r)
    assert(!guest.t && !tiles.t)
    const staying = [owner, back]
    ready(owner)
    await leave(friend)
    await wait(() => staying.every((p) => occupied(p) === 2), 'leave when idle')
    checkScores(staying, r.points.with(bidder, null), r)
    const replaced = [...staying, guest]
    await join(staying, guest)
    assert.equal(guest.t.self, bidder)
    checkScores(replaced, r.points.with(bidder, 0), r, true)
    await leave(guest)
    await join(staying, friend)
    checkScores(players, r.points, r)
    ready(owner)
    ready(friend)
    await wait(() => back.t.seats.filter((s) => s.ready).length === 2, 'fresh consent')
    assert.equal(back.t.play, null)
    ready(back)
    await wait(() => players.every((p) => p.t.number === 2 && p.t.play), 'second hand')
    checkScores(players, r.points)
    // Exercise temporary control with a nonzero balance. Keep the bidder
    // present so a bot cannot change the agreed base during the round trip.
    const held = (owner.t.play.turn + 1) % 3
    const active = players.filter((_, i) => i !== held)
    await leave(players[held])
    await wait(() => active.every((p) => p.t.seats[held].away), 'temporary control')
    checkScores(active, r.points)
    send(players[held], 'return')
    await wait(() => players.every((p) => p.t?.play && !p.t.seats[held].away), 'reclaim points')
    checkScores(players, r.points)
    const second = await finish(players, r.points)
    assert(second.points.every((n) => n !== 0))
    checkScores(players, second.points, second)
    await leave(friend)
    await join(staying, guest)
    checkScores(replaced, second.points.with(bidder, 0), second, true)
    await deal(replaced, 3, zero)
    const third = await finish(replaced, zero)
    await leave(guest)
    await join(staying, friend)
    // The original player cannot reclaim a score from an older roster.
    checkScores(players, third.points.with(bidder, 0), third, true)
    await deal(players, 4, zero)

    await Promise.all(players.map(leave))
    await pause(1050)
    send(owner, 'create', { fill: true })
    await wait(() => occupied(owner) === 1, 'create with bot fill')
    await join([owner], back)
    await join(staying, friend)
    await deal(players, 1, zero)
    const full = await finish(players, zero)
    await leave(friend)
    await wait(() => staying.every((p) => occupied(p) === 2), 'bot substitution pending')
    checkScores(staying, full.points.with(2, null), full, true)
    await deal(staying, 2, zero)
    assert.equal(owner.t.seats[2].control, 'bot')
    const mixed = await finish(staying, zero)
    assert.equal(mixed.controls[2], 'bot')
    checkScores(staying, mixed.points.with(2, null), mixed)
    await deal(staying, 3, mixed.points)
    assert.equal(owner.t.seats[2].control, 'bot')
    assert.equal(owner.t.seats[2].name, mixed.names[2])
    console.log(
      'OK doudizhu: shared rooms, consent, hidden cards, bid, hints, rejection, takeover, reconnect, negative scores, roster and bot resets'
    )
  } finally {
    await Promise.all(all.map((c) => c.close().catch(() => {})))
  }
}
