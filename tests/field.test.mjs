import { Session } from '../src/core/session.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Meadow } from '../src/meadow.ts'
import { arrival, catalog, SIDE, grow, meadowHeight, JELLY, LAMB, CAMP } from '../src/wild.ts'
import { construct } from '../src/world.ts'
import { lightUniforms } from '../src/lighting.ts'
import { Game } from '../src/game.ts'
import { encode, decode } from '../src/pack-format.ts'
import { grids, irradiance } from '../src/probes.ts'
import { pieces } from '../src/bell.ts'
import { heightAt, collider } from '../src/rules.ts'

const kit = construct('meadow').build.bricks
test('compact light tables reconstruct the original volume and reject broken headers and layers', () => {
  const lamps = construct('garden').build.lights
  assert.ok(lamps.length > 10)
  const occupancy = new Uint8Array(grids.garden.occupancyBytes)
  const contact = new Uint8Array(grids.garden.contactBytes)
  occupancy[12345] = 5
  contact[contact.length - 1] = 133
  const { buffer } = encode('garden', { bricks: kit.slice(0, 1), baked: { lamps, occupancy, contact } })
  const decoded = decode('garden', buffer)
  assert.deepEqual(decoded.baked.lamps, lamps)
  assert.deepEqual(irradiance(decoded.baked.lamps), irradiance(lamps))
  assert.deepEqual(decoded.baked.contact, contact)
  assert.deepEqual(decoded.baked.occupancy, occupancy)
  assert.throws(() => decode('garden', buffer.slice(0, 24)), /头部/)
  const header = new Uint32Array(buffer, 0, 8)
  header[4] -= 1
  assert.throws(() => decode('garden', buffer), /格式/)
  header[4] += 1
  new DataView(buffer).setFloat64(32 + 9 * 4 + 3 * 8, NaN, true)
  assert.throws(() => decode('garden', buffer), /光源/)
  new DataView(buffer).setFloat32(32 + 3 * 4, -1, true)
  assert.throws(() => decode('garden', buffer), /尺寸/)
})
function setup() {
  const u = lightUniforms(
    { light: new Uint8Array(4), contact: new Uint8Array(1), occupancy: new Uint8Array(1) },
    'garden',
    true
  )
  const meadow = new Meadow(u, kit, 10002)
  return { u, meadow }
}
test('small compressed content palette can be rebuilt without a finite light grid', () => {
  const pack = encode('meadow', { bricks: kit })
  const parsed = decode('meadow', pack.buffer)
  assert.equal(parsed.bricks.length, kit.length)
  assert.equal(parsed.baked, undefined)
  const shapes = catalog(parsed.bricks)
  for (const i of [0, 6, JELLY, LAMB, CAMP]) assert.ok(shapes[i].length > 5)
  assert.throws(() => decode('garden', pack.buffer))
  assert.throws(() => decode('meadow', pack.buffer.slice(0, -4)))
  const bad = pack.slice()
  bad[2] ^= 3
  assert.throws(() => decode('meadow', bad.buffer))
})

test('flower fields recur at the same coordinates, with fresh layouts in other seeds and chunks', () => {
  const near = grow(-1, -226, 2027)
  assert.deepEqual(near, grow(-1, -226, 2027))
  assert.notDeepEqual(near, grow(-1, -226, 2026))
  assert.notDeepEqual(near, grow(-1 + 4294967296, -226, 2027))
  const types = new Set()
  let grass = 0,
    flowers = 0
  for (let cx = -5; cx <= 5; cx++) {
    for (let cz = -5; cz <= 5; cz++) {
      const chunk = grow(cx, cz, 54216)
      for (const g of chunk.guests) types.add(g.kind)
      for (const c of chunk.cells) {
        grass += c.grasses
        const x = cx * SIDE + c.x,
          z = cz * SIDE + c.z
        assert.equal(meadowHeight(x + 0.213, z + 0.853, 54216), c.y)
        for (const [i, j] of [
          [0, 1],
          [1, 0],
        ])
          assert.ok(Math.abs(meadowHeight(x + i, z + j, 54216) - c.y) < 0.33)
      }
      flowers += chunk.flowers.length
    }
  }
  assert.ok(types.has(JELLY) && types.has(LAMB))
  assert.ok(grass > flowers * 3 && flowers > 10000)
  for (const n of [0, 1, 1728, 4294967295]) {
    const camp = grow(0, 0, n)
    assert.equal(meadowHeight(arrival.x, arrival.z, n), 0)
    assert.ok(camp.guests.some((g) => g.kind === LAMB))
    assert.ok(camp.guests.some((g) => g.kind >= JELLY && g.kind < LAMB))
    assert.ok(camp.wreath)
  }
})

