import type { Game } from './game.ts'
import type { PyroProp } from './toys.ts'
import type { Wand } from './core/items.ts'
import { seeded, clamp, smooth } from './rules.ts'
import {
  Sparks,
  fox,
  note,
  rose,
  sun,
  pearl,
  scarlet,
  candy,
  aqua,
  pink,
  violet,
  amber,
  tau,
  ice,
} from './spark-art.ts'
import type { Vector3 } from 'three'
export type Stroke = { index: number; until: number; end?: number; prev?: Vector3; close?: Vector3 }

// Stroke offsets are relative, including after the meadow origin moves.
// Only points belonging to the same artist can complete a constellation.
export function joinStars(shot: PyroProp, active: PyroProp[]) {
  const open = active.filter(
    (q) =>
      (!q.remote || q.shooter !== null) &&
      q !== shot &&
      q.id === 'skywriter' &&
      q.shooter === shot.shooter &&
      q.remote === shot.remote &&
      q.stroke &&
      q.stroke.end === undefined &&
      q.age < q.stroke.until
  )
  open.sort((a, b) => a.stroke!.index - b.stroke!.index)
  const prev = open.at(-1),
    first = open[0]
  const attach = prev && first && first.stroke!.index === 0 && prev.pos.distanceToSquared(shot.pos) < 32 ** 2
  // A new line must not accidentally draw through an older one when the
  // player has walked away. Give the remaining stars their own short fade.
  if (!attach)
    for (const p of open) {
      p.stroke!.until = Math.min(p.stroke!.until, p.age + 0.67)
      p.stroke!.end = p.age
    }
  shot.stroke = {
    index: attach ? open.length : 0,
    prev: attach ? prev.pos.clone().sub(shot.pos) : undefined,
    until: attach ? Math.max(0.39, 10 - first.age) : 10,
  }
  if (shot.stroke.index === 3) {
    shot.stroke.close = first.pos.clone().sub(shot.pos)
    for (const p of [...open, shot]) {
      p.stroke!.end = p.age
      p.stroke!.until = p.age + 2.24
    }
    return true
  }
  return false
}
function writeStar(g: Game, q: PyroProp, b: Sparks) {
  const stroke = q.stroke!
  const { x, y, z } = q.pos
  const t = q.age,
    finale = stroke.end === undefined ? -1 : t - stroke.end
  const fade = 1 - smooth(stroke.until - 0.743, stroke.until, t)
  const r = (0.461 + Math.max(0, 0.137 * Math.sin(4 * finale))) * smooth(0, 0.194, t)
  b.star(0, 0, 0, r, stroke.index % 2 ? sun : aqua, fade)
  b.put(0, 0, 0, 0.956, pearl, 0.581 * fade, 4)
  b.pop(0, 0, 0, t, 0.717, ice, q.seed, 44)
  if (finale >= 0)
    b.pop(0, 0, 0, finale - 0.499, 0.99, stroke.index % 2 ? rose : violet, q.seed + 7, 87, 1.662)
  const join = (v: Vector3, start: number) => {
    if (t < start) return
    const count = Math.min(233, Math.ceil(12 * v.length() * b.density))
    for (let i = 1; i <= count; i++) {
      const k = i / count
      if (k > smooth(0, 0.234, t - start)) break
      const pulse = 0.5 + 0.5 * Math.cos(k * 9.424 - (b.reduced ? 0 : t) * 6.25)
      const drop = Math.max(0, finale - 0.697)
      g.details.dot(
        x + v.x * k,
        y + v.y * k - drop * drop * (0.34 + 0.69 * pulse),
        z + v.z * k,
        0.127 + 0.113 * pulse,
        finale < 0 ? ice : i % 5 ? sun : pink,
        fade * (0.57 + 0.39 * pulse)
      )
    }
  }
  if (stroke.prev) join(stroke.prev, 0)
  if (stroke.close) join(stroke.close, 0.215)
  return t < stroke.until
}

