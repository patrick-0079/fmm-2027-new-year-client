import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Build, LEAF, SOFT } from '../src/blocks.ts'
import { Motion } from '../src/district.ts'
import { camp, tentOffset } from '../src/camp.ts'
import { construct } from '../src/world.ts'
import { shopData, SHOP } from '../src/surfaces.ts'
import {
  collider,
  CollisionGrid,
  FLOOR,
  THIRD,
  HOUSE_Z,
  STALL,
  TOWER,
  cameraLimit,
  ceiling,
  globalPoint,
  heightAt,
  landZones,
  onMap,
  overlaps,
  support,
} from '../src/rules.ts'

const loaded = new Map(landZones.map((zone) => [zone, construct(zone).build]))
test('both bed views stop before the pennants, which never block a throw', () => {
  const { blocks, actions } = loaded.get('garden')
  const bed = actions.find((a) => a.id === 'bed')
  for (const side of [-1, 1]) {
    const ray = [bed.x + side * 0.57, bed.y + 0.4, bed.z, 0, Math.sin(0.65), Math.cos(0.65), 4.38, blocks]
    const reach = cameraLimit(...ray)
    assert.ok(reach > 2 && bed.z + reach * Math.cos(0.65) < -30.54)
    assert.ok(cameraLimit(...ray, 'aim') > reach + 0.2)
  }
})

