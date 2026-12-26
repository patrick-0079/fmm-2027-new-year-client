import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { OBB } from 'three/addons/math/OBB.js'
import { player } from '../src/actors.ts'
import { heldModel } from '../src/apparel.ts'
import { avatarModels, bodyFor } from '../src/avatar-models.ts'
import { Build } from '../src/blocks.ts'
import { journeyItems } from '../src/core/items.ts'
import { panel } from '../src/textiles.ts'
import { ensemble } from '../src/wardrobe.ts'

function build(id) {
  const b = new Build()
  heldModel(b.root, id)
  return b.bricks
}

function solid({ x, y, z, w, h, d, angle }) {
  return new OBB(
    new T.Vector3(x, y, z),
    new T.Vector3(w, h, d).multiplyScalar(0.5),
    new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(angle))
  )
}

// Intersect the interiors, not adjoining voxels. Check matching planes
// along any parallel pair of face normals, including quarter-turns.
function sharedFace(a, b) {
  const axes = (box) => [0, 1, 2].map((i) => new T.Vector3().fromArray(box.rotation.elements, 3 * i))
  const aa = axes(a),
    bb = axes(b)
  if (!a.intersectsOBB(b)) return false
  for (const [i, u] of aa.entries())
    for (const [j, v] of bb.entries()) {
      if (Math.abs(u.dot(v)) < 1 - 1e-9) continue
      const delta = Math.abs(a.center.dot(u) - b.center.dot(u))
      if (Math.abs(delta - Math.abs(a.halfSize.getComponent(i) - b.halfSize.getComponent(j))) < 0.000002)
        return true
    }
  return false
}

test('all journey finds and prizes have distinct, compact, non-coplanar models', () => {
  assert.equal(journeyItems.length, 30)
  const designs = new Set()
  for (const id of journeyItems) {
    const bricks = build(id)
    assert.ok(bricks.length >= 6 && bricks.length <= 56, id)
    designs.add(JSON.stringify(bricks))
    const boxes = bricks.map(solid)
    boxes.forEach((box) => {
      assert.ok(
        box.halfSize.toArray().every((v) => v > 0.0005),
        id
      )
      box.halfSize.addScalar(-0.000001)
    })
    for (let i = 0; i < boxes.length; i++)
      for (let j = 0; j < i; j++) assert.ok(!sharedFace(boxes[i], boxes[j]), id + ' ' + i + '/' + j)
    bricks[0].x = 10
    assert.ok(Math.abs(build(id)[0].x) < 0.5, id + ' cache must own its own data')
  }
  assert.equal(designs.size, journeyItems.length)
})

function grips(rig, first, bricks) {
  const hand = first ? rig.hand : rig.rightArm
  const tool = first ? rig.toolFirst : rig.tool
  hand.updateMatrix()
  tool.updateMatrix()
  const { offset, extent, paint } = hand.geometry.attributes
  const i = Array.from({ length: paint.count }, (_, k) => k).find((k) => paint.getW(k) === panel.skin)
  const palm = new OBB(
    new T.Vector3().fromBufferAttribute(offset, i),
    new T.Vector3().fromBufferAttribute(extent, i).multiplyScalar(0.5)
  )
  const position = (box, group) => {
    box.center.applyMatrix4(group.matrix)
    box.halfSize.multiply(group.scale)
    box.rotation.premultiply(
      new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(group.quaternion))
    )
    return box
  }
  position(palm, hand)
  return bricks.some((b) => position(solid(b), tool).intersectsOBB(palm))
}

function corners(bricks) {
  const points = []
  for (const brick of bricks) {
    const box = solid(brick)
    for (let i = 0; i < 8; i++) {
      const p = new T.Vector3(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1)
      points.push(p.multiply(box.halfSize).applyMatrix3(box.rotation).add(box.center))
    }
  }
  return points
}

function projection(camera, tool, points) {
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const m = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  m.multiply(tool.matrix)
  const bounds = new T.Box3()
  const tmp = new T.Vector3()
  for (const point of points) bounds.expandByPoint(tmp.copy(point).applyMatrix4(m))
  assert.ok([...bounds.min.toArray(), ...bounds.max.toArray()].every((v) => Math.abs(v) < 1))
  return bounds
}

