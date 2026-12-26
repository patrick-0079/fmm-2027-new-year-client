import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { fitFaces } from '../src/fit-faces.ts'
import { carouselShell, panels } from '../src/carousel-shell.ts'
import { zoneKeys } from '../src/rules.ts'
import { construct } from '../src/world.ts'

test('the backing gives way to inset panels and leaves ordinary joints untouched', () => {
  const block = { x: 0, y: 1, z: 0, w: 2, h: 2, d: 2, angle: 0 }
  const adjacent = [{ ...block }, { ...block, x: 2 }, { ...block, y: 3 }, { ...block, z: -2 }]
  const original = structuredClone(adjacent)
  fitFaces(adjacent)
  assert.deepEqual(adjacent, original)
  for (const angle of [0, 0.375, -0.89, Math.PI, Math.PI / 2]) {
    const wall = { ...block, angle }
    const face = {
      ...block,
      angle: angle + Math.PI / 2,
      w: 0.025,
      h: 0.7,
      d: 0.8,
      x: Math.sin(angle) * 0.9875,
      z: Math.cos(angle) * 0.9875,
    }
    const top = { ...block, y: 1.95, h: 0.1, w: 1.2, d: 1.2, angle: angle + 0.746 }
    const details = structuredClone([face, top])
    fitFaces([wall, face, top])
    assert.deepEqual([face, top], details)
    const normal = wall.x * Math.sin(angle) + wall.z * Math.cos(angle)
    assert.ok(normal + wall.d / 2 <= 0.998001 && wall.y + wall.h / 2 <= 1.998001)
    assert.ok(Math.abs(normal - wall.d / 2 + 1) < 1e-8 && Math.abs(wall.y - wall.h / 2) < 1e-8)
  }
  const stack = Array.from({ length: 9 }, () => ({ ...block, h: 0.012 }))
  fitFaces(stack)
  assert.equal(new Set(stack.map((b) => (b.y + b.h / 2).toFixed(5))).size, stack.length)
  assert.ok(stack.every((b) => b.h >= 0.00719))
})

test('the carousel has one winding per face, welded seams and a continuous pole rail', () => {
  const geometry = carouselShell()
  const { position, normal, paint } = geometry.attributes
  assert.equal(geometry.instanceCount, 1)
  assert.equal(position.count, paint.count)
  const edges = new Map()
  const index = geometry.index.array
  for (let i = 0; i < index.length; i += 3) {
    const p = Array.from(index.slice(i, i + 3), (j) => new T.Vector3().fromBufferAttribute(position, j))
    const n = new T.Vector3().fromBufferAttribute(normal, index[i])
    assert.ok(new T.Triangle(...p).getNormal(new T.Vector3()).dot(n) > 0.99999)
    for (let j = 0; j < 3; j++) {
      const a = p[j].toArray().join(),
        b = p[(j + 1) % 3].toArray().join()
      const edge = a + '/' + b
      assert.ok(!edges.has(edge), 'two triangles share the same directed edge')
      edges.set(edge, [a, b])
    }
  }
  const exposed = [...edges.values()].filter(([a, b]) => !edges.has(b + '/' + a))
  assert.equal(exposed.length, 2 * panels)
  for (const [a, b] of exposed)
    for (const point of [a, b]) {
      const [x, y, z] = point.split(',').map(Number)
      assert.ok(y === 0 || (Math.abs(y - 3.8) < 1e-5 && Math.hypot(x, z) < 0.86), 'gap at ' + point)
    }
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial())
  for (let i = 0; i < panels; i++)
    for (const offset of [-0.48, -0.203, 0.11, 0.48]) {
      const a = ((i + offset) * Math.PI * 2) / panels
      for (const r of [3.39, 3.5, 3.61]) {
        for (const [from, direction, target] of [
          [3, -1, 0.21],
          [3, 1, 3.94],
          [8, -1, 4.393],
        ]) {
          const origin = new T.Vector3(Math.sin(a) * r, from, Math.cos(a) * r)
          const ray = new T.Raycaster(origin, new T.Vector3(0, direction, 0))
          const hits = ray.intersectObject(mesh)
          assert.ok(
            hits.length > 0 && Math.abs(hits[0].point.y - target) < 1e-5,
            'surface missing at ' + origin.toArray()
          )
          if (from === 3) assert.equal(hits.length, 1)
        }
      }
    }
  mesh.material.dispose()
  geometry.dispose()
})
// Inspect the packed precision, including the original maps. Two faces
// sharing an outward normal can fight only if they overlap on the other
// axes. Project onto the footprint axes of both boxes to rule out seams
// and the empty corners of rotated boxes' world-space bounds.
function packedBox(b) {
  const f = Math.fround
  const x = f(b.x),
    y = f(b.y),
    z = f(b.z),
    hw = f(b.w) / 2,
    hh = f(b.h) / 2,
    hd = f(b.d) / 2
  const c = Math.cos(f(b.angle)),
    s = Math.sin(f(b.angle))
  const rx = Math.abs(hw * c) + Math.abs(hd * s),
    rz = Math.abs(hw * s) + Math.abs(hd * c)
  return { x, y, z, hw, hh, hd, c, s, left: x - rx, right: x + rx, back: z - rz, front: z + rz }
}
const tolerance = 0.00006
function conflict(a, b) {
  const dy = Math.abs(a.y - b.y)
  if (dy >= a.hh + b.hh - tolerance) return false
  const dx = b.x - a.x,
    dz = b.z - a.z
  const ca = Math.abs(a.c * b.c + a.s * b.s),
    sa = Math.abs(a.c * b.s - a.s * b.c)
  const prX = Math.abs(dx * a.c - dz * a.s),
    prZ = Math.abs(dx * a.s + dz * a.c)
  const bx = ca * b.hw + sa * b.hd,
    bz = ca * b.hd + sa * b.hw
  if (
    prX >= a.hw + bx - tolerance ||
    prZ >= a.hd + bz - tolerance ||
    Math.abs(dx * b.c - dz * b.s) >= b.hw + ca * a.hw + sa * a.hd - tolerance ||
    Math.abs(dx * b.s + dz * b.c) >= b.hd + ca * a.hd + sa * a.hw - tolerance
  )
    return false
  const aligned = (offset, h1, h2) => Math.abs(offset - Math.abs(h1 - h2)) < tolerance
  return (
    aligned(dy, a.hh, b.hh) || (Math.min(ca, sa) < 1e-6 && (aligned(prX, a.hw, bx) || aligned(prZ, a.hd, bz)))
  )
}
test('all eight districts keep overlapping faces apart at packed Float32 precision', () => {
  for (const zone of zoneKeys) {
    const rows = new Map()
    for (const brick of construct(zone).build.bricks) {
      const b = packedBox(brick)
      for (let k = Math.floor(b.back); k <= Math.floor(b.front); k++) {
        if (!rows.has(k)) rows.set(k, [])
        rows.get(k).push(b)
      }
    }
    for (const row of rows.values()) {
      row.sort((a, b) => a.left - b.left)
      for (let i = 0; i < row.length; i++) {
        const a = row[i]
        for (let j = i + 1; j < row.length && row[j].left < a.right - tolerance; j++) {
          const b = row[j]
          if (a.front > b.back + tolerance && b.front > a.back + tolerance && conflict(a, b))
            assert.fail(zone + ' has overlapping faces at ' + [a.x, a.y, a.z] + ' and ' + [b.x, b.y, b.z])
        }
      }
    }
  }
})