function at(x, z, angle, u, v) {
  return [x + Math.cos(angle) * u + Math.sin(angle) * v, z - Math.sin(angle) * u + Math.cos(angle) * v]
}
function landing(blocks, x, z) {
  const top = support(x, z, 50, 0, blocks, 0, 0.0005)
  const shot = 50 - cameraLimit(x, 50, z, 0, -1, 0, 50, blocks, 'aim')
  const lens = 50 - cameraLimit(x, 50, z, 0, -1, 0, 50, blocks)
  assert.ok(Math.abs(shot - top) < 0.001, 'landing vs projectile at ' + [x, z, top, shot])
  assert.ok(lens >= top + 0.148, 'camera must stop above surface')
  return top
}
test('loose flower patches do not hold the player above the snow but wooden planters do', () => {
  const { blocks } = loaded.get('garden')
  assert.equal(support(6.72, 11.14, 0.61, 0, blocks, 0.002, 0.33), 0)
  assert.equal(support(15.06, 2, 0.61, 0, blocks, 0.002, 0.33), 0.567 * 0.98)
})
test('large structural voxels on walkable land have physical volume even above jumping height', (t) => {
  for (const [zone, world] of loaded) {
    const grid = new CollisionGrid()
    const holes = []
    let structural = 0
    for (const b of world.bricks) {
      const { x, z } = globalPoint(zone, b.x, b.z)
      if (
        !onMap(x, z) ||
        b.y <= heightAt(x, z) + 0.15 ||
        b.w * b.d * b.h < 0.117 ||
        b.kind === SOFT ||
        b.kind === LEAF
      )
        continue
      structural++
      for (const u of [-0.34, 0, 0.34])
        for (const v of [-0.34, 0, 0.34]) {
          const [px, pz] = at(b.x, b.z, b.angle, b.w * u, b.d * v)
          const ok = grid
            .near(world.blocks, px, pz)
            .some((k) => k.solid && k.hi >= b.y - 0.143 && k.lo <= b.y + 0.143 && overlaps(k, px, pz, 0.148))
          if (!ok) {
            holes.push([b.x, b.y, b.z, b.w, b.h, b.d, b.kind])
            break
          }
        }
    }
    t.diagnostic(
      zone +
        ' checked ' +
        world.bricks.length +
        ' voxels, ' +
        structural +
        ' bulk solids, ' +
        world.blocks.length +
        ' colliders'
    )
    assert.deepEqual(holes.slice(0, 4), [], zone + ' missing solid')
  }
})
test('all shop pitches, eaves, chimneys and awnings intercept the camera, shots and falling feet', () => {
  const blocks = loaded.get('town').blocks
  for (const [x, z, angle] of shopData) {
    const top = (u, v) => landing(blocks, ...at(x, z, angle, u, v))
    assert.ok(top(0, 0) > 10.37)
    for (const side of [-1, 1]) {
      assert.ok(top(side * 7.326, 1) > 5.73)
      assert.ok(top(side * 7.326, 1) < 5.91)
      assert.ok(top(side * 2.4, 0) > top(side * 4.66, 0))
    }
    assert.ok(Math.abs(top(-4.019, -3.57) - 10.4015) < 0.01)
    const [ax, az] = at(x, z, angle, 2.61, SHOP.depth / 2 + 1.131)
    assert.ok(ceiling(ax, az, 0, blocks, 0.015) > 3.92)
    assert.ok(ceiling(ax, az, 0, blocks, 0.015) < 4.02)
    assert.ok(ceiling(x, z + 0, 0, blocks, 0.03) > 4.8, 'clearance under the ceiling beam')
    const [ix, iz] = at(x, z, angle, 0, 1)
    assert.ok(ceiling(ix, iz, 0, blocks, 0.03) > 5, 'indoor head room')
  }
  assert.ok(landing(blocks, 0, TOWER.z) > 21)
  const steps = Array.from({ length: 12 }, (_, i) => landing(blocks, 1.47 + i * 0.419, TOWER.z))
  for (let j = 1; j < steps.length; j++) assert.ok(steps[j] < steps[j - 1], steps)
  assert.ok(landing(blocks, 3.095, TOWER.z) > 16)
})
test('the cottage has a solid third floor below the vaulted ceiling, stepped dormers and a solid chimney, and the tent is not a box', () => {
  const garden = loaded.get('garden').blocks
  assert.ok(landing(garden, 0, HOUSE_Z - 6.476) > 17.18)
  assert.ok(landing(garden, 0, HOUSE_Z + 0.965) > 16.48)
  assert.ok(landing(garden, -4.68, HOUSE_Z - 6.211) > 17.56)
  assert.ok(ceiling(1.76, HOUSE_Z - 6.476, FLOOR + THIRD, garden, 0.02) > FLOOR + THIRD + 3.5)
  assert.ok(ceiling(1.76, HOUSE_Z - 6.476, 13.66, garden, 0.02) > 15.96)
  const fixed = new Build()
  fixed.skipGeometry = true
  camp(new Motion(fixed, new T.Scene()), fixed.root.at(-tentOffset.x, 0, -tentOffset.z))
  const tent = fixed.blocks
  assert.ok(ceiling(0, 0, 0.11, tent, 0.015) > 2.76)
  assert.ok(ceiling(...at(0, 0, 0.558, 2.29, 0), 0.28, tent, 0.015) < 1.13)
  assert.ok(landing(tent, 0, 0) > 3)
  const [x, z] = at(0, 0, 0.558, 2.155, 0)
  assert.ok(landing(tent, x, z) < 1.98)
  assert.ok(landing(tent, x, z) > 0.9)
})
test('rays can pass between stall legs, beneath the canopy and above a low garden boundary', () => {
  const world = loaded.get('garden')
  const { x, z, angle } = STALL
  const sx = Math.sin(angle),
    cz = Math.cos(angle)
  assert.ok(cameraLimit(x, 1.89, z, sx, 0, cz, 1.13, world.blocks, 'aim') > 1)
  assert.ok(ceiling(x, z, 1.22, world.blocks, 0.05) > 2.5)
  assert.ok(landing(world.blocks, x, z) > 4.8)
  assert.equal(cameraLimit(23, 2.6, -1, 1, 0, 0, 1.4, world.blocks, 'aim'), 1.4)
})

