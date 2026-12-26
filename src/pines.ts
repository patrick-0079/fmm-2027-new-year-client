import {
  type Part,
  BEAM,
  LIGHT,
  LEAF,
  SNOW,
  SOFT,
  STAR,
  WOOD,
  R,
  gold,
  snow,
  oak,
  cream,
  walnut,
  star,
  pink,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { fir } from './garden.ts'
import { fence, lantern, waylight } from './props.ts'
import { archSign, balustrade, planks, trail } from './timber.ts'
import { cellarEnd, pineBridges, pineStream } from './valley-plan.ts'
import { conservatory } from './conservatory.ts'
import { garland, luckyKnot, paperLamp } from './festive.ts'

const bark = 0x784f3e
const cedar = 0x32646a

function yard(p: Part) {
  // Preserve the cut-out for the open cellar and its east stairwell.
  const bank = (left: number, right: number, back: number, front: number) => {
    const w = right - left,
      d = front - back
    const q = p.at((right + left) / 2, 0, (front + back) / 2)
    q.box(0, -0.412, 0, w, 0.788, d, 0xc6d4f2, SNOW)
    for (let i = 0; i < w * d * 0.33; i++) {
      const size = 0.184 + q.rnd() * 0.69
      const r = q.at((q.rnd() - 0.5) * w, 0, (q.rnd() - 0.5) * d)
      r.box(0, -0.018, 0, size, 0.061, size * 0.581, snow, SNOW)
      if (i % 7 === 1) r.box(0.11, 0.061, -0.077, 0.121, 0.143, 0.074, 0x79a48b, LEAF)
    }
  }
  bank(-17, 15.8, -70, -52.046)
  bank(-17, 15.8, -48.754, -46.6)
  bank(-17, -5.4, -46.6, -36.6)
  bank(5.4, 15.8, -46.6, -42.48)
  bank(5.4, 15.8, -39.52, -36.6)
  bank(cellarEnd, 15.8, -42.48, -39.52)
  bank(-17, 15.8, -36.6, -34)
  fence(p.at(-17, 0, -70), 32.79)
  for (const x of [-16.982, 15.73]) fence(p.at(x, 0, -70, -R), 36.1)
  trail(
    p,
    [
      [9.31, -31],
      [9.5, -34.4],
      [13.98, -39.68],
      [13.97, -43.1],
      [7.78, -46.88],
      [5.5, -47.4],
      [5.5, -49],
    ],
    2.03
  )
  trail(
    p,
    [
      [-10, -33],
      [-10, -49],
    ],
    2.19
  )
  trail(
    p,
    [
      [-10, -52],
      [-10.18, -58.47],
    ],
    1.794
  )
  trail(
    p,
    [
      [5.5, -52],
      [5.5, -53],
      [7.3, -54.6],
      [7.3, -56],
    ],
    2.061
  )
  trail(
    p,
    [
      [-11.28, -54.625],
      [-6.241, -54.626],
      [-2, -55.61],
      [4.6, -53.74],
    ],
    1.557,
    true
  )
  trail(
    p,
    [
      [-9.632, -46.84],
      [-5.41, -45.57],
      [-0.34, -45.42],
      [5.5, -47.4],
    ],
    1.757,
    true
  )
  for (const [x, z, h] of [
    [-14.2, -42.3, 8.58],
    [-7.14, -42.6, 4.23],
    [-14.61, -46.26, 5.36],
    [-2.42, -41.48, 5.67],
    [2.85, -38.42, 4.26],
    [3.57, -43.48, 5.84],
    [14.26, -47.41, 4.481],
    [-14.81, -53.91, 5.28],
    [-14.55, -67.661, 6.7],
    [-8.38, -68.235, 5.29],
    [-3.267, -66.85, 8.846],
    [-1.346, -61.86, 5.431],
    [-3.76, -58.98, 6.233],
    [0.53, -68.385, 5.528],
    [7.39, -68.623, 4.32],
    [13.28, -68.314, 4.78],
    [13.34, -53.903, 3.9],
  ])
    fir(p.at(x, 0, z), h, 1, true)
}

function stream(m: Motion) {
  const p = m.b.root.at(0, 0, pineStream)
  p.box(-0.6, -0.44, 0, 33.5, 0.37, 3.47, 0x5589ac, LEAF)
  for (let i = 0; i < 94; i++) {
    const r = p.at(-17 + p.rnd() * 32.79, 0, (p.rnd() - 0.5) * 2.828)
    const w = 0.21 + p.rnd() * 1.163
    r.box(0, -0.248 + r.rnd() * 0.036, 0, w, 0.023, 0.117, i % 3 ? 0x8cbed1 : 0xb4e4f2, LEAF)
  }
  for (const side of [-1, 1]) {
    const z = side * 1.745
    for (const [x, w] of [
      [-14.35, 5.34],
      [-2.25, 12.26],
      [11.46, 8.643],
    ]) {
      const q = p.at(x, 0, z)
      balustrade(q, w, cedar, 0.88)
      for (let i = 0; i < w / 0.506; i++) {
        const r = q.at(-w / 2 + i * 0.506, 0, 0.082 * side)
        r.solid(0, -0.13, 0, 0.508, 0.562 + 0.193 * q.rnd(), 0.35, 0x9297a3)
        r.box(0, 0.19, 0, 0.47, 0.075, 0.421, snow, SNOW)
      }
    }
  }
  for (const x of pineBridges) {
    const b = p.at(x, 0.066, 0)
    planks(b, 3.234, 3.74, 0xc28662)
    for (const side of [-1, 1]) {
      balustrade(b.at(side * 1.523, 0, 0, R), 3.637, bark, 0.877)
      for (const edge of [-1, 1]) lantern(b.at(side * 1.523, 0.98, edge * 1.797), 0.664)
    }
  }
  const q = p.at(-2.11, 0, 2.061)
  q.solid(0, 0.434, 0, 1.28, 0.867, 0.741, oak, WOOD)
  q.solid(0, 0.966, 0, 1.502, 0.184, 0.931, cream, WOOD)
  for (let i = -1; i <= 1; i++) {
    q.cube(i * 0.321, 1.192, 0, 0.226, 0x8b5031, SOFT)
    q.cube(i * 0.321, 1.298, 0, 0.191, bark, SOFT)
  }
  q.action('pineFloat', '放一颗松果去旅行', 0, 1.108, 0.14, 2.09)
  for (let i = 0; i < 3; i++) {
    m.moving(
      q,
      (r) => {
        r.box(0, 0, 0, 0.786, 0.146, 0.525, 0xd09a6c, WOOD)
        r.cube(0.059, 0.127, 0, 0.244, 0xb96744, SOFT)
        r.box(-0.129, 0.316, 0, 0.034, 0.628, 0.034, bark)
        r.glyph(star, -0.129, 0.527, 0, 0.068, 0.105, i % 2 ? pink : gold, STAR)
      },
      (o, s) => {
        const a = s.age('pineFloat') - i * 1.88
        o.visible = a >= 0 && a <= 14
        if (!o.visible) return
        o.position.set(
          -16.614 + a * 2.27,
          -0.173 + 0.04 * Math.sin(a * 6.8),
          p.z + Math.sin(a * 1.05 + i) * 0.591
        )
        o.rotation.y = 0.31 * Math.cos(a * 1.05)
      }
    )
  }
}

function bunny(p: Part, color: number) {
  p.box(0, 0.307, 0, 0.594, 0.538, 0.744, color, SOFT)
  p.box(0, 0.631, 0.247, 0.69, 0.621, 0.549, color, SOFT)
  p.cube(0, 0.373, -0.428, 0.261, cream, SOFT)
  p.box(0, 0.551, 0.526, 0.094, 0.063, 0.034, 0xee7799)
  for (const s of [-1, 1]) {
    p.box(0.213 * s, 1.056, 0.243, 0.207, 0.568, 0.218, color, SOFT)
    p.box(0.213 * s, 1.024, 0.36, 0.117, 0.378, 0.034, pink, SOFT)
    p.box(0.156 * s, 0.673, 0.531, 0.069, 0.116, 0.044, 0x432b3a)
    p.box(0.22 * s, 0.56, 0.532, 0.137, 0.063, 0.041, 0xffb2bd)
    p.box(0.224 * s, 0.086, 0.284, 0.243, 0.172, 0.418, color, SOFT)
  }
}

function warren(m: Motion, p: Part) {
  const ring = (q: Part, r: number, w: number, n: number, h: number) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) * Math.PI * 2) / n
      if (Math.cos(a) > 0.5 && Math.abs(Math.sin(a) * r) < 1.76 && q.y < 2.39) continue
      const t = q.at(Math.sin(a) * r, 0, Math.cos(a) * r, a)
      t.solid(
        0,
        h * 0.5,
        0,
        (Math.PI * 2 * r) / n + 0.056,
        h - 0.012,
        w,
        (i + Math.floor(q.y * 3)) % 4 ? 0xe9eff9 : 0xcbdaf1,
        SNOW
      )
    }
  }
  for (let i = 0; i < 8; i++)
    ring(p.at(0, 0.41 * i, 0), 4.15 - Math.max(i - 3, 0) ** 2 * 0.081, 0.8, 32, 0.417)
  p.solid(0, 3.361, 0, 5.845, 0.321, 5.82, snow, SNOW)
  p.solid(0, 3.632, 0, 4.467, 0.268, 4.481, 0xdadff5, SNOW)
  for (const s of [-1, 1]) {
    const r = p.at(1.48 * s, 0, 4.023)
    r.solid(0, 1.17, 0, 0.713, 2.341, 1.523, 0x97bee7, SNOW)
    r.solid(0, 1.21, 0, 0.394, 2.434, 1.652, snow, SNOW)
    const ear = p.at(1.37 * s, 3.55, 0.44)
    ear.solid(0, 1.317, 0, 0.83, 2.78, 0.96, snow, SNOW)
    ear.box(0, 1.399, 0.498, 0.443, 1.82, 0.076, 0xffb8d1, SOFT)
    ear.solid(0.108 * s, 2.771, 0, 0.646, 0.482, 0.713, snow, SNOW)
    p.solid(s * 0.989, 3.248, 4.392, 0.178, 0.249, 0.159, 0x432b3a)
    p.box(s * 1.24, 3.134, 4.493, 0.197, 0.096, 0.054, pink, SOFT)
    luckyKnot(p.at(1.499 * s, 1.77, 4.918), 0.618)
    paperLamp(p.at(1.96 * s, 2.766, 4.252), 0.71)
    p.light(s * 1.661, 2.178, 4.58, 4.493, 1.316)
    waylight(p.at(2.05 * s, 0, 4.643), 0.934)
  }
  p.solid(0, 2.584, 4.057, 3.632, 0.481, 1.629, snow, SNOW)
  p.solid(0, 2.971, 3.813, 2.876, 0.34, 1.185, 0xdedff5, SNOW)
  p.solid(0, 3.167, 4.177, 2.988, 0.472, 0.567, 0xe7eff8, SNOW)
  p.box(0, 3.132, 4.484, 0.295, 0.203, 0.132, pink, SOFT)
  garland(p.at(0, 2.54, 4.911), 3.526)
  for (let i = -2; i <= 2; i++) {
    const b = p.at(0, 0, 0, i * 0.592).at(0, 2.406, -3.316)
    b.glyph(star, 0, 0, 0, 0.067, 0.114, i % 2 ? gold : cream, STAR)
    b.box(0, 0.354, 0, 0.03, 0.35, 0.03, oak)
  }
  p.box(0, 0.043, 0, 4.176, 0.123, 4.28, 0x9173a4, SOFT)
  p.box(0, 0.071, 0, 3.92, 0.091, 4.012, 0xf1bcc9, SOFT)
  p.light(0, 1.725, 0.55, 5.828, 2.085)
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.622
    const b = p.at(Math.sin(a) * 2.84, 0, -Math.cos(a) * 2.84, -a)
    b.solid(0, 0.293, 0, 1.588, 0.565, 1.242, walnut, WOOD)
    b.box(0, 0.616, 0, 1.6, 0.168, 1.25, 0xe2af75, LEAF)
    lantern(b.at(0.568, 0.692, -0.294), 0.504)
    m.moving(
      b,
      (q) => bunny(q, i % 2 ? 0xffd7b2 : snow),
      (o, s) => {
        const t = s.age('pineHare') - i * 0.175
        const awake = s.count('pineHare') % 2
        const k = s.slow ? 1 : Math.max(0, Math.min(1, t * 2))
        const f = awake ? k : 1 - k
        o.scale.y = 0.445 + f * 0.616
        o.position.y = 0.676 + (s.slow ? 0 : f * 0.442 * Math.max(0, Math.sin(t * 3.4)))
        o.rotation.y = b.angle + 0.19 * Math.cos(s.t * 2 + i)
      }
    )
  }
  const basket = p.at(0, 0, -0.785)
  basket.solid(0, 0.297, 0, 1.391, 0.594, 0.773, bark, WOOD)
  for (let i = -2; i <= 2; i++) {
    const r = basket.at(i * 0.229, 0.612, 0.066 * i)
    r.box(0, 0.08, 0, 0.173, 0.326, 0.165, 0xff8a38)
    r.box(0, 0.361, 0, 0.118, 0.301, 0.124, 0x7bd35f, LEAF)
  }
  basket.action('pineHare', '给雪兔分胡萝卜', 0, 0.857, 0, 2.39)
  for (let j = 0; j < 19; j++) {
    const b = p.at(Math.sin(j * 0.46) * 0.33, 0, 5 + j * 0.262, 0.44 * Math.sin(j))
    for (const s of [-1, 1]) b.box(0.102 * s, 0.054, 0, 0.082, 0.021, 0.134, 0x99b1d7, SOFT)
  }
}

export function pines(m: Motion) {
  const p = m.b.root
  yard(p)
  stream(m)
  conservatory(m)
  warren(m, p.at(-10.2, 0, -62))
  const gate = p.at(-10, 0, -38.42)
  archSign(m, gate, '初雪松林')
  const trailhead = gate.at(1.86, 0, 0)
  trailhead.solid(0, 1.13, 0.24, 0.758, 0.642, 0.182, walnut, BEAM)
  trailhead.glyph(star, 0, 1.13, 0.346, 0.074, 0.059, gold, LIGHT)
  trailhead.action('pineGate', '听一听松林的声音', 0, 1.198, 0.25)
}
