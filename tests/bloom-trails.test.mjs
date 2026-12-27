import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { construct } from '../src/world.ts'
import { Meadow } from '../src/meadow.ts'
import { lightUniforms } from '../src/lighting.ts'
import { avatarModels } from '../src/avatar-models.ts'
import { stride, ceiling } from '../src/rules.ts'
import { nearestAction, slotsFor } from '../src/core/seats.ts'
import { bloomPlots } from '../src/bloom-gardens.ts'
import { Session } from '../src/core/session.ts'
import { actionScope } from '../src/core/scene-events.ts'
import { bloomActivities, bloomLocations, bloomRoutes, nearTrail } from '../src/bloom-plan.ts'
import { arrival, grow, SHELL, LAMB, SIDE, meadowHeight } from '../src/wild.ts'

const kit = construct('meadow').build.bricks
function setup(seed, session = new Session()) {
  const u = lightUniforms(
    { light: new Uint8Array(4), contact: new Uint8Array(1), occupancy: new Uint8Array(1) },
    'garden',
    true
  )
  return new Meadow(u, kit, seed, session.scenes.meadow)
}

// Follow the map's own trails and use the actual body solver, including
// relinking collisions at chunk boundaries in both directions.
function walk(f, body, path, y, target) {
  const p = new T.Vector3(path[0][0], y, path[0][1])
  f.stream(p, true)
  let found = false
  for (let j = 1; j < path.length; j++) {
    const [a, b] = path[j - 1],
      [x, z] = path[j]
    const n = Math.ceil(Math.hypot(x - a, z - b) / 0.054)
    for (let i = 1; i <= n; i++) {
      const u = a + ((x - a) * i) / n,
        v = b + ((z - b) * i) / n
      f.stream(p, true)
      const near = f.build.blocks
      const floor = stride(p, u - p.x, v - p.z, true, false, near, (b, d) => f.floor(b, d), true, body)
      assert.ok(
        Math.hypot(p.x - u, p.z - v) < 0.001 && Math.abs(floor - p.y) < 0.001,
        [
          target,
          body.name,
          p.x,
          p.z,
          p.y,
          'expected',
          u,
          v,
          floor,
          'ceiling',
          ceiling(p.x, p.z, p.y, near),
        ].join(', ')
      )
      const action = f.build.actions.find((a) => a.id === target)
      if (action && !found)
        found =
          nearestAction(f.build.actions, p, Math.atan2(p.x - action.x, p.z - action.z), true)?.id === target
    }
  }
  assert.ok(found, body.name + ' can approach ' + target)
  return p.y
}
const trips = [
  [
    'bloomPetal',
    5.915,
    [
      ...Array.from({ length: 151 }, (_, i) => [
        -16 + 5.348 * Math.sin((Math.PI * i) / 75),
        5 + 5.348 * Math.cos((Math.PI * i) / 75),
      ]),
      [-16, 5],
    ],
  ],
  ['bloomKite', 4.8025, []],
  ['bloomPond', 0.083, [[35, 1]]],
  ['bloomVine', 0, [[20, 38]]],
  [
    'bloomBeacon',
    7.8,
    [
      [-12, 29.51],
      [-10.04, 29.51],
      [-10.04, 35.24],
      [-13.96, 35.24],
      [-13.96, 29.42],
      [-11, 29.42],
      [-11, 31],
    ],
  ],
]
test('three player sizes can reach each attraction and walk back to camp without jumping', () => {
  const f = setup(2027)
  assert.equal(trips.length, bloomLocations.length)
  for (const [i, [id, landing, steps]] of trips.entries()) {
    const path = [[arrival.x, arrival.z], ...bloomRoutes[i], ...steps]
    for (const body of Object.values(avatarModels)) {
      const y = walk(f, body, path, 0, id)
      assert.ok(Math.abs(y - landing) < 0.001, id + ' landing')
      assert.ok(Math.abs(walk(f, body, path.toReversed(), y, id)) < 0.001, id + ' return')
    }
  }
})
test('trails exclude random obstacles while the first animals, wreath and shell stay available', () => {
  for (const seed of [0, 1, 2027, 75346, 4294967295]) {
    for (const [, x, z] of bloomLocations) assert.equal(meadowHeight(x, z, seed), 0)
    assert.ok(grow(0, 0, seed).wreath)
    assert.ok(grow(0, 0, seed).guests.some((g) => g.kind === LAMB))
    assert.ok(grow(0, -1, seed).guests.some((g) => g.kind === SHELL))
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        if (!i && !j) continue
        const chunk = grow(i, j, seed)
        for (const g of chunk.guests) assert.ok(!nearTrail(g.x + i * SIDE, g.z + j * SIDE, 1.61))
      }
  }
})
test('the landmark catalog uses the same seat positions as both rendered meadow qualities', () => {
  const seats = [...bloomPlots()].flatMap(({ motion }) => motion.b.actions.flatMap(slotsFor))
  assert.equal(new Set(seats.map((a) => a.key)).size, 6)
  const field = setup(31337)
  for (const low of [true, false]) {
    for (const seat of seats) {
      field.stream(new T.Vector3(seat.x - field.ox, seat.y, seat.z - field.oz), low)
      const match = field.build.actions.flatMap(slotsFor).filter((a) => a.key === seat.key)
      assert.deepEqual(match, [{ ...seat, x: seat.x - field.ox, z: seat.z - field.oz }])
    }
  }
})

