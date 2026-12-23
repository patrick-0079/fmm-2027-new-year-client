import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import {
  avatarModels,
  bodyFor,
  eyeHeight,
  modelIds,
  adjustments,
  adjustmentKeys,
  readForm,
  preset,
  rigFor,
  standardBody,
} from '../src/avatar-models.ts'
import { Backpack } from '../src/inventory.ts'
import { player } from '../src/actors.ts'
import { Build } from '../src/blocks.ts'
import { accessory } from '../src/apparel.ts'
import { readDesigns, TILE, patterns } from '../src/fabrics.ts'
import { panel, paintAtlas, atlasHeight, FIRST_PANEL, editorPixels, fabricFor } from '../src/textiles.ts'
import {
  ensemble,
  baseDye,
  hairstyles,
  faces,
  suits,
  readLook,
  allowed,
  changeGarment,
  wearParts,
  optional,
} from '../src/wardrobe.ts'
import { ceiling, collider, fitsHull, move, stride, support } from '../src/rules.ts'
import { loadWorld, survey } from './routes.mjs'
import { Game } from '../src/game.ts'

const min = bodyFor(readForm({ model: 'mugi', stature: 0, breadth: 0, legs: 0, head: 0 }))
const max = bodyFor(readForm({ model: 'lumi', stature: 999, breadth: 999, legs: 999, head: 999 }))

test('wearing clothes and collecting accessories never consumes inventory slots', () => {
  const bag = new Backpack()
  bag.select(1)
  const initial = [...bag.slots]
  assert.equal(bag.hand, 'sakura')
  assert.equal(bag.wardrobe.suit, 'berry')
  assert.equal(bag.wardrobe.look.hair, 'blossom')
  assert.equal(bag.wardrobe.body, standardBody)
  assert.equal(bag.wardrobe.earned.size, 0)
  assert.ok(bag.wardrobe.wearSet('spring'))
  assert.equal(bag.wardrobe.look.hair, 'ink')
  for (const id of [...suits, 'clip', 'crown']) {
    assert.ok(!bag.slots.includes(id))
    assert.equal(bag.add(id), false)
    assert.equal(bag.equip(id), false)
  }
  assert.ok(!bag.wardrobe.has('tide'))
  bag.reveal('choir')
  assert.ok(bag.wardrobe.has('tide'))
  assert.ok(bag.wardrobe.wearSet('tide'))
  assert.ok(bag.wardrobe.toggle('crown'))
  assert.ok(bag.wardrobe.toggle('clip'))
  assert.deepEqual(bag.slots, initial)
  const copy = new Backpack(bag.encode())
  assert.equal(copy.encode(), bag.encode())
  assert.equal(copy.wardrobe.look.pin, 'clip')
  assert.equal(copy.wardrobe.look.crown, true)
  assert.equal(copy.wardrobe.suit, 'tide')
  assert.ok(!copy.slots.includes('tide'))
})

test('a missing or invalid shirt and lower garment always restore to opaque clothing', () => {
  const bag = new Backpack()
  const w = bag.wardrobe
  const orig = bag.encode()
  for (const key of ['top', 'bottom']) {
    assert.ok(!optional(key))
    for (const bad of ['none', null, undefined, '', 'constructor', '__proto__', false, [], {}, 'tide']) {
      const broken = { ...ensemble('forest'), [key]: bad }
      assert.ok(!allowed(broken, w.earned))
      assert.ok(!w.commit({ ...w.state, look: broken }))
      assert.equal(bag.encode(), orig)
      const draft = changeGarment(w.look, key, bad)
      if (bad === 'tide') assert.equal(allowed(draft, w.earned), false)
      else assert.equal(draft, w.look)
      const loaded = new Backpack(
        JSON.stringify({ wardrobe: { look: broken, favorites: [broken], earned: ['tide'] } })
      ).wardrobe
      assert.equal(loaded.look[key], 'berry')
      assert.equal(loaded.state.favorites[0][key], 'berry')
      assert.equal(loaded.look[key === 'top' ? 'bottom' : 'top'], 'forest')
      assert.ok(!loaded.has('tide'))
    }
  }
  const noExtras = readLook(
    {
      top: 'bunny',
      bottom: 'sailor',
      head: 'none',
      back: 'none',
      shoes: 'none',
      pin: 'none',
      neck: 'none',
      charm: 'none',
      socks: 'none',
      belt: 'none',
      crown: true,
    },
    w.earned
  )
  assert.ok(w.commit({ ...w.state, look: noExtras }))
  assert.equal(w.look.crown, false)
  assert.ok(w.look.top && w.look.bottom)
  for (const key of ['head', 'back', 'shoes', 'pin', 'neck', 'charm', 'socks', 'belt'])
    assert.equal(w.look[key], 'none')
})

