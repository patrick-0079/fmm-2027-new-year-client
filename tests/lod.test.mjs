import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Build, LIGHT, NEON, SNOW, WOOD, detailAt } from '../src/blocks.ts'
import { dreamChapter } from '../src/dream-layout.ts'
import { Motion } from '../src/district.ts'
import { lightUniforms } from '../src/lighting.ts'
import { tracks } from '../src/ridge-track.ts'
import { bindRides, vehicles } from '../src/rides-art.ts'
import { Rides, wheel, wheelSeat, trackPose } from '../src/rides.ts'
import { construct } from '../src/world.ts'

const baked = { light: new Uint8Array(4), contact: new Uint8Array(1), occupancy: new Uint8Array(1) }
const instances = (scene) => scene.children.filter((o) => o.geometry?.attributes.paint)
const count = (meshes) => meshes.reduce((n, m) => n + (m.visible ? m.geometry.instanceCount : 0), 0)

test('near, overhead and far views retain the ground, deck, pillars, light field and main lights', () => {
  const build = new Build(),
    scene = new T.Scene()
  const p = build.root
  p.box(0, -0.1, 0, 1, 0.2, 1, 0xffffff, SNOW)
  p.box(0, 0.7, 0, 0.53, 0.12, 1.08, 0xa46a2b, WOOD)
  p.box(0, 1.5, 0, 0.2, 3, 0.2, 0xa46a2b, WOOD)
  p.cube(0, 3.1, 0, 0.37, 0xffbc88, LIGHT)
  p.cube(0, 2.8, 0, 0.13, 0xffbc88, NEON)
  p.cube(0, 2.8, 0, 0.08, 0x123456)
  p.light(0, 3.1, 0, 2, 3)
  p.glow(0, 3.1, 0, 2)
  const uniforms = build.finish(scene, 'ridge', baked)
  const meshes = instances(scene)
  const sample = (x, y, low) => {
    detailAt(build.detail, x, 0, low, y)
    return count(meshes)
  }
  assert.equal(sample(0, 0, true), 6)
  assert.equal(sample(15, 0, false), 6)
  assert.equal(sample(15, 0, true), 5)
  assert.equal(sample(0, 34, true), 5)
  assert.equal(sample(100, 0, true), 4)
  assert.equal(sample(0, 0, true), 6)
  assert.equal(uniforms.uLight.value.image.data, baked.light)
  assert.equal(build.lights.length, 1)
  assert.equal(scene.children.find((m) => m.geometry.attributes.anchor).geometry.instanceCount, 1)
  assert.equal(meshes.filter((m) => m.geometry.index.count === 6).length, 1)
})

test('landmarks, glow and details never mix adjacent book pages, even inside one spatial cell', () => {
  const build = new Build(),
    scene = new T.Scene()
  for (const z of [201.9, 202.1, 261.9, 262.1]) {
    build.root.cube(-86, 1, z, 2, 0xffffff)
    build.root.cube(-86, 1, z, 0.08, 0xffffff)
    build.root.glow(-86, 1, z, 2)
  }
  build.finish(scene, 'dream', baked)
  assert.equal(count(instances(scene)), 8)
  const pages = new Set()
  for (const mesh of scene.children) {
    const chapter = dreamChapter(mesh.userData.pageZ)
    pages.add(chapter)
    const { offset, anchor } = mesh.geometry.attributes
    const centers = offset ?? anchor
    for (let i = 0; i < centers.count; i++) assert.equal(dreamChapter(centers.getZ(i)), chapter)
  }
  assert.equal(pages.size, 3)
})

test('town roofline remains visible from the wheel while distant details cost no draw calls', () => {
  const { build, scene } = construct('town')
  const total = build.bricks.length
  build.finish(scene, 'town', baked)
  const meshes = instances(scene)
  assert.equal(count(meshes), total)
  // Town is rotated by pi relative to the world.
  detailAt(build.detail, -wheel.x, -40, true, wheel.y + wheel.radius)
  assert(count(meshes) > 0 && count(meshes) < total / 2)
  assert(meshes.filter((m) => m.visible).length < meshes.length / 2)
  for (const { mesh, counts, geometry } of build.detail) {
    assert.equal(mesh.visible, geometry.instanceCount > 0)
    assert.equal(counts[0], geometry.attributes.offset.count)
    assert(counts.every((n, i) => n >= 0 && (!i || n <= counts[i - 1])))
  }
})

