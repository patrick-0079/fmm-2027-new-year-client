import { type Part, BEAM, WOOD, SNOW, LIGHT, R, gold, snow, oak, pine, walnut, cream } from './blocks.ts'
import type { Motion } from './district.ts'
import { lantern } from './props.ts'

// All joins are in local coordinates. Rails, treads and the climbing surfaces
// use the same transforms as the walls, also in the compact scene builder.
export function balustrade(p: Part, span: number, color = pine, high = 1.02) {
  const n = Math.max(1, Math.ceil(span / 1.68))
  p.solid(0, high - 0.06, 0, span, 0.12, 0.14, color, WOOD)
  p.box(0, high + 0.026, 0, span, 0.057, 0.15, snow, SNOW)
  p.solid(0, high * 0.38, 0, span, 0.11, 0.1, color, WOOD, false)
  for (let i = 0; i <= n; i++) {
    const x = span * (i / n - 0.5)
    p.solid(x, high * 0.5, 0, 0.128, high, 0.14, color, BEAM)
    p.box(x, high + 0.087, 0, 0.173, 0.083, 0.178, i % 4 ? cream : gold, i % 4 ? WOOD : LIGHT)
  }
}

export function stairway(p: Part, n: number, rise: number, run: number, width = 2.32, rails = true) {
  for (let i = 0; i < n; i++) {
    const q = p.at(0, ((i + 1) * rise) / n, (-(i + 0.5) * run) / n)
    q.solid(0, -0.128, 0, width, 0.256, run / n - 0.002, i % 2 ? 0xd19963 : 0xdbab75, WOOD)
    q.box(0, -0.028, run / n / 2, width, 0.052, 0.039, 0xf2cc91)
    for (const side of [-1, 1]) {
      const r = q.at(side * (width / 2 - 0.059), 0, 0)
      r.solid(0, -0.288, 0, 0.134, 0.346, run / n + 0.004, walnut, BEAM)
      if (!rails) continue
      r.solid(0, 0.92, 0, 0.104, 0.224, run / n + 0.004, pine, WOOD, false)
      if (i % 3 === 0 || i === n - 1) {
        r.solid(0, 0.44, 0, 0.103, 0.886, 0.102, walnut, BEAM)
        r.box(0, 1.055, 0, 0.158, 0.079, 0.17, i % 6 === 0 ? gold : cream, LIGHT)
      }
    }
  }
}

export function planks(p: Part, w: number, d: number, color = oak, h = 0.24) {
  p.solid(0, -h / 2, 0, w, h, d, walnut, WOOD)
  const rows = Math.ceil(d / 0.373)
  for (let i = 0; i < rows; i++) {
    p.box(0, -0.016, ((i + 0.5) / rows - 0.5) * d, w, 0.041, d / rows - 0.007, i % 4 ? color : 0xc88654, WOOD)
  }
}

export function board(m: Motion, p: Part, text: string, w = 2.6) {
  p.solid(0, 0.83, 0, 0.169, 1.66, 0.161, walnut, BEAM)
  p.solid(0, 1.55, 0, w + 0.24, 0.84, 0.154, oak, WOOD)
  p.box(0, 1.55, 0.076, w + 0.08, 0.692, 0.039, 0x31505a, WOOD)
  p.box(0, 2.016, 0, w + 0.31, 0.092, 0.227, snow, SNOW)
  m.label(p.at(0, 1.55, 0.1), text, w, '#ffefc5', '#31505a')
  lantern(p.at(0, 2.064, 0), 0.55, 1.2)
}

export function trail(p: Part, points: [number, number][], w = 2.08, wood = false) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = points[i - 1],
      [x, z] = points[i]
    const angle = Math.atan2(x - a, z - b)
    const len = Math.hypot(x - a, z - b),
      n = Math.ceil(len / 0.416)
    const line = p.at(a, 0.008 + i * 0.001, b, angle)
    for (let j = 0; j < n; j++) {
      const q = line.at(0, j * 0.00003, ((j + 0.5) * len) / n)
      if (wood) {
        q.box(0, 0, 0, w, 0.059, len / n - 0.015, j % 2 ? 0xb27a57 : 0xc69066, WOOD)
        for (const side of [-1, 1]) q.cube(side * (w / 2 - 0.095), 0.031, 0, 0.046, walnut)
      } else {
        const step = w / 4
        for (let k = 0; k < 4; k++)
          q.box(
            (k - 1.5) * step,
            0,
            0,
            step - 0.029,
            0.053,
            len / n - 0.018,
            (j + k) % 3 ? 0xd2bcae : 0xeed9bb
          )
      }
    }
  }
}

export function archSign(m: Motion, p: Part, text: string, color = 0x427366) {
  for (const s of [-1, 1]) {
    const q = p.at(s * 1.81, 0, 0)
    q.solid(0, 1.775, 0, 0.246, 3.55, 0.287, color, BEAM)
    q.solid(0, 0.28, 0, 0.552, 0.56, 0.532, 0x958584)
    q.solid(0, 2.7, 0, 0.54, 0.14, 0.511, walnut, WOOD)
    lantern(q.at(0, 2.77, 0.14), 0.67)
    q.at(0, 0, 0, s * R).bar(0, 2.8, 0, 0, 3.38, -0.7, 0.12, cream)
  }
  p.solid(0, 3.478, 0, 4.73, 0.22, 0.57, oak, WOOD)
  p.solid(0, 3.694, 0, 4.96, 0.267, 0.65, color, WOOD)
  p.solid(0, 3.895, 0, 5, 0.138, 0.7, snow, SNOW)
  p.solid(0, 3.372, 0.31, 2.7, 0.88, 0.227, walnut, WOOD)
  m.label(p.at(0, 3.366, 0.438), text, 2.43)
}
