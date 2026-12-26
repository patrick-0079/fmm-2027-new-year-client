import assert from 'node:assert/strict'
import test from 'node:test'
import { Build } from '../src/blocks.ts'
import { construct, connect } from '../src/world.ts'
import { bodyFor, preset } from '../src/avatar-models.ts'
import { CollisionGrid, fitsHull, heightAt, onMap, stride, support } from '../src/rules.ts'
import { skyMarks, skyRescue, onSky, skyActivities } from '../src/sky-plan.ts'
import { nearestAction } from '../src/core/seats.ts'
import { Rides, rideDocks } from '../src/rides.ts'

const b = new Build()
const full = construct('tide').build
connect(b, 'tide', full)
connect(b, 'town', construct('town', true).build)
const grid = new CollisionGrid()
const near = (x, z) => grid.near(b.blocks, x, z)
const tallest = bodyFor({ ...preset('lumi'), stature: 105, breadth: 108, head: 107, legs: 108 })
function safe(x, y, z) {
  assert.ok(onSky(x, z) && onMap(x, z))
  assert.ok(fitsHull(x, z, y, near(x, z), tallest))
  assert.ok(Math.abs(support(x, z, y, heightAt(x, z), near(x, z), 0.002, tallest.radius) - y) < 0.001)
}

test('harbour geometry, marks, rescue landings, bells, kites and navigation light', () => {
  const lite = construct('tide', true).build
  assert.deepEqual(full.blocks, lite.blocks)
  assert.deepEqual(full.actions, lite.actions)
  for (const [, x, z, , , y] of skyMarks) safe(x, y, z)
  assert.ok(!onSky(76, 156))
  const checked = new Set()
  for (let u = 55; u <= 123; u += 0.5)
    for (let v = 119; v <= 199; v += 0.5) {
      if (!onSky(u, v)) continue
      const { x, y, z } = skyRescue(u, v)
      const key = [x, y, z].join(',')
      if (!checked.has(key)) {
        safe(x, y, z)
        checked.add(key)
      }
    }
  assert.ok(checked.size >= skyMarks.length)
  for (const [id, x, y, z] of [
    ['skyBell', 93, 19, 132.3],
    ['skyKite', 60.64, 0, 180],
    ['skyBeacon', 87.5, 19, 162],
  ]) {
    safe(x, y, z)
    assert.ok(skyActivities[id])
    assert.equal(nearestAction(b.actions, { x, y, z }, 0, false)?.id, id)
  }
})

test('walk between both sea piers, both stair flights and all three islands, then return on foot', () => {
  function walk([x, y, z], [u, v, w]) {
    const p = { x, y, z }
    const n = Math.ceil(Math.hypot(u - x, w - z) / 0.04)
    for (let i = 0; i < n; i++) {
      const floor = stride(p, (u - x) / n, (w - z) / n, true, false, near(p.x, p.z), heightAt, false, tallest)
      assert.ok(Math.abs(floor - p.y) < 0.001)
      assert.ok(onMap(p.x, p.z))
    }
    assert.ok(Math.hypot(u - p.x, v - p.y, w - p.z) < 0.05, JSON.stringify([p, u, v, w]))
  }
  for (const route of [
    [
      [53, 0, 141],
      [82.5, 11, 141],
      [82.5, 19, 121.5],
      [96, 19, 121.5],
    ],
    [
      [96, 19, 132.3],
      [93, 19, 132.3],
    ],
    [
      [96, 19, 132.3],
      [96, 19, 165],
      [66.6, 19, 165],
      [66.6, 19, 166],
    ],
    [
      [96, 19, 165],
      [108.9, 19, 165],
      [108.9, 19, 166],
    ],
    [
      [96, 19, 162],
      [87.5, 19, 162],
    ],
    [
      [53, 0, 180],
      [67.51, 0, 180],
    ],
    [
      [66, 0, 180],
      [66, 0, 178.3],
    ],
    [
      [56.5, 0, 141],
      [56.5, 0, 180],
    ],
  ])
    for (let i = 1; i < route.length; i++) {
      walk(route[i - 1], route[i])
      walk(route[i], route[i - 1])
    }
})

test('both cruises and the steerable glider clear the piers and the entire flight over town', () => {
  for (const id of ['skyShip', 'skyBoat', 'skyGlider']) {
    const { start, end, seconds } = rideDocks[id]
    assert.equal(nearestAction(b.actions, start, 0, false)?.id, id)
    for (const right of id === 'skyGlider' ? [-1, 0, 1] : [0]) {
      const r = new Rides()
      assert.ok(r.start(id))
      assert.deepEqual(r.stop(), start)
      assert.ok(r.start(id))
      let last = r.current
      let overTown = false
      for (let k = 1; k <= 3000; k++) {
        const { x, y, z, heading, bank } = r.update(seconds / 3000, { forward: 0, right }, 0)
        assert.ok(!(x >= 56 && z < 118) && x <= 123 && x >= -49 && z <= 199 && y < 38 && y > 0)
        assert.ok(Math.hypot(x - last.x, y - last.y, z - last.z) < 0.34)
        assert.ok(Number.isFinite(heading + bank))
        assert.ok(fitsHull(x, z, y - 0.42, near(x, z), { height: 2.21, radius: tallest.radius }))
        if (z < 116) overTown = true
        last = r.current
      }
      assert.equal(overTown, id === 'skyShip')
      assert.ok(r.update(0.001, { forward: 0, right: 0 }, 0).done)
      assert.deepEqual(r.stop(), end)
      safe(end.x, end.y, end.z)
    }
  }
})
