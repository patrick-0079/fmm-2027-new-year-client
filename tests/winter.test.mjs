import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadWorld } from './routes.mjs'
import { emotes, progress } from '../src/core/emotes.ts'
import { readCommand } from '../src/core/events.ts'
import { slotsFor, resting } from '../src/core/seats.ts'
import { Build } from '../src/blocks.ts'
import { campFurniture } from '../src/camp.ts'
import { move, heightAt, RISER, CollisionGrid } from '../src/rules.ts'
const world = loadWorld()
test('the screen, hill, stone bridge and chime garden each keep a wide, continuous walking lane', () => {
  const roads = [
    [2, -8.4, 46.75, -8.4],
    [-35, 5, -2, 5],
    [46.75, 1, 62, 1],
    [58.11, -7, 58.11, 11],
    [-35, 6, -35, -7],
    [46.75, -8, 46.75, 7],
    [30.9, -8.4, 30.9, 12],
    [58, 5.463, 61.7, 5.463],
  ]
  const grid = new CollisionGrid()
  for (const [x, z, u, v] of roads) {
    const n = Math.ceil(Math.hypot(u - x, v - z) * 12)
    for (let i = 0; i <= n; i++) {
      const a = x + ((u - x) * i) / n,
        h = z + ((v - z) * i) / n
      const p = { x: a, z: h }
      move(p, 0, 0, heightAt(a, h), grid.near(world.blocks, a, h), 2.18, RISER, 0.81)
      assert.ok(Math.hypot(p.x - a, p.z - h) < 1e-5, 'obstruction at ' + [a, h])
    }
  }
})
test('ten bounded non-damaging clips share stable commands and return to idle', () => {
  assert.equal(Object.keys(emotes).length, 10)
  for (const [kind, [, duration]] of Object.entries(emotes)) {
    const command = { type: 'gesture', kind }
    assert.deepEqual(readCommand(command), command)
    const clip = { kind, at: 123 }
    assert.equal(progress(clip, 1), 0)
    assert.equal(progress(clip, 123 + duration * 500), 0.5)
    assert.equal(progress(clip, 123 + duration * 1000 + 1), 0)
  }
  for (const kind of ['toString', '__proto__', 'damage', 123, null]) {
    assert.equal(readCommand({ type: 'gesture', kind }), undefined)
  }
})
test('separate lying places on the cottage bed, sleeping bags and both loungers', () => {
  const camp = new Build()
  campFurniture(camp.root)
  const actions = [...world.actions, ...camp.actions]
  for (const [id, count] of Object.entries({
    bed: 2,
    benchTent: 3,
    benchLoungerMint: 1,
    benchLoungerPeach: 1,
  })) {
    const a = actions.find((a) => a.id === id)
    assert.ok(a, id)
    const slots = slotsFor(a)
    assert.ok(resting(id))
    assert.equal(new Set(slots.map((s) => s.key)).size, count)
    for (const seat of slots)
      for (const other of slots)
        if (seat !== other) assert.ok(Math.hypot(seat.x - other.x, seat.z - other.z) > 1.12)
  }
})