test('a candle, book, fabric stack and radio only block their own section of a counter', () => {
  const { blocks } = loaded.get('town')
  for (const [x, z, angle, , , id] of shopData) {
    function top(u, v = 0) {
      const [a, b] = at(x, z, angle, u, SHOP.counterZ + v)
      return support(a, b, 2.65, 0, blocks, 0, 0.007)
    }
    assert.ok(Math.abs(top(1.392) - 1.2715) < 0.01, id + ' empty counter')
    if (id === 'baker') {
      assert.ok(top(0) > 2.14)
      assert.ok(top(0.13) < 1.94)
    }
    if (id === 'books') {
      assert.ok(top(0) < 1.87)
      assert.ok(top(0, 0.34) < 1.284)
    }
    if (id === 'pyro' || id === 'tailor' || id === 'florist') {
      assert.ok(top(0.741) > 1.718)
      assert.ok(top(0.36) < 1.283, id + ' gap')
    }
    if (id === 'post') assert.ok(top(0.602, 0.432) > 2.01)
    if (id === 'radio') assert.ok(top(0.291) > 2.21)
  }
})
test('log surfaces support feet and fire is not an invisible platform', () => {
  const b = new Build()
  camp(new Motion(b, new T.Scene()), b.root)
  assert.ok(Math.abs(support(0, 0, 2, 0, b.blocks, 0, 0.012) - 0.613) < 0.01)
  assert.equal(cameraLimit(0, 0.96, 1.041, 0, 0, -1, 2, b.blocks, 'aim'), 2)
  assert.ok(support(0, 0.814, 2, 0, b.blocks, 0, 0.012) > 0.31)
})

// Include animated models in the comparison, as they are drawn outside the
// static resource packs. Check above-ground geometry in local coordinates even
// where a fence, eave or rock projects beyond the playable map.
test('solid boxes have a visible model or a resident at their location', (t) => {
  t.mock.method(Motion.prototype, 'moving', function (p, draw) {
    const extra = new Build()
    draw(extra.root.at(p.x, p.y, p.z, p.angle))
    this.b.bricks.push(...extra.bricks)
  })
  for (const zone of [...landZones, 'meadow']) {
    const { build, scene } = construct(zone)
    // The lake's animated surface is a single mesh outside the voxel pack.
    const lake = scene.getObjectByName('starLake')
    lake?.updateMatrixWorld()
    const grid = new CollisionGrid()
    const shapes = build.bricks.map((v) =>
      collider(v.x, v.z, v.w, v.d, v.angle, v.y - v.h / 2, v.y + v.h / 2)
    )
    const empties = []
    let checked = 0
    for (const b of build.blocks) {
      if (!b.solid) continue
      const { x, z } = globalPoint(zone, b.x, b.z)
      const floor = zone === 'meadow' ? 0 : heightAt(x, z)
      if (b.hi < floor + 0.07) continue
      if (build.actions.some((a) => ['rabbit', 'bear'].includes(a.id) && a.x === b.x && a.z === b.z)) continue
      checked++
      let visible = false
      samples: for (const u of [0, -0.82, 0.82])
        for (const v of [0, -0.82, 0.82]) {
          const x = b.x + b.c * u * b.w + b.s * v * b.d
          const z = b.z + b.c * v * b.d - b.s * u * b.w
          if (
            grid
              .near(shapes, x, z)
              .some(
                (s) =>
                  s.hi > b.lo - 0.023 &&
                  s.hi > floor + 0.025 &&
                  s.lo < b.hi + 0.023 &&
                  overlaps(s, x, z, 0.088)
              )
          )
            visible = true
          if (visible) break samples
        }
      if (!visible && lake) {
        const ray = new T.Raycaster(new T.Vector3(b.x, b.hi, b.z), new T.Vector3(0, -1, 0), 0, b.hi - b.lo)
        visible = ray.intersectObject(lake, false).some((hit) => hit.point.y > floor + 0.025)
      }
      if (!visible) empties.push([b.x, b.z, b.lo, b.hi, b.w, b.d].map((v) => +v.toFixed(3)))
    }
    t.diagnostic(zone + ' checked ' + checked + ' solids against ' + shapes.length + ' voxels')
    assert.deepEqual(empties.slice(0, 5), [], zone + ' unpaired colliders')
  }
})
