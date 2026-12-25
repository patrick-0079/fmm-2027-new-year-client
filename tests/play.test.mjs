import { isPicture } from '../src/core/items.ts'
import { voices } from '../src/picture-show.ts'
import { Session } from '../src/core/session.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import {
  Backpack,
  boxes,
  rockets,
  fuses,
  isDisplay,
  isLauncher,
  launchers,
  SLOT_COUNT,
  secrets,
} from '../src/inventory.ts'
import { suits } from '../src/wardrobe.ts'
import { reach as rocketReach, shellHeight } from '../src/shells.ts'
import { fuses as plans } from '../src/fuses.ts'
import { Wonders } from '../src/wonders.ts'
import { Toys } from '../src/toys.ts'
import { lightUniforms } from '../src/lighting.ts'
import {
  FLOOR,
  THIRD,
  HOUSE_Z,
  TOWER,
  origins,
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
import { Build, model } from '../src/blocks.ts'
import { heldModel } from '../src/apparel.ts'

test('tide fan has no overlapping coplanar faces on either side of its folds or tassel', () => {
  const build = new Build()
  heldModel(build.root, 'tidefan')
  const { bricks } = build
  assert.ok(bricks.length > 0)
  const axes = [
    ['x', 'w'],
    ['y', 'h'],
    ['z', 'd'],
  ]
  for (const [i, a] of bricks.entries()) {
    assert.equal(a.angle, 0, 'the face check assumes axis-aligned bricks in hand space')
    for (let j = 0; j < i; j++) {
      const b = bricks[j]
      for (const [key, size] of axes) {
        // Faces that only share an edge cannot compete for the same pixels.
        if (axes.some(([k, s]) => k !== key && Math.abs(a[k] - b[k]) >= (a[s] + b[s]) / 2 - 1e-6)) continue
        for (const side of [-0.5, 0.5]) {
          const gap = Math.abs(a[key] - b[key] + side * (a[size] - b[size]))
          assert.ok(gap > 1e-6, `bricks ${i} and ${j} overlap on ${key}`)
        }
      }
    }
  }
})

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
  assert.equal(bag.wardrobe.wearSet('tide'), false)
  for (const suit of suits.slice(1, -1)) assert.ok(bag.wardrobe.wearSet(suit))
  assert.ok(bag.swap(bag.slots.indexOf('camera'), 0))
  assert.equal(bag.hand, 'camera')
  assert.ok(bag.swap(0, SLOT_COUNT - 1))
  assert.equal(bag.hand, null)
  assert.ok(!bag.swap(-1, 5) && !bag.swap(9, SLOT_COUNT) && !bag.swap(1, 1))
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
  for (const id of ['helium', 'flowers']) assert.ok(bag.add(id))
  for (const id of ['clip', 'crown', ...suits]) assert.equal(bag.add(id), false)
  for (const id of ['clip', 'crown']) assert.ok(bag.wardrobe.toggle(id))
  for (const secret of secrets) {
    assert.ok(bag.reveal(secret))
    assert.equal(bag.reveal(secret), false)
  }
  assert.ok(bag.slots.includes('shell'))
  assert.ok(bag.wardrobe.wearSet('tide'))
  for (const id of boxes) assert.ok(bag.slots.includes(id))
  bag.select(2)
  const copy = new Backpack(bag.encode(), new Set(['stone', 'silver', 'ribbon']))
  assert.equal(copy.encode(), bag.encode())
  assert.ok(!('stock' in JSON.parse(copy.encode())))
  assert.equal(copy.hand, 'comet')
  const bad = new Backpack(
    JSON.stringify({
      slots: ['moonbell', 'spring', 'spring', '<b>', false, 'shell', 'ribbon', 'constructor', 'tide'],
      wardrobe: { look: { top: 'tide' } },
      selected: 14,
      seen: ['bogus'],
    }),
    new Set(['stone'])
  )
  assert.equal(bad.stock, undefined)
  assert.ok(bad.slots.includes('comet'))
  assert.equal(bad.wardrobe.suit, 'berry')
  assert.equal(bad.selected, 0)
  assert.equal(bad.seen.size, 0)
  assert.ok(bad.slots.includes('stone'))
  for (const id of ['moonbell', 'shell', 'ribbon', 'tide', '<b>', 'constructor'])
    assert.ok(!bad.slots.includes(id))
  const owned = bad.slots.filter(Boolean)
  assert.equal(new Set(owned).size, owned.length)
})