test('invalid scales, dyes, expressions, colors and painting outside the 16×16 tile cannot poison a save', () => {
  assert.deepEqual(readForm({ model: '__proto__', stature: NaN, legs: '110', head: Infinity }), preset())
  assert.deepEqual(readForm({ model: 'mugi', stature: 1, legs: 300, breadth: 150, head: 4 }), {
    model: 'mugi',
    stature: 95,
    breadth: 108,
    legs: 108,
    head: 93,
  })
  const malformed = {
    base: 0,
    thread: 0xffffff,
    pattern: 'constructor',
    pixels: { 0: 0, 255: 0x123456, 256: 0xffffff, 3: -1, 4: 1.5, 5: NaN, 6: 'red', 7: 0xffffffff },
  }
  const designs = readDesigns({ top: malformed, bottom: { base: false }, shoes: [] })
  assert.deepEqual(designs, {
    top: { base: 0, thread: 0xffffff, pattern: 'original', pixels: { 0: 0, 255: 0x123456 } },
  })
  const look = readLook(
    { hair: '__proto__', skin: [], eyes: 'none', face: 'toString', style: 'x', pin: 'clip', designs },
    new Set()
  )
  assert.equal(look.face, 'natural')
  assert.equal(look.hair, 'blossom')
  assert.equal(look.skin, 'petal')
  assert.equal(look.style, 'layers')
  assert.equal(look.pin, 'heart')
  assert.equal(look.eyes, 'festive')
  assert.deepEqual(look.designs, designs)
})
const painted = (look) => {
  const pixels = new Uint8Array(TILE * atlasHeight * 4)
  paintAtlas(pixels, look)
  return pixels
}
test('each wearable hat and back item has a paintable surface distinct from its decoration', () => {
  for (const suit of suits)
    for (const part of ['head', 'back']) {
      const model = new Build()
      accessory(model.root, suit, part)
      if (ensemble(suit)[part] === 'none') {
        assert.equal(model.bricks.length, 0)
        continue
      }
      const textile = model.bricks.filter((b) => b.kind === panel[part])
      assert.ok(textile.length, suit + ' ' + part)
      assert.ok(
        textile.every((b) => b.color === baseDye(part, suit)),
        suit + ' ' + part
      )
      assert.ok(model.bricks.every((b) => b.kind < FIRST_PANEL || b.kind === panel[part]))
    }
})

