import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Backpack, boxes, supplies, suits, SLOT_COUNT, secrets } from '../src/inventory.ts'
import { Wonders } from '../src/wonders.ts'
import { Toys } from '../src/toys.ts'
import { lightUniforms } from '../src/lighting.ts'
import {
  FLOOR,
  LOFT,
  TOWER,
  CROUCH,
  BODY,
  CollisionGrid,
  ceiling,
  collider,
  heightAt,
  move,
  stride,
  support,
} from '../src/rules.ts'
import { loadWorld } from './routes.mjs'
import { model } from '../src/blocks.ts'

test('independently retired voxel meshes do not own the same WebGL buffers', () => {
  const material = new T.MeshBasicMaterial()
  const make = () => model(material, (p) => p.cube(0, 0, 0, 1, 0xffffff)).geometry
  const first = make(),
    second = make()
  assert.notEqual(first.index, second.index)
  for (const name of Object.keys(first.attributes))
    assert.notEqual(first.attributes[name], second.attributes[name])
  first.dispose()
  second.dispose()
  material.dispose()
})

test('backpack keeps one stack per item and restores only legitimately acquired gear', () => {
  const bag = new Backpack('{')
  assert.equal(bag.slots.length, SLOT_COUNT)
  assert.deepEqual(bag.slots.slice(0, 9), [
    null,
    'sakura',
    'comet',
    'fountain',
    'crackers',
    'sparkler',
    'lantern',
    'snowball',
    null,
  ])
  assert.equal(bag.dress('tide'), false)
  for (const suit of suits.slice(1, -1)) assert.ok(bag.dress(suit))
  assert.ok(bag.swap(bag.slots.indexOf('forest'), 0))
  assert.equal(bag.hand, 'forest')
  assert.ok(bag.swap(0, 21))
  assert.equal(bag.hand, null)
  assert.ok(!bag.swap(-1, 5) && !bag.swap(9, 36) && !bag.swap(1, 1))
  for (const i of [NaN, Infinity, 4.967]) assert.equal(bag.select(i), false)
  bag.select(-1)
  assert.equal(bag.selected, 8)
  bag.select(9)
  assert.equal(bag.selected, 0)
  bag.collect('ribbon', false)
  bag.collect('silver', false)
  bag.collect('stone', true)
  assert.equal(bag.slots[8], 'moonbell')
  for (const id of ['stone', 'silver', 'ribbon']) assert.ok(!bag.slots.includes(id))
  for (const id of ['clip', 'helium', 'flowers', 'crown']) assert.ok(bag.add(id))
  for (const secret of secrets) {
    assert.ok(bag.reveal(secret))
    assert.equal(bag.reveal(secret), false)
  }
  assert.ok(bag.slots.includes('shell'))
  assert.ok(bag.dress('tide'))
  for (const id of boxes) {
    for (let i = 0; i < supplies[id]; i++) assert.ok(bag.spend(id))
    assert.equal(bag.spend(id), false)
    assert.equal(bag.stock[id], 0)
  }
  bag.select(2)
  const copy = new Backpack(bag.encode(), new Set(['stone', 'silver', 'ribbon']))
  assert.equal(copy.encode(), bag.encode())
  copy.refill()
  assert.deepEqual(copy.stock, supplies)
  assert.equal(copy.hand, 'comet')
  const bad = new Backpack(
    JSON.stringify({
      slots: ['moonbell', 'spring', 'spring', '<b>', false, 'shell', 'ribbon', 'constructor', 'tide'],
      suit: 'tide',
      selected: 14,
      stock: { comet: -8, fountain: 40, crackers: 1.4, sakura: null },
      seen: ['bogus'],
    }),
    new Set(['stone'])
  )
  assert.deepEqual(bad.stock, { ...supplies, comet: 0 })
  assert.equal(bad.suit, 'berry')
  assert.equal(bad.selected, 0)
  assert.equal(bad.seen.size, 0)
  assert.ok(bad.slots.includes('stone'))
  for (const id of ['moonbell', 'shell', 'ribbon', 'tide', '<b>', 'constructor'])
    assert.ok(!bad.slots.includes(id))
  const owned = bad.slots.filter(Boolean)
  assert.equal(new Set(owned).size, owned.length)
})

