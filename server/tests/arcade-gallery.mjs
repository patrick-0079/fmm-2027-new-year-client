import assert from 'node:assert/strict'

// Shared assertions for both the integration test and the isolated load run.
// Player messages are private to that seat. The read-only gallery gets
// dealt cards, never control data, undealt cards or the next dice roll.
export function checkGallery(table) {
  const p = table.play
  if (!p) return
  if (table.type === 'property') {
    const buyer = !table.watch && p.phase === 'shop' && p.actor === table.self && !p.players[table.self].auto
    assert.equal('offers' in p, buyer, 'shop offers must go only to the active buyer')
    if (buyer) assert(Array.isArray(p.offers))
  }
  if (!table.watch) {
    assert(!('visibleHands' in p))
    return
  }
  assert.equal(table.self, null)
  for (const key of [
    'choices',
    'draw',
    'tiles',
    'furiten',
    'waitInfo',
    'waits',
    'tips',
    'cards',
    'autoRent',
    'autoGuard',
    'shieldFirst',
    'hand',
    'wall',
    'deck',
    'live',
    'nextRoll',
  ])
    assert(!(key in p), 'spectator saw ' + key)
  const counts =
    table.type === 'mahjong'
      ? p.hands.map((h) => h.count)
      : table.type === 'doudizhu'
        ? p.counts
        : p.players.map((player) => player.count)
  assert.equal(p.visibleHands.length, table.seats.length)
  const max = table.type === 'mahjong' ? 37 : table.type === 'doudizhu' ? 54 : 20
  for (const [i, hand] of p.visibleHands.entries()) {
    assert.equal(hand.length, counts[i])
    assert(hand.every((n) => Number.isInteger(n) && n >= 0 && n < max))
  }
  if (table.type === 'doudizhu') {
    const all = p.visibleHands.flat()
    assert.equal(new Set(all).size, all.length)
    if (p.landlord === null) {
      assert.equal(p.bottom, null)
      assert.equal(all.length, 51)
    }
  }
}
