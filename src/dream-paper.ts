import { type Part, BEAM, LIGHT, NEON, R, SOFT, WOOD, star } from './blocks.ts'
import { type Motion } from './district.ts'
import { dreamChapter } from './dream-layout.ts'
import { animate } from './dream-stage.ts'
import { tau } from './dream-routes.ts'

export const ink = 0x483563
export const raspberry = 0xd74368
export const gilt = 0xffc261
export const page = 0xffedcf
export const ice = 0xb5efff

export function lettering(m: Motion, p: Part, text: string, width = 2.7, colour = '#4b3261') {
  if (typeof document === 'undefined') return
  const chapter = dreamChapter(p.z)
  m.label(p, text, width, '#fff1cb', colour)
  const sign = m.scene.children[m.scene.children.length - 1]
  m.updates.push((s) => (sign.visible = dreamChapter(s.z) === chapter))
}

// Ribbed paper lanterns use the same baked light atlas and material as
// the scenery. A fine gold knot and tassel read clearly from below.
export function paperLantern(p: Part, scale = 1) {
  const s = scale
  p.solid(0, 0, 0, 1.16 * s, 0.94 * s, 1.16 * s, 0xf7434b, LIGHT)
  for (const sign of [-1, 1]) {
    p.solid(0, 0.54 * s * sign, 0, 0.938 * s, 0.158 * s, 0.938 * s, 0xff7151, NEON)
    p.solid(0, 0.666 * s * sign, 0, 0.728 * s, 0.118 * s, 0.728 * s, gilt, LIGHT)
    const face = p.at(0, 0, 0, sign * Math.PI * 0.5)
    for (const panel of [face, face.at(0, 0, 0, Math.PI * 0.5)]) {
      panel.box(0, 0, 0.588 * s, 0.395 * s, 0.722 * s, 0.031 * s, 0xff9756, LIGHT)
      for (const x of [-0.469, 0.469])
        panel.box(x * s, 0, 0.591 * s, 0.073 * s, 0.936 * s, 0.033 * s, raspberry, SOFT)
    }
  }
  p.box(0, -0.846 * s, 0, 0.124 * s, 0.248 * s, 0.119 * s, gilt, LIGHT)
  p.solid(0, -1.158 * s, 0, 0.227 * s, 0.421 * s, 0.217 * s, raspberry, NEON)
  p.glow(0, 0, 0.681 * s, 2.14 * s, 0.29, 0xff7b40)
  p.light(0, -0.43 * s, 0.82 * s, 5.17 * s, 1.94)
}

export function bookmark(m: Motion, p: Part, text: string, ribbon = raspberry) {
  p.solid(0, 0.079, 0, 1.63, 0.158, 1.19, ink, WOOD)
  p.solid(0, 0.55, 0, 1.43, 0.8, 0.97, page, SOFT)
  p.solid(0, 0.97, 0, 1.59, 0.107, 1.15, ribbon, WOOD)
  p.box(0, 0.565, 0.502, 0.34, 0.83, 0.07, ribbon, SOFT)
  for (let i = 0; i < 3; i++) p.box(0, 0.32 + i * 0.19, 0.492, 1.42, 0.03, 0.023, gilt)
  p.solid(0, 1.997, -0.21, 1.471, 1.948, 0.381, ribbon, SOFT)
  p.solid(-0.675, 1.997, -0.021, 0.167, 1.955, 0.144, ink, WOOD)
  for (const y of [1.111, 2.891]) p.box(0, y, -0.008, 1.354, 0.041, 0.064, gilt, LIGHT)
  for (const side of [-1, 1]) p.box(0.614 * side, 1.999, -0.008, 0.041, 1.793, 0.064, gilt, LIGHT)
  p.box(0.228, 2.66, 0.021, 0.54, 1.097, 0.078, gilt, SOFT)
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++)
      p.box(
        0.228 + side * (0.032 + i * 0.067),
        2.141 - i * 0.034,
        0.021,
        0.071,
        0.083 + i * 0.072,
        0.073,
        gilt,
        SOFT
      )
  p.glyph(star, 0.228, 2.553, 0.089, 0.061, 0.041, page, LIGHT)
  p.box(0, 1.618, 0.034, 1.46, 0.486, 0.071, ink, SOFT)
  lettering(m, p.at(0, 1.618, 0.073), text, 1.402)
  p.glow(0.228, 2.553, 0.129, 0.87, 0.22, ribbon)
  p.light(0, 2.3, 0.42, 4.72, 1.8)
}

// Dashes narrow toward the next landmark. Keep them thin enough for
// footsteps, camera rays and hand-held fireworks to see the real surface.
export function stitch(p: Part, points: [number, number][], colour = gilt) {
  for (let j = 1; j < points.length; j++) {
    const [x, z] = points[j - 1],
      dx = points[j][0] - x,
      dz = points[j][1] - z
    const count = Math.max(1, Math.round(Math.hypot(dx, dz) / 0.82))
    const angle = Math.atan2(dx, dz)
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count
      const q = p.at(x + dx * t, 0.015, z + dz * t, angle)
      if (i % 5 === 2) {
        for (const s of [-1, 1]) q.box(s * 0.093, 0, 0, 0.087, 0.014, 0.302, colour, LIGHT, -s * 0.71)
      } else q.box(0, 0, 0, 0.099, 0.018, 0.427, colour, LIGHT)
    }
  }
}

