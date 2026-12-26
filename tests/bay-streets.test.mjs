import assert from 'node:assert/strict'
import { Build } from '../src/blocks.ts'
import { construct, connect } from '../src/world.ts'
import { CollisionGrid, stride, heightAt, onMap, origins, MIDNIGHT, support, fitsHull } from '../src/rules.ts'
import { avatarModels } from '../src/avatar-models.ts'
import { test } from 'node:test'
import { bayActivities, bayWater, bayMarks } from '../src/bay-plan.ts'
import { actionScope, decideScene } from '../src/core/scene-events.ts'
import { Timeline } from '../src/core/timeline.ts'
import { shopData } from '../src/surfaces.ts'
const build = construct('town', true).build,
  world = new Build(),
  grid = new CollisionGrid()
connect(world, 'town', build)
function walk(body, y, path) {
  const p = { x: path[0][0], z: path[0][1], y }
  for (let j = 1; j < path.length; j++) {
    const [a, b] = path[j - 1],
      [x, z] = path[j]
    const n = Math.ceil(Math.hypot(x - a, z - b) / 0.054)
    for (let i = 1; i <= n; i++) {
      const u = a + ((x - a) * i) / n,
        v = b + ((z - b) * i) / n
      const near = grid.near(world.blocks, u, v)
      const floor = stride(p, u - p.x, v - p.z, true, false, near, heightAt, false, body)
      assert.ok(
        Math.hypot(p.x - u, p.z - v) < 0.001 && Math.abs(floor - p.y) < 0.001,
        [body.name, p.x, p.z, p.y, 'expected', u, v, floor].join(', ')
      )
    }
  }
  return p.y
}
const moves = [
  [
    0,
    [
      [-38, 81],
      [-38, 94.22],
      [-33.29, 94.22],
      [-33.29, 97.05],
    ],
  ],
  [
    0,
    [
      [-42.5, 85],
      [-42.5, 88.757],
      [-38, 89],
      [-33.5, 89.243],
      [-33.5, 93],
    ],
  ],
  [
    0,
    [
      [-7.8, 33],
      [-8.19, 23.039],
      [-10.06, 23.039],
      [-10.06, 28.95],
      [-7.3, 28.95],
      [-7.3, 26],
    ],
  ],
  [
    0.04,
    [
      [-43.1, 75.2],
      ...Array.from({ length: 145 }, (_, i) => [
        -47.9 + 2.441 * Math.cos((i * Math.PI) / 36),
        75.2 - 2.441 * Math.sin((i * Math.PI) / 36),
      ]),
      [-43.1, 75.2],
    ],
  ],
  [
    4.8,
    [
      [-36, 66],
      [-36, 61.8],
      [-41.6, 61.8],
      [-41.6, 52],
    ],
  ],
  [
    4.8,
    [
      [-36, 66],
      [-36, 61.8],
      [-31.9, 61.8],
      [-31.9, 58.55],
      [-21.6, 58.55],
      [-21.6, 49],
    ],
  ],
  [
    0.056,
    [
      [23.28, 80.632],
      [23.28, 71.8],
      [12.2, 71.8],
    ],
  ],
  [
    0.046,
    [
      [-42.61, 97.1],
      [-33.46, 97.1],
      [-33.46, 99.8],
    ],
  ],
  [
    0.046,
    [
      [-42.61, 110.9],
      [-33.46, 110.9],
      [-33.46, 108.2],
    ],
  ],
  [
    0,
    [
      [-27, 104],
      [-44, 104],
    ],
  ],
]

test('all three body sizes can walk up and down the same routes without jumping', () => {
  const destinations = [4.046, 0, 5.52, 9.6, 10.548, 10.548, 4.456, 4.046, 4.046, 0.954]
  for (const body of Object.values(avatarModels)) {
    for (const [i, [base, path]] of moves.entries()) {
      const y = walk(body, base, path)
      assert.ok(Math.abs(y - destinations[i]) < 0.002, body.name + ' landing ' + i)
      assert.ok(Math.abs(walk(body, y, path.toReversed()) - base) < 0.002, body.name + ' return ' + i)
    }
  }
})

