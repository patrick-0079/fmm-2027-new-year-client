import { type Part, LIGHT, NEON, star } from './blocks.ts'
import { seeded } from './rules.ts'

// Side view of a travelling star whale. Keep three articulated pieces in the
// meadow's shared model palette so a sighting adds no further downloads.
export const WHALE = 14,
  FLUKE = 15,
  FLIPPER = 16
export function starWhale(p: Part) {
  const w = p.at(WHALE * 8, 0, 0),
    r = seeded(927)
  // Each section gives the crown, underside and half breadth in pixels.
  const sections = [
    [2, -2, 3],
    [4, -3, 5],
    [5, -4, 6],
    [6, -5, 7],
    [6, -6, 7],
    [7, -6, 7],
    [7, -6, 7],
    [7, -6, 7],
    [7, -6, 7],
    [7, -6, 7],
    [6, -6, 7],
    [6, -5, 7],
    [6, -5, 7],
    [5, -5, 6],
    [5, -4, 6],
    [4, -4, 5],
    [4, -3, 5],
    [3, -3, 4],
    [3, -2, 4],
    [3, -1, 3],
    [3, 0, 3],
    [3, 1, 2],
    [4, 1, 2],
  ]
  // These coordinates are packed at x=112 before the catalogue recentres
  // them. A binary pitch keeps the edges coincident after Float32 rounding.
  const pixel = 169 / 1024
  for (const [i, [top, bottom, breadth]] of sections.entries()) {
    const q = w.at((i - 11) * pixel, 0, 0)
    const line = i < 17 ? Math.min(-0.5, bottom + 2) : bottom
    // The luminous top row owns its full voxel. A second face at the
    // same height underneath it would alternate blue and cyan in flight.
    q.box(
      0,
      ((line + top - 1) * pixel) / 2,
      0,
      pixel,
      (top - 1 - line) * pixel,
      breadth * 2 * pixel,
      i < 3 ? 0x5695d5 : i < 14 ? 0x658bdf : 0x7e8ede,
      NEON
    )
    q.box(0, (top - 0.5) * pixel, 0, pixel, pixel, (breadth * 2 + 0.064) * pixel, 0x81e0f4, NEON)
    if (bottom < line)
      q.box(
        0,
        ((bottom + line) * pixel) / 2,
        0,
        pixel,
        (line - bottom) * pixel,
        2 * pixel * (breadth - 0.23),
        i % 2 ? 0xcbf1ff : 0xe3f8ff,
        LIGHT
      )
    for (const k of [-1, 1]) {
      const z = k * (breadth * pixel + 0.013)
      const inset = 0.012
      if (i >= 4 && i <= 5) q.box(inset, i === 4 ? 0.17 : 0.19, z, pixel, 0.247, 0.067, 0x30335d)
      if (i === 4) q.cube(inset + 0.017, 0.218, z + k * 0.051, 0.099, 0xe5fbf6, LIGHT)
      if (i === 6 || i === 7) q.box(inset, -0.125, z, pixel, 0.113, 0.039, 0xff9abb, NEON)
      if (i < 4) q.box(inset, i < 3 ? -0.177 : -0.123, z, pixel, 0.044, 0.036, 0x494478)
      if (i > 8 && r() < 0.732) {
        q.cube(
          0,
          (0.22 + r() * 0.487) * top * pixel,
          z,
          0.058 + r() * 0.074,
          r() > 0.5 ? 0xffe997 : 0xb5fff8,
          LIGHT
        )
      }
    }
  }
  for (const k of [-1, 1]) w.glyph(star, -0.285, 0.553, k * 1.18, 0.074, 0.047, 0xffeba6, LIGHT)
  w.box(0.476, 1.053, 0, 0.543, 0.314, 0.332, 0x869cf0, NEON)
  w.box(0.648, 1.266, 0, 0.323, 0.231, 0.263, 0x90c9fc, NEON)
  const tail = p.at(FLUKE * 8, 0, 0)
  for (let i = 0; i < 7; i++) {
    tail.box(0.137 * i, 0.088 * i, 0, 0.205, 0.378 - 0.019 * i, 0.59 - 0.054 * i, 0x7999e7, NEON)
    for (const k of [-1, 1]) {
      const z = k * (0.082 + 0.164 * i)
      tail.box(0.904 + 0.092 * i, 0.51 + i * 0.036, z, 0.816 - 0.077 * i, 0.221, 0.164, 0x8394f4, NEON)
      tail.box(0.579 + 0.128 * i, 0.518 + i * 0.036, z, 0.089, 0.224, 0.148, 0xc1faff, LIGHT)
    }
  }
  const fin = p.at(FLIPPER * 8, 0, 0)
  for (let i = 0; i < 7; i++) {
    fin.box(
      0.067 * i,
      -0.035 * i,
      0.172 * i,
      0.687 - 0.065 * i,
      0.186,
      0.19,
      i === 6 ? 0x9feefa : 0x7097e5,
      NEON
    )
    fin.box(-0.292 + 0.098 * i, -0.032 * i, 0.172 * i, 0.093, 0.211, 0.184, 0xacfaff, LIGHT)
  }
}
