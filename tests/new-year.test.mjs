import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { loadWorld } from './routes.mjs'
import { collider, heightAt, overlaps, support, zoneAt, SHOW } from '../src/rules.ts'
import { Build } from '../src/blocks.ts'
import { planFlight, flightBounds } from '../src/core/flight.ts'
import { hangable, strands, hangingSite } from '../src/core/hanging.ts'
import { standardBody } from '../src/avatar-models.ts'
import { buildHanging, hangCounts } from '../src/fuses.ts'
import { readCommand, validCarry, emptyCarry } from '../src/core/events.ts'
import { Session } from '../src/core/session.ts'
import { Catalog, capabilities } from '../src/core/catalog.ts'
import { boxes, rockets, lanterns, trinkets } from '../src/core/items.ts'
import { freshResponse, respond } from '../src/core/tending.ts'
import { charges, stations, links, bursts, features } from '../src/core/new-year.ts'
import { paradeChains } from '../src/parade.ts'
import { midnight } from '../src/midnight.ts'
import { midnightAudio } from '../src/presentation/midnight-audio.ts'
import { joinStars } from '../src/wand-effects.ts'
import { lightUniforms } from '../src/lighting.ts'

const uniforms = () =>
  lightUniforms(
    { light: new Uint8Array(4), contact: new Uint8Array(1), occupancy: new Uint8Array(1) },
    'garden',
    true
  )
const terrain = () => 0
const eye = { x: 0, y: 1.5, z: 0 }
function ray(x, y, z) {
  const d = Math.hypot(x, y, z)
  return { from: eye, dir: { x: x / d, y: y / d, z: z / d } }
}

test('strands find rotated faces and soffits. Low, occupied, obstructed and top faces do not accept mounts', () => {
  const ceiling = collider(0, -2, 6, 5, 0.114, 3.57, 3.7)
  const wall = collider(0, -3, 4, 0.2, 0.58, 0, 4)
  const aimed = ray(0, 0.043, -1)
  const context = {
    body: standardBody,
    pos: { x: 0, y: 0, z: 0 },
    yaw: 0,
    crouchBlend: 0,
    inside: true,
    away: false,
    third: false,
    grounded: true,
    seated: false,
    terrain,
  }
  for (const id of hangable) {
    for (const [fixture, mount, aim] of [
      [wall, 'wall', ray(0, 0.24, -1)],
      [ceiling, 'ceiling', ray(0, 0.78, -1)],
    ]) {
      const board = { ...context, blocks: [fixture], aim }
      const flight = planFlight(board, id, 17)
      assert.equal(flight.mount, mount, id)
      if (mount === 'wall') assert.ok(Math.abs(flight.yaw - 0.58) < 0.0001)
      else assert.ok(Math.abs(flight.pos.y - 3.558) < 0.0001)
      const { solid } = flightBounds(flight)
      assert.ok(solid.lo > 0 && solid.hi <= 3.57)
      assert.equal(planFlight({ ...board, grounded: false }, id, 18), 'airborne')
      assert.equal(planFlight({ ...board, blocks: [fixture, solid], dynamic: [solid] }, id, 18), 'clearance')
      const blocked = collider(solid.x, solid.z, 0.27, 0.34, 0.231, 0.01, solid.lo + 0.117)
      assert.equal(planFlight({ ...board, blocks: [fixture, blocked] }, id, 18), 'clearance')
      const build = new Build()
      buildHanging(build.root, id, mount)
      const counts = hangCounts[id]
      assert.equal(counts[0], build.bricks.length)
      assert.equal(counts.at(-1), 0)
      for (let i = 1; i < counts.length; i++) {
        assert.ok(counts[i - 1] > counts[i])
        if (i < strands[id].bottom.length) assert.ok(strands[id].bottom[i] >= strands[id].bottom[i - 1])
      }
    }
  }
  const site = (aim, blocks, ground = terrain) => hangingSite('crackers', aim, eye, 0.32, 0, ground, blocks)
  assert.ok(site(aimed, [wall]).clear)
  assert.equal(site(aimed, [wall], () => 0.32).clear, false)
  assert.equal(site(ray(0, 0.13, -1), [collider(0, -8, 5, 0.25)]), undefined)
  assert.equal(site(ray(0, -0.3, -1), [collider(0, -2, 4, 2, 0, 0, 1)]), undefined)
  assert.equal(site(ray(0, 1, 0), [{ ...ceiling, lo: 3.07 }]).clear, false)
  assert.equal(site(aimed, [{ ...wall, solid: false }]), undefined)
  assert.equal(site(aimed, [collider(0, -2, 2, 0.1, 0.127, 0.01, 3), wall]).pos.z > -2, true)
})

