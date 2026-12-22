import test from 'node:test'
import assert from 'node:assert/strict'
import { CollisionGrid, heightAt } from '../src/rules.ts'
import { loadWorld } from './routes.mjs'
import { avatarModels, eyeHeight } from '../src/avatar-models.ts'
import { StarTrail, parcels, buds, inFocus, sightDistance, Stargazing } from '../src/core/trials.ts'
import { neutral, movePlayer } from '../src/core/movement.ts'
import { minThrow, hoopRadius, hoopCrossing, hoops, rangeSpot } from '../src/core/hoops.ts'
import { Timeline } from '../src/core/timeline.ts'
import { hits, fly, planFlight } from '../src/core/flight.ts'

const { blocks } = loadWorld()
const grid = new CollisionGrid()
const near = (p) => grid.near(blocks, p.x, p.z)

test('the ribbon route can be jumped on foot with every model at 30, 60 and 120 Hz', () => {
  for (const shape of Object.values(avatarModels))
    for (const fps of [30, 60, 120]) {
      const trail = new StarTrail()
      const start = parcels[0]
      const body = {
        pos: { ...start.world, y: 0, z: start.world.z - 2.56 },
        grounded: true,
        terrain: heightAt,
        away: false,
        velocity: { x: 0, y: 0 },
        speed: 0,
        vy: 0,
        crouching: false,
        heading: 0,
        grace: 0,
        jumpBuffer: 0,
        seated: null,
      }
      const events = []
      const step = (forward, jump, yaw) => {
        movePlayer(body, shape, { ...neutral(), forward, jump }, 1 / fps, near(body.pos), yaw, yaw, true)
        const event = trail.advance(body.pos, body.grounded, 1 / fps)
        if (event) events.push(event)
      }
      for (const [i, pad] of parcels.entries()) {
        const p = body.pos
        for (let j = 0; j < fps * 2; j++) {
          const x = p.x - pad.world.x,
            z = p.z - pad.world.z,
            yaw = Math.atan2(x, z)
          const arrived = Math.hypot(x, z) < 0.21
          step(arrived ? 0 : 1, i > 0 && j === 0, yaw)
          if (arrived && body.grounded && body.speed < 0.01) break
        }
        assert.equal(trail.current, i + 1, JSON.stringify({ fps, i, pad, p, events }))
        assert.ok(Math.abs(p.y - pad.y) < 0.01)
      }
      assert.deepEqual(
        events.map((e) => e.phase),
        ['start', ...Array(7).fill('step'), 'finish']
      )
      assert.equal(events.at(-1).elapsedMs, trail.bestMs)
      assert.equal(trail.advance({ ...start.world, y: 0 }, true, 0.01), undefined)
      assert.equal(trail.current, 0)
      assert.ok(trail.bestMs > 0)
    }
})

test('no free points for skips, side contact, teleporting, or touching a platform midair', () => {
  const pos = (i) => ({ ...parcels[i].world, y: parcels[i].y })
  const trail = new StarTrail()
  assert.equal(trail.advance(pos(2), true, 0.03), undefined)
  assert.equal(trail.advance(pos(0), true, 0.03).phase, 'start')
  assert.equal(trail.advance(pos(1), false, 0.03), undefined)
  assert.equal(trail.current, 1)
  assert.equal(trail.advance(pos(2), true, 0.03).phase, 'reset')
  assert.equal(trail.current, 0)
  trail.advance(pos(0), true, 0.03)
  assert.equal(trail.advance(pos(1), true, 0.03).phase, 'reset')
})