test('texture edits are confined to the selected part and every texel stays opaque', () => {
  const original = ensemble('berry'),
    base = painted(original)
  const bytes = TILE * TILE * 4
  const changed = (look) => {
    const other = painted(look)
    const result = []
    for (const id of Object.values(panel)) {
      const p = (id - FIRST_PANEL) * bytes
      if (!other.subarray(p, p + bytes).every((v, i) => v === base[p + i])) result.push(id)
    }
    return result
  }
  assert.deepEqual(changed({ ...original, hair: 'snow' }), [
    panel.hair,
    panel.fringe,
    panel.shade,
    panel.light,
    panel.shine,
  ])
  assert.deepEqual(changed({ ...original, skin: 'amber' }), [panel.skin])
  assert.deepEqual(
    changed({ ...original, back: 'ember', neck: 'none', charm: 'star', face: 'wink', pin: 'pearl' }),
    [panel.back]
  )
  for (const part of ['top', 'bottom', 'shoes', 'head', 'back']) {
    const designs = {
      [part]: { ...fabricFor(original, part), pixels: { 0: 0, 65: 0x0aab74, 255: 0x2030ef } },
    }
    const look = { ...original, designs }
    assert.deepEqual(changed(look), [
      { top: panel.shirt, bottom: panel.hem, shoes: panel.toe, head: panel.head, back: panel.back }[part],
    ])
    const tile = editorPixels(look, part)
    assert.equal(tile.length, 256)
    assert.deepEqual([tile[0], tile[65], tile[255]], [0, 0x0aab74, 0x2030ef])
    const motifs = new Set()
    for (const pattern of Object.keys(patterns)) {
      const full = { ...original, designs: { [part]: { ...designs[part], pattern } } }
      const texture = painted(full)
      assert.ok(texture.every((v, i) => i % 4 !== 3 || v === 255))
      motifs.add(editorPixels(full, part).join(','))
    }
    assert.equal(motifs.size, Object.keys(patterns).length)
  }
  const pants = changeGarment(original, 'bottom', 'forest')
  const bitmap = { ...fabricFor(pants, 'bottom'), pixels: { 7: 0x010001 } }
  assert.equal(editorPixels({ ...pants, designs: { bottom: bitmap } }, 'bottom')[7], 0x010001)
  assert.equal(new Set(Object.values(panel)).size, Object.keys(panel).length)
})

test('custom designs, independent accessories, model settings and four saved outfits round-trip', () => {
  const pack = new Backpack(),
    w = pack.wardrobe
  const design = { base: 0x010203, thread: 0xc43563, pattern: 'heart', pixels: { 7: 0, 51: 0xf48ace } }
  const look = {
    ...ensemble('plum'),
    top: 'aurora',
    shoes: 'none',
    pin: 'snow',
    neck: 'bell',
    charm: 'letter',
    hair: 'ink',
    eyes: 'mint',
    skin: 'cream',
    face: 'wink',
    style: 'buns',
    designs: { top: design, bottom: design },
  }
  const form = { ...preset('mugi'), stature: 104, breadth: 94, legs: 107, head: 99 }
  const favorites = [ensemble('citrus'), null, look, ensemble('cocoa')]
  const state = { form, look, favorites }
  assert.ok(w.commit(state))
  assert.equal(w.suit, null)
  const revision = pack.revision
  assert.equal(w.commit(state), false)
  assert.equal(pack.revision, revision)
  const other = new Backpack(pack.encode()).wardrobe
  assert.deepEqual(other.state, state)
  assert.deepEqual(other.body, bodyFor(form))
  const body = other.body
  assert.ok(other.wearSet('forest'))
  assert.equal(other.suit, 'forest')
  assert.equal(other.body, body)
  assert.deepEqual(other.state.favorites[2], look)
  assert.ok(other.commit({ ...other.state, look: other.state.favorites[2] }))
  assert.deepEqual(other.look, look)
  const keep = ensemble('spring', look, true)
  for (const part of ['style', 'hair', 'face', 'eyes', 'skin']) assert.equal(look[part], keep[part])
})