test('the loft and the tower can each be climbed and descended step by step without jumping', () => {
  const w = loadWorld(),
    grid = new CollisionGrid()
  function walk(path, low, top) {
    const p = { x: path[0][0], z: path[0][1], y: low }
    function segment([x, z]) {
      const d = Math.hypot(x - p.x, z - p.z)
      const n = Math.ceil(d / 0.054)
      const vx = (x - p.x) / n,
        vz = (z - p.z) / n
      for (let j = 0; j < n; j++) {
        const blocks = grid.near(w.blocks, p.x, p.z)
        const old = p.y
        const floor = stride(p, vx, vz, true, false, blocks, heightAt)
        assert.ok(Math.abs(old - floor) < 0.227, 'unexpected height change ' + JSON.stringify(p))
        assert.ok(ceiling(p.x, p.z, floor, blocks) >= floor + BODY)
        assert.ok(Math.abs(floor - p.y) < 0.001)
      }
      assert.ok(Math.hypot(x - p.x, z - p.z) < 0.04, 'blocked at ' + JSON.stringify(p))
    }
    path.slice(1).forEach(segment)
    assert.ok(Math.abs(p.y - top) < 0.001)
    path.slice(0, -1).reverse().forEach(segment)
    assert.ok(Math.abs(p.y - low) < 0.001)
  }
  walk(
    [
      [6.084, -14.117],
      [6.084, -24.284],
      [0, -24.284],
    ],
    FLOOR,
    FLOOR + LOFT
  )
  walk(
    [
      [0, 49.77],
      [0, 53.4],
      [-4, 53.4],
      [-4, 61.4],
      [4, 61.4],
      [4, 53.4],
      [0, 53.4],
    ],
    0,
    TOWER.deck
  )
})

test('underpasses, low steps, crouching at a ledge and landing use the same solid bounds', () => {
  const low = collider(1, 0, 1, 4, 0, 1.508, 2.055)
  const p = { x: 0, z: 0, y: 0 }
  for (let i = 0; i < 20; i++) move(p, 0.051, 0, 0, [low])
  assert.ok(p.x < 0.18)
  for (let i = 0; i < 20; i++) move(p, 0.048, 0, 0, [low], CROUCH)
  assert.ok(p.x > 1)
  assert.equal(ceiling(p.x, p.z, 0, [low]), 1.508)
  assert.equal(support(p.x, p.z, 2.61, 0, [low]), 2.055)
  const step = collider(0, 0, 1, 1, 0, -0.1, 0.806)
  const floor = () => 0
  const point = { x: 0.821, z: 0, y: 0.806 }
  stride(point, 0.056, 0, true, true, [step], floor)
  assert.equal(point.x, 0.821)
  assert.equal(stride(point, 0.056, 0, true, false, [step], floor), 0)
  assert.ok(point.x > 0.86)
  const roof = collider(0, 0, 2, 2, 0, 2.061, 3)
  const curb = collider(1, 0, 1, 2, 0, 0, 0.22)
  const entry = { x: 0.15, z: 0, y: 0 }
  stride(entry, 0.064, 0, true, false, [roof, curb], floor)
  assert.deepEqual(entry, { x: 0.15, z: 0, y: 0 })
  stride(entry, 0.064, 0, true, true, [roof, curb], floor)
  assert.equal(entry.y, 0.22)
})

