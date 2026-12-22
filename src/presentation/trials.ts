import {
  type Part,
  BEAM,
  WOOD,
  SOFT,
  SNOW,
  LIGHT,
  CHECK,
  cream,
  gold,
  star,
  heart,
  snow,
  walnut,
  R,
} from '../blocks.ts'
import { parcels } from '../core/trials.ts'
import { hoops, hoopRadius, rangeSpot } from '../core/hoops.ts'
import type { Motion } from '../district.ts'
import { smooth } from '../rules.ts'

const tau = Math.PI * 2
const spruce = 0x246367,
  ink = 0x362c49,
  red = 0xc93251,
  mint = 0x73efcd
const flake = ['#..#..#', '.#####.', '..###..', '#######', '..###..', '.#####.', '#..#..#']
const wraps = [red, 0x319989, 0x6176be, 0xe07456, 0x3c8898, 0x934e81, 0x44837c, 0xcf4861, 0xb87a42]

// Shooting line, about 5 m from the first ring. Its inlaid decoration and
// the holographic diamonds have no volume above the traversable paving.
export function snowHoops(m: Motion, p: Part) {
  const q = p.at(-6.384, 0, -3.913, R)
  q.solid(0, 0.383, 0, 1.763, 0.762, 0.815, spruce, WOOD)
  q.solid(0, 0.838, 0, 1.874, 0.175, 0.899, walnut, WOOD)
  q.box(0, 0.951, 0, 1.839, 0.062, 0.866, snow, SNOW)
  q.box(0, 0.204, 0.423, 1.756, 0.113, 0.046, gold)
  q.box(0, 0.497, 0.415, 1.694, 0.474, 0.036, ink)
  m.label(q.at(0, 0.506, 0.438), '飞雪穿环', 1.469, '#ffedc6', '#362c49')
  q.solid(0, 1.168, -0.153, 0.641, 0.37, 0.321, red, CHECK)
  q.glyph(flake, 0, 1.176, 0.026, 0.047, 0.05, cream, LIGHT)
  for (const side of [-1, 1]) {
    q.block(0.598 * side, 0, 0.46, 0.58, 1.334, 0.945)
    for (let j = 0; j < 4; j++)
      q.cube(
        side * (0.511 + (j % 2) * 0.163),
        1.08 + (j === 3 ? 0.199 : 0),
        j === 3 ? 0 : (j - 1) * 0.16,
        0.218,
        snow,
        SNOW
      )
  }
  q.action('range', '飞雪穿环 · 取球开新局', 0, 1.017, 0.464, 2.24)
  q.light(0, 1.69, 0.324, 3.575, 1.28)
  const line = p.at(rangeSpot.x, 0, rangeSpot.z, R)
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16
    line.box(0.769 * Math.cos(a), 0.014, 0.769 * Math.sin(a), 0.134, 0.025, 0.134, i % 4 ? 0xe7a343 : spruce)
  }
  for (let j = 0; j < 3; j++)
    for (const k of [-1, 1]) line.box(k * j * 0.113, 0.021, 0.265 - j * 0.119, 0.129, 0.027, 0.135, spruce)
  for (const [i, h] of hoops.entries()) {
    const ring = p.at(h.x, h.y, h.z, h.angle)
    const pole = h.y - hoopRadius
    const base = ring.at(0, -h.y, 0)
    base.solid(0, pole * 0.5, 0, 0.169, pole, 0.181, spruce, BEAM)
    base.solid(0, 0.135, 0, 0.857, 0.283, 0.69, walnut, WOOD)
    base.solid(0, 0.305, 0, 0.884, 0.083, 0.74, snow, SNOW)
    base.box(0, 0.164, 0.347, 0.716, 0.138, 0.026, h.color)
    base.box(0, pole - 0.118, 0, 0.309, 0.141, 0.29, gold)
    for (let j = 0; j < 24; j++) {
      const a = (j * tau) / 24,
        x = Math.sin(a) * hoopRadius,
        y = Math.cos(a) * hoopRadius
      ring.solid(x, y, 0, 0.223, 0.223, 0.193, j % 3 ? h.color : gold, SOFT)
      for (const sign of [-1, 1]) ring.cube(x, y, sign * 0.109, 0.084, j % 2 ? cream : h.color, LIGHT)
    }
    ring.box(0, hoopRadius + 0.156, 0, 0.74, 0.116, 0.263, snow, SNOW)
    ring.glyph(star, 0, hoopRadius + 0.233, 0, 0.053, 0.185, h.color, LIGHT)
    ring.light(0, 0.265, 0.144, 2.48, 0.844)
    m.moving(
      ring,
      (r) => {
        for (let j = 0; j < 24; j++) {
          const a = (j * tau) / 24
          r.cube(Math.sin(a) * hoopRadius, Math.cos(a) * hoopRadius, 0, 0.23, j % 3 ? mint : cream, LIGHT)
        }
        for (const s of [-1, 1]) r.glyph(star, s * 0.406, 1.013, 0, 0.055, 0.112, cream, LIGHT)
      },
      (o, s) => {
        o.visible = s.count(h.id) > 0
        if (o.visible)
          o.scale.setScalar(s.slow ? 1 : 1 + 0.125 * Math.sin(smooth(0, 0.431, s.age(h.id)) * Math.PI))
      }
    )
    const flag = q.at((i - 1) * 0.203, 1.394, -0.165)
    flag.cube(0, 0, 0, 0.113, h.color)
    m.moving(
      flag,
      (r) => r.glyph(star, 0, 0, 0, 0.028, 0.151, mint, LIGHT),
      (o, s) => {
        o.visible = s.count(h.id) > 0
      }
    )
  }
  m.moving(
    q.at(0, 1.57, 0),
    (r) => {
      for (let i = -2; i <= 2; i++)
        r.glyph(star, 0.326 * i, 0.273 - 0.042 * i * i, 0, 0.044, 0.133, i % 2 ? gold : cream, LIGHT)
    },
    (o, s) => {
      o.visible = s.count('hoopsWin') > 0
      if (o.visible) o.position.y = 1.57 + (s.slow ? 0 : 0.064 * Math.sin(s.t * 2.867))
    }
  )
}

