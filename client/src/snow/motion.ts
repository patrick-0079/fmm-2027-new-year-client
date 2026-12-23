import rink from '../../../server/src/room/snow/rink.json' with { type: 'json' }
import type { Fighter, Point } from './protocol.ts'

export type Move = { flags: number; yaw: number }
export type Physical = Point & { vy: number; crouched: boolean }
export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v))
}
export function wrap(turn: number) {
  return Math.atan2(Math.sin(turn), Math.cos(turn))
}
export const height = (p: { crouched: boolean }) => (p.crouched ? rink.crouching : rink.standing)
export function bound(p: Point) {
  const { radius: r, halfWidth: x, halfDepth: z, blocks } = rink
  p.x = clamp(p.x, r - x, x - r)
  p.z = clamp(p.z, r - z, z - r)
  for (const [bx, bz, w, d] of blocks) {
    const dx = p.x - bx,
      dz = p.z - bz
    const u = w / 2 + r - Math.abs(dx),
      v = d / 2 + r - Math.abs(dz)
    if (u > 0 && v > 0) {
      if (u < v) p.x += dx >= 0 ? u : -u
      else p.z += dz >= 0 ? v : -v
    }
  }
}
// Local movement prediction uses the simulation's axes, acceleration, cover
// and jump rules. Acknowledged input is discarded on every full snapshot.
export function step(p: Physical, input: Move, dt: number, others: readonly Fighter[]) {
  const { flags: f, yaw } = input
  const x = Number(!!(f & 8)) - Number(!!(f & 4)),
    z = Number(!!(f & 1)) - Number(!!(f & 2))
  p.crouched = !!(f & 32)
  const speed = p.crouched ? rink.sneak : f & 16 ? rink.run : rink.speed
  const k = (speed * dt) / Math.max(1, Math.hypot(x, z)),
    s = Math.sin(yaw),
    c = Math.cos(yaw)
  p.x += (x * c + z * s) * k
  p.z += (x * s - z * c) * k
  if (f & 64 && p.y <= 0 && !p.crouched) p.vy = rink.jump
  p.y = Math.max(0, p.y + p.vy * dt - 0.5 * rink.gravity * dt * dt)
  p.vy = p.y > 0 ? p.vy - rink.gravity * dt : 0
  bound(p)
  for (const a of others) {
    if (!a.hp || !a.ready || a.gone || a.offline) continue
    const dx = p.x - a.x,
      dz = p.z - a.z,
      d = Math.hypot(dx, dz)
    if (d > 0 && d < rink.radius * 2) {
      const u = (2 * rink.radius) / d - 1
      p.x += dx * u
      p.z += dz * u
      bound(p)
    }
  }
}
export class Prediction {
  private pending: (Move & { seq: number })[] = []
  private base?: Fighter
  private actors: Fighter[] = []
  private error = { x: 0, y: 0, z: 0 }
  private drift = 0
  point?: Physical
  reset() {
    this.pending = []
    this.point = undefined
    this.base = undefined
    this.error = { x: 0, y: 0, z: 0 }
  }
  sent(v: Move & { seq: number }) {
    if (this.pending.length >= 10) this.pending.shift()
    this.pending.push(v)
  }
  confirm(f: Fighter, others: Fighter[], snap: boolean) {
    if (snap) this.reset()
    this.pending = this.pending.filter((v) => v.seq !== f.ack && ((v.seq - f.ack) & 65535) < 32768)
    const next = { ...f }
    for (const v of this.pending) step(next, v, 0.05, others)
    this.actors = others
    const old = this.point
    if (old && Math.hypot(old.x - next.x, old.z - next.z, old.y - next.y) < 1.5) {
      this.error = { x: old.x - next.x, y: old.y - next.y, z: old.z - next.z }
    } else this.error = { x: 0, y: 0, z: 0 }
    this.drift = 0
    this.base = next
    if (!old || snap) this.point = { ...next }
  }
  draw(input: Move, dt: number) {
    if (!this.base) return
    const delta = Math.min(dt, 0.1 - this.drift)
    this.drift += delta
    if (delta > 0) step(this.base, input, delta, this.actors)
    const e = this.error,
      k = Math.exp(-dt * 19)
    e.x *= k
    e.y *= k
    e.z *= k
    const p = this.base
    const shown = { ...p, x: p.x + e.x, y: Math.max(0, p.y + e.y), z: p.z + e.z }
    bound(shown)
    this.point = shown
    return shown
  }
}

export function solid(p: Point, r: number) {
  if (p.y <= r || Math.abs(p.x) >= rink.halfWidth - r || Math.abs(p.z) >= rink.halfDepth - r) return true
  return rink.blocks.some(
    ([x, z, w, d, h]) => p.y <= h + r && Math.abs(p.x - x) <= w / 2 + r && Math.abs(p.z - z) <= d / 2 + r
  )
}
export function origin(p: Point & { crouched: boolean }): Point {
  return { x: p.x, y: p.y + height(p) - 0.46, z: p.z }
}
export function velocity(yaw: number, pitch: number) {
  const speed = Math.cos(pitch) * rink.throwSpeed
  return { x: Math.sin(yaw) * speed, y: Math.sin(pitch) * rink.throwSpeed, z: -Math.cos(yaw) * speed }
}
export function arc(p: Point, v: Point, t: number): Point {
  return { x: p.x + v.x * t, y: p.y + v.y * t - rink.fall * t * t * 0.5, z: p.z + v.z * t }
}
// Correct drop at the depth under the crosshair, never change horizontal aim.
export function aim(from: Point, yaw: number, look: number, enemies: readonly Fighter[]) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    slope = Math.tan(look)
  let depth = 22,
    found = false
  for (const a of enemies) {
    if (!a.ready || a.offline || a.gone || !a.hp) continue
    const x = a.x - from.x,
      z = a.z - from.z,
      d = x * s - z * c,
      dy = from.y + slope * d - a.y
    if (
      d > 0.1 &&
      d < depth &&
      Math.abs(x * c + z * s) < rink.radius + rink.ball &&
      dy > -0.15 &&
      dy < height(a) + 0.15
    ) {
      depth = d
      found = true
    }
  }
  if (!found) depth = clamp(slope < -0.08 ? -from.y / slope : 12, 1.5, 15)
  const v2 = rink.throwSpeed ** 2,
    g = rink.fall
  const d = v2 * v2 - g * (g * depth * depth + 2 * depth * slope * v2)
  const pitch = clamp(d > 0 ? Math.atan((v2 - Math.sqrt(d)) / (g * depth)) : look + 0.22, -1.24, 1.24)
  return { pitch, depth, point: { x: from.x + depth * s, y: from.y + slope * depth, z: from.z - depth * c } }
}