test('launch, light and dress-up events keep only public fields and are validated by the shared catalogue', () => {
  const pos = { x: 0, y: 3, z: -1 }
  const flight = { item: 'rattler', seed: 421, pos, velocity: { x: 0, y: 0, z: 0 }, yaw: 0.1, mount: 'wall' }
  const m = { type: 'launch', flight }
  const tend = { type: 'tend', item: 'rattler', pos, seed: 421 }
  const s = new Session()
  s.commit(2, { type: 'join' }, 99)
  assert.deepEqual(s.commit(1, m, 100).event, m)
  assert.deepEqual(s.commit(2, { ...tend, extra: 'no' }, 102).event, tend)
  assert.equal(readCommand({ ...tend, item: 'wishlamp' }), undefined)
  assert.equal(readCommand({ ...tend, seed: -1 }), undefined)
  for (const change of [
    { mount: 'top' },
    { velocity: { x: 1, y: 0, z: 0 } },
    { item: 'milkfrog' },
    { item: 'sakura' },
  ]) {
    assert.equal(readCommand({ type: 'launch', flight: { ...flight, ...change } }), undefined)
  }
  const catalog = new Catalog()
  assert.ok(catalog.allows(tend, { x: 0, y: 0, z: 1 }))
  assert.ok(!catalog.allows(tend, { x: 0, y: 0, z: 11 }))
  const c = capabilities()
  assert.deepEqual(c.hangable, [...hangable])
  assert.equal(c.routing.tend, 'action')
  assert.deepEqual(c.tendables.length, 8)
  assert.equal(new Set(boxes).size, 44)
  for (const item of [...lanterns, ...trinkets, ...boxes]) assert.ok(c.items.includes(item))
  let t = 105
  for (const item of lanterns) {
    const next = s.commit(1, { type: 'use', item }, t++).event.carry
    assert.ok(next.lamp)
    assert.equal(next.lampStyle ?? 'lantern', item)
  }
  for (const item of trinkets)
    assert.equal(s.commit(1, { type: 'use', item }, t++).event.carry.lampStyle, 'moonstar')
  assert.deepEqual(s.commit(1, { type: 'use', item: 'moonstar' }, t++).event.carry, emptyCarry())
  assert.ok(!validCarry({ ...emptyCarry(), lampStyle: 'hare' }))
  assert.ok(!validCarry({ ...emptyCarry(), lamp: true, lampStyle: 'lion' }))
})

test('frog sings once, fox wand fills the paw, and only four stars by one player close a line', () => {
  const song = respond('milkfrog', 2, freshResponse(), 'mic')
  assert.equal(song.sang, true)
  assert.equal(respond('milkfrog', 3, song, 'tap'), undefined)
  assert.equal(respond('milkfrog', 5, freshResponse(), 'tap'), undefined)
  assert.equal(respond('pawprint', 1, freshResponse(), 'foxwand').taps, 3)
  assert.equal(respond('wishlamp', 0.7, freshResponse(), 'tap'), undefined)
  const shots = []
  const fire = (shooter, i) => {
    const q = { id: 'skywriter', shooter, remote: true, pos: new T.Vector3(i, i % 2, -4), age: 0 }
    shots.push(q)
    return joinStars(q, shots)
  }
  for (let i = 0; i < 4; i++) {
    for (const q of shots) q.age += 2.28
    if (i === 2) assert.equal(fire('other', 4), false)
    assert.equal(fire('me', i), i === 3)
  }
  assert.equal(shots[2].stroke.index, 0)
  assert.equal(shots[2].stroke.end, undefined)
  assert.equal(shots.filter((q) => q.stroke.end !== undefined).length, 4)
  assert.deepEqual(shots.at(-1).stroke.close.toArray(), [-3, -1, 0])
})