test('the ring sensor counts only a swept crossing in the clear centre, in either direction and from a distance', () => {
  for (const q of hoops) {
    const radius = 0.105
    const test = (height, sign, distance, side = 0) => {
      const p = {
        x: q.x + 0.012 * sign * q.s + q.c * side,
        z: q.z + 0.012 * sign * q.c - q.s * side,
        y: q.y + height,
      }
      const v = { x: sign * 15 * q.s, y: 0, z: sign * 15 * q.c }
      return hoopCrossing(p, v, 0.002, radius, distance)
    }
    assert.equal(test(0, 1, 4), q.id)
    assert.equal(test(0.42, -1, 4), q.id)
    assert.equal(test(0.493, 1, 4, 0.482), undefined)
    assert.equal(test(hoopRadius, -1, 4), undefined)
    assert.equal(test(0, 1, minThrow), undefined)
    assert.equal(test(0, 1, 1.35), undefined)
    assert.equal(hoopCrossing(q, { x: 0, y: 8, z: 0 }, 0.1, radius, 5), undefined)
    assert.ok(!hits(near(q), q.x, q.y, q.z, radius))
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24,
        dx = hoopRadius * Math.cos(a)
      assert.ok(hits(near(q), q.x + q.c * dx, q.y + hoopRadius * Math.sin(a), q.z - q.s * dx, radius), q.id)
    }
  }
})
test('throws from the marker clear every rim all the way from the hand, even on long frames', () => {
  for (const body of Object.values(avatarModels))
    for (const h of hoops)
      for (const dt of [0.008, 0.033, 0.086]) {
        const from = { ...rangeSpot, y: eyeHeight(body, 0) }
        const yaw = Math.atan2(from.x - h.x, from.z - h.z)
        const d = Math.hypot(h.x - from.x, h.y - from.y, h.z - from.z)
        const dir = { x: (h.x - from.x) / d, y: (h.y - from.y) / d, z: (h.z - from.z) / d }
        const flight = planFlight(
          {
            pos: { ...rangeSpot, y: 0 },
            aim: { from, dir },
            body,
            yaw,
            third: false,
            crouchBlend: 0,
            grounded: true,
            away: false,
            inside: false,
            seated: false,
            blocks,
            terrain: heightAt,
          },
          'snowball',
          2
        )
        assert.equal(typeof flight, 'object')
        const shot = { ...flight, distance: 0 }
        let contact
        for (let i = 0; i < 2 / dt && !contact; i++)
          contact = fly(
            shot,
            'snowball',
            dt,
            heightAt,
            (p, r) => hits(near(p), p.x, p.y, p.z, r),
            undefined,
            true
          )
        assert.equal(contact?.impact, h.id)
      }
})

test('perspective needs parallax, camera aim and a steady view, with one notification per alignment', () => {
  for (const b of buds)
    for (const body of Object.values(avatarModels)) {
      const state = new Timeline(),
        focus = new Stargazing()
      const p = { x: b.star.x + sightDistance * b.sn, z: b.star.z + sightDistance * b.cs, y: 0 }
      const from = { ...p, y: eyeHeight(body, 0) }
      const ray = (from) => {
        const { x, y, z } = b.star,
          d = Math.hypot(x - from.x, y - from.y, z - from.z)
        return { from, dir: { x: (x - from.x) / d, y: (y - from.y) / d, z: (z - from.z) / d } }
      }
      assert.ok(inFocus(ray(from), b))
      assert.ok(!inFocus(ray({ ...from, x: from.x + 1.2 * b.cs, z: from.z - 1.2 * b.sn }), b))
      assert.ok(!inFocus({ from, dir: { x: 0, y: -1, z: 0 } }, b))
      const view = ray(from)
      assert.equal(focus.advance(p, view, state, 0.523), undefined)
      focus.advance(p, undefined, state, 0.05)
      assert.equal(focus.held, 0)
      assert.equal(focus.advance(p, view, state, 0.332), undefined)
      assert.equal(focus.advance(p, view, state, 0.381), b.id)
      assert.equal(focus.advance(p, view, state, 1), undefined)
      state.apply([{ key: b.key, at: 0, count: 1 }])
      focus.reset()
      assert.equal(focus.advance(p, view, state, 1), undefined)
    }
})