test('all eight shops open onto two streets, with a path around the counter', () => {
  for (const [x, z, angle] of shopData) {
    const path = [
      [0, 7.43],
      [0, 0],
      [3.374, -0.375],
      [3.374, -3.836],
      [0, -3.867],
      [0, -6.83],
    ]
    const points = path.map(([u, v]) => [
      -x - u * Math.cos(angle) - v * Math.sin(angle),
      origins.town.z - z + u * Math.sin(angle) - v * Math.cos(angle),
    ])
    for (const body of Object.values(avatarModels)) walk(body, 0, points)
  }
})

test('landings are distinct from the waterways, the station lift and all six exits are clear', () => {
  for (const [x, z] of [
    [28, 51],
    [-24, 96],
    [-8, 88],
    [33, 117.5],
  ]) {
    assert.ok(bayWater(x, z))
    assert.ok(!onMap(x, z))
  }
  for (const path of [
    [
      [0, 20.2],
      [0, 24],
    ],
    [
      [-34, 20.2],
      [-34, 28],
    ],
    [
      [34, 20.2],
      [34, 28],
    ],
    [
      [55.8, 42],
      [52, 42],
    ],
    [
      [55.8, 86],
      [52, 86],
    ],
    [
      [55.8, 108],
      [52, 108],
    ],
    [
      [23, 37],
      [26, 37],
      [34, 38],
    ],
    [
      [23, 60],
      [34, 60],
    ],
    [
      [1.26, 85],
      [1.26, 95],
    ],
    [
      [21, 80.3],
      [21.996, 81.137],
    ],
  ])
    for (const body of Object.values(avatarModels)) walk(body, 0, path)
})

test('all bay actions are registered once and projected to the shared animation clock', () => {
  const impulses = Object.keys(bayActivities)
  const list = world.actions.map((a) => a.id).filter((id) => id.startsWith('bay'))
  assert.deepEqual(list.sort(), [...impulses, 'bayMine', 'bayBook'].sort())
  for (const id of ['bayMine', 'bayBook']) assert.equal(actionScope(id), 'personal')
  const time = new Timeline()
  const { scene, motion } = construct('town', true, time)
  motion.init({})
  const stops = motion.b.actions.filter((a) => impulses.includes(a.id))
  function visit(t, slow) {
    for (const { x, z, id } of stops) {
      motion.update(t, 0.016, x, z, 0, 0, slow)
      scene.updateMatrixWorld(true)
      for (const obj of scene.children) assert.ok(obj.matrixWorld.elements.every(Number.isFinite), id)
    }
  }
  visit(0, false)
  for (const count of [1, 2]) {
    const at = count * 12000
    for (const target of impulses) {
      assert.equal(actionScope(target), 'scene')
      const result = decideScene(time, { zone: 'town', type: 'interact', target }, at)
      time.apply(result.changes)
      assert.equal(time.count(target), count)
    }
    for (const dt of [0, 0.48, 1.5, 6]) {
      time.t = at / 1000 + dt
      motion.state.wall = MIDNIGHT + dt * 1000
      motion.state.illumination = 12 + dt
      visit(time.t, count === 2)
    }
  }
})

test('every town camera stop has a clear landing on the advertised floor', () => {
  for (const [name, x, z, , , y] of bayMarks) {
    const near = grid.near(world.blocks, x, z)
    assert.ok(onMap(x, z), name)
    for (const body of Object.values(avatarModels)) {
      assert.ok(fitsHull(x, z, y, near, body), name)
      assert.ok(Math.abs(support(x, z, y, heightAt(x, z), near, 0.002, body.radius) - y) < 0.001, name)
    }
  }
})
