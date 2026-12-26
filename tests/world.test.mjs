import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { loadWorld, survey } from './routes.mjs'
import {
  FLOOR,
  HOUSE_Z,
  move,
  ground,
  cameraLimit,
  collider,
  landZones,
  globalPoint,
  zoneAt,
  heightAt,
} from '../src/rules.ts'
import { construct } from '../src/world.ts'
import { surface } from '../src/surfaces.ts'

test('all interactions and debug markers have walkable approaches in one continuous world', () => {
  const world = loadWorld()
  const routes = survey(world)
  assert.ok(routes.count > 82000)
  assert.deepEqual(routes.leaks.slice(0, 4), [])
  assert.ok(world.actions.length >= 50)
  assert.equal(new Set(world.actions.map((a) => a.id)).size, world.actions.length)
  assert.deepEqual(routes.inaccessible, [])
  assert.deepEqual([...routes.missed], [])
  for (const [x, z] of [
    [-34, 19],
    [34, 19],
    [62, 19],
    [56, 42],
    [56, 86],
    [56, 108],
    [0, 18],
    [18.4, -8.4],
    [-20, 5],
    [24, -8.4],
    [52, 1],
    [0, -16],
  ]) {
    assert.ok(routes.accessible(x, z), '道路被阻挡 ' + [x, z])
  }
})

test('pack data, locally generated terrain and their interaction coordinates agree', () => {
  for (const zone of landZones) {
    const packed = construct(zone, true).build
    const original = construct(zone).build
    assert.equal(packed.bricks.length, 0)
    assert.ok(original.bricks.length > 5000)
    for (const key of ['blocks', 'actions', 'lights', 'flares']) assert.deepEqual(packed[key], original[key])
    assert.equal(origPoint(zone), zone)
  }
  function origPoint(zone) {
    const [u, v] =
      zone === 'ridge' ? [71, 86] : zone === 'dream' ? [-86, 172] : zone === 'tide' ? [23, 125] : [0, 0]
    const { x, z } = globalPoint(zone, u, v)
    return zoneAt(x, z)
  }
})

test('bridge profiles and stairs have no abrupt step at walking speed', () => {
  assert.equal(ground(0, HOUSE_Z + 1), FLOOR)
  for (const [from, to, sample] of [
    [14, 22, (x) => heightAt(x, -8.4)],
    [48, 56, (x) => heightAt(x, 1)],
    [HOUSE_Z - 1, HOUSE_Z + 6, (z) => heightAt(0, z)],
  ]) {
    let v = sample(from)
    for (let i = from; i <= to; i += 0.025) {
      const h = sample(i)
      assert.ok(Math.abs(v - h) < 0.21)
      v = h
    }
  }
  assert.ok(heightAt(18.4, -8.4) > 0.7 && heightAt(52, 1) > 0.65)
  assert.equal(heightAt(18.4, -11), 0)
})

test('camera sweeps and circular player contacts honor rotated obstacles', () => {
  const wall = [collider(0, 0, 4, 0.2, Math.PI / 4)]
  const p = { x: 1, z: 1 }
  for (let i = 0; i < 75; i++) move(p, -0.05, -0.05, 0, wall)
  assert.ok(Math.abs(Math.hypot(p.x, p.z) - 0.435) < 0.0001)
  const hit = cameraLimit(0, 1.4, 2, 0, 0, -1, 5, wall)
  assert.ok(hit < 1.8 && hit > 1.5)
  assert.equal(cameraLimit(0, 8, 2, 0, 0, -1, 5, wall), 5)
})

test('walk surfaces include rug, bridge boards, snow and stone', () => {
  assert.equal(surface(-0.8, HOUSE_Z - 4), 'rug')
  assert.equal(surface(18.4, -8.4, false), 'wood')
  assert.equal(surface(-7, 4, false), 'stone')
  assert.equal(surface(-7, 2.7, false), 'snow')
  assert.equal(surface(0, 2, false), 'stone')
  assert.equal(surface(0, 18), 'stone')
  assert.equal(surface(16.81, 78.038), 'wood')
  assert.equal(surface(7, 37), 'stone')
  assert.equal(surface(52, 1), 'stone')
  assert.equal(surface(-35, -10.4), 'wood')
  assert.equal(surface(2.1, 7.516, true), 'rug')
  assert.equal(surface(-35, -10.4, true), 'snow')
})
