import {
  type Part,
  BEAM,
  WOOD,
  SOFT,
  SNOW,
  LIGHT,
  LEAF,
  R,
  cream,
  oak,
  walnut,
  pine,
  snow,
  pink,
  violet,
  gold,
} from './blocks.ts'
import { bench, blossoms, festoon, lantern, planter, waylight } from './props.ts'
import { garland, luckyKnot, paperLamp } from './festive.ts'
import { tint } from './lighting.ts'
import { PLAZA } from './rules.ts'

// Nothing projects into the group photo. From the house to the heart court
// even the standing marks are flush inlays, visible from either viewpoint.
function mosaic(q: Part) {
  const w = 40,
    d = 29
  const tile = (PLAZA.halfWidth * 2) / w
  for (let j = 0; j < d; j++)
    for (let i = 0; i < w; i++) {
      const x = (i - (w - 1) / 2) * tile,
        z = (j - (d - 1) / 2) * tile
      const a = Math.min(i, w - i - 1),
        b = Math.min(j, d - j - 1)
      const band = Math.min(a, b, a + b - 3)
      const entry = Math.abs(x) < 2.04 || Math.abs(z) < 1.275
      let color = (i + j) % 2 === 0 ? 0xe2b4a0 : 0xedc4ac
      if (band < 0) color = 0xe4e3ed
      else if (!entry && band <= 2) color = [0x9b676d, 0xffdbad, 0xbe7679][band]
      else if ((a === 3 || b === 3) && !entry) color = 0xf9d3b3
      if (a + b === 7) color = 0xc97c75
      if (Math.abs(x) < 2.04 && b < 3) color = 0xedc2ac
      q.box(x, -0.065, z, tile - 0.005, 0.151, tile - 0.005, tint(color, 0.953 + q.rnd() * 0.066))
    }
  // Three staggered arcs of brass stars help arrange a group in rows.
  for (let j = -1; j <= 1; j++) {
    for (let i = -4; i <= 4; i++) {
      const x = i * 1.39 + (j === 0 ? 0 : 0.694 * Math.sign(-i))
      if (!i && j !== 0) continue
      const z = j * 1.64 - x * x * 0.029
      q.box(x, 0.015, z, 0.342, 0.008, 0.342, 0xc28379, SOFT, R / 2)
      q.box(x, 0.021, z, 0.243, 0.007, 0.243, 0xffde90, SOFT, R / 2)
      for (const k of [-1, 1])
        q.box(x, 0.027, z, k < 0 ? 0.307 : 0.072, 0.006, k > 0 ? 0.307 : 0.072, cream, SOFT)
    }
  }
  for (const s of [-1, 1]) {
    for (const x of [-5, -4, 4, 5])
      for (let i = 0; i < 3; i++)
        q.box(
          s * x * 1.135,
          0.024,
          s * (4.913 + 0.142 * (i - 1)),
          i === 1 ? 0.449 : 0.133,
          0.014,
          0.136,
          0xffe2ac,
          SOFT
        )
    q.light(4.19 * s, 3.11, 0, 8.53, 1.295)
    q.light(6.6 * s, 2.141, -3.582, 5.83, 1.234)
  }
  q.light(0, 3.27, 1.73, 8.65, 1.458)
}

function arbour(p: Part, id: string, col: number) {
  for (const s of [-1, 1]) {
    const beam = p.at(0, 0, s * 1.352)
    beam.solid(0, 3.312, 0, 6.943, 0.228, 0.283, pine, WOOD)
    beam.solid(0, 3.184, 0, 6.824, 0.064, 0.29, 0xedb47b)
    for (const t of [-1, 1]) {
      const pole = beam.at(t * 2.929, 0, 0)
      pole.solid(0, 1.658, 0, 0.237, 3.31, 0.258, walnut, BEAM)
      pole.solid(0, 0.34, 0, 0.432, 0.683, 0.422, 0xdb9871, WOOD)
      pole.solid(0, 0.735, 0, 0.48, 0.114, 0.492, cream)
      for (const y of [1.04, 2.876]) pole.box(0, y, 0, 0.28, 0.086, 0.28, gold)
      pole.solid(0, 3.084, 0, 0.383, 0.228, 0.426, oak, WOOD)
      if (s > 0) luckyKnot(pole.at(0, 2.171, 0.193), 0.647)
    }
    if (s < 0) {
      garland(beam.at(0, 2.946, 0.19), 5.784)
      planter(beam.at(2.057, 0, 0.046), 1.468)
      planter(beam.at(-2.057, 0, 0.046), 1.468)
    } else festoon(beam.at(-2.912, 3.137, 0.123), 5.824, 12, 0.323, true)
  }
  for (let i = -5; i <= 5; i++) {
    const q = p.at(i * 0.622, 3.527, 0)
    q.solid(0, 0, 0, 0.272, 0.181, 3.697, oak, WOOD)
    q.solid(0, 0.138, 0, 0.317, 0.105, 3.746, snow, SNOW)
    for (const s of [-1, 1]) {
      const y = 0.18 + p.rnd() * 0.129
      q.box(0, 0.085, 1.732 * s, 0.348, y, 0.558, 0x3e6658, LEAF)
      for (const k of [-1, 1]) q.cube(0.147 * k, y - 0.12, s * 1.997, 0.157, k < 0 ? cream : col, SOFT)
      if (i % 3 === 0) q.cube(0, -0.159, 1.88 * s, 0.124, gold, LIGHT)
    }
    if (Math.abs(i) === 3) {
      q.solid(0, -0.29, 0.13, 0.044, 0.677, 0.044, pine)
      paperLamp(q.at(0, -0.881, 0.13), 0.746)
    }
  }
  for (let i = -4; i <= 4; i++) p.box(i * 0.63, -0.055, 0, 0.624, 0.152, 2.967, i % 2 ? 0xf9d2ad : 0xe0af8b)
  bench(p.at(0, 0, -0.814), id)
  p.light(0, 2.144, 0.783, 4.8, 1.282)
}
export function photoGarden(root: Part) {
  const p = root.at(PLAZA.x, 0, PLAZA.z)
  mosaic(p)
  for (const s of [-1, 1]) {
    arbour(p.at(s * 12.173, 0, -1.331, -s * R), s < 0 ? 'Camellia' : 'Heather', s < 0 ? pink : violet)
    for (const z of [-5.334, -1.305, 1.675]) {
      const q = p.at(s * 8.618, 0, z)
      waylight(q, 0.951)
      if (z < 0) {
        const length = z < -2 ? 3.04 : 2.028
        const bed = q.at(0, 0, (length + 0.875) / 2, R)
        bed.solid(0, 0.122, 0, length, 0.236, 0.766, 0xc49084, WOOD)
        for (const side of [-1, 1]) bed.box(0, 0.264, side * 0.35, length, 0.082, 0.149, snow, SNOW)
        blossoms(bed.at(0, 0.21, 0), length, 1.165)
      }
    }
    for (let j = 0; j < 3; j++) {
      const q = p.at(s * (5.737 + j * 0.942), 0, -5.91)
      const h = 0.636 + 0.361 * j
      q.solid(0, h / 2, 0, 0.793, h, 0.794, j === 1 ? 0xa83952 : 0x764e71, WOOD)
      q.solid(0, h + 0.014, 0, 0.864, 0.081, 0.861, cream)
      lantern(q.at(0, h + 0.066, 0), 0.74 + j * 0.065)
    }
  }
}
