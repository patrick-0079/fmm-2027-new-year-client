import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import benches from '../../protocol/fixtures/world/meadow-benches.json' with { type: 'json' }
import catalog from '../../protocol/catalog.json' with { type: 'json' }
import { nearestAction, slotsFor, withinReach } from '../../src/core/seats.ts'
import { lightUniforms } from '../../src/lighting.ts'
import { Meadow } from '../../src/meadow.ts'
import { construct } from '../../src/world.ts'

test('all meadow seats resolve before streaming and after moving the origin, with the same keys as the server', () => {
  const u = lightUniforms(
    { light: new Uint8Array(4), contact: new Uint8Array(1), occupancy: new Uint8Array(1) },
    'garden',
    true
  )
  const field = new Meadow(u, construct('meadow').build.bricks, 123456)
  const checkIndex = () => {
    for (const [key, { x, y, z, range }] of Object.entries(catalog.meadowSeats)) {
      const seat = field.seat(key)
      assert.ok(seat, key)
      assert.equal(seat.x, x - field.ox)
      assert.equal(seat.z, z - field.oz)
      assert.equal(seat.y, y)
      assert.equal(seat.range, range)
    }
  }
  checkIndex()
  assert.equal(benches.length, 6)
  for (const { key, x, y, z, yaw } of benches) {
    field.stream(new Vector3(512, 0, -1024), true)
    checkIndex()
    const point = new Vector3(x - field.ox, y, z - field.oz)
    field.stream(point, true)
    const a = nearestAction(field.build.actions, point, yaw, true)
    const distance = (p) => Math.hypot(point.x - p.x, point.z - p.z)
    const closest = slotsFor(a).sort((a, b) => distance(a) - distance(b))[0]
    assert.equal(closest.key, key)
    const seat = field.seat(key)
    assert.ok(withinReach(seat, point, true))
    assert.ok(Math.hypot(seat.x - closest.x, seat.y - closest.y, seat.z - closest.z) < 1e-8)
  }
  field.clear()
  checkIndex()
})