test('body profiles determine wall clearance, ducking, ledge support and head strikes', () => {
  const door = collider(0, 0, 2, 2, 0, 1.75, 2.8)
  assert.ok(fitsHull(0, 0, 0, [door], min))
  assert.ok(!fitsHull(0, 0, 0, [door], max))
  assert.ok(fitsHull(0, 0, 0, [door], max, true))
  const b = collider(0, 0, 0.3, 1, Math.PI / 4, 0, 1)
  const d = 0.48 / Math.sqrt(2)
  assert.ok(fitsHull(d, -d, 0, [b], min))
  assert.ok(!fitsHull(d, -d, 0, [b], max))
  const tall = collider(0, 0, 0.4, 3, 0, 0, 3)
  const block = collider(0, 0, 0.4, 3, 0, -1, 1)
  for (const shape of [min, standardBody, max]) {
    const p = { x: 0.8, z: 0, y: 0 }
    move(p, -0.39, 0, 0, [tall], shape.height, 0.002, shape.radius)
    assert.ok(Math.abs(p.x - 0.2 - shape.radius) < 1e-6)
    assert.equal(support(0.51, 0, 1, 0, [block], 0.002, shape.radius), shape.radius > 0.31 ? 1 : 0)
    assert.equal(
      ceiling(0.51, 0, 0, [{ ...tall, lo: 1.6 }], shape.radius),
      shape.radius > 0.31 ? 1.6 : Infinity
    )
    const test = { x: -1.56, y: 0, z: 0 }
    for (let j = 0; j < 22; j++) stride(test, 0.06, 0, true, false, [door], () => 0, false, shape)
    assert.equal(test.x > -0.5, shape === min)
    for (let j = 0; j < 22; j++) stride(test, 0.06, 0, true, true, [door], () => 0, false, shape)
    assert.ok(test.x > -0.5)
  }
})
test('a blocked resize is atomic even if the obstruction is a toy, tripod, seat exit or return point', () => {
  const pack = new Backpack()
  const world = Object.assign(Object.create(Game.prototype), {
    pack,
    land: { blocks: [] },
    toys: { blocks: [] },
    tripod: {
      blocks: [],
      get placed() {
        return this.blocks.length > 0
      },
    },
    pos: new T.Vector3(),
    terrain: () => 0,
    grounded: true,
    standAt: new T.Vector3(),
    seated: null,
    away: false,
  })
  const initial = pack.encode()
  const next = { ...world.wardrobe.state, form: preset('lumi'), look: ensemble('cocoa') }
  const wall = collider(0.45, 0, 0.2, 2, 0, -1, 3)
  world.toys.blocks.push(wall)
  assert.match(world.tryDress(next), /空间/)
  assert.equal(pack.encode(), initial)
  world.seated = { y: 1 }
  assert.match(world.tryDress(next), /起身/)
  world.seated = null
  world.toys.blocks.length = 0
  world.tripod.blocks.push(wall)
  assert.match(world.tryDress(next), /空间/)
  assert.equal(pack.encode(), initial)
  world.tripod.blocks.length = 0
  world.away = true
  world.field = { build: { blocks: [] } }
  world.returnPoint = { x: 0, z: 0, y: 0 }
  world.land.blocks.push(wall)
  assert.match(world.tryDress(next), /出发点/)
  assert.equal(pack.encode(), initial)
  assert.equal(world.tryDress({ ...next, form: preset() }), '')
  assert.equal(world.wardrobe.suit, 'cocoa')
  world.land.blocks.length = 0
  assert.equal(world.tryDress(next), '')
  assert.equal(world.body, avatarModels.lumi)
})