test('shoes follow the raised stone edging and return to the garden path', () => {
  const { blocks } = loadWorld()
  const grid = new CollisionGrid()
  const p = { x: 1.5, y: 0, z: 10.27 }
  let high = 0
  for (let i = 0; i < 36; i++) {
    stride(p, 0.043, 0, true, false, grid.near(blocks, p.x, p.z), heightAt)
    high = Math.max(high, p.y)
  }
  assert.ok(Math.abs(high - 0.095) < 0.0001)
  assert.ok(p.x > 2.9)
  assert.equal(p.y, 0)
})

function toyWorld() {
  const u = lightUniforms(
    { light: new Uint8Array(4), contact: new Uint8Array(1), occupancy: new Uint8Array(1) },
    false,
    true
  )
  const scene = new T.Scene()
  const toys = new Toys(scene, u)
  const sounds = [],
    particles = []
  toys.onSound = (cue, pan, volume) => {
    assert.ok(Math.abs(pan) <= 1 && volume >= 0 && volume <= 1)
    sounds.push(cue)
  }
  const camera = new T.PerspectiveCamera()
  camera.position.set(0, 1.53, 10)
  const g = {
    camera,
    time: 10,
    u,
    pos: new T.Vector3(0, 0, 10),
    yaw: 0,
    pitch: 0,
    crouchBlend: 0,
    grounded: true,
    build: loadWorld(),
    details: {
      dot(...a) {
        particles.push(a)
      },
    },
  }
  function tick(dt) {
    particles.length = 0
    g.time += dt
    toys.update(g, dt)
    for (const p of particles) assert.ok(p.slice(0, 4).every(Number.isFinite))
  }
  return { g, scene, toys, sounds, particles, tick }
}
test('fuses check clearances, placed props are solid and timed effects recycle all scene nodes', () => {
  const { g, toys, scene, sounds, tick, particles } = toyWorld()
  for (const flag of ['seated', 'indoors']) {
    g[flag] = true
    assert.ok(toys.launch(g, 'comet'))
    g[flag] = false
  }
  g.grounded = false
  assert.ok(toys.launch(g, 'crackers'))
  g.grounded = true
  g.build.blocks.push(collider(0, 9.04, 1, 0.07, 0, 0, 2))
  assert.ok(toys.launch(g, 'fountain'))
  g.build.blocks.pop()
  for (const id of ['sakura', 'comet', 'fountain', 'crackers']) {
    sounds.length = 0
    assert.equal(toys.launch(g, id), '')
    assert.equal(toys.blocks.length, 1)
    assert.equal(scene.children.length, 1)
    assert.ok(toys.launch(g, id))
    assert.equal(sounds[0], 'fuse')
    if (id === 'sakura' || id === 'comet') assert.ok(toys.active[0].travel > 12)
    let peak = 0
    for (let i = 0; i < 120; i++) {
      tick(0.063)
      peak = Math.max(peak, particles.length)
    }
    assert.ok(peak > 100, id)
    assert.equal(toys.active.length, 0)
    assert.equal(toys.blocks.length, 0)
    assert.equal(scene.children.length, 0)
    if (id === 'crackers') assert.equal(sounds.filter((s) => s === 'crackle').length, 14)
    else if (id === 'fountain') assert.ok(sounds.includes('gold'))
    else assert.deepEqual(sounds, ['fuse', 'lift', 'bloom'])
  }
  assert.ok(!toys.launch(g, 'comet'))
  toys.clear()
  assert.equal(scene.children.length + toys.blocks.length + toys.active.length, 0)
})

