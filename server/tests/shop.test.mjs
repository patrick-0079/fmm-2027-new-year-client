import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Ledger } from './perf/order.mjs'
import { checkGallery } from './arcade-gallery.mjs'

const frame = (self, offers = false) => ({
  type: 'property',
  op: 'table',
  key: 1,
  number: 1,
  broadcast: 2,
  at: 10,
  watch: false,
  self,
  play: {
    phase: 'shop',
    actor: 0,
    players: [{ auto: false }, { auto: false }],
    ...(offers ? { offers: [[2, 500]] } : {}),
  },
})

test('shop selection is private while all public outcomes must agree', () => {
  const ledger = new Ledger()
  const room = { game: 'property', seats: [{ index: 0 }, { index: 1 }], fans: [] }
  for (const user of room.seats) user.room = room
  ledger.begin([room])
  ledger.receive(room.seats[0], frame(0, true))
  ledger.receive(room.seats[1], frame(1))
  assert.equal(ledger.check().compared, 1)
  assert.throws(() => checkGallery(frame(0)), /offers/)
  assert.throws(() => checkGallery(frame(1, true)), /offers/)
  assert.throws(() => checkGallery({ ...frame(0, true), watch: true, self: null }), /offers/)
  const automated = frame(0, true)
  automated.play.players[0].auto = true
  assert.throws(() => checkGallery(automated), /offers/)
  const a = frame(0, true),
    b = frame(1)
  a.broadcast = b.broadcast = 3
  b.play.players[1].cash = 10
  ledger.receive(room.seats[0], a)
  assert.throws(() => ledger.receive(room.seats[1], b), /different public table outcome/)
})
