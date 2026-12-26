import {
  type Part,
  BEAM,
  LIGHT,
  SNOW,
  SOFT,
  WOOD,
  oak,
  walnut,
  gold,
  cream,
  snow,
  star,
  R,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { bayActivities } from './bay-plan.ts'

export const midnight = 0x26364f,
  brass = 0xd38b46,
  ink = 0x422e42,
  teal = 0x286974,
  cherry = 0xaf344a
// Tiny animations behind walls or in the depths don't need a draw call
// across the bay. Keep the timeline running so they resume at the correct
// phase. The radius allows for a tripod up to 18 metres from the player.
export function nearbyMotion(
  m: Motion,
  radius: number,
  p: Part,
  draw: (q: Part) => void,
  update: NonNullable<Parameters<Motion['moving']>[2]>
) {
  const limit = radius * radius
  m.moving(p, draw, (mesh, state) => {
    const dx = state.x - p.x,
      dz = state.z - p.z
    mesh.visible = dx * dx + dz * dz < limit
    if (mesh.visible) update(mesh, state)
  })
}

export function interact(p: Part, id: string, x: number, y: number, z: number, range = 2.22) {
  p.action(id, bayActivities[id][0], x, y, z, range)
}
export function board(m: Motion, p: Part, caption: string, w: number, color = midnight) {
  const h = w * 0.27
  p.solid(0, 0, 0, w + 0.14, h + 0.13, 0.18, brass, WOOD)
  p.box(0, 0, 0.083, w, h, 0.085, color)
  m.label(p.at(0, 0, 0.13), caption, w * 0.958, '#fff0c5', '#' + color.toString(16).padStart(6, '0'))
}
// A short pleated pendant with a tassel. The shade, gold edging and cord
// share the static batch. The warm spill is sampled from the baked grid.
export function pendant(p: Part, drop = 0.45, color = 0xff814b, radius = 5) {
  p.box(0, -drop * 0.5, 0, 0.054, drop, 0.062, brass)
  const q = p.at(0, -drop - 0.347, 0)
  q.solid(0, 0, 0, 0.607, 0.441, 0.587, color, LIGHT, false)
  for (const k of [-1, 1]) {
    q.box(0, k * 0.252, 0, 0.476, 0.107, 0.471, 0xffc266, LIGHT)
    q.box(0, k * 0.326, 0, 0.322, 0.064, 0.311, brass)
    q.box(k * 0.195, 0, 0, 0.028, 0.442, 0.591, cherry)
    q.box(0, 0, k * 0.194, 0.612, 0.442, 0.032, cherry)
  }
  q.cube(0, -0.416, 0, 0.121, gold, LIGHT)
  q.box(0, -0.589, 0, 0.105, 0.267, 0.106, cherry, SOFT)
  q.glow(0, 0, 0, 1.436, 0.27, color)
  q.light(0, -0.734, 0, radius, 1.385)
}
export function column(p: Part, h: number, shade = teal, r = 0.38) {
  p.solid(0, h / 2, 0, r, h, r, shade, BEAM)
  for (const y of [0.225, h - 0.225]) {
    p.solid(0, y, 0, r + 0.22, 0.45, r + 0.22, shade)
    p.box(0, y, 0, r + 0.24, 0.067, r + 0.24, gold)
  }
}
// Door is always cut into the collision shape too. A door with no side
// wall is useful in open arcades and for connecting two buildings.
export function door(p: Part, w: number, h: number, gap = 3.2, shade = cream, height = 3.25) {
  for (const k of [-1, 1]) {
    p.solid((k * (w + gap)) / 4, h / 2, 0, (w - gap) / 2, h, 0.24, shade)
    p.solid(k * (gap / 2 + 0.086), height / 2, 0.08, 0.23, height, 0.36, walnut, BEAM)
  }
  p.solid(0, (h + height) / 2, 0, gap, h - height, 0.24, shade)
  p.solid(0, height + 0.091, 0.12, gap + 0.51, 0.2, 0.34, walnut, WOOD)
}
export function pane(p: Part, w: number, h: number, shade = 0xffc27c) {
  p.solid(0, 0, 0, w, h, 0.16, walnut, WOOD)
  p.box(0, 0, 0.083, w - 0.21, h - 0.21, 0.067, shade, LIGHT)
  p.box(0, 0, 0.12, 0.084, h - 0.12, 0.083, walnut)
  p.box(0, 0.22, 0.12, w - 0.12, 0.078, 0.083, walnut)
  p.box(0, -h / 2, 0.067, w + 0.2, 0.14, 0.32, cream)
  p.light(0, -0.247, 0.412, 3.67, 0.911)
}
export function railing(p: Part, w: number, color = teal, icy = false, h = 1.1, inset = 0) {
  p.block(0, 0, w, 0.174, h, 0, false)
  // Trim a shared post from the start (+) or end (-) of the model only.
  if (inset) {
    p = p.at(inset / 2, 0, 0)
    w -= Math.abs(inset)
  }
  for (const y of [0.205, h - 0.064]) p.box(0, y, 0, w, 0.126, 0.161, color, WOOD)
  if (icy) p.box(0, h + 0.016, 0, w, 0.054, 0.168, snow, SNOW)
  const n = Math.ceil(w / 1.26)
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * w
    p.box(x, h * 0.5, 0, 0.134, h, 0.136, color, BEAM)
    if (i % 3 === 0 || i === n) p.cube(x, h + 0.036, 0, 0.158, 0xffc47b, LIGHT)
    if (i < n) p.box(x + w / (2 * n), h * 0.52, 0, 0.062, h - 0.28, 0.072, brass)
  }
}
// Low-poly stepped run. At 20 cm each tread is below the shared riser
// limit, even at an oblique approach. +z is at the foot of the stairs.
export function flight(p: Part, n: number, run: number, w: number, step = 0.2, rail = 0, color = oak) {
  const depth = run / n
  for (let i = 0; i < n; i++) {
    const q = p.at(0, (i + 1) * step, -(i + 0.5) * depth)
    q.solid(0, -0.14, 0, w, 0.28, depth + 0.002, i % 2 ? color : brass, WOOD)
    q.box(0, -0.044, depth / 2, w, 0.068, 0.037, cream)
    if (i % 3 === 0) q.box(0, -0.119, depth / 2 + 0.008, w * 0.22, 0.035, 0.026, gold, LIGHT)
    if (rail) {
      const x = rail * (w / 2 - 0.055)
      q.block(x, 0, 0.1, depth, 0.958, 0, false)
      q.box(x, 0.48, 0, 0.086, 0.96, 0.095, teal)
      q.box(x, 0.931, 0, 0.119, 0.141, depth + 0.009, brass)
      if (i % 5 === 1) {
        q.cube(x, 1.073, 0, 0.174, 0xffcd72, LIGHT)
        q.light(x * 0.692, 1.13, 0, 3.626, 0.89)
      }
    }
  }
}
export function lamp(p: Part, shade = teal) {
  column(p, 2.95, shade, 0.155)
  p.solid(0, 3.26, 0, 0.46, 0.664, 0.46, 0xffcc83, LIGHT)
  p.box(0, 3.61, 0, 0.72, 0.119, 0.72, shade)
  p.box(0, 3.723, 0, 0.529, 0.123, 0.529, snow, SNOW)
  p.cube(0, 3.889, 0, 0.197, brass)
  for (const x of [-0.218, 0.218])
    for (const z of [-0.218, 0.218]) p.box(x, 3.26, z, 0.062, 0.689, 0.062, shade)
  p.glow(0, 3.24, 0, 1.74, 0.45)
  p.light(0, 2.874, 0, 6.72, 1.73)
}
export function clockwork(p: Part, r: number, shade = brass) {
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12,
      x = Math.cos(a) * r,
      y = Math.sin(a) * r
    p.box(x, y, 0, 0.291 * r, 0.291 * r, 0.14 * r, shade)
    if (i % 2 === 0) p.cube(x * 1.169, y * 1.169, 0, 0.203 * r, shade)
    if (i % 6 === 0)
      p.box(x / 2, y / 2, 0.003, Math.abs(x) + 0.14 * r, Math.abs(y) + 0.14 * r, 0.145 * r, shade)
    if (i % 3 === 0) p.cube(x, y, 0.076 * r, 0.062 * r, gold, LIGHT)
  }
  p.cube(0, 0, 0, 0.419 * r, ink)
  p.glyph(star, 0, 0, 0.216 * r, r * 0.044, 0.029, gold, LIGHT)
}
export function steam(m: Motion, p: Part, key: string) {
  for (let i = 0; i < 3; i++)
    nearbyMotion(
      m,
      42,
      p,
      (q) => {
        q.box(0, 0, 0, 0.54, 0.395, 0.46, 0xe7edff, SOFT)
        q.cube(0.19, 0.12, 0.11, 0.31, 0xfdf2de, SOFT)
      },
      (mesh, s) => {
        const t = s.slow ? 0.23 + i * 0.24 : (s.t * 0.384 + i / 3) % 1
        const size = (0.36 + Math.sin(t * Math.PI)) * (s.age(key) < 4 ? 1.28 : 0.75)
        mesh.scale.setScalar(size)
        mesh.position.set(p.x + 0.7 * t * t, p.y + t * 2.8, p.z + 0.17 * Math.sin(t * 8))
        mesh.rotation.y = t * 1.32
      }
    )
}
export function woodBridge(p: Part, length: number, width: number) {
  p.solid(0, -0.116, 0, width, 0.232, length, walnut, WOOD)
  const n = Math.ceil(length / 0.4)
  for (let i = 0; i < n; i++)
    p.box(
      0,
      -0.014,
      ((i + 0.5) / n - 0.5) * length,
      width,
      0.042,
      length / n - 0.01,
      i % 2 ? 0xc78853 : oak,
      WOOD
    )
  for (const side of [-1, 1]) railing(p.at(side * (width / 2 - 0.09), 0, 0, R), length, teal, true)
}
