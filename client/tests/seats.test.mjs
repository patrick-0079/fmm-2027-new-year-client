import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { Seats, groups } from '../src/seats.ts'
import { fixture, identity, joinGame, connect, next } from '../../server/tests/fixture.mjs'

const group = (id) => groups.find((g) => g.anchor.id === id)
const bed = group('bed')
const origin = { x: bed.anchor.x + 0.83, y: bed.anchor.y - 0.889, z: bed.anchor.z }
const intent = (value, order) => ({ value, order, ...origin })

test('all furniture follows actual cushion centres and local rotation', () => {
  assert.equal(groups.length, 29)
  assert.equal(bed.slots.length, 3)
  assert.equal(group('benchSofa').slots.length, 3)
  assert.equal(group('benchDesk').slots.length, 1)
  assert.equal(groups.filter((g) => g.anchor.id.startsWith('seat')).length, 10)
  let count = 0
  for (const { slots, anchor } of groups) {
    count += slots.length
    if (/^seat|^benchTea/.test(anchor.id)) assert.equal(slots.length, 1)
    if (/^bench(?!Desk|Tea|Sofa)/.test(anchor.id)) assert.equal(slots.length, 2)
    for (const [i, s] of slots.entries()) {
      const dx = s.x - anchor.x,
        dz = s.z - anchor.z
      assert.ok(Math.abs(dx * Math.sin(s.heading) + dz * Math.cos(s.heading)) < 1e-6)
      assert.equal(s.y, anchor.y)
      for (const q of slots.slice(0, i)) assert.ok(Math.hypot(s.x - q.x, s.z - q.z) >= 0.99)
    }
  }
  assert.equal(count, 43)
})

test('same slot race, nearest alternative, full bed, wrong floor, late join and release', () => {
  const a = new Seats(),
    b = new Seats()
  const choice = a.near(origin, Math.PI / 2)
  assert.equal(choice.slot.key, 'bed/1')
  const attempts = [
    { id: 2, presence: intent('bed/1', 1) },
    { id: 1, presence: intent('bed/1', 2) },
    { id: 3, presence: intent('bed/2', 3) },
    { id: 4, presence: { ...intent('bed/0', 4), y: 1.12 } },
    { id: 5, presence: intent('bed/9', 5) },
  ]
  for (const p of attempts) a.update(p.id, p.presence)
  b.reset([...attempts].reverse())
  for (const seats of [a, b]) {
    assert.equal(seats.get(1), undefined)
    assert.equal(seats.get(2).key, 'bed/1')
    assert.equal(seats.get(4), undefined)
    assert.equal(seats.get(5), undefined)
    const next = seats.choose('bed/1', origin)
    assert.equal(next.slot.key, 'bed/0')
    seats.update(1, intent(next.slot.key, 6))
    const full = seats.near(origin, 0)
    assert.equal(full.used, 3)
    assert.equal(full.slot, undefined)
    seats.update(2, null)
    assert.equal(seats.near(origin, 0).slot.key, 'bed/1')
    assert.equal(seats.get(1).key, 'bed/0')
    assert.equal(seats.get(3).key, 'bed/2')
    assert.equal(seats.choose('bed/0', { ...origin, y: 1.12 }), undefined)
  }
})

test('socket relay orders intents, ignores injected senders and does not lock or save seats', async (t) => {
  const users = [identity(11), identity(12), identity(13)]
  const server = await fixture(users)
  t.after(() => server.close())
  const a = await joinGame(server.base, users[0]),
    b = await joinGame(server.base, users[1])
  const claims = []
  const received = next(b.ws, 'presence', (event) => claims.push(event) === 2)
  for (const p of [a, b]) {
    p.ws.send(JSON.stringify({ type: 'pose', ...origin, yaw: 0, crouching: false, grounded: true }))
    p.ws.send(JSON.stringify({ type: 'presence', value: 'bed/1', id: 999, order: 0 }))
  }
  await received
  assert.deepEqual(new Set(claims.map((c) => c.id)), new Set([a.welcome.id, b.welcome.id]))
  assert.ok(claims[0].presence.order < claims[1].presence.order)
  const late = await joinGame(server.base, users[2])
  const model = new Seats()
  model.reset(late.welcome.players)
  assert.equal(model.get(claims[0].id).key, 'bed/1')
  assert.equal(model.get(claims[1].id), undefined)
  const gone = next(late.ws, 'leave', (e) => e.id === a.welcome.id)
  const closed = once(a.ws, 'close')
  a.ws.terminate()
  await Promise.all([gone, closed])
  const again = await connect(server.base, a.token)
  assert.equal(again.welcome.players.find((p) => p.id === a.welcome.id).presence, null)
  const failure = next(b.ws, 'error')
  b.ws.send(JSON.stringify({ type: 'presence', value: { bad: true } }))
  assert.ok((await failure).error)
})
