import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Cooldown } from '../src/cooldown.ts'
import { isFirework } from '../../src/core/events.ts'
import { boxes } from '../../src/core/items.ts'
import { hangable } from '../../src/core/hanging.ts'

test('every firework kind, sparkler pickup and mounted ignition share the same limiter', () => {
  for (const item of boxes)
    assert.equal(
      isFirework(item === 'sparkler' ? { type: 'use', item } : { type: 'launch', flight: { item } }),
      true,
      item
    )
  for (const item of hangable) assert.equal(isFirework({ type: 'tend', item }), true)
  assert.ok(isFirework({ type: 'interact', target: 'sparks' }))
  assert.ok(!isFirework({ type: 'launch', flight: { item: 'snowball' } }))
  assert.ok(!isFirework({ type: 'use', item: 'lantern' }))
  assert.ok(!isFirework({ type: 'gesture', kind: 'wave' }))
})

test('an in-flight request holds the slot, only a successful ack consumes 2000ms', () => {
  const slot = new Cooldown(9000)
  assert.equal(slot.begin(8999), false)
  assert.equal(slot.begin(9000), true)
  assert.equal(slot.begin(12345), false)
  slot.finish()
  assert.equal(slot.begin(12346), true)
  slot.finish(12400)
  assert.equal(slot.begin(14399), false)
  assert.equal(slot.begin(14400), true)
})
