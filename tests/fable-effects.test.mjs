import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { collider } from '../src/rules.ts'
import { readFable } from '../src/core/fable.ts'
import { FableFireworks } from '../src/fable-fireworks.ts'
import { fableUses } from '../src/fable-plan.ts'
import { keepsakeItems } from '../src/keepsake-plan.ts'

const ids = keepsakeItems.map((item) => item.id).filter((id) => id.endsWith('3'))
function rig(options = {}) {
  const scene = new Scene(),
    camera = new PerspectiveCamera(55, 16 / 9, 0.047, 165)
  const show = new FableFireworks(scene, { uDay: { value: 0 } })
  const g = {
    pos: new Vector3(0, 0, 112),
    camera,
    tripod: { viewing: false },
    obstacles: () => [],
    renderer: { domElement: { height: 640 } },
    zone: 'town',
    indoors: false,
    away: false,
    ...options,
  }
  camera.position.copy(g.pos).add(new Vector3(0, 1.54, 0))
  camera.rotation.set(0.133, Math.PI, 0, 'YXZ')
  camera.updateMatrixWorld()
  return { g, show, mesh: scene.children[0], scene }
}
function samples(mesh) {
  const p = mesh.geometry.getAttribute('position')
  return p.array.slice(0, mesh.geometry.drawRange.count * 3)
}

test('all seven fireworks are replayable and preserve the original picture for another observer', () => {
  assert.equal(ids.length, 7)
  assert.deepEqual(ids.toSorted(), Object.keys(fableUses).sort())
  const local = rig(),
    remote = rig()
  remote.g.camera.rotation.set(-0.321, 0.102, 0, 'YXZ')
  const names = new Set()
  for (const id of ids) {
    local.show.clear()
    const plan = local.show.plan(local.g, id)
    assert.deepEqual(readFable(plan, local.g.pos), plan)
    assert.ok(!local.mesh.visible)
    assert.deepEqual(JSON.parse(JSON.stringify(plan)), plan)
    const name = local.show.play(local.g, id)
    names.add(name)
    local.show.update(local.g, 2.25)
    assert.equal(remote.show.replay(remote.g, plan, 2), name)
    remote.show.update(remote.g, 0.25)
    assert.deepEqual(remote.mesh.position, local.mesh.position)
    assert.ok(remote.mesh.quaternion.angleTo(local.mesh.quaternion) < 0.00001)
    assert.deepEqual(samples(remote.mesh), samples(local.mesh))
    assert.ok(remote.mesh.visible)
    remote.show.update(remote.g, 3)
    assert.ok(!remote.mesh.visible)
    assert.equal(remote.show.replay(remote.g, plan, 12), '')
    assert.equal(remote.show.replay(remote.g, { ...plan, size: NaN }, 0), '')
  }
  assert.equal(names.size, 7)
  assert.equal(local.scene.children.length, 1)
})

test('the full and low budgets frame the whole picture on wide and portrait screens', () => {
  const { g, show, mesh } = rig()
  const p = new Vector3()
  for (const [aspect, fov, low] of [
    [16 / 9, 55, false],
    [9 / 16, 79, true],
  ]) {
    g.camera.aspect = aspect
    g.camera.fov = fov
    g.camera.updateProjectionMatrix()
    g.lightMode = low
    for (const id of ids) {
      const plan = show.plan(g, id)
      if (typeof plan !== 'string') show.replay(g, plan, 0)
      for (let frame = 1; frame <= 52; frame++) {
        show.update(g, 0.1)
        mesh.updateMatrixWorld()
        const { geometry } = mesh,
          count = geometry.drawRange.count
        assert.ok(count < (low ? 800 : geometry.getAttribute('position').count), id)
        if (frame >= 14 && frame <= 38) assert.ok(count > 100, id)
        for (let i = 0; i < count; i += 4) {
          p.fromBufferAttribute(geometry.getAttribute('position'), i)
          assert.ok(p.length() <= 1.181, id)
          p.applyMatrix4(mesh.matrixWorld).project(g.camera)
          assert.ok(
            Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1 && p.z >= -1,
            [id, frame, p.x, p.y, p.z].join(' ')
          )
        }
      }
      assert.equal(mesh.geometry.drawRange.count, 0)
      assert.ok(!mesh.visible)
    }
  }
})

test('the reduced-motion picture holds still between the opening and closing fades', () => {
  const { g, show, mesh } = rig({ reduced: true })
  for (const id of ids) {
    show.play(g, id)
    show.update(g, 1.11)
    const points = samples(mesh)
    assert.ok(points.length > 300)
    show.update(g, 2.47)
    assert.deepEqual(samples(mesh), points)
    show.clear()
    assert.ok(!mesh.visible)
  }
})

test('miniatures stay on the near side of a wall and never become network launches', () => {
  const wall = collider(0, 112.57, 24, 0.14, 0, -15, 32)
  for (const context of [
    { indoors: true },
    { zone: 'dream' },
    { zone: 'tide', pos: new Vector3(0, -12, 112) },
    {},
  ]) {
    const { g, show, mesh } = rig({ ...context, obstacles: () => [wall] })
    for (const id of ids) {
      assert.match(show.plan(g, id), /袖珍灯影/)
      show.update(g, 2.42)
      mesh.updateMatrixWorld()
      assert.ok(mesh.visible && mesh.material.depthTest)
      const p = new Vector3()
      for (let i = 0; i < mesh.geometry.drawRange.count; i++) {
        p.fromBufferAttribute(mesh.geometry.getAttribute('position'), i).applyMatrix4(mesh.matrixWorld)
        assert.ok(p.z < wall.z - wall.d)
      }
    }
  }
  for (const context of [
    { indoors: true },
    { zone: 'dream' },
    { zone: 'tide', pos: new Vector3(0, -12, 112) },
  ]) {
    const { g, show } = rig(context)
    assert.match(show.plan(g, ids[0]), /袖珍灯影/)
  }
})

test('infinite meadow effects follow origin shifts and are cleared on returning home', () => {
  const { g, show, mesh } = rig({ zone: 'meadow', away: true, field: { ox: 104, oz: -10 } })
  assert.equal(typeof show.plan(g, ids[0]), 'string')
  show.update(g, 1.312)
  const start = mesh.position.clone()
  g.field.ox += 8
  g.pos.x -= 8
  g.camera.position.x -= 8
  show.update(g, 0.3)
  assert.ok(Math.abs(mesh.position.x - start.x + 8) < 1e-6)
  assert.ok(mesh.visible)
  g.away = false
  g.zone = 'town'
  show.update(g, 0.016)
  assert.ok(!mesh.visible)
})
