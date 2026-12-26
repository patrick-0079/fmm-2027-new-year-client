import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Trinkets } from '../src/trinkets.ts'
import { avatarModels } from '../src/avatar-models.ts'
import { collider } from '../src/rules.ts'

const all = ['hare', 'kite', 'fish', 'comet', 'wheel', 'jelly', 'whale']
function fixture(first = false, compact = false) {
  const scene = new T.Scene()
  const body = compact ? avatarModels.mugi : avatarModels.lumi
  const camera = new T.PerspectiveCamera(53.5, compact ? 9 / 16 : 16 / 9, 0.047, 165)
  camera.position.set(0, body.eye, first ? 0 : 4)
  camera.updateMatrixWorld()
  const actor = new T.Group()
  actor.visible = !first
  const g = {
    body,
    camera,
    compact,
    lightMode: compact,
    hero: { root: actor },
    rides: { active: null },
    dreamBook: { riding: false },
    grounded: true,
    speed: 2.1,
    crouchBlend: 0,
    pos: new T.Vector3(),
    terrain: () => 0,
    nearby: () => [],
    seated: null,
    tripod: { viewing: false, lens: camera },
    pack: { hand: null },
    reduced: false,
    hideActor: false,
    takingPhoto: false,
  }
  return { g, scene, toys: new Trinkets(scene, {}) }
}
function snapshot(node) {
  const state = []
  node.updateMatrixWorld(true)
  node.traverse((child) => {
    state.push(child.visible, ...child.matrixWorld.elements)
    if (child instanceof T.Mesh) state.push(child.geometry.instanceCount)
  })
  assert.ok(state.every((v) => typeof v === 'boolean' || Number.isFinite(v)))
  return state
}

test('trinkets stay lazy, reuse one bounded batched effect and dispose geometry when switched', () => {
  const { g, scene, toys } = fixture()
  for (let i = 0; i < 100; i++) toys.update(g, null, 1 / 60)
  assert.equal(scene.children.length, 0)
  for (const id of all) {
    toys.update(g, id, 1 / 60)
    const root = scene.children[0]
    assert.equal(root.name, 'trinket-' + id)
    assert.ok(root.visible)
    assert.ok(root.children.length <= 4)
    const initial = snapshot(root)
    let released = 0
    for (const child of root.children) child.geometry.addEventListener('dispose', () => released++)
    for (let k = 0; k < 4; k++) {
      toys.play(g, id)
      for (let j = 0; j < 210; j++) {
        toys.update(g, id, 1 / 60)
        assert.equal(scene.children.length, 1)
        assert.equal(scene.children[0], root)
        assert.ok(root.children.at(-1).geometry.instanceCount <= 48)
        if (j === 73) assert.notDeepEqual(snapshot(root), initial)
      }
    }
    assert.deepEqual(g.pos.toArray(), [0, 0, 0])
    assert.deepEqual(g.hero.root.position.toArray(), [0, 0, 0])
    assert.equal(released, 0)
    toys.update(g, null, 0)
    assert.equal(released, root.children.length)
    assert.equal(scene.children.length, 0)
  }
  toys.dispose()
  toys.dispose()
})

test('first-person play stays off the reticle on narrow or wide displays and respects the lens and vehicles', () => {
  for (const compact of [true, false]) {
    const { g, scene, toys } = fixture(true, compact)
    for (const id of all) {
      toys.play(g, id)
      toys.update(g, id, 0.77)
      const root = scene.children[0]
      snapshot(root)
      assert.ok(root.visible)
      const center = root.position.clone().project(g.camera)
      assert.ok(center.x < -0.25 && center.x > -0.92)
      assert.ok(Math.abs(center.y) < 0.759)
      const normal = root.scale.x
      g.nearby = () => [collider(0, -0.44, 3, 0.1, 0, 0, 3)]
      toys.update(g, id, 0.01)
      assert.ok(root.scale.x < normal)
      g.nearby = () => []
      for (const [owner, key, value] of [
        [g, 'takingPhoto', true],
        [g.pack, 'hand', 'camera'],
        [g, 'seated', {}],
        [g.rides, 'active', 'skyShip'],
        [g, 'hideActor', true],
        [g.dreamBook, 'riding', true],
      ]) {
        const old = owner[key]
        owner[key] = value
        toys.update(g, id, 0.01)
        assert.equal(root.visible, false)
        owner[key] = old
      }
      g.hero.root.visible = true
      g.takingPhoto = true
      g.tripod.viewing = true
      toys.update(g, id, 0.01)
      assert.equal(root.visible, true)
      g.hero.root.visible = g.takingPhoto = g.tripod.viewing = false
    }
    toys.dispose()
  }
})

test('reduced motion uses static activation cues and the movement trail resets on a teleport', () => {
  const { g, scene, toys } = fixture()
  g.reduced = true
  for (const id of all) {
    toys.play(g, id)
    toys.update(g, id, 0.092)
    const first = snapshot(scene.children[0])
    toys.update(g, id, 0.597)
    assert.deepEqual(snapshot(scene.children[0]), first)
  }
  g.reduced = false
  toys.update(g, 'comet', 0.033)
  for (let j = 0; j < 14; j++) {
    g.pos.x += 0.184
    g.hero.root.position.copy(g.pos)
    toys.update(g, 'comet', 0.047)
  }
  const trail = scene.children[0].children.at(-1)
  assert.ok(trail.visible && trail.geometry.instanceCount >= 8)
  g.pos.set(62, 0, 34)
  g.hero.root.position.copy(g.pos)
  toys.update(g, 'comet', 0.02)
  assert.equal(trail.visible, false)
  toys.dispose()
})
