import {
  BEAM,
  WOOD,
  LIGHT,
  NEON,
  SNOW,
  SOFT,
  type Part,
  cream,
  gold,
  oak,
  pine,
  snow,
  star,
  walnut,
} from './blocks.ts'
import type { Motion, State } from './district.ts'
import { tint } from './lighting.ts'

export const indigo = 0x373863,
  purple = 0x7859ab,
  ruby = 0xdf4d69,
  teal = 0x177d87,
  mint = 0x7dfbe3
export const honey = 0xffdf83,
  violet = 0xb991ff,
  sky = 0x79cdff,
  rock = 0x566181
export const tau = 2 * Math.PI
export const candy = [0xff8696, 0x80deef, 0xffce5b, 0xa48fff, 0x7fe6a7]

// Only for small scenery. The transport fleet and sky silhouettes remain
// present across districts, and the district's light field stays unchanged.
export function visibleNear(
  mesh: { visible: boolean; position: { x: number; z: number } },
  s: State,
  range: number
) {
  const { x, z } = mesh.position
  mesh.visible = (s.x - x) ** 2 + (s.z - z) ** 2 <= range ** 2
  return mesh.visible
}

// Small silk lamps, a brass collar and three tassel threads. Their warm
// pool is baked into the district probes, with no extra per-frame draws.
export function silk(p: Part, scale = 1, cord = 0.37, color = 0xf7453d) {
  const s = scale
  p.box(0, 0.342 * s + cord / 2, 0, 0.037, cord, 0.037, walnut, BEAM)
  p.box(0, 0, 0, 0.68 * s, 0.43 * s, 0.51 * s, color, SOFT)
  p.box(0, 0, 0, 0.52 * s, 0.58 * s, 0.63 * s, color, SOFT)
  for (const side of [-1, 1]) {
    p.box(0, side * 0.304 * s, 0, 0.387 * s, 0.068 * s, 0.414 * s, gold)
    p.box(side * 0.21 * s, 0, 0, 0.037 * s, 0.523 * s, 0.643 * s, 0xff9941, LIGHT)
    p.box(0, 0, side * 0.322 * s, 0.087 * s, 0.288 * s, 0.027 * s, honey, LIGHT)
    p.box(0, 0, side * 0.325 * s, 0.216 * s, 0.101 * s, 0.028 * s, honey, NEON)
  }
  p.cube(0, -0.394 * s, 0, 0.092 * s, honey, NEON)
  for (let i = -1; i <= 1; i++)
    p.box(i * 0.046 * s, -0.569 * s, 0, 0.027 * s, (i === 0 ? 0.34 : 0.264) * s, 0.032 * s, i ? ruby : gold)
  p.glow(0, 0, 0, 1.94 * s, 0.447, 0xff6926, true)
  p.light(0, 0, 0, 5.13 * Math.min(1.22, s + 0.22), 2.76)
}

export function bow(p: Part, s = 1) {
  for (const side of [-1, 1]) {
    p.box(side * 0.215 * s, 0.071 * s, 0, 0.286 * s, 0.278 * s, 0.175 * s, ruby, SOFT)
    p.box(side * 0.228 * s, 0.081 * s, 0.095 * s, 0.203 * s, 0.129 * s, 0.044 * s, 0xa92e45)
    p.box(side * 0.139 * s, -0.193 * s, -0.017 * s, 0.174 * s, 0.361 * s, 0.079 * s, ruby, SOFT)
    p.box(side * 0.226 * s, -0.46 * s, -0.012 * s, 0.162 * s, 0.213 * s, 0.068 * s, ruby, SOFT)
  }
  p.cube(0, 0, 0.063 * s, 0.183 * s, gold)
}

/** One flat back, inset enamel face, four brass studs. Keep titles short
 * enough to be legible on the same canvas as the existing road signs. */
export function plaque(m: Motion, p: Part, text: string, width: number, color = indigo) {
  const h = width * 0.255
  p.solid(0, 0, 0, width + 0.21, h + 0.16, 0.173, honey)
  p.box(0, 0, 0.012, width + 0.13, h + 0.088, 0.18, color, SOFT)
  for (const side of [-1, 1])
    for (const row of [-1, 1]) p.cube(side * (width / 2 + 0.021), row * h * 0.44, 0.113, 0.055, cream, LIGHT)
  m.label(p.at(0, 0, 0.106), text, width, '#fff1cb', '#' + color.toString(16).padStart(6, '0'))
}

// Evergreen handrail or boundary fence in a local frame. The wire and
// uprights share one collision envelope, including the camera sweep.
export function railing(p: Part, length: number, height = 1.18, base = walnut, accent = honey) {
  const posts = Math.ceil(length / 2.4)
  const h = height
  p.block(0, 0, length, 0.16, h)
  for (const y of [0.3, h - 0.08]) p.box(0, y, 0, length, 0.135, 0.115, base, WOOD)
  for (let i = 0; i <= posts; i++) {
    const x = length * (i / posts - 0.5)
    p.box(x, h * 0.5, 0, 0.19, h, 0.19, base, BEAM)
    p.box(x, h + 0.01, 0, 0.22, 0.098, 0.22, accent, LIGHT)
    p.box(x, h + 0.093, 0, 0.244, 0.069, 0.244, snow, SNOW)
  }
}

