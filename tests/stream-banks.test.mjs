import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { Build } from '../src/blocks.ts'
import { Motion } from '../src/district.ts'
import { galleryReach, night, stream } from '../src/night.ts'
import { TOWN, globalPoint, origins } from '../src/rules.ts'
import { tunnels } from '../src/tide-glass.ts'
import { construct } from '../src/world.ts'

function surface(zone) {
  const scene = new T.Scene()
  if (zone === 'courage') scene.position.x = origins.courage.x
  const mesh = stream(scene, {}, zone)
  scene.updateMatrixWorld()
  const ray = new T.Raycaster()
  return {
    mesh,
    bounds: new T.Box3().setFromObject(mesh),
    visible(x, z, below = false) {
      ray.ray.origin.set(x, below ? -10 : 10, z)
      ray.ray.direction.set(0, below ? 1 : -1, 0)
      return ray.intersectObject(mesh).length > 0
    },
  }
}

// Include only near-ground terrain and the actual post-fit deck faces.
const terrain = ['garden', 'courage'].flatMap((zone) =>
  construct(zone).build.bricks.map((b) => ({ ...b, ...globalPoint(zone, b.x, b.z) }))
)
function banks() {
  const slices = new Map()
  for (const b of terrain) {
    if (b.y + b.h / 2 <= -0.16 || b.y + b.h / 2 >= 1) continue
    const { x, z } = b
    const c = Math.cos(b.angle),
      s = Math.sin(b.angle)
    const depth = (Math.abs(b.w * s) + Math.abs(b.d * c)) / 2
    const covers = (u, v) =>
      Math.abs((u - x) * c - (v - z) * s) <= b.w / 2 && Math.abs((u - x) * s + (v - z) * c) <= b.d / 2
    for (let i = Math.floor(z - depth); i <= z + depth; i++) {
      if (!slices.has(i)) slices.set(i, [])
      slices.get(i).push(covers)
    }
  }
  return (x, z) => slices.get(Math.floor(z))?.some((covers) => covers(x, z))
}
const land = banks()

test('the valley has continuous ground from the mountain ring to the sea, even between districts', () => {
  // Sweep every slab boundary after face fitting. A sampling grid can miss
  // slivers. Ignore small decorations and the distant plane at y=-16.
  const slabs = terrain
    .filter(
      ({ y, h, w, d, angle }) =>
        y + h / 2 >= -9 && y + h / 2 <= 0.6 && w * d >= 0.52 && Math.abs(Math.sin(angle)) < 1e-6
    )
    .map(({ x, z, w, d, y, h }) => [x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h / 2])
    .sort((a, b) => a[0] - b[0])
  const boundaries = new Set([-120, 96])
  for (const [, , back, front] of slabs) {
    for (const z of [back, front]) if (z > -120 && z < 96) boundaries.add(z)
  }
  const rows = [...boundaries].sort((a, b) => a - b)
  const epsilon = 0.00001
  for (let i = 1; i < rows.length; i++) {
    if (rows[i] - rows[i - 1] < epsilon) continue
    const z = (rows[i] + rows[i - 1]) / 2
    let x = -126
    for (const [left, right, back, front] of slabs) {
      if (z < back || z > front || right <= x) continue
      if (left > x + epsilon) break
      x = right
      if (x >= 174) break
    }
    assert.ok(x >= 174 - epsilon, 'exposed valley floor at ' + [x, z])
  }
  for (const [x, z] of [
    [8, -41],
    [92, -18],
    [101, 10],
  ]) {
    assert.ok(
      !slabs.some(([l, r, b, f, top]) => x > l && x < r && z > b && z < f && top > -1),
      'covered stairwell at ' + [x, z]
    )
  }
})

test('Moon Hill creek turns under both footbridges and leaves the book and meadow dry', () => {
  const scene = new T.Scene()
  const u = {
    uTime: { value: 0 },
    uHero: { value: new T.Vector3() },
    uFlash: { value: new T.Vector3() },
    uSea: { value: 0 },
    uMeadow: { value: 0 },
  }
  const frame = night(scene, u)
  const visible = (x, z) => {
    const ray = new T.Raycaster(new T.Vector3(x, 1, z), new T.Vector3(0, -1, 0), 0, 1.2)
    const surfaces = []
    scene.traverseVisible((o) => {
      if (o.isMesh) surfaces.push(o)
    })
    return ray.intersectObjects(surfaces, false).length > 0
  }
  scene.updateMatrixWorld()
  for (const [x, z] of [
    [-49, 18.4],
    [-34, 18.4],
    [-29, 18.4],
    [-21.9, 17.2],
    [-21.9, 5],
    [-21.9, -13],
  ]) {
    assert.ok(visible(x, z), 'missing water at ' + [x, z])
  }
  for (const [x, z] of [
    [-34, 18.4],
    [-21.9, 5],
  ])
    assert.ok(land(x, z))
  assert.ok(!visible(-34, 16))
  assert.ok(!visible(-30, 20.2))
  frame(11, -12, 720, false, false, 0, true)
  assert.ok(!visible(-29, 18.4))
  u.uMeadow.value = 1
  frame(11, -12, 720, false, false)
  assert.ok(!visible(-21.9, 5))
})