export function chain(p: Part, end: [number, number, number], sag: number, colours: number[]) {
  const [x, y, z] = end
  const count = Math.max(2, Math.round(Math.hypot(x, y, z) / 1.29))
  const point = (t: number) => [x * t, y * t - 4 * t * (1 - t) * sag, z * t] as const
  for (let i = 1; i <= count; i++) {
    const [a, b, c] = point((i - 1) / count),
      [d, e, f] = point(i / count)
    p.bar(a, b, c, d, e, f, 0.08, ink, BEAM)
    if (i < count) {
      p.box(d, e - 0.14, f, 0.067, 0.32, 0.067, gilt)
      const colour = colours[i % colours.length]
      p.glyph(star, d, e - 0.43, f, 0.073, 0.1, colour, LIGHT)
      if (i % 3 === 1) p.glow(d, e - 0.45, f, 0.87, 0.19, colour)
    }
  }
}

export function starGate(m: Motion, p: Part, colour: number) {
  const radius = 2.54
  for (let i = 0; i < 26; i++) {
    const a = ((i - 4) * tau) / 34
    const x = radius * Math.cos(a),
      y = 1.97 + radius * Math.sin(a)
    p.solid(x, y, 0, 0.505, 0.49, 0.62, i % 2 ? ink : colour, SOFT)
    p.box(x, y, 0.327, 0.31, 0.318, 0.09, i % 3 ? gilt : page, LIGHT)
    if (i % 5 === 2) p.glow(x, y, 0.49, 1.42, 0.3, colour)
  }
  for (const d of [-1, 1]) p.solid(2 * d, 0.274, 0, 1.24, 0.548, 1.09, ink, WOOD)
  p.light(0, 2.8, 0, 6.1, 2.15)
  animate(
    m,
    p.at(0, 2.33, 0),
    (q) => {
      for (let i = 0; i < 13; i++) {
        const a = (tau * i) / 13
        q.glyph(
          star,
          1.64 * Math.cos(a),
          1.64 * Math.sin(a),
          0,
          0.038 + (i % 3) * 0.015,
          0.05,
          i % 2 ? colour : page,
          LIGHT
        )
      }
    },
    (mesh, s) => {
      mesh.rotation.z = s.slow ? 0 : s.t * 0.21
    }
  )
}

export function cloud(p: Part, span: number, colour: number, solid = false) {
  // An island's top lies on the supplied y plane, with stepped strata below.
  const stem = span * 0.41
  for (let i = -3; i <= 3; i++) {
    const h = span * (0.26 - 0.018 * i * i)
    const w = span * Math.sqrt(1 - (i * i) / 13)
    if (solid) p.solid(0, -h / 2, i * span * 0.104, w, h, span * 0.104, colour, SOFT)
    else p.box(0, -h / 2, i * span * 0.104, w, h, span * 0.104, colour, SOFT)
    if (i % 2 === 0) p.box(0, -h, i * span * 0.104, w * 0.98, 0.075, span * 0.102, ice, SOFT)
  }
  if (solid) {
    p.solid(0, -stem * 0.69, 0, stem * 0.57, stem * 0.29, stem * 0.54, colour, SOFT)
    p.solid(0, -stem * 0.87, 0, stem * 0.36, stem * 0.22, stem * 0.33, colour, SOFT)
  } else {
    p.box(0, -stem * 0.78, 0, stem * 0.43, stem * 0.43, stem * 0.41, colour, SOFT)
  }
}

export function lantern(p: Part, size: number, colour: number) {
  p.solid(0, 0, 0, 0.51 * size, 0.72 * size, 0.51 * size, colour, LIGHT)
  for (const s of [-1, 1]) {
    p.box(0, s * size * 0.38, 0, 0.58 * size, 0.106 * size, 0.58 * size, ink, SOFT)
    p.box(0, 0, s * size * 0.26, 0.099 * size, 0.67 * size, 0.04 * size, page, NEON)
    p.box(s * size * 0.26, 0, 0, 0.099 * size, 0.67 * size, 0.04 * size, page, NEON, R)
  }
  p.box(0, -0.59 * size, 0, 0.077 * size, 0.34 * size, 0.077 * size, gilt, SOFT)
  p.glow(0, 0, 0, size * 1.95, 0.3, colour)
}

export function starBlock(p: Part, pixel: number, d: number) {
  for (const [i, row] of star.entries()) {
    for (const run of row.matchAll(/#+/g)) {
      const width = run[0].length
      p.solid(
        (run.index + width / 2 - row.length / 2) * pixel,
        ((star.length - 1) / 2 - i) * pixel,
        0,
        width * pixel,
        pixel,
        d,
        gilt,
        LIGHT
      )
    }
  }
}
