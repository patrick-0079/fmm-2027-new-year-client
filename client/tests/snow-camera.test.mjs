import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { SnowCamera } from '../src/snow/camera.ts'
import { maps, rink, selectMap } from '../src/snow/layout.ts'
import { aim, origin, solid } from '../src/snow/motion.ts'

const lens = () => new PerspectiveCamera(59, 2.4, 0.046, 168)
const eye = (x, z, crouched = false) => origin({ x, z, y: 0, crouched })
const point = (p) => new Vector3(p.x, p.y, p.z)

test('snow camera keeps the entire boom and near plane clear on every map', () => {
  const cam = lens(),
    view = new SnowCamera()
  for (const i of maps.keys()) {
    selectMap(i)
    const sites = [
      [rink.halfWidth - rink.radius, 0],
      [0, rink.halfDepth - rink.radius],
    ]
    for (const [x, z, w, d] of [...rink.blocks, ...rink.platforms.filter((_, j) => j % 9 === 0)]) {
      sites.push([x - w / 2 - rink.radius, z], [x + w / 2 + rink.radius, z + d / 2])
    }
    let checked = 0
    for (const [x, z] of sites)
      for (const crouched of [false, true]) {
        const from = eye(x, z, crouched)
        if (solid(from, 0.34)) continue
        checked++
        for (let j = 0; j < 12; j++) {
          const yaw = (j * Math.PI) / 6
          for (const look of [-0.97, -0.017, 0.44, 1.03]) {
            view.reset()
            const target = aim(from, yaw, look, [])
            view.follow(cam, from, yaw, look, target.depth, false, 1 / 60)
            for (let k = 0; k < 8; k++) assert(!solid(cam.position.clone().lerp(from, k / 8), 0.14))
            for (const u of [-1, 1])
              for (const v of [-1, 1]) assert(!solid(new Vector3(u, v, -1).unproject(cam), 0.045))
            const center = point(target.point).project(cam)
            assert(Math.hypot(center.x, center.y) < 1e-6)
          }
        }
      }
    assert(checked >= 12)
  }
})

test('sliding past a shrine corner retracts gradually and releases without a lens jump', () => {
  selectMap(1)
  const cam = lens(),
    view = new SnowCamera()
  const dt = 1 / 60
  let distance = 0,
    hidden = false,
    switches = 0
  // Slide at run speed with the wall behind our right shoulder.
  for (let frame = 0; frame < 60; frame++) {
    const from = eye(-6 + frame * rink.run * dt, -1.02)
    const previous = cam.quaternion.clone()
    const next = view.follow(cam, from, Math.PI, 0, 12, false, dt)
    const d = cam.position.distanceTo(from)
    if (next !== hidden) switches++
    if (frame > 0) {
      assert(d - distance < 0.19)
      assert(distance - d < 0.85)
      assert(previous.angleTo(cam.quaternion) < 0.019)
    }
    if (frame === 27) assert(next && d < 0.05)
    assert.equal(cam.fov, 59)
    hidden = next
    distance = d
  }
  assert.equal(switches, 2)
  assert(!hidden)
})

test('small corrections at a wall do not flash the avatar, manual first person follows input exactly', () => {
  selectMap(1)
  const cam = lens(),
    view = new SnowCamera()
  assert(view.follow(cam, eye(-3, -1.02), Math.PI, 0, 12, false, 1 / 60))
  for (let i = 0; i < 60; i++)
    assert(view.follow(cam, eye(-3, 0.33 + (i % 2) * 0.08), Math.PI, 0, 12, false, 1 / 60))
  const from = eye(-8, 0)
  for (const [yaw, look] of [
    [0, 0.44],
    [Math.PI, -0.83],
    [-2.5, 0],
  ]) {
    const target = aim(from, yaw, look, [])
    assert(view.follow(cam, from, yaw, look, target.depth, true, 1 / 60))
    assert.equal(cam.position.distanceTo(from), 0)
    const center = point(target.point).project(cam)
    assert(Math.hypot(center.x, center.y) < 1e-6)
  }
})

test('an opponent entering the reticle changes convergence without snapping or steering a throw', () => {
  selectMap(1)
  const cam = lens(),
    view = new SnowCamera()
  const from = eye(-8, 0),
    yaw = Math.PI / 2
  const target = aim(from, yaw, 0, [{ x: -7, y: 0, z: 0, hp: 5, ready: true }])
  assert.equal(target.depth, 1)
  view.follow(cam, from, yaw, 0, 12, false, 1 / 60)
  for (let i = 0; i < 60; i++) {
    const previous = cam.quaternion.clone()
    view.follow(cam, from, yaw, 0, target.depth, false, 1 / 60)
    assert(previous.angleTo(cam.quaternion) < 0.036)
  }
  const center = point(target.point).project(cam)
  assert(Math.hypot(center.x, center.y) < 1e-6)
})
