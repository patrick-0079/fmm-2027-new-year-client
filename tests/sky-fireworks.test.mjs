import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { lightUniforms } from '../src/lighting.ts'
import { night } from '../src/night.ts'
import { SHOW } from '../src/rules.ts'
import { skyFireworks } from '../src/sky-fireworks.ts'

function frame(time, low, reduced, gain = 1) {
  const result = []
  skyFireworks(time, low, reduced, (...spark) => result.push(spark), gain)
  return result
}

test('sky timing can seek across midnight, recover after a missed frame and stop at 60 seconds', () => {
  for (const t of [-10, -0.001, SHOW, SHOW + 1]) assert.equal(frame(t).length, 0)
  assert.equal(frame(35, false, false, 0).length, 0)
  const late = frame(39.52, true, false)
  assert.notDeepEqual(frame(39.7, true, false), late)
  assert.deepEqual(frame(39.52, true, false), late)
  for (const t of [0, 1.2, 10.17, 46.2, 55.1, SHOW - 0.1]) {
    const high = frame(t)
    const low = frame(t, true, false)
    const reduced = frame(t, true, true)
    assert.ok(high.length < 7000 && low.length < 2800 && reduced.length < 1000)
    assert.ok(high.length > low.length && low.length > reduced.length && reduced.length > 0)
    assert.ok(high.every(([x, y, z, , size, light]) => Math.hypot(x, y, z) < 140 && light >= 0 && size > 0))
  }
})

test('even the smallest effect budget covers the full open sky through the finale', () => {
  // A slightly narrower window than a 16:9 third-person camera. Rotate
  // between the launch bearings, checking the default pitch and overhead.
  const views = []
  for (const pitch of [-0.106, 0.43, 0.91, 1.32]) {
    for (let k = 0; k < 24; k++) {
      const yaw = ((k + 0.37) * Math.PI) / 12
      views.push([Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)])
    }
  }
  for (let i = 0; i < SHOW * 2; i++) {
    const t = i / 2
    const sparks = frame(t, true, true).filter(([, y, , , , light]) => y > 2 && light > 0.1)
    for (const [c, s, up, tilt] of views) {
      let visible = 0
      for (const [x, y, z] of sparks) {
        const along = x * s + z * c
        const depth = along * up + y * tilt
        if (
          depth > 1 &&
          Math.abs(x * c - z * s) < depth * 0.79 &&
          Math.abs(y * up - along * tilt) < depth * 0.46 &&
          ++visible === 8
        )
          break
      }
      assert.ok(visible >= 8, 'sky gap at ' + t + 's, heading ' + Math.atan2(s, c))
    }
  }
})

test('the actual particle buffer follows the viewing lens, including the meadow origin and book pages', () => {
  const scene = new T.Scene()
  const u = lightUniforms(
    { light: new Uint8Array(4), contact: new Uint8Array(1), occupancy: new Uint8Array(1) },
    'garden',
    true
  )
  const render = night(scene, u)
  const cloud = scene.getObjectByName('midnight-show')
  const { position } = cloud.geometry.attributes
  assert.equal(cloud.material.depthTest, true)
  assert.equal(cloud.material.depthWrite, false)
  const t = 17.33
  const [dx, dy, dz] = frame(t, true, true)[0]
  for (const [x, y, z, meadow = false] of [
    [0, 2, 11],
    [87, 6, 86],
    [105, 19, 42],
    [24, 3, 151],
    [96, 24, 139],
    [-86, 4, 190],
    [-86, 4, 246],
    [-86, 4, 301],
    [201, 4, 156, true],
  ]) {
    u.uMeadow.value = Number(meadow)
    u.uHero.value.set(x, y, z)
    const lens = new T.Vector3(x + 7, y + 3, z - 5)
    const point = lens.clone().add(new T.Vector3(dx, dy, dz))
    const scratch = new T.Vector3()
    function find() {
      for (let i = 0; i < cloud.geometry.drawRange.count; i++) {
        scratch.fromBufferAttribute(position, i).add(cloud.position)
        if (scratch.distanceTo(point) < 0.001) return true
      }
      return false
    }
    const draw = (sec, gallery = false) =>
      render(sec, sec, 720, true, true, 2, x < -50, u.uHero.value, lens, gallery)
    for (const gallery of [false, true]) {
      draw(t, gallery)
      assert.ok(find(), 'missing sky layer at ' + lens.toArray())
    }
    u.uSea.value = 1
    draw(t)
    assert.ok(!find(), 'sky salvos must not follow an underwater camera')
    u.uSea.value = 0
    draw(SHOW)
    assert.equal(cloud.geometry.drawRange.count, 0)
    assert.equal(cloud.visible, false)
  }
})
