import assert from 'node:assert/strict'
import test from 'node:test'
import { standardBody } from '../src/avatar-models.ts'
import { flightBounds, planFlight } from '../src/core/flight.ts'
import { launchers } from '../src/core/items.ts'
import { collider, heightAt, JUMP, GRAVITY, overlaps } from '../src/rules.ts'
import { loadWorld } from './routes.mjs'

function running(overrides = {}) {
  return {
    pos: { x: 0, y: 0, z: 10 },
    motion: { x: 0, z: -6.1 },
    body: standardBody,
    yaw: 0,
    third: false,
    crouchBlend: 0,
    grounded: true,
    seated: false,
    inside: false,
    away: false,
    blocks: [],
    terrain: () => 0,
    aim: { from: { x: 0, y: 1.6, z: 10 }, dir: { x: 0, y: 0, z: -1 } },
    ...overrides,
  }
}

test('hand projectiles keep their aim and momentum controls during strafes, sprints and jumps', () => {
  for (const id of ['snowball', ...launchers]) {
    for (const third of [false, true]) {
      const g = running({ third, grounded: false, pos: { x: 0, y: 1.2, z: 10 }, motion: { x: 4.3, z: -4.3 } })
      const f = planFlight(g, id, 9)
      assert.equal(f.item, id)
      assert.ok(f.pos.y > 2)
      assert.ok(f.velocity.z < 0)
      assert.deepEqual(f, planFlight({ ...g, motion: undefined }, id, 9))
      assert.deepEqual(g.motion, { x: 4.3, z: -4.3 })
    }
  }
})
test('ground fireworks land on snow, outside the running lane, including at the jump apex', () => {
  for (const third of [false, true]) {
    for (const id of ['comet', 'fountain', 'crackers', 'fan', 'waterfall']) {
      for (const height of [0, 0.12, (JUMP * JUMP) / (2 * GRAVITY)]) {
        const g = running({ third, grounded: height === 0, pos: { x: 0, y: height, z: 10 } })
        const shot = planFlight(g, id, 11)
        assert.equal(shot.item, id)
        assert.equal(shot.pos.y, 0.013)
        const { solid, frame = [] } = flightBounds(shot)
        for (const box of [...frame, solid]) {
          for (let z = 10; z > 4; z -= 0.05) assert.equal(overlaps(box, 0, z, standardBody.radius), false, id)
        }
      }
    }
  }
})
test('moving throws can avoid a light strand but never go through a roof or wall', () => {
  const right = collider(1.32, 6.04, 0.6, 0.6, 0, 0, 3),
    left = collider(-1.32, 6.04, 0.6, 0.6, 0, 0, 3)
  const f = (o) => planFlight(running(o), 'comet', 17)
  assert.equal(f({ motion: undefined }).pos.x, 0)
  assert.ok(f({ motion: { x: 2, z: -4 } }).pos.x < 0)
  assert.ok(f({ blocks: [right] }).pos.x < 0)
  assert.ok(f({ blocks: [collider(1.32, 6.04, 0.6, 0.6, 0, 7, 8)] }).pos.x < 0)
  const strand = collider(0, 6.04, 6, 1, 0, 7, 8)
  const flight = f({ blocks: [strand] })
  assert.equal(flight.item, 'comet')
  assert(!overlaps(strand, flight.pos.x, flight.pos.z, 0.202))
  assert.equal(f({ blocks: [strand], motion: undefined }), 'overhead')
  assert.equal(f({ blocks: [collider(0, 6.04, 8, 5, 0, 7, 8)] }), 'overhead')
  const gap = f({ blocks: [right, left] })
  assert.equal(gap.item, 'comet')
  assert(Math.abs(gap.pos.x) > standardBody.radius + 0.18)
  assert.equal(f({ blocks: [right, left], motion: undefined }).pos.x, 0)
  assert.equal(f({ blocks: [collider(0, 8, 6, 0.5, 0, 0, 5)] }), 'blocked')
  assert.equal(f({ grounded: false, pos: { x: 0, y: 7, z: 10 } }), 'airborne')
  assert.equal(f({ seated: true }), 'seated')
  assert.equal(f({ inside: true }), 'indoor')
})

test('the garden entrance stays playable in both directions through the lantern line', () => {
  const blocks = loadWorld().blocks
  const g = running({ blocks, terrain: heightAt, third: true })
  for (const [x, z] of [
    [0, -6.1],
    [0, 6.1],
    [-6.1, 0],
    [6.1, 0],
    [4.31, -4.31],
    [-4.31, -4.31],
  ]) {
    g.motion = { x, z }
    for (let i = 0; i <= 60; i++) {
      g.pos.z = 12.09 - i / 10
      for (const id of ['sakura', 'comet', 'fountain', 'crackers', 'waterfall']) {
        const f = planFlight(g, id, 8)
        assert.equal(f.item, id, id + ' at z=' + g.pos.z + ' moving ' + x + ',' + z)
        const { solid, frame = [] } = flightBounds(f)
        // A player holding the same keys must be able to run past the prop.
        for (const box of [...frame, solid]) {
          for (let t = 0; t <= 1; t += 0.03)
            assert(!overlaps(box, x * t, g.pos.z + z * t, g.body.radius), id + ' blocks runner')
        }
        assert(Math.hypot(f.pos.x, f.pos.z - g.pos.z, f.pos.y - g.pos.y) < 6.5)
      }
    }
  }
})