test('camera equip preserves the other items and selected slot across reload', () => {
  const pack = new Backpack(JSON.stringify({ slots: ['comet', null, null, 'sakura'], selected: 3 }))
  assert.equal(pack.hand, 'sakura')
  assert.equal(pack.slots[0], 'comet')
  assert.equal(pack.equip('tide'), false)
  const original = pack.slots.filter(Boolean).sort()
  assert.ok(pack.equip('camera'))
  assert.equal(pack.hand, 'camera')
  assert.equal(pack.selected, 1)
  assert.ok(!pack.slots[8])
  assert.ok(!pack.equip('camera'))
  const copy = new Backpack(pack.encode())
  assert.equal(copy.hand, 'camera')
  for (const id of [...boxes, 'camera']) {
    copy.equip(id)
    assert.equal(copy.hand, id)
    assert.deepEqual(copy.slots.filter(Boolean).sort(), original)
  }
  assert.equal(JSON.parse(copy.encode()).stock, undefined)
})

test('both flights in the cottage and all three tower flights can each be climbed and descended step by step without jumping', () => {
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
      [6.084, HOUSE_Z - 1.117],
      [6.084, HOUSE_Z - 11.284],
      [0, HOUSE_Z - 11.284],
      [-6.08, HOUSE_Z - 11.284],
      [-6.08, HOUSE_Z - 1.63],
      [-2.15, HOUSE_Z - 1.63],
      [-2.15, HOUSE_Z - 6],
      [0, HOUSE_Z - 6],
    ],
    FLOOR,
    FLOOR + THIRD
  )
  walk(
    [
      [0, origins.town.z - TOWER.z - 7.63],
      [0, origins.town.z - TOWER.z - 4],
      [-4, origins.town.z - TOWER.z - 4],
      [-4, origins.town.z - TOWER.z + 4],
      [4, origins.town.z - TOWER.z + 4],
      [4, origins.town.z - TOWER.z - 4],
      [0, origins.town.z - TOWER.z - 4],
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
    'garden',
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
  g.pos.y = 4
  assert.match(toys.launch(g, 'crackers'), /离地太高/)
  g.pos.y = 0
  g.grounded = true
  g.build.blocks.push(collider(0, 9.04, 1, 0.07, 0, 0, 2))
  assert.ok(toys.launch(g, 'fountain'))
  g.build.blocks.pop()
  // Even with a clear path at hand height, the low garland at z=6.62 is overhead.
  assert.match(toys.launch(g, 'fountain'), /空地/)
  g.camera.position.z = g.pos.z = 11.09
  for (const id of boxes.filter((id) => id !== 'sparkler')) {
    sounds.length = 0
    assert.equal(toys.launch(g, id), '', id)
    assert.equal(
      toys.blocks.length,
      isLauncher(id) ? 0 : id === 'waterfall' ? 5 : id === 'pinwheel' ? 3 : 1,
      id
    )
    assert.equal(scene.children.length, 1)
    // A second box cannot occupy the same launch pad. Handhelds don't need a pad.
    if (!isLauncher(id)) assert.ok(toys.launch(g, id))
    assert.equal(sounds[0], isLauncher(id) ? 'shoot' : 'fuse')
    let peak = 0
    for (let i = 0; i < 194; i++) {
      tick(0.063)
      peak = Math.max(peak, particles.length)
    }
    assert.ok(peak > 100, id)
    assert.equal(toys.active.length, 0, id)
    assert.equal(toys.blocks.length, 0, id)
    assert.equal(scene.children.length, 0)
    if (fuses.includes(id))
      assert.equal(
        sounds.filter(
          (s) =>
            s ===
            ({ doublekick: 'kick', thunder: 'double', salute: 'roll', bamboo: 'knock' }[id] ?? 'crackle')
        ).length,
        plans[id].beats.length
      )
    else if (id === 'fountain') assert.ok(sounds.includes('gold'))
    else if (id === 'wheel') assert.ok(sounds.includes('wheel'))
    else if (isLauncher(id))
      assert.deepEqual(sounds, [
        'shoot',
        {
          confetti: 'paper',
          meteor: 'ice',
          mic: 'sing',
          tidefan: 'swirl',
          snap: 'crackle',
          treasure: 'paper',
        }[id] ?? 'twinkle',
      ])
    else if (isDisplay(id)) assert.ok(sounds.length >= 6, id)
    else if (isPicture(id)) assert.deepEqual(sounds, ['fuse', 'lift', ...voices[id].map(([, s]) => s)])
    else
      assert.deepEqual(sounds, ['fuse', 'lift', id === 'frost' ? 'ice' : id === 'peony' ? 'petals' : 'bloom'])
  }
  for (const id of ['stardust', 'snowball']) for (let i = 0; i < 20; i++) assert.equal(toys.launch(g, id), '')
  assert.equal(toys.active.length, 10)
  assert.equal(scene.children.length, 10)
  assert.ok(toys.active.every((q) => q.id === 'snowball'))
  toys.clear()
  assert.ok(!toys.launch(g, 'comet'))
  toys.clear()
  assert.equal(scene.children.length + toys.blocks.length + toys.active.length, 0)
})