test('low fireworks clear the third-person silhouette and the fuse collision retires with the last pop', () => {
  const { g, toys, tick } = toyWorld()
  g.distance = 5.17
  for (const id of ['fountain', 'crackers']) {
    assert.equal(toys.launch(g, id), '')
    assert.ok(toys.active[0].pos.x > 1.16)
    if (id === 'crackers') {
      const w = toys.blocks[0].w
      for (let n = 0; n < 16; n++) tick(0.075)
      assert.ok(toys.blocks[0].w < w * 0.7)
      for (let n = 0; n < 18; n++) tick(0.075)
      assert.equal(toys.blocks.length, 0)
      assert.equal(toys.active[0].stage, 14)
    }
    toys.clear()
  }
  g.build.blocks.push(collider(1.31, 6.74, 0.12, 0.3, 0, 0, 1.69))
  assert.equal(toys.launch(g, 'fountain'), '')
  assert.equal(toys.active[0].pos.x, 0)
  toys.clear()
  g.build.blocks.push(collider(0.299, 10, 0.02, 0.3, 0, 0, 2.4))
  assert.equal(toys.launch(g, 'snowball'), '')
  assert.ok(toys.active[0].pos.x < 0.19)
})

test('snowballs cannot tunnel through a two-centimetre wall or miss the floor during a long frame', () => {
  const { g, toys, tick, sounds } = toyWorld()
  g.build.blocks = [collider(0, 8.011, 2, 0.02, 0, 0, 2.4)]
  assert.equal(toys.launch(g, 'snowball'), '')
  tick(0.086)
  tick(0.086)
  assert.equal(toys.active[0].stage, 1)
  assert.ok(toys.active[0].pos.z > 8.112)
  assert.deepEqual(sounds, ['throw', 'powder'])
  tick(0.68)
  assert.equal(toys.active.length, 0)
  g.build.blocks = []
  assert.equal(toys.launch(g, 'snowball'), '')
  for (let i = 0; i < 16 && !toys.active[0].stage; i++) tick(0.086)
  assert.equal(toys.active[0].stage, 1)
  assert.ok(toys.active[0].pos.y >= 0.109)
})

test('a rail stops aimed shots without triggering a target behind it', () => {
  const { g, toys, tick } = toyWorld()
  const rail = collider(0, 8.1, 2, 0.02, 0, 0, 3, false)
  const bell = Object.assign(collider(0, 6, 2, 0.85, 0, 0, 3), { impact: 'bell' })
  const hits = []
  toys.onHit = (id) => hits.push(id)
  g.build.blocks = [rail, bell]
  assert.equal(toys.launch(g, 'snowball'), '')
  tick(0.28)
  assert.equal(toys.active[0].stage, 1)
  assert.ok(toys.active[0].pos.z > 8.19)
  assert.deepEqual(hits, [])
  toys.clear()
  g.build.blocks = [bell]
  assert.equal(toys.launch(g, 'snowball'), '')
  tick(0.28)
  tick(0.17)
  assert.deepEqual(hits, ['bell'])
})

test('trial visits do not unlock gear, and repeated interactions cannot substitute for different jellyfish', () => {
  const g = { pack: new Backpack(), trialVisit: true, time: 12, pos: new T.Vector3(), worldX: 0, worldZ: 0 }
  const w = new Wonders()
  const meet = (id) => w.meet(g, { id, x: 0, y: 1, z: 0 })
  for (const id of ['jelly1', 'jelly2', 'jelly3', 'echo']) meet(id)
  assert.equal(g.pack.seen.size, 0)
  assert.ok(!g.pack.slots.includes('tide') && !g.pack.slots.includes('shell'))
  w.clear(true)
  g.trialVisit = false
  for (const id of ['jelly1', 'jelly1', 'jelly2']) meet(id)
  assert.equal(w.voices, 2)
  assert.equal(g.pack.seen.size, 0)
  meet('jelly3')
  assert.ok(g.pack.slots.includes('tide'))
  meet('echo')
  assert.ok(g.pack.slots.includes('shell'))
  meet('lamb4')
  assert.ok(!g.pack.seen.has('flock'))
  g.crouching = true
  meet('lamb4')
  assert.ok(g.pack.seen.has('flock'))
  meet('bell')
  g.time += 6
  meet('bell')
  meet('bell')
  assert.ok(!g.pack.seen.has('midbell'))
  meet('bell')
  assert.ok(g.pack.seen.has('midbell'))
})
