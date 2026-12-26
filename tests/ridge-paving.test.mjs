import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cream } from '../src/blocks.ts'
import { construct } from '../src/world.ts'

// Survey the actual park drawing at the walk and former raised-trim levels,
// including any other surface that could cover a tile at the same depth.
const { bricks } = construct('ridge').build
const tiles = bricks
  .filter((b) => [0.035, 0.0455].some((height) => Math.abs(b.y + b.h / 2 - height) < 1e-5))
  .map(({ x, z, angle, w, d, color, y, h }) => {
    const s = Math.abs(Math.sin(angle)),
      c = Math.abs(Math.cos(angle))
    const dx = (c * w + s * d) / 2,
      dz = (c * d + s * w) / 2
    return { l: x - dx, r: x + dx, t: z - dz, b: z + dz, color, top: y + h / 2 }
  })

test('the park has no overlapping paving, trim or crossing inlays', () => {
  assert.ok(tiles.length > 0 && tiles.length <= 740)
  const gap = 0.028 - 1e-6
  const overlaps = []
  const sorted = [...tiles].sort((a, b) => a.l - b.l)
  for (const [i, a] of sorted.entries()) {
    assert.ok(Math.abs(a.top - 0.035) < 1e-6)
    assert.ok(a.l < a.r && a.t < a.b)
    for (let j = i + 1; j < sorted.length && sorted[j].l < a.r + gap; j++) {
      const b = sorted[j]
      if (Math.min(a.b, b.b) + gap > Math.max(a.t, b.t)) overlaps.push([b.l, Math.max(a.t, b.t)])
    }
  }
  assert.equal(overlaps.length, 0, 'overlapping faces near ' + JSON.stringify(overlaps.slice(0, 3)))
})

// Close just the 28 mm mortar joints for an exact area check. The test
// measures entire rectangles rather than sampling a handful of centre lines.
function covered(x, z, w, d) {
  let area = 0
  for (const tile of tiles) {
    const dx = Math.min(tile.r + 0.014, x + w / 2) - Math.max(tile.l - 0.014, x - w / 2)
    const dz = Math.min(tile.b + 0.014, z + d / 2) - Math.max(tile.t - 0.014, z - d / 2)
    if (dx > 0 && dz > 0) area += dx * dz
  }
  assert.ok(Math.abs(w * d - area) < 1e-7, `paving at ${x},${z} covers ${area} of ${w * d}`)
}

test('all ten original walks remain paved from end to end', () => {
  for (const rect of [
    [74.5, 86, 37, 4.7],
    [64.65, 107.05, 17.3, 2.72],
    [73.91, 88.91, 2.44, 54],
    [95.02, 105.5, 2.17, 21],
    [84.44, 92.04, 21.86, 2.12],
    [81.33, 74.73, 2.18, 20],
    [97.16, 74.45, 31.73, 2.18],
    [111, 85.1, 26, 2.13],
    [66, 61.86, 18, 2.17],
    [66.44, 42, 20.56, 2.37],
  ])
    covered(...rect)
})

test('corners, tees and the crossroads have borders only on closed arms', () => {
  for (const [x, z, w, d, closed] of [
    [73.91, 61.86, 2.44, 2.17, 'NE'],
    [73.91, 86, 2.44, 4.7, ''],
    [73.91, 92.04, 2.44, 2.12, 'W'],
    [73.91, 107.05, 2.44, 2.72, 'E'],
    [81.33, 74.45, 2.18, 2.18, 'W'],
    [81.33, 86, 2.18, 4.7, 'S'],
    [95.02, 92.04, 2.17, 2.12, 'NE'],
  ]) {
    covered(x, z, w, d)
    for (const [side, dx, dz] of [
      ['W', -1, 0],
      ['E', 1, 0],
      ['N', 0, -1],
      ['S', 0, 1],
    ]) {
      const px = x + dx * (w / 2 - 0.08),
        pz = z + dz * (d / 2 - 0.08)
      const at = tiles.filter((t) => t.l < px && t.r > px && t.t < pz && t.b > pz)
      assert.equal(at.length, 1, `${side} edge at ${x},${z}`)
      assert.equal(at[0].color === cream, closed.includes(side), `${side} trim at ${x},${z}`)
    }
  }
  covered(95.02, 94.05, 2.17, 1.9)
})