test('low fireworks clear the third-person silhouette and the fuse collision retires with the last pop', () => {
  const { g, toys, tick } = toyWorld()
  g.distance = 5.17
  g.pos.z = 11.09
  for (const id of ['fountain', 'crackers']) {
    assert.equal(toys.launch(g, id), '', id)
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
  g.build.blocks.push(collider(1.31, 7.83, 0.12, 0.3, 0, 0, 1.69))
  assert.equal(toys.launch(g, 'fountain'), '')
  assert.equal(toys.active[0].pos.x, 0)
  toys.clear()
  g.pos.z = 10
  g.build.blocks.push(collider(0.299, 10, 0.02, 0.3, 0, 0, 2.4))
  assert.equal(toys.launch(g, 'snowball'), '')
  assert.ok(toys.active[0].pos.x < 0.19)
})

test('all rockets travel straight up on every heading and never pass through a thin roof', () => {
  const { g, toys, sounds, tick } = toyWorld()
  for (const [i, id] of rockets.entries()) {
    g.yaw = i * 1.239
    g.build.blocks = [
      collider(
        -Math.sin(g.yaw) * rocketReach,
        10 - Math.cos(g.yaw) * rocketReach,
        0.1,
        0.1,
        0,
        12.891,
        12.895
      ),
    ]
    assert.match(toys.launch(g, id), /遮挡/)
    g.build.blocks = []
    assert.equal(toys.launch(g, id), '', id)
    const q = toys.active[0],
      origin = q.pos.clone()
    let y0 = origin.y
    for (let k = 0; k < 135; k++) {
      tick(1 / 60)
      const p = q.mesh.position
      assert.equal(p.x, origin.x)
      assert.equal(p.z, origin.z)
      assert.equal(Math.abs(q.mesh.rotation.x), 0)
      assert.ok(p.y >= y0)
      y0 = p.y
      if (q.stage === 2) assert.equal(p.y, origin.y + shellHeight(1))
    }
    assert.equal(q.stage, 2)
    assert.equal(q.mesh.visible, false)
    assert.ok(sounds.includes('lift'))
    assert.equal(toys.blocks.length, 0)
    toys.clear()
  }
})

test('each firecracker removes whole charges, without scaling or moving any survivor', () => {
  const { g, toys, tick } = toyWorld()
  g.build.blocks = []
  for (const id of fuses) {
    g.yaw = 0
    assert.equal(toys.launch(g, id), '', id)
    const q = toys.active[0]
    const { counts, beats, delay } = plans[id]
    const { geometry } = q.mesh
    const origin = q.mesh.position.clone()
    const initial = geometry.attributes.offset.array.slice()
    const shape = geometry.attributes.extent.array.slice()
    assert.equal(geometry.instanceCount, counts[0])
    tick(0.317)
    g.yaw = Math.PI / 2
    assert.equal(toys.launch(g, id), '', id)
    const second = toys.active[1]
    assert.notEqual(geometry, second.mesh.geometry)
    tick(0.104)
    assert.equal(q.stage, 1)
    assert.equal(second.mesh.geometry.instanceCount, counts[0])
    for (let i = 1; i <= beats.length; i++) {
      if (i > 1) tick(delay)
      assert.equal(q.stage, i)
      assert.equal(geometry.instanceCount, counts[i])
      assert.ok(counts[i] < counts[i - 1])
      assert.deepEqual(q.mesh.scale.toArray(), [1, 1, 1])
      assert.deepEqual(q.mesh.position, origin)
      assert.deepEqual(geometry.attributes.offset.array, initial)
      assert.deepEqual(geometry.attributes.extent.array, shape)
      if (id === 'doublekick') {
        const casing = q.mesh.children[0]
        assert.ok(q.mesh.visible && casing.visible)
        const y0 = casing.position.y
        tick(0.368)
        assert.ok(casing.position.y > y0 + 2)
        assert.equal(casing.position.x, 0)
        assert.equal(casing.position.z, 0)
        tick(0.388)
        assert.equal(q.mesh.visible, false)
      } else assert.equal(q.mesh.visible, i !== beats.length)
    }
    assert.equal(q.solid, undefined)
    toys.clear()
    assert.equal(toys.launch(g, id), '', id)
    assert.equal(toys.active[0].mesh.geometry.instanceCount, counts[0])
    assert.ok(toys.active[0].mesh.visible)
    toys.clear()
  }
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
  const g = {
    session: new Session(),
    pack: new Backpack(),
    trialVisit: true,
    time: 12,
    pos: new T.Vector3(),
    worldX: 0,
    worldZ: 0,
  }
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
  assert.ok(g.pack.wardrobe.has('tide'))
  assert.ok(!g.pack.slots.includes('tide'))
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

test('hand launchers converge on the reticle, stop at the first thin obstacle and retire', () => {
  const { g, toys, tick, particles } = toyWorld()
  g.build.blocks.length = 0
  g.distance = 5
  g.camera.position.set(0.73, 2.2, 14)
  const target = new T.Vector3(0.05, 1.6, 7.86)
  g.camera.lookAt(target)
  const panel = collider(target.x, target.z, 0.35, 0.01, 0.29, 1.45, 1.75)
  panel.impact = 'near'
  const back = collider(0, 7.3, 2, 0.01, 0, 0.1, 3.2)
  back.impact = 'far'
  g.build.blocks.push(panel, back)
  const hits = []
  toys.onHit = (id) => hits.push(id)
  for (const id of launchers) {
    assert.equal(toys.launch(g, id), '')
    const shot = toys.active[0]
    assert.ok(shot.pos.x > 0.3)
    tick(0.32)
    assert.equal(shot.stage, 1)
    assert.equal(hits.pop(), 'near')
    assert.ok(shot.pos.z >= target.z && shot.pos.distanceTo(target) < 0.2)
    tick(0.28)
    assert.ok(particles.length > 65)
    tick(id === 'skywriter' ? 10.07 : 2.378)
    assert.equal(toys.active.length, 0, id)
  }
  assert.deepEqual(hits, [])
  g.indoors = true
  assert.match(toys.launch(g, 'meteor'), /室外/)
  assert.equal(toys.launch(g, 'confetti'), '')
})
