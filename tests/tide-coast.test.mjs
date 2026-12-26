import { construct, connect } from '../src/world.ts'
import { Build } from '../src/blocks.ts'
import {
  CollisionGrid,
  stride,
  heightAt,
  onMap,
  ceiling,
  support,
  zoneAt,
  fitsHull,
  JUMP,
  GRAVITY,
} from '../src/rules.ts'
import { avatarModels } from '../src/avatar-models.ts'
import { tideMarks, tideActivities } from '../src/tide-plan.ts'
import { nearestAction } from '../src/core/seats.ts'
import assert from 'node:assert/strict'
const world = new Build(),
  grid = new CollisionGrid()
for (const zone of ['town', 'tide']) connect(world, zone, construct(zone, true).build)

import test from 'node:test'
import { Session } from '../src/core/session.ts'
import { actionScope } from '../src/core/scene-events.ts'
import { Motion } from '../src/district.ts'
import { tide } from '../src/tide.ts'
import * as T from 'three'

function walk(body, y, path, target = '') {
  const p = { x: path[0][0], y, z: path[0][1] }
  let found = false
  const a = world.actions.find((a) => a.id === target)
  for (let j = 1; j < path.length; j++) {
    const [x, z] = path[j],
      [b, d] = path[j - 1],
      n = Math.ceil(Math.hypot(x - b, z - d) / 0.054)
    for (let i = 1; i <= n; i++) {
      const u = b + ((x - b) * i) / n,
        v = d + ((z - d) * i) / n
      const near = grid.near(world.blocks, u, v)
      const floor = stride(p, u - p.x, v - p.z, true, false, near, heightAt, false, body)
      assert.ok(
        Math.hypot(p.x - u, p.z - v) < 0.001 && Math.abs(floor - p.y) < 0.001,
        [body.name, p.x, p.z, p.y, 'expected', u, v, floor, 'ceiling', ceiling(p.x, p.z, p.y, near)].join(
          ', '
        )
      )
      if (a && !found && Math.hypot(a.x - p.x, a.z - p.z) < a.range)
        found = nearestAction(world.actions, p, Math.atan2(p.x - a.x, p.z - a.z), false)?.id === target
    }
  }
  if (target) assert.ok(found, target + ' not reached')
  return p.y
}
const trips = [
  [
    0,
    0,
    '',
    [
      [-18, 112],
      [-18, 182.583],
      [-13, 182.583],
      [-13, 178.331],
      [-6, 180],
      [-2, 172],
      [23, 172],
      [23, 114],
    ],
  ],
  [
    0,
    12,
    'tideLens',
    [
      [-18, 115],
      [-18, 129],
      [-37.419, 129],
      [-37.419, 132.59],
      [-39.62, 132.59],
      [-39.62, 125.42],
      [-32.36, 125.42],
      [-32.36, 133.084],
      [-34.021, 133.084],
      [-34.021, 125],
      [-36.7, 125],
    ],
  ],
  [
    0,
    0,
    'tideLog',
    [
      [-18, 115],
      [-18, 129],
      [-36, 129],
      [-36, 130],
    ],
  ],
  [
    0,
    0,
    'tideBottle',
    [
      [23, 115],
      [23, 156],
      [34.3, 156],
      [34.3, 162.2],
    ],
  ],
  [
    0,
    4.2,
    'tideHelm',
    [
      [23, 115],
      [23, 156],
      [36.672, 156],
      [36.672, 149.89],
      [39.44, 149.89],
      [39.44, 162.512],
      [34.5, 162.512],
    ],
  ],
  [
    0,
    -12,
    'tideShoal',
    [
      [-18, 115],
      [-18, 184],
    ],
  ],
  [
    -12,
    -12,
    'tideCoral',
    [
      [-18, 184],
      [-25, 184],
      [-25, 173],
      [-30, 173],
      [-30, 174.68],
    ],
  ],
  [
    -12,
    -12,
    'tidePearl',
    [
      [0, 153],
      [0, 159],
    ],
  ],
  [
    -12,
    -12,
    'tideJelly',
    [
      [27, 172],
      [32.31, 172],
    ],
  ],
  [
    0,
    0,
    '',
    [
      [23, 115],
      [23, 141],
      [55, 141],
    ],
  ],
  [
    0,
    0,
    '',
    [
      [23, 115],
      [23, 180],
      [55, 180],
    ],
  ],
]

test('all three body sizes can walk the submerged loop, tower, ship and both sky connections in both directions', () => {
  for (const [start, land, id, path] of trips) {
    for (const body of Object.values(avatarModels)) {
      const y = walk(body, start, path, id)
      assert.ok(Math.abs(y - land) < 0.001, id + ' landing')
      assert.ok(Math.abs(walk(body, y, path.toReversed(), id) - start) < 0.001, id + ' return')
    }
  }
})

test('all tide markers are grounded and clear, with separate walkable levels above and below the pier', () => {
  for (const [name, x, z, , , y] of tideMarks) {
    assert.ok(onMap(x, z), name)
    assert.equal(zoneAt(x, z), 'tide', name)
    const geometry = grid.near(world.blocks, x, z)
    for (const hull of Object.values(avatarModels)) {
      assert.ok(fitsHull(x, z, y, geometry, hull), name)
      assert.ok(Math.abs(support(x, z, y, heightAt(x, z), geometry, 0.002, hull.radius) - y) < 0.001, name)
    }
  }
  for (const [x, z] of [
    [23, 141],
    [-18, 133],
    [38, 180],
  ]) {
    assert.equal(heightAt(x, z), -12)
    const geometry = grid.near(world.blocks, x, z)
    assert.equal(support(x, z, -12, -12, geometry), -12)
    assert.equal(support(x, z, 0, -12, geometry), 0)
  }
  assert.ok(!onMap(0, 120))
  assert.ok(!onMap(0, 201))
})

test('each marine control is registered once and animates for normal and reduced motion', () => {
  const session = new Session()
  const m = new Motion(new Build(), new T.Scene(), session.scenes.tide)
  tide(m)
  m.init({})
  const ids = Object.keys(tideActivities)
  const actions = m.b.actions.filter((a) => a.id.startsWith('tide'))
  assert.deepEqual(actions.map((a) => a.id).sort(), ids.toSorted())
  for (const count of [1, 2]) {
    for (const { id, title } of actions) {
      assert.equal(actionScope(id), 'scene')
      assert.equal(title, tideActivities[id][0])
      assert.ok(session.dispatch({ zone: 'tide', type: 'interact', target: id }))
      assert.equal(m.state.count(id), count)
    }
    for (const dt of [0.001, 0.83, 3.4, 11, 25]) {
      session.tick(session.time + Math.round(dt * 1000))
      for (const { x, z, id } of actions) {
        m.update(session.time / 1000, 0.016, x, z, 0, 0, count === 2)
        m.scene.updateMatrixWorld(true)
        m.scene.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite), id))
      }
    }
  }
})

test('the scalloped plinth keeps jumpers outside the moving pearl lid', () => {
  const apex = -12 + JUMP ** 2 / (2 * GRAVITY)
  for (const body of Object.values(avatarModels)) {
    for (const [x, z] of [
      [0, 159.86],
      [-2.6, 163.87],
      [2.6, 161.26],
    ]) {
      const near = grid.near(world.blocks, x, z)
      assert.ok(!fitsHull(x, z, apex, near, body))
    }
  }
})