function packageBox(p: Part, i: number, w: number, h: number) {
  const paper = wraps[i],
    stripe = i % 2 === 0 ? gold : cream
  const trim = Math.min(h * 0.33, 0.157)
  p.box(0, (h - trim) / 2, 0, w * 0.978, h - trim, w * 0.978, paper, i % 3 === 0 ? CHECK : SOFT)
  p.box(0, h - trim * 0.66, 0, w, trim * 0.681, w, paper, WOOD)
  p.box(0, h - trim * 0.165, 0, w, trim * 0.33, w, snow, SNOW)
  for (let j = 0; j < 4; j++) {
    const q = p.at(0, 0, 0, j * R)
    q.box(0, h * 0.5, w * 0.485, w * 0.146, h, w * 0.047, stripe)
    q.box(0, h, w * 0.246, w * 0.14, 0.024, w * 0.513, stripe)
    if (h > 0.35) {
      q.box(0, h - trim, w * 0.49, w, 0.043, 0.014, ink)
      for (const k of [-1, 1]) q.cube(w * 0.392 * k, h - 0.104, w * 0.501, 0.083, cream, LIGHT)
    }
    if (h > 1.08) q.glyph(j % 2 ? heart : star, 0, h - 0.67, w * 0.518, 0.077, 0.053, i % 2 ? paper : cream)
  }
}

// Miniature of the real jumping course. The route loops around the lamp
// instead of ascending a straight staircase toward the tower.
export function trailGuide(m: Motion, p: Part) {
  p.solid(0, 0.069, 0, 2.616, 0.138, 1.371, spruce, WOOD)
  p.box(0, 0.132, 0, 2.571, 0.057, 1.353, snow, SNOW)
  p.solid(0, 0.713, -0.586, 2.481, 1.293, 0.109, ink)
  p.box(0, 1.402, -0.586, 2.557, 0.115, 0.135, gold)
  p.glyph(heart, 0, 0.93, -0.517, 0.101, 0.034, red)
  for (const [i, b] of parcels.entries()) {
    const x = (b.x - 9.47) * 0.264,
      z = (b.z + 18.802) * 0.11,
      h = b.y * 0.169 + 0.074
    const q = p.at(x, 0.157, z)
    q.solid(0, h * 0.5, 0, 0.332, h, 0.213, wraps[i])
    q.box(0, h - 0.028, 0, 0.354, 0.069, 0.224, cream)
    q.box(0, h * 0.5, 0.119, 0.047, h, 0.023, gold)
    m.moving(
      q.at(0, h + 0.162, 0),
      (r) => r.glyph(star, 0, 0, 0, 0.031, 0.089, gold, LIGHT),
      (o, s) => {
        o.visible =
          s.slow ||
          Math.floor((s.count('trailGuide') ? s.age('trailGuide') : s.t) * 2.12) % parcels.length === i
      }
    )
  }
}