test('all body extremes keep fitted clothes, a grounded sole and usable camera anchors', () => {
  const avatar = player(new T.Scene(), new T.PerspectiveCamera(), {})
  const [head, torso, left, legL, right, legR] = avatar.root.children
  const original = [head, torso, left, legL, right, legR, avatar.hand].map((m) => m.geometry)
  let tried = 0
  for (const model of modelIds) {
    for (let mask = 0; mask < 16; mask++) {
      const form = { ...preset(model) }
      adjustmentKeys.forEach((key, i) => (form[key] = adjustments[key][((mask >> i) & 1) + 1]))
      const body = bodyFor(form),
        rig = rigFor(body)
      assert.ok(body.eye < body.height && body.crouchEye < body.crouch)
      assert.equal(eyeHeight(body, 0), body.eye)
      assert.ok(Math.abs(eyeHeight(body, 1) - body.crouchEye) < 0.001)
      for (const suit of suits) {
        const styles = Object.keys(hairstyles),
          expressions = Object.keys(faces)
        const look = {
          ...ensemble(suit),
          style: styles[tried % styles.length],
          face: expressions[tried % expressions.length],
        }
        avatar.applyAppearance(body, look)
        avatar.update(0, 0, 0, false, false, false, 1.7, -1, 0, 0, true)
        assert.equal(head.position.y, body.headY)
        assert.equal(right.position.y, body.shoulder)
        assert.ok(Math.abs(legL.position.y - 0.67 * legL.scale.y) < 1e-6)
        assert.ok(Math.abs(head.position.y + 0.4175 * head.scale.y - body.height) < 0.055)
        assert.equal(torso.scale.y, rig.torso)
        assert.ok(torso.getObjectByName('waist'))
        assert.ok(legL.getObjectByName('shoeL') && legR.getObjectByName('shoeR'))
        assert.equal(legR.children[0].material, avatar.hand.material)
        assert.equal(head.material, torso.material)
        assert.equal(torso.material, avatar.hand.material)
        assert.ok(legR.position.x - legL.position.x >= 0.197 * legR.scale.x)
        avatar.update(0, 0, 0, false, false, false, 1.7, -1, 0, 0, true, 1)
        assert.ok(Math.abs(head.position.y + 0.4175 * head.scale.y - body.crouch) < 0.055)
        ;[head, torso, left, legL, right, legR, avatar.hand].forEach((mesh, i) =>
          assert.equal(mesh.geometry, original[i])
        )
        tried++
      }
    }
  }
  assert.equal(tried, modelIds.length * 16 * suits.length)
  const textile = torso.material.uniforms.uTextile.value
  const image = textile.image.data
  const look = ensemble('citrus')
  avatar.applyAppearance(standardBody, look)
  const version = textile.version
  avatar.applyAppearance(max, look)
  assert.equal(textile.version, version)
  avatar.applyAppearance(max, { ...look, hair: 'mint' })
  assert.equal(textile.version, version + 1)
  assert.equal(textile.image.data, image)
  avatar.applyAppearance(max, { ...look, hair: 'mint', socks: 'ink' })
  assert.equal(textile.version, version + 2)
})

test('shared lights keep separate textiles and exchange only the chosen attachments', () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(),
    lights = { uDay: { value: 1 } }
  const a = player(scene, camera, lights),
    b = player(scene, camera, lights)
  const look = { ...ensemble('berry'), belt: 'leather', charm: 'star' }
  a.applyAppearance(min, look)
  b.applyAppearance(max, ensemble('aurora'))
  assert.equal(lights.uTextile, undefined)
  assert.equal(a.uniforms.uDay, b.uniforms.uDay)
  assert.notEqual(a.uniforms.uTextile, b.uniforms.uTextile)
  const bytes = a.uniforms.uTextile.value.image.data
  assert.deepEqual(bytes, painted(look))
  const waist = a.root.getObjectByName('waist'),
    charm = a.root.getObjectByName('charm')
  const withoutBelt = { ...look, belt: 'none' }
  a.applyAppearance(min, withoutBelt)
  assert.equal(a.root.getObjectByName('waist'), waist)
  assert.equal(a.root.getObjectByName('charm'), charm)
  assert.ok(!a.root.getObjectByName('belt'))
  a.update(0, 0, 0, false, true, false, 1.7, -1, 0, 0, true)
  assert.equal(a.root.getObjectByName('lap').visible, true)
  assert.equal(a.root.getObjectByName('lap').rotation.x, a.root.children[3].rotation.x)
  a.applyAppearance(min, { ...withoutBelt, bottom: 'cocoa', socks: 'none', shoes: 'none' })
  assert.ok(!a.root.getObjectByName('lap'))
  assert.ok(a.root.getObjectByName('waist'))
  assert.ok(a.root.getObjectByName('shirt'))
  assert.deepEqual(b.uniforms.uTextile.value.image.data, painted(ensemble('aurora')))
})

test('every interaction, tower landing, loft and teleport marker is walkable at both size limits', () => {
  const world = loadWorld()
  for (const body of [min, avatarModels.mugi, avatarModels.lumi, max]) {
    const r = survey(world, 0.2, body)
    assert.ok(r.count > 90000)
    assert.deepEqual(r.inaccessible, [])
    assert.deepEqual(r.leaks, [])
    assert.deepEqual([...r.missed], [])
    assert.equal(r.paths.get('bell').y, 9.24)
  }
})