test('private flower actions replay after travelling far, changing quality and revisiting camp', () => {
  const s = new Session({ intercept: () => assert.fail('private action sent outside meadow') })
  const f = setup(0, s)
  const inWorld = (x, z, low) => {
    const p = new T.Vector3(x - f.ox, 0, z - f.oz)
    f.stream(p, low)
    assert.equal(p.x + f.ox, x)
    assert.equal(p.z + f.oz, z)
    assert.equal(f.tiles.size, low ? 25 : 49)
    return p
  }
  const actions = new Map()
  for (const count of [1, 2]) {
    for (const [i, [id]] of trips.entries()) {
      const [, x, z] = bloomLocations[i]
      const p = inWorld(x, z, count === 2)
      const list = f.build.actions.filter((a) => a.id === id)
      assert.equal(list.length, 1)
      const a = list[0]
      const world = [a.x + f.ox, a.y, a.z + f.oz]
      if (count === 1) actions.set(id, world)
      else
        assert.deepEqual(
          world.map((n) => n.toFixed(4)),
          actions.get(id).map((n) => n.toFixed(4))
        )
      assert.equal(a.title, bloomActivities[id][0])
      assert.equal(actionScope(id), 'personal')
      assert.ok(s.dispatch({ type: 'interact', zone: 'meadow', target: id }))
      assert.equal(s.scenes.meadow.count(id), count)
      for (const t of [0.016, 0.52, 3, 12, 45]) {
        s.tick(s.time + Math.round(t * 1000))
        f.update(p, s.time / 1000, 0.016, 0, 0, count === 2)
        f.scene.updateMatrixWorld(true)
        f.scene.traverse((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite)))
      }
    }
    const far = inWorld(-163845, 617923, true)
    f.update(far, s.time / 1000, 0.016, 0, 0, false)
    assert.ok(!f.build.actions.some((a) => a.id.startsWith('bloom')))
    assert.equal(f.scene.children.length, 26)
    // Leave the local origin displaced, but near enough for the next trip
    // to cross the original landmarks without another rebase.
    inWorld(-24, -16, true)
  }
  assert.equal(actions.size, Object.keys(bloomActivities).length)
  f.clear()
  assert.equal(f.scene.children.length, 1)
  assert.ok(inWorld(8, 12.5, false))
  assert.ok(f.build.actions.some((a) => a.id === 'camp'))
})