export function starTrail(m: Motion, p: Part) {
  const entry = p.at(10.254, 0, -13.867, 0.168)
  entry.solid(0, 0.828, 0, 0.161, 1.685, 0.164, walnut, BEAM)
  entry.solid(0, 1.49, 0, 1.851, 0.622, 0.203, spruce, WOOD)
  entry.box(0, 1.812, 0, 1.936, 0.114, 0.296, snow, SNOW)
  m.label(entry.at(0, 1.486, 0.109), '雪夜踏星', 1.722, '#ffecc4', '#246367')
  entry.glyph(star, 0, 2.059, 0, 0.073, 0.126, gold, LIGHT)
  entry.light(0, 1.633, 0.514, 3.343, 1.025)
  for (const [i, b] of parcels.entries()) {
    const { x, z, y, size } = b,
      q = p.at(x, 0, z)
    // Towers are stacks of presents with one continuous, flat support.
    q.block(0, 0, size, size, y)
    const count = Math.ceil(y / 1.91)
    for (let j = 0; j < count; j++) {
      const h = y / count
      packageBox(q.at(0, h * j, 0), j === count - 1 ? i : (i + j + 3) % wraps.length, size, h)
    }
    const top = q.at(0, y, 0)
    const next = parcels[i + 1]
    if (next) {
      const heading = Math.atan2(next.x - x, next.z - z),
        r = top.at(0, 0, 0, heading)
      for (let j = 0; j < 3; j++)
        for (const k of [-1, 1]) r.box(0.127 * j * k, 0.023, 0.745 - 0.117 * j, 0.148, 0.031, 0.139, ink)
    }
    m.moving(
      top,
      (r) => {
        for (const k of [-1, 1]) {
          r.box(k * (size * 0.5 - 0.057), 0.016, 0, 0.108, 0.039, size, mint, LIGHT)
          r.box(0, 0.016, k * (size * 0.5 - 0.057), size, 0.039, 0.108, mint, LIGHT)
        }
      },
      (o, s) => {
        o.visible = (s.trail?.current ?? 0) > i
      }
    )
  }
  // One marker, shared by all nine platforms. A completed run blooms into
  // a ring of starlight high enough to see from the boulevard.
  m.moving(
    p,
    (q) => {
      q.glyph(star, 0, 0, 0, 0.142, 0.27, gold, LIGHT)
      q.at(0, 0, 0, R).glyph(star, 0, 0, 0, 0.132, 0.26, gold, LIGHT)
      for (let j = 0; j < 8; j++)
        q.cube(0.677 * Math.cos((tau * j) / 8), -0.541, 0.671 * Math.sin((tau * j) / 8), 0.112, cream, LIGHT)
    },
    (o, s) => {
      const pad = parcels[s.trail?.current ?? 0]
      o.visible = !!pad
      if (!pad) return
      o.scale.setScalar(0.69)
      o.position.set(pad.x, pad.y + 1.017 + (s.slow ? 0 : 0.102 * Math.cos(s.t * 3.536)), pad.z)
      o.rotation.y = s.slow ? 0.165 : s.t * 1.612
    }
  )
  const last = parcels[parcels.length - 1]
  m.moving(
    p.at(last.x, last.y, last.z),
    (q) => {
      for (let j = 0; j < 14; j++) {
        const a = (j * tau) / 14,
          r = q.at(0, 0, 0, a)
        r.glyph(
          star,
          0,
          0.44 * Math.sin(a * 3),
          2.28,
          j % 2 ? 0.073 : 0.123,
          0.131,
          j % 2 ? mint : gold,
          LIGHT
        )
        for (let k = 0; k < 5; k++) r.cube(0, -0.296 - k * 0.193, 2.285, 0.126 - 0.016 * k, cream, LIGHT)
      }
    },
    (o, s) => {
      const u = s.trail?.age ?? 0
      o.visible = s.trail?.current === parcels.length && u < 6
      if (!o.visible) return
      const k = s.slow ? 1 : smooth(0, 1.164, u)
      o.position.y = last.y + 0.512 + 2.491 * k
      o.rotation.y = s.slow ? 0 : u * 0.582
      o.scale.setScalar(k * (1 - smooth(5.171, 6, u)))
    }
  )
}
