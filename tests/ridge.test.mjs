import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from 'three'
import { Build } from '../src/blocks.ts'
import { Motion } from '../src/district.ts'
import { ridge } from '../src/ridge.ts'
import { onRidge, ridgeLaunches, ridgeMarks } from '../src/ridge-layout.ts'
import { balloons, prisms, ridgeDecide, ridgeRelated } from '../src/ridge-events.ts'
import { Rides, isRide, rideDocks, rink } from '../src/rides.ts'
import { bodyFor, avatarModels, preset } from '../src/avatar-models.ts'
import { ceiling, CollisionGrid, fitsHull, heightAt, onMap, stride, support } from '../src/rules.ts'
import { Timeline, Transaction } from '../src/core/timeline.ts'
import { districtIndex, Catalog } from '../src/core/catalog.ts'
import { fly, hits, planFlight } from '../src/core/flight.ts'
import { nearestAction } from '../src/core/seats.ts'
import { readCommand } from '../src/core/events.ts'

function make(skip) {
  const b = new Build()
  b.skipGeometry = skip
  ridge(new Motion(b, new Scene()))
  return b
}
const b = make(false)
const grid = new CollisionGrid()
const near = (x, z) => grid.near(b.blocks, x, z)
const biggest = bodyFor({ ...preset('lumi'), stature: 105, breadth: 108, head: 107, legs: 108 })
const neutral = { forward: 0, right: 0 }
const parkDocks = Object.fromEntries(Object.entries(rideDocks).filter(([id]) => id.startsWith('ridge')))

test('ridge pack and generated scene share every collider, action, booking and shooting target', () => {
  const lite = make(true)
  assert.deepEqual(lite.blocks, b.blocks)
  assert.deepEqual(lite.actions, b.actions)
  const index = districtIndex('ridge', b.actions, b.blocks)
  const catalog = new Catalog([index])
  assert.deepEqual(index.impacts, balloons)
  assert.equal(catalog.actions.size, 29)
  assert.equal(Object.keys(parkDocks).length, 16)
  for (const id of Object.keys(parkDocks)) {
    const { start } = rideDocks[id]
    assert.equal(nearestAction(b.actions, start, 0, false)?.id, id)
    assert.ok(catalog.allows({ type: 'sit', key: 'seatRide' + id + '/0' }, start))
  }
  for (const [x, z] of ridgeLaunches) {
    assert.ok(ceiling(x, z, 0, near(x, z), 0.74) > 4)
    assert.ok(fitsHull(x, z, 0, near(x, z), biggest))
  }
  for (const [name, x, z, , , y] of ridgeMarks) {
    assert.ok(onMap(x, z) && onRidge(x, z), name)
    assert.ok(fitsHull(x, z, y, near(x, z), biggest), name)
    assert.ok(Math.abs(support(x, z, y, 0, near(x, z), 0.002, biggest.radius) - y) < 1e-5, name)
  }
  for (const z of [42, 86, 108]) {
    assert.ok(onRidge(56, z - 2.95) && onRidge(56, z + 2.95))
    assert.ok(!onRidge(56, z + 3.05))
  }
  assert.ok(onRidge(62, 20) && !onRidge(59.9, 20))
  assert.ok(onRidge(56.4, 38.4) && onRidge(64.3, 20.4))
})

test('both summit ascents, suspension crossing and descending mine steps work in both directions', () => {
  // Traverse with the same capped stride as live play. Never teleport
  // vertically at a step or assume a single floor per world coordinate.
  function walk(x, z, y, dx, dz, distance, expected) {
    const p = { x, z, y }
    for (let i = 0; i < Math.round(distance / 0.04); i++) {
      const floor = stride(p, 0.04 * dx, 0.04 * dz, true, false, near(p.x, p.z), heightAt, false, biggest)
      assert.ok(Math.abs(floor - p.y) < 0.001)
    }
    assert.ok(
      Math.abs(p.x - x - dx * distance) < 0.1 && Math.abs(p.z - z - dz * distance) < 0.1,
      JSON.stringify(p)
    )
    assert.ok(Math.abs(p.y - expected) < 0.05, JSON.stringify(p))
  }
  for (const z of [25.8, 53.5]) {
    walk(59.5, z, 0, 1, 0, 19.5, 8.8)
    walk(79, z, 8.8, -1, 0, 19.5, 0)
  }
  walk(89.5, 27, 8.8, 1, 0, 14.3, 15)
  walk(103.8, 27, 15, -1, 0, 14.3, 8.8)
  walk(104.8, 56.5, 8.8, 0, -1, 12, 15)
  walk(104.8, 44.5, 15, 0, 1, 12, 8.8)
  walk(86, 58, 8.8, 1, 0, 15, 8.8)
  walk(101, 58, 8.8, -1, 0, 15, 8.8)
  walk(68, 43, 0, 1, 0, 44, 0)
  walk(112, 43, 0, -1, 0, 44, 0)
})