test('midnight has a clear path for every stand, one packet batch and reversible clock-based ignition', () => {
  const { blocks } = loadWorld()
  assert.equal(stations.length, 83)
  assert.equal(charges.length, links * stations.length)
  for (const p of stations) {
    assert.equal(zoneAt(p.x, p.z), p.zone)
    const floor = support(p.x, p.z, p.y, heightAt(p.x, p.z), blocks, 0.046, 0.1)
    assert.ok(Math.abs(floor - p.y) < 0.046, 'support ' + p.x + ',' + p.z)
    assert.ok(blocks.some((b) => b.hi === p.y + 0.36 && Math.hypot(b.x - p.x, b.z - p.z) < 0.001))
    const other = blocks.filter(
      (b) =>
        b.solid &&
        b.lo < p.y + 5.3 &&
        b.hi > p.y + 0.046 &&
        Math.hypot(b.x - p.x, b.z - p.z) > 0.1 &&
        overlaps(b, p.x, p.z, 0.49)
    )
    assert.deepEqual(other, [], p.zone + ' ' + p.x + ',' + p.z)
  }
  for (const list of [features, charges, bursts]) {
    assert.ok(list.length)
    assert.ok(list.every((q, i) => q.t >= 0 && q.t < SHOW && (!i || q.t >= list[i - 1].t)))
  }
  assert.deepEqual(new Set(features.map((f) => f.id)), new Set(rockets))
  assert.ok(features.every((f) => f.scale > 1.6 && f.id !== 'milkfrog'))
  const scene = new T.Scene(),
    u = uniforms(),
    step = paradeChains(scene, u)
  assert.equal(scene.children.length, 1)
  const [linksMesh] = scene.children,
    full = linksMesh.geometry.instanceCount
  for (const t of [-0.1, 0, 7, 18, 31, 24, 0.33, -0.1]) {
    step(t)
    const remaining = charges.filter((q) => q.t > t).length
    assert.equal(linksMesh.visible, remaining > 0)
    assert.equal(linksMesh.geometry.instanceCount, remaining * (full / charges.length))
  }
  u.uMeadow.value = 1
  step(-1)
  assert.equal(linksMesh.visible, false)
})

test('show geometry seeks deterministically, limits load and skips age-out audio on tab return', () => {
  const u = uniforms()
  let n, xyz
  const draw = midnight(u, (x, y, z, size, col, alpha) => {
    n++
    xyz += x + 2 * y + 3 * z + size + col[0] + alpha
  })
  const run = (t, low = false, reduced = false) => {
    n = 0
    xyz = 0
    u.uFlash.value.set(0, 0, 0)
    draw(t, low, reduced)
    assert.ok(Number.isFinite(xyz))
    return [n, xyz]
  }
  u.uHero.value.set(8, 0, 4)
  const before = run(4.886)
  assert.ok(before[0] > 100)
  assert.ok(run(4.886, true, true)[0] < before[0])
  run(26.318)
  assert.deepEqual(run(4.886), before)
  for (const [x, z] of [
    [8, 4],
    [0, 47],
    [43, 0],
    [-36, 1],
  ]) {
    u.uHero.value.set(x, 0, z)
    for (let i = 0; i < SHOW * 5; i++) assert.ok(run(i / 5)[0] < 23000)
  }
  const audio = midnightAudio()
  const cues = []
  const hear = (id, dx, dz, gain) => {
    assert.ok(gain > 0 && gain <= 1)
    cues.push(id)
  }
  audio(-0.1, 0.148, 0, -12, false, hear)
  assert.equal(cues.length, new Set(cues).size)
  assert.ok(cues.includes('crackle'))
  const n1 = cues.length
  audio(0.148, 0.148, 0, -12, false, hear)
  assert.equal(cues.length, n1)
  cues.length = 0
  audio(0.148, SHOW - 0.32, 0, -12, false, hear)
  assert.deepEqual(cues, [])
  audio(-0.05, 0.148, 0, -12, true, hear)
  assert.ok(!cues.includes('crackle'))
})
