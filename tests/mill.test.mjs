import assert from 'node:assert/strict'
import test from 'node:test'
import { Build } from '../src/blocks.ts'
import { construct, connect } from '../src/world.ts'
import { bodyFor, preset } from '../src/avatar-models.ts'
import { ceiling, CollisionGrid, fitsHull, heightAt, onMap, stride, support } from '../src/rules.ts'
import { valleyName } from '../src/valley-plan.ts'
import { nearestAction } from '../src/core/seats.ts'
import { Rides, rideDocks, skiGates } from '../src/rides.ts'

const full = construct('hill').build
const b = new Build()
connect(b, 'hill', full)
const grid = new CollisionGrid()
const near = (x, z) => grid.near(b.blocks, x, z)
const tallest = bodyFor({ ...preset('lumi'), stature: 105, breadth: 108, head: 107, legs: 108 })
const top = 8.8

test('hill packing preserves the mill, telescope, race start and clear launch sites', () => {
  const lite = construct('hill', true).build
  assert.deepEqual(full.blocks, lite.blocks)
  assert.deepEqual(full.actions, lite.actions)
  for (const [id, x, z] of [
    ['millBreeze', -64, -2],
    ['hillSky', -61, -19.6],
    ['hillSki', -73, 1],
  ]) {
    assert.equal(nearestAction(b.actions, { x, z, y: top }, 0, false)?.id, id)
    assert.ok(fitsHull(x, z, top, near(x, z), tallest))
    assert.ok(Math.abs(support(x, z, top, 0, near(x, z), 0.002, tallest.radius) - top) < 0.0001)
  }
  for (const [x, z] of [
    [-51, -12],
    [-51, 8],
    [-60, 14],
  ]) {
    const site = near(x, z)
    // Check the plinth and launcher, then clearance around and above them.
    const around = site.filter(
      (b) => !(Math.hypot(b.x - x, b.z - z) < 0.1 && (b.hi === 0.36 || (b.lo === 0.36 && b.hi === 1.66)))
    )
    assert.equal(site.length - around.length, 2)
    assert.ok(ceiling(x, z, 0, around, 0.74) > 4)
    assert.ok(fitsHull(x, z, 0, around, tallest))
  }
  assert.equal(valleyName(-61, top, -18), '月相天文台')
  assert.equal(valleyName(-72, top, -11), '云海栈桥')
  assert.equal(valleyName(-73, top, 1), '追风雪道')
})

test('each hill gate, both stair flights and both cloud bridges work in either direction', () => {
  function walk([x, y, z], [u, v, w]) {
    const p = { x, y, z }
    const n = Math.ceil(Math.hypot(u - x, w - z) / 0.04)
    for (let i = 0; i < n; i++) {
      const floor = stride(p, (u - x) / n, (w - z) / n, true, false, near(p.x, p.z), heightAt, false, tallest)
      assert.ok(Math.abs(floor - p.y) < 0.001)
    }
    assert.ok(Math.hypot(u - p.x, v - p.y, w - p.z) < 0.05, JSON.stringify([p, u, v, w]))
  }
  const both = (a, b) => {
    walk(a, b)
    walk(b, a)
  }
  for (const z of [-6.2, 1, 14]) both([-46, 0, z], [-48.2, 0, z])
  both([-48.7, 0, -6.2], [-61.26, 5.2, -6.2])
  both([-61.26, 5.2, -6.2], [-61.26, top, -14])
  for (const x of [-72, -64.62]) both([x, top, -14.12], [x, top, -7.46])
})

test('ski steering, scoring, time, bookends and body clearance across the switchbacks', () => {
  const r = new Rides()
  const { start, end } = rideDocks.hillSki
  assert.ok(r.start('hillSki'))
  assert.deepEqual(r.stop(), start)
  const s = r.ski
  const run = (dt, mode, forward, expected) => {
    assert.ok(r.start('hillSki'))
    assert.equal(s.score, 0)
    assert.equal(s.finished, false)
    for (let k = 0; k < Math.ceil(23 / dt); k++) {
      const sign = skiGates[s.attempted]?.side ?? 0
      const right = mode === 2 ? Math.max(-1, Math.min(1, (sign * 1.08 - s.lateral) * 3)) : mode
      const { x, y, z, done } = r.update(dt, { right, forward }, 0)
      assert.ok(onMap(x, z))
      assert.ok(fitsHull(x, z, y - 0.42, near(x, z), { height: 2.21, radius: tallest.radius }))
      if (done) break
    }
    assert.equal(s.finished, true)
    assert.equal(s.attempted, 7)
    assert.equal(s.score, expected)
    assert.equal(s.signals.filter((x) => x === 1).length, expected)
    assert.deepEqual(r.stop(), end)
  }
  for (const d of [-1, 1]) run(1 / 60, d, 0, 3)
  run(1 / 60, 0, 0, 1)
  run(1 / 60, 2, 0, 7)
  const first = s.fastest
  run(1 / 30, 2, 1, 7)
  assert.ok(s.fastest < first)
  const fastest = s.fastest
  run(0.23, 0, -1, 1)
  assert.equal(s.fastest, fastest)
  assert.equal(s.best, 7)
  assert.ok(fitsHull(end.x, end.z, end.y, near(end.x, end.z), tallest))
})