test('active meadow memory is bounded, rebasing preserves world coordinates and disposes old meshes', () => {
  const { meadow } = setup()
  const p = new T.Vector3(8, 0, 12.5)
  meadow.stream(p, false)
  assert.equal(meadow.tiles.size, 49)
  const key = meadow.tiles.get('0,0')
  let disposed = 0
  key.terrain.geometry.addEventListener('dispose', () => disposed++)
  key.grass.geometry.addEventListener('dispose', () => disposed++)
  for (let k = 1; k <= 68; k++) {
    const x = k * 16 + 8,
      z = 12.5
    p.x = x - meadow.ox
    meadow.stream(p, false)
    assert.equal(p.x + meadow.ox, x)
    assert.equal(p.z + meadow.oz, z)
    assert.ok(Math.abs(p.x) <= 64)
    assert.equal(meadow.tiles.size, 49)
    assert.ok(meadow.scene.children.length <= 50)
    assert.equal(meadow.floor(p.x, p.z), meadowHeight(x, z, meadow.seed))
  }
  assert.equal(disposed, 2)
  assert.ok(!meadow.build.actions.some((a) => a.id === 'camp'))
  meadow.stream(p, true)
  assert.equal(meadow.tiles.size, 25)
  meadow.clear()
  assert.equal(meadow.tiles.size, 0)
  assert.equal(meadow.scene.children.length, 1)
})

test('bell requires all three items, remembers mainland pose and always re-enters at the camp', () => {
  const { meadow, u } = setup()
  const game = Object.assign(Object.create(Game.prototype), {
    session: new Session(),
    field: meadow,
    land: { blocks: [] },
    u,
    velocity: new T.Vector2(),
    quality: 'low',
    pieces: new Set(),
    away: false,
    heading: 1.22,
    pitch: -0.344,
    yaw: 1.352,
    sources: new Map([['meadow', '站内包']]),
    pos: new T.Vector3(-1.2, 1.12, -15.88),
  })
  assert.equal(game.travel(), false)
  for (const item of pieces.slice(0, 2)) game.pieces.add(item.id)
  assert.equal(game.travel(), false)
  game.pieces.add(pieces[2].id)
  for (const [x, z] of [
    [167, -392],
    [-362786.17, 118272.08],
    [208.5, 211.81],
  ]) {
    assert.ok(game.travel())
    assert.ok(game.away)
    assert.equal(game.zone, 'meadow')
    assert.equal(game.worldX, arrival.x)
    assert.equal(game.worldZ, arrival.z)
    assert.ok(game.build.actions.some((a) => a.id === 'camp'))
    assert.ok(game.build.actions.some((a) => a.id === 'wreath'))
    game.teleport(x, z)
    assert.ok(Math.abs(game.worldX - x) < 1)
    assert.ok(Math.abs(game.worldZ - z) < 1)
    assert.ok(game.travel())
    assert.ok(!game.away)
    assert.equal(game.worldX, -1.2)
    assert.equal(game.worldZ, -15.88)
    assert.equal(game.pos.y, heightAt(game.worldX, game.worldZ))
    assert.equal(game.yaw, 1.352)
    assert.equal(game.pitch, -0.344)
    assert.equal(game.heading, 1.22)
    assert.equal(meadow.tiles.size, 0)
  }
  game.land.blocks.push(collider(2, 1, 0.75, 0.75, 0, -0.02, 0.49))
  game.pos.set(2, 0.49, 1)
  game.velocity.set(3, 2)
  game.speed = 4
  game.halt()
  assert.equal(game.velocity.length(), 0)
  assert.equal(game.speed, 0)
  game.travel()
  game.travel()
  assert.deepEqual(game.pos.toArray(), [2, 0.49, 1])
  game.pos.y = 1.16
  game.travel()
  game.travel()
  assert.deepEqual(game.pos.toArray(), [2, 0.49, 1])
  game.seated = { id: 'bench' }
  game.standAt = new T.Vector3(7, 0, 8)
  game.travel()
  game.teleport(101, -128)
  game.camp()
  assert.deepEqual(game.pos.toArray(), [arrival.x, 0, arrival.z])
  game.travel()
  assert.deepEqual(game.pos.toArray(), [7, 0, 8])
})