test('both views keep each miniature in the hand across avatar sizes and viewports', () => {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(53.5, 1, 0.047, 165)
  const rig = player(scene, camera, {})
  const shapes = [
    ...Object.values(avatarModels),
    bodyFor({ model: 'mugi', stature: 95, breadth: 108, legs: 108, head: 107 }),
    bodyFor({ model: 'lumi', stature: 105, breadth: 92, legs: 92, head: 93 }),
  ]
  for (const id of journeyItems) {
    const bricks = build(id)
    const points = corners(bricks)
    rig.carry(id)
    assert.equal(rig.tool.children.length, 1, id)
    assert.equal(rig.toolFirst.children[0].geometry, rig.tool.children[0].geometry)
    for (const shape of shapes) {
      rig.applyAppearance(shape, ensemble('berry'))
      rig.update(0, 0, 0, false, false, false, 1.8, -1, 0, 0, true)
      assert.ok(grips(rig, false, bricks), id + ' world ' + shape.name)
      const scale = shape.height / avatarModels.fufu.height
      camera.rotation.set(-0.211, Math.PI, 0, 'YXZ')
      camera.position.set(0, 0, 5.17 * scale).applyQuaternion(camera.quaternion)
      camera.position.y += shape.eye + 0.504 * scale
      camera.aspect = 16 / 9
      camera.fov = 53
      const chase = projection(camera, rig.tool, points)
      assert.ok(chase.min.x > 0 && (chase.max.x - chase.min.x) * 320 > 10, id + ' chase')
      camera.rotation.set(0, 0, 0)
      camera.position.set(0, 0, 0)
      for (const aspect of [0.42, 0.6, 1, 1.86, 2.33]) {
        rig.update(0, 0, 0, false, false, true, aspect, -1, 0, 0, true)
        assert.ok(grips(rig, true, bricks), id + ' eye ' + shape.name)
        camera.aspect = aspect
        // Also fits the narrower automatic first-person fallback by walls.
        camera.fov = Math.min(
          79,
          Math.max(51, (2 * Math.atan(0.886 / Math.min(1.86, aspect)) * 180) / Math.PI)
        )
        for (const strike of [0, 0.25, 0.5, 0.75]) {
          rig.update(0.016, 1, strike ? 3.48 : 0, false, false, true, aspect, -1, 0, 0, false, 0.3, strike)
          assert.ok(grips(rig, true, bricks), id + ' moving grip ' + shape.name)
          const bounds = projection(camera, rig.toolFirst, points)
          assert.ok(bounds.max.x - bounds.min.x > 0.075, id)
        }
      }
      rig.update(0.016, 1, 2, false, false, false, 0.45, -1, 0, 0, false, 0.3, 0.5)
      assert.ok(grips(rig, false, bricks), id + ' moving grip ' + shape.name)
    }
  }
  rig.dispose()
})

test('a remote actor can swap all thirty objects without changing the viewer or exposing its first-person copy', () => {
  const scene = new T.Scene()
  const local = player(scene, new T.Camera(), {})
  const remote = player(scene, new T.Camera(), {})
  local.carry('bookTaken')
  const owner = local.tool.children[0]
  remote.applyAppearance(avatarModels.lumi, ensemble('forest'))
  for (const id of journeyItems) {
    remote.carry(id)
    remote.update(0.016, 1, 0, false, false, false, 16 / 9, -1, 0, 0, true)
    assert.ok(remote.tool.visible && !remote.toolFirst.visible)
    const mesh = remote.tool.children[0]
    assert.equal(mesh.geometry.instanceCount, build(id).length)
    assert.notEqual(mesh.geometry, owner.geometry)
    assert.equal(local.tool.children[0], owner)
    remote.carry(id)
    assert.equal(remote.tool.children[0], mesh)
  }
  remote.carry(null)
  assert.equal(remote.tool.children.length, 0)
  assert.equal(remote.toolFirst.children.length, 0)
  remote.dispose()
  local.dispose()
})
