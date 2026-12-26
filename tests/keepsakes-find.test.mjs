import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene } from 'three'
import { avatarModels } from '../src/avatar-models.ts'
import { Build } from '../src/blocks.ts'
import { Motion } from '../src/district.ts'
import { chapters, Passport } from '../src/core/passport.ts'
import { actionScope } from '../src/core/scene-events.ts'
import { nearestAction } from '../src/core/seats.ts'
import { keepsakeItems, isKeepsake } from '../src/keepsake-plan.ts'
import { keepsakes, drawKeepsake } from '../src/keepsakes.ts'
import { landZones, zoneAt, onMap, CollisionGrid, fitsHull, heightAt, support, stride } from '../src/rules.ts'
import { loadWorld } from './routes.mjs'

const world = loadWorld()
const grid = new CollisionGrid()
const zones = {
  hare: 'garden',
  kite: 'town',
  fish: 'courage',
  comet: 'hill',
  wheel: 'ridge',
  jelly: 'tide',
  whale: 'dream',
}

test('each chapter has three distinct physical finds, with a matching model, hint and action in the correct district', () => {
  assert.equal(keepsakeItems.length, 21)
  assert.equal(new Set(keepsakeItems.map((a) => a.name)).size, 21)
  assert.equal(new Set(keepsakeItems.map((a) => a.id)).size, 21)
  assert.equal(world.actions.filter((a) => isKeepsake(a.id)).length, 21)
  assert.ok(!isKeepsake('keepsakeFake'))
  for (const page of chapters) {
    const goals = page.goals.filter((a) => a.kind === 'find')
    assert.equal(goals.length, 3)
    for (const { id, hint, name } of goals) {
      const item = keepsakeItems.find((a) => a.id === id)
      const action = world.actions.find((a) => a.id === id)
      assert.ok(item && action && isKeepsake(id), id)
      assert.equal(actionScope(id), 'personal')
      assert.equal(item.group, page.id)
      assert.equal(item.zone, zones[page.id])
      assert.equal(zoneAt(item.x, item.z), item.zone)
      assert.ok(onMap(item.x, item.z))
      assert.equal(item.name, name)
      assert.equal(item.hint, hint)
      assert.ok(hint.length && action.title.includes(name))
      assert.ok(Math.hypot(action.x - item.x, action.z - item.z) < 0.001)
      assert.ok(action.y > item.y && action.y - item.y < 1)
      const model = new Build()
      drawKeepsake(model.root, id)
      assert.ok(model.bricks.length >= 8, id)
    }
  }
})

// world.test.mjs floods the complete map. Exercise the last metre separately
// for all bodies, including approaching a find and backing away again.
function approach({ id, x, y, z }, body, yaw) {
  const p = { x, y, z }
  for (let j = 1; j <= 40; j++) {
    const r = Math.min(j, 40 - j) * 0.05
    const u = x + r * Math.sin(yaw),
      v = z + r * Math.cos(yaw)
    const near = grid.near(world.blocks, u, v)
    const floor = stride(p, u - p.x, v - p.z, true, false, near, heightAt, false, body)
    if (Math.hypot(p.x - u, p.z - v, p.y - floor) > 0.002) return false
    if (j === 20 && nearestAction(world.actions, p, yaw, false)?.id !== id) return false
  }
  return Math.abs(p.y - y) < 0.002
}

test('all body sizes can stand on each find and target it from a walkable approach', () => {
  for (const body of Object.values(avatarModels))
    for (const item of keepsakeItems) {
      const { x, y, z, id } = item
      const near = grid.near(world.blocks, x, z)
      const msg = body.name + ' ' + id
      assert.ok(fitsHull(x, z, y, near, body), msg)
      assert.ok(Math.abs(support(x, z, y, heightAt(x, z), near, 0.002, body.radius) - y) < 0.002, msg)
      assert.ok(
        Array.from({ length: 16 }, (_, i) => (Math.PI * i) / 8).some((angle) => approach(item, body, angle)),
        msg
      )
    }
})

test('collected models and prompts disappear for this passport and remain gone on reload', () => {
  const passport = new Passport()
  for (const zone of landZones) {
    const m = new Motion(new Build(), new Scene())
    keepsakes(m, zone)
    m.init({})
    m.state.collected = passport.collected
    assert.equal(m.scene.children.length, 3)
    for (const a of m.b.actions) {
      m.update(1, 0.016, a.x, a.z, 0, 0, false)
      const mesh = m.scene.children.find((o) => o.position.x === a.x && o.position.z === a.z)
      assert.ok(mesh?.visible, a.id)
      assert.ok(mesh.geometry.instanceCount > 16)
      mesh.updateMatrix()
      assert.ok(mesh.matrix.elements.every(Number.isFinite))
      assert.equal(nearestAction(m.b.actions, a, 0, false, passport.collected)?.id, a.id)
      assert.ok(passport.collect(a.id))
      assert.ok(!passport.collect(a.id))
      m.update(2, 0.016, a.x, a.z, 0, 0, true)
      assert.ok(!mesh.visible)
      assert.notEqual(nearestAction(m.b.actions, a, 0, false, passport.collected)?.id, a.id)
    }
    const reloaded = new Passport()
    reloaded.restore(passport.save())
    m.state.collected = reloaded.collected
    for (const a of m.b.actions) {
      m.update(3, 0.016, a.x, a.z, 0, 0, false)
      assert.ok(m.scene.children.every((o) => !o.visible))
    }
  }
  assert.equal(passport.collected.size, 21)
  for (const { id } of chapters) assert.equal(passport.progress(id), 3)
})