test('both creeks meet the town quay without exposed corners or water on the approaches', () => {
  for (const [zone, centre, crossing, lo, hi] of [
    ['garden', 18.2, -8.4, 2.5, 31.5],
    ['courage', 52, 1, 36.5, 59.5],
  ]) {
    const { bounds, visible } = surface(zone)
    assert.ok(bounds.max.z >= TOWN.entryZ - 0.05 && bounds.max.z <= TOWN.entryZ + 0.05)
    assert.ok(bounds.max.y < -0.15)
    assert.ok(bounds.min.x > centre - 2.6 && bounds.max.x < centre + 2.6)
    for (let z = 14.21; z < TOWN.entryZ - 0.19; z += 0.11) {
      assert.ok(visible(centre, z))
      for (let x = lo; x <= hi; x += 0.13) assert.ok(visible(x, z) || land(x, z), `exposed bed at ${x},${z}`)
    }
    for (let x = bounds.min.x; x < bounds.max.x; x += 0.13)
      assert.ok(land(x, crossing), `uncovered bridge at ${x},${crossing}`)
  }
})

test('the shoulder camera stays under the west arch on the return walk along either railing', () => {
  const back = new T.Vector3(0, -Math.sin(0.28), Math.cos(0.28))
  for (const side of [-1, 1]) {
    const p = new T.Vector3(-18 + 1.68 * side, -2, 140.69)
    const reach = galleryReach(p, 0.47, back, 3.61)
    const lens = new T.Vector3(p.x, 0.47, p.z).addScaledVector(back, reach)
    const h = lens.y + (lens.z - 137) / 1.7 - 2.131
    assert.ok(reach > 1.46 && reach < 3.61)
    assert.ok(Math.hypot(lens.x + 18, h) < 2.192 - 0.25)
  }
  assert.equal(galleryReach(new T.Vector3(-18, -2, 140.69), 0.47, back, 3.61), 3.61)
  assert.equal(galleryReach(new T.Vector3(18, -2, 172), 0.47, back, 3.61), 3.61)
})

test('the garden stream meets the pine bank upstream of both former cut ends', () => {
  const { bounds, visible } = surface('garden')
  for (let x = 15.82; x < 20; x += 0.11) {
    assert.ok(land(x, bounds.min.z), 'exposed northern edge')
    for (const z of [-52.18, -50.4, -38.51, -38.49, -36, -34]) assert.ok(visible(x, z))
  }
})

test('the sea meets the west gallery exactly along its sloping glass roof, from above and below', () => {
  const { mesh, bounds, visible } = surface('bay')
  const m = new Motion(new Build(), new T.Scene())
  tunnels(m, m.b.root)
  const glass = m.scene.children.find((o) => o.material?.vertexColors && o.material.transparent)
  const across = new T.Raycaster()
  assert.ok(mesh.geometry.attributes.position.count <= 180)
  for (let i = -21; i <= 21; i++) {
    const x = -18 + i / 10
    across.ray.origin.set(x, bounds.max.y, 137)
    across.ray.direction.set(0, 0, 1)
    const edge = across.intersectObject(glass)[0].point.z
    for (const below of [false, true]) {
      assert.ok(!visible(x, edge - 0.002, below), 'sea intrudes through the roof')
      assert.ok(visible(x, edge + 0.002, below), 'open seam outside the glass')
      assert.ok(visible(x, 137.08, below), 'the deck meets unbroken water')
    }
  }
  for (const x of [-20.21, -15.79]) for (const z of [137.8, 140.3, 144.2]) assert.ok(visible(x, z))
})

test('the east stairs meet the sea inside the portal and between the handrails in both directions', () => {
  const { visible } = surface('bay')
  for (const below of [false, true]) {
    for (const x of [13.32, 16.1, 19.27]) {
      for (const side of [-1, 1]) {
        assert.ok(!visible(x, 172 + 2.02 * side, below))
        assert.ok(visible(x, 172 + 2.27 * side, below))
      }
    }
    for (const z of [170.1, 172, 173.9]) {
      assert.ok(visible(13.01, z, below))
      assert.ok(visible(19.82, z, below))
      assert.ok(!visible(13.39, z, below))
    }
  }
})