export function handArt(g: Game, q: PyroProp, id: Wand) {
  const t = q.age
  const p = q.pos,
    v = q.velocity
  const pitch = Math.atan2(v.y, Math.hypot(v.x, v.z))
  const scale = clamp(q.distance * 0.14, 0.153, 0.656)
  const density =
    (g.reduced ? 0.343 : g.lightEffects ? 0.668 : 1) * Math.min(1, 6 / (g.toys?.active.length || 1))
  const b = new Sparks(g.details.dot.bind(g.details), p.x, p.y, p.z, q.yaw, pitch, scale, density, g.reduced)
  if (id === 'skywriter') return writeStar(g, q, b)
  const rnd = seeded(q.seed)
  if (id === 'snap') {
    b.pop(0, 0, 0, t, 0.461, sun, q.seed, 67, 0.49)
    for (let i = 0; i < 104 * density; i++) {
      const angle = tau * rnd()
      const velocity = 1.04 + 1.87 * rnd(),
        k = 0.336 + t * velocity
      const x = p.x + t * k * Math.sin(angle),
        z = p.z + t * k * Math.cos(angle)
      const h = t * (1.68 + rnd() * 2.37 - 6.89 * t)
      if (h < -0.067) continue
      g.details.dot(x, p.y + h, z, 0.041 + 0.036 * rnd(), candy[i % 6], 1 - smooth(0.253, 0.78, t), 3)
    }
    return t < 0.789
  }
  if (id === 'treasure') {
    const n = Math.ceil(36 * density)
    for (let i = 0; i < n; i++) {
      const age = t - rnd() * 0.545,
        a = rnd() * tau
      const dist = 1.19 + 2.66 * rnd()
      const rise = 2.79 + rnd() * 3.1
      if (age < 0) continue
      const r = (1 - Math.exp(-age * 1.81)) * dist
      const x = r * Math.cos(a),
        y = rise * age - 3.67 * age * age
      const z = r * Math.sin(a) * 0.49
      const s = 0.108 + 0.182 * Math.abs(Math.sin(i + age * 3.74))
      const alpha = 1 - smooth(1.011, 1.942, age)
      if (i % 3) {
        for (let j = 0; j < 3; j++) b.put(x, y + 0.098 * j, z, s, scarlet, alpha, 3)
        b.put(x, y + 0.149, z + 0.027, 0.106, pearl, alpha, 3)
        b.put(x, y - 0.085, z, 0.135, sun, alpha)
      } else {
        b.put(x, y, z, 0.176, sun, alpha, 3)
        b.put(x, y + 0.086, z, 0.248, pearl, alpha)
        for (const k of [-1, 1]) b.put(x + k * 0.136, y + 0.047, z, 0.136, sun, alpha, 3)
      }
    }
    b.pop(0, 0, 0, t, 2.341, sun, q.seed, 104)
    return t < 2.477
  }
  if (id === 'mic') {
    for (let j = 0; j < 4; j++) {
      const f = t - j * 0.191
      if (f < 0) break
      const r = 2.096 * (1 - Math.exp(-2.38 * f))
      b.ring(0, 0, -f * 0.433, r, r, [rose, aqua, pink, violet][j], 0.13, 1 - smooth(0.25, 1.22, f))
    }
    for (let i = 0; i < 12; i++) {
      const a = t - i * 0.073,
        angle = i * 2.4
      if (a < 0) break
      const r = 2.55 * (1 - Math.exp(-3 * a))
      note(
        b,
        r * Math.sin(angle),
        r * Math.cos(angle) + 0.47 * a,
        0.313 * Math.sin(i),
        0.36 + 0.107 * Math.cos(5 * i),
        candy[i % 6],
        1 - smooth(0.367, 1.419, a)
      )
    }
    return t < 2.226
  }
  if (id === 'foxwand') {
    for (let j = 0; j < 8; j++) {
      const age = t - j * 0.057
      if (age < 0) break
      const r = clamp(1 - age / 0.976, 0, 1)
      b.put(0.346 * Math.cos(j * 2.76), -0.577 - 0.174 * (8 - j), 0.23 * (8 - j), 0.172, rose, r, 3)
      for (let k = 0; k < 3; k++)
        b.put(
          0.346 * Math.cos(j * 2.76) + 0.1 * (k - 1),
          -0.42 - 0.174 * (8 - j),
          0.23 * (8 - j),
          0.064,
          pearl,
          r,
          3
        )
    }
    const r = 1.69 * smooth(0, 0.565, t)
    fox(b, 0, 0.18 * Math.sin(6.4 * t), 0, r, 1 - smooth(1.022, 1.94, t), t)
    b.pop(0, 0, 0, t, 1.892, sun, q.seed, 83)
    for (let i = 0; i < 5; i++)
      b.put(
        Math.sin(i * 2.45) * 2.08,
        Math.cos(i * 2.45) * 1.23 + t,
        t * 0.288,
        0.198,
        pink,
        impulse(t, 0.512, 1.94),
        2
      )
    return t < 1.973
  }
  for (let i = 0; i < 5; i++) {
    const a = t - 0.099 * i,
      k = smooth(0, 0.634, a)
    if (a < 0) break
    const cx = (i - 2) * 1.301,
      cy = 0.289 * i - 0.713
    const n = Math.ceil(87 * density)
    for (let j = 0; j < n; j++) {
      const s = j / n,
        theta = s * 5.689 - 0.33
      const r = k * (0.879 - 0.666 * s)
      const x = cx * k - r * Math.sin(theta)
      const y = cy * k - r * Math.cos(theta)
      const alpha = 1 - smooth(0.58, 1.433, a)
      for (let u = 0; u < 3; u++)
        b.put(
          x + 0.13 * u * (1 - s),
          y - 0.187 * u * (1 - s),
          0.331 * Math.sin(4 * s),
          0.185 - u * 0.025,
          u === 2 ? scarlet : u ? amber : pearl,
          alpha
        )
    }
    b.pop(cx, cy + 0.4, 0.126, a - 0.577, 0.62, sun, q.seed + i, 54)
  }
  return t < 2.21
}
const impulse = (t: number, a: number, b: number) => Math.sin(Math.PI * clamp((t - a) / (b - a), 0, 1))