test('each ride carries a seated passenger continuously and exits on the selected platform', () => {
  const rides = new Rides()
  assert.equal(rides.start('ridgeBogus'), false)
  assert.equal(rides.stop(), undefined)
  assert.equal(isRide('toString'), false)
  for (const [id, { start, end, seconds }] of Object.entries(parkDocks)) {
    rides.clock = 107.3
    assert.equal(rides.start(id), true)
    assert.equal(rides.start(id), false)
    assert.deepEqual(rides.stop(), start)
    assert.equal(rides.start(id), true)
    if (id === 'ridgeBumper') {
      rides.stop()
      continue
    }
    let last = rides.current
    const steps = Math.ceil(50 * seconds)
    for (let k = 1; k <= steps; k++) {
      const dt = seconds / steps
      rides.clock += dt
      const pose = rides.update(dt, neutral, 0)
      const { x, y, z, heading, pitch } = pose
      assert.ok(onRidge(x, z) && y >= 0 && y < 38, id)
      assert.ok(Number.isFinite(heading + pitch), id)
      // Legs swing forward while seated. The lower 42 cm include shoes
      // and the seat, and the 1.79 m above the cushion clears the tallest head.
      assert.ok(
        fitsHull(x, z, y - 0.42, near(x, z), { height: 2.21, radius: biggest.radius }),
        id + ' ' + [x, y, z]
      )
      assert.ok(Math.hypot(x - last.x, y - last.y, z - last.z) < 0.52, id)
      if (k < steps) assert.equal(pose.done, false, id)
      last = pose
    }
    assert.ok(rides.update(0.001, neutral, 0).done, id)
    assert.deepEqual(rides.stop(), end)
    assert.ok(fitsHull(end.x, end.z, end.y, near(end.x, end.z), biggest))
    assert.equal(rides.active, null)
  }
})

test('rotating seats honor simultaneous reservations and bumper cars rebound from drivers and boundaries', () => {
  for (const [id, n] of [
    ['ridgeWheel', 10],
    ['ridgeFox', 3],
    ['ridgeWhale', 3],
    ['ridgeLamb', 3],
    ['ridgeBumper', 8],
  ]) {
    const occupied = []
    for (let i = 0; i < n; i++) {
      const r = new Rides()
      r.clock = 9.42
      r.start(id, i)
      const p = r.current
      for (const a of occupied) assert.ok(Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) > 1.7, id)
      occupied.push(p)
    }
  }
  const r = new Rides()
  r.start('ridgeBumper')
  const guest = { x: 84, y: 0.78, z: 100.8 }
  let bounced = false,
    contact = false
  for (let j = 0; j < 720; j++) {
    r.clock += 1 / 60
    const v = r.update(1 / 60, { forward: j < 120 ? 1 : 0, right: j < 120 ? 0 : 1 }, Math.PI, [guest])
    assert.ok(v.x >= rink.left + rink.radius && v.x <= rink.right - rink.radius)
    assert.ok(v.z >= rink.back + rink.radius && v.z <= rink.front - rink.radius)
    if (r.jolt > 0 && j < 120) contact = true
    if (r.jolt > 0 && j > 270) bounced = true
    assert.ok(Math.hypot(v.x - guest.x, v.z - guest.z) > 1.96)
  }
  assert.ok(contact && bounced)
  assert.deepEqual(r.stop(), rideDocks.ridgeBumper.start)
})

test('real snowball trajectories from the range reach five balloons, score once, and reset', () => {
  const scene = new Timeline()
  const act = (target) => {
    const tx = new Transaction(scene, 100)
    const result = ridgeDecide(tx, target)
    scene.apply(tx.finish())
    return result
  }
  act('ridgeRange')
  for (const [index, id] of balloons.entries()) {
    const target = b.blocks.find((v) => v.impact === id)
    assert.ok(target)
    assert.equal(readCommand({ type: 'interact', zone: 'ridge', target: id }), undefined)
    for (const body of Object.values(avatarModels)) {
      const pos = { x: 76, y: 0, z: 81 }
      const from = { ...pos, y: body.eye }
      const dx = target.x - from.x,
        dy = (target.lo + target.hi) / 2 - from.y,
        dz = target.z - from.z
      const len = Math.hypot(dx, dy, dz)
      const dir = { x: dx / len, y: dy / len, z: dz / len }
      const launch = planFlight(
        {
          pos,
          body,
          blocks: b.blocks,
          yaw: Math.atan2(-dx, -dz),
          third: false,
          crouchBlend: 0,
          grounded: true,
          inside: false,
          away: false,
          seated: false,
          terrain: heightAt,
          aim: { from, dir },
        },
        'snowball',
        27
      )
      assert.equal(typeof launch, 'object')
      const result = fly({ ...launch, distance: 0 }, 'snowball', 0.61, heightAt, (p, r) =>
        hits(near(p.x, p.z), p.x, p.y, p.z, r)
      )
      assert.equal(result?.impact, id)
    }
    assert.equal(act(id), index === 4 ? 'win' : 'hit')
    assert.equal(act(id), 'repeat')
  }
  assert.equal(scene.count('ridgePerfect'), 1)
  act('ridgeRange')
  assert.equal(scene.count('ridgePerfect'), 0)
  assert.ok(balloons.every((id) => scene.count(id) === 0))
})

test('prisms and summit replay trigger a shared light clock with bounded scene changes', () => {
  const scene = new Timeline()
  let now = 0
  const press = (id) => {
    const tx = new Transaction(scene, (now += 300))
    const outcome = ridgeDecide(tx, id)
    for (const change of tx.finish()) assert.ok(ridgeRelated(id, change.key))
    scene.apply(tx.finish())
    return outcome
  }
  assert.equal(press('ridgeSummit'), 'ok')
  assert.equal(press(prisms[0]), 'ok')
  assert.equal(press(prisms[1]), 'ok')
  assert.equal(press(prisms[1]), 'ok')
  assert.equal(press(prisms[2]), 'ok')
  assert.equal(press(prisms[2]), 'ok')
  assert.equal(press(prisms[2]), 'win')
  assert.equal(press('ridgeSummit'), 'win')
  assert.equal(scene.count('ridgeIllumination'), 2)
  assert.equal(press(prisms[1]), 'ok')
  assert.equal(press('ridgeSummit'), 'ok')
  assert.equal(scene.count('ridgeIllumination'), 2)
  assert.equal(ridgeRelated('ridgeGhost', 'ridgeIllumination'), false)
})