test('simplified track edges stay within 1.5 cm of every original rail sample', () => {
  const motion = new Motion(new Build(), new T.Scene())
  tracks(motion)
  const strips = motion.scene.children.filter((o) => o.geometry?.attributes.ink)
  const paths = [
    ['ridgeCoaster', 506, 5],
    ['ridgeCart', 108, 4],
    ['ridgeTrain', 214, 4],
    ['ridgeRaft', 286, 7],
    ['ridgeCable', 96, 2],
    ['ridgeSled', 144, 7],
  ]
  assert.equal(strips.length, paths.length)
  let triangles = 0
  for (const [index, [id, samples, rails]] of paths.entries()) {
    const { geometry } = strips[index]
    const vertex = geometry.attributes.position
    const length = vertex.count / rails
    assert(Number.isInteger(length / 4))
    triangles += geometry.index.count / 3
    const start = trackPose(id, 0)
    for (const corner of [0, 2]) {
      const path = Array.from({ length: length / 4 }, (_, i) =>
        new T.Vector3().fromBufferAttribute(vertex, i * 4 + corner)
      )
      const lateral =
        (path[0].x - start.x) * Math.cos(start.heading) - (path[0].z - start.z) * Math.sin(start.heading)
      const rise = path[0].y - start.y
      const edge = new T.Line3(),
        closest = new T.Vector3()
      for (let j = 0; j <= samples; j++) {
        const p = trackPose(id, j / samples)
        const sample = new T.Vector3(
          p.x + lateral * Math.cos(p.heading),
          p.y + rise,
          p.z - lateral * Math.sin(p.heading)
        )
        let error = Infinity
        for (let i = 1; i < path.length; i++) {
          edge.set(path[i - 1], path[i]).closestPointToPoint(sample, true, closest)
          error = Math.min(error, closest.distanceToSquared(sample))
        }
        assert(error < 0.0151 ** 2, id + ' edge ' + j)
      }
    }
  }
  assert(triangles < 36000)
})

test('the rotating wheel has a single beam per spoke and every cabin stays on its crossbar', () => {
  const motion = new Motion(new Build(), new T.Scene())
  vehicles(motion)
  motion.init(lightUniforms(baked, 'ridge'))
  const rims = motion.scene.children.filter(
    (mesh) => mesh.position.y === wheel.y && mesh.position.x === wheel.x
  )
  assert.equal(rims.length, 2)
  assert(count(rims) < 1000)
  for (const time of [0, 3.7, 9.2, 32]) {
    motion.update(time, 0.016, wheel.x, wheel.z, 23, 0, false)
    for (const [side, frame] of rims.entries()) {
      const { extent, offset } = frame.geometry.attributes
      frame.updateMatrixWorld()
      let bars = 0
      for (let i = 0; i < extent.count; i++) {
        if (Math.abs(extent.getY(i) - 1.2) > 0.001) continue
        const anchor = new T.Vector3().fromBufferAttribute(offset, i)
        anchor.y += ((side ? 1 : -1) * extent.getY(i)) / 2
        assert(anchor.applyMatrix4(frame.matrixWorld).distanceTo(wheelSeat(bars++, time)) < 0.00001)
      }
      assert.equal(bars, wheel.buckets)
    }
  }
  const rides = new Rides()
  bindRides(motion, rides)
  const visible = (dx) => {
    motion.state.view = new T.Vector3(wheel.x + dx, wheel.y, wheel.z)
    motion.update(0, 0.016, wheel.x, wheel.z, 23, 0, false)
    return rims.map((mesh) => mesh.visible)
  }
  assert.deepEqual(visible(4), [true, true])
  rides.start('ridgeWheel')
  assert.deepEqual(visible(4), [true, false])
  assert.deepEqual(visible(-4), [false, true])
  assert.deepEqual(visible(0), [true, true])
  rides.stop()
  assert.deepEqual(visible(-4), [true, true])
})