export function rope(p: Part, length: number, drop: number, mix = false) {
  const count = Math.ceil(length / 0.6)
  for (let j = 0; j < count; j++) {
    const t = (j + 0.5) / count
    const x = length * (t - 0.5)
    const y = -drop * Math.sin(Math.PI * t)
    const col = mix ? candy[j % candy.length] : honey
    p.box(x, y, 0, length / count + 0.022, 0.05, 0.042, walnut, WOOD)
    p.cube(x, y - 0.13, 0, 0.15, col, LIGHT)
    if (!(j % 5)) p.glow(x, y - 0.13, 0, 0.83, 0.37, col, true)
  }
}
export function beacon(p: Part, h = 2.44, color = honey, bright = true) {
  p.block(0, 0, 0.38, 0.38, h + 0.4)
  p.box(0, h / 2, 0, 0.15, h, 0.15, indigo, BEAM)
  p.box(0, 0.2, 0, 0.4, 0.4, 0.4, indigo)
  p.box(0, 0.44, 0, 0.33, 0.08, 0.33, gold)
  p.box(0, h, 0, 0.32, 0.46, 0.32, color, LIGHT)
  p.box(0, h + 0.27, 0, 0.5, 0.11, 0.5, indigo)
  p.box(0, h + 0.35, 0, 0.36, 0.08, 0.36, snow, SNOW)
  p.box(0, h - 0.25, 0, 0.4, 0.095, 0.4, indigo)
  p.glow(0, h, 0, 2.84, 0.52, color)
  if (bright) p.light(0, h, 0, 5.5, 2.9)
}
export function stars(p: Part, radius = 0.83, color = honey) {
  for (let i = 0; i < 12; i++) {
    const q = p.at(0, 0, 0, (i * tau) / 12)
    q.box(0, 0, radius, 0.34 * radius, 0.052, 0.082, color, NEON)
  }
  p.box(0, 0, 0, 0.56 * radius, 0.035, 0.56 * radius, color, NEON, Math.PI / 4)
}
export function crystal(p: Part, size: number, col = sky, lit = false) {
  const half = size * 0.12
  for (let i = 0; i < 5; i++) {
    const b = [1.75, 2, 1.67, 1.13, 0.53][i] * half
    p.box(0, ((i + 0.5) * size) / 5, 0, b, size / 5, b, tint(col, 0.57 + 0.11 * i), SOFT)
    p.box(
      -0.08 * b,
      ((i + 0.5) * size) / 5,
      b * 0.49,
      b * 0.27,
      size / 5,
      b * 0.061,
      tint(col, 0.83 + 0.07 * i),
      LIGHT
    )
    p.box(-b * 0.49, ((i + 0.5) * size) / 5, 0, b * 0.042, size / 5, b * 0.83, col, NEON)
  }
  if (lit) {
    p.glow(0, 0.85 * size, 0, size * 1.26, 0.37, col)
    p.light(0, 0.82 * size, 0, 3, 1.34)
  }
}
export function geode(p: Part, h: number, col: number, solid = true) {
  if (solid) p.block(0, 0, 0.69 * h, 0.48 * h, h, 0)
  for (let i = 0; i < 5; i++) {
    const q = p.at(0, 0, 0, (i * tau) / 5)
    crystal(q.at(0, -0.066, 0.17 * h), h * (0.26 + p.rnd() * 0.43), i % 2 ? col : violet)
  }
  crystal(p, h, col, true)
}
export function steps(
  p: Part,
  count: number,
  depth: number,
  width: number,
  height = 0.2,
  wood = true,
  rail = true
) {
  // +local Z climbs. Collision follows individual treads, so returning to
  // a lower floor or sneaking at the edge uses standard terrain physics.
  for (let i = 0; i < count; i++) {
    const h = (i + 1) * height,
      z = (i + 0.5) * depth
    p.solid(
      0,
      h / 2,
      z,
      width,
      h,
      depth,
      wood ? (i % 2 ? oak : pine) : i % 2 ? rock : 0x72859b,
      wood ? WOOD : 0
    )
    p.box(
      0,
      h - 0.025,
      z - depth / 2 - 0.012,
      width,
      0.05,
      0.045,
      i % 4 === 0 ? honey : cream,
      i % 4 === 0 ? NEON : 0
    )
    if (rail)
      for (const side of [-1, 1]) {
        const x = side * (width / 2 - 0.07)
        p.block(x, z, 0.15, depth, h + 1.09, h)
        p.box(x, h + 1, z, 0.126, 0.122, depth + 0.036, walnut, WOOD)
        if (!(i % 4)) {
          p.box(x, h + 0.46, z, 0.137, 1.2, 0.137, pine, BEAM)
          p.cube(x, h + 1.1, z, 0.161, honey, LIGHT)
          if (i % 8 === 0) p.light(x, h + 1.25, z, 3.4, 1.4)
        }
      }
  }
}
export function stationArch(m: Motion, p: Part, title: string, width = 4.5, accent = ruby, h = 3.25) {
  const r = width / 2
  for (const side of [-1, 1]) {
    const x = r * side
    p.solid(x, h * 0.5, 0, 0.31, h, 0.36, accent, BEAM)
    for (const y of [0.12, 0.43, h - 0.42, h]) {
      p.box(x, y, 0, 0.45, 0.17, 0.49, cream)
      p.box(x, y + 0.11, 0, 0.47, 0.07, 0.51, gold)
    }
    p.box(x, h + 0.39, 0, 0.46, 0.52, 0.42, honey, LIGHT)
    p.glow(x, h + 0.39, 0, 1.95, 0.49)
    bow(p.at(x, h - 0.803, 0.23), 0.904)
  }
  p.solid(0, h, 0, width + 0.52, 0.34, 0.34, accent, WOOD)
  plaque(m, p.at(0, h + 0.12, 0.2), title, Math.min(width * 0.79, 3.9))
  p.glyph(star, 0, h + 1.03, 0, 0.14, 0.26, honey, LIGHT)
  p.light(0, h - 0.4, 0, 6.68, 3.65)
}
