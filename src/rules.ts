import { standardBody, type Hull } from './avatar-models.ts'

export const MIDNIGHT = Date.parse('2027-01-01T00:00:00+08:00')
export const SHOW = 32
export const FLOOR = 1.12
export const LOFT = 4.62
export const TOWER = { z: -20.4, deck: 9.24, run: 5.6, width: 2.45 }
export const TOWN = { width: 25.2, front: 17, back: 27.6 }
export const BODY = standardBody.height,
  CROUCH = standardBody.crouch,
  RADIUS = standardBody.radius,
  RISER = 0.226
export const JUMP = 6.46,
  GRAVITY = 14
export const BRIDGE = -8.4
export const CINEMA = { x: 10.15, z: -3.5, angle: -0.49 }
export const STALL = { x: -9.65, z: -1.3, angle: 0.46 }
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
export const smooth = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export function seeded(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export function clockText(seconds: number) {
  if (seconds >= 0) return '2027'
  const n = Math.ceil(-seconds)
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((k) => String(k).padStart(2, '0'))
    .join(':')
}

// Derive both screens and all effects from wall time, including after a hidden tab resumes.
export class Festival {
  rehearsal: number | null = null
  play(now: number) {
    if (this.isLive(now)) return false
    this.rehearsal = now + 10000
    return true
  }
  isLive(now: number) {
    return now >= MIDNIGHT - 10000 && now < MIDNIGHT + SHOW * 1000
  }
  frame(now: number) {
    if (this.isLive(now) || (this.rehearsal !== null && now >= this.rehearsal + SHOW * 1000))
      this.rehearsal = null
    const seconds = (now - (this.rehearsal ?? MIDNIGHT)) / 1000
    return {
      seconds,
      text: clockText(seconds),
      tv: seconds < -10 ? '' : clockText(seconds),
      dim: smooth(-3.15, -2.85, seconds) * (1 - smooth(29.8, 32, seconds)),
      preview: this.rehearsal !== null,
    }
  }
}
export type Point = { x: number; z: number }
export function local(x: number, z: number, ref: { x: number; z: number; angle: number }) {
  const dx = x - ref.x,
    dz = z - ref.z,
    c = Math.cos(ref.angle),
    s = Math.sin(ref.angle)
  return { x: dx * c - dz * s, z: dz * c + dx * s }
}

export function inHouse(x: number, z: number) {
  return Math.abs(x) < 7.8 && z < -13 && z > -25.96
}
export function ground(x: number, z: number) {
  if (Math.abs(x) < 7.8 && z <= -11.3 && z >= -25.96) return FLOOR
  if (Math.abs(x) < 2 && z < -8.85 && z > -11.3) return Math.ceil((-8.85 - z) / 0.35 - 1e-7) * 0.16
  if (x >= 15.3 && x <= 21.5 && Math.abs(z - BRIDGE) < 1.54)
    return 0.1 + 0.115 * clamp(6 - Math.round(Math.abs(x - 18.4) / 0.48), 0, 6)
  if (x > 4 && x < 15 && z < 4 && z > -6) {
    const p = local(x, z, CINEMA)
    if (Math.abs(p.x) < 3.95 && p.z >= -0.58 && p.z < 4.45) return p.z < 2.2 ? 0.4 : 0.2
  }
  return 0
}

export interface Box extends Point {
  w: number
  d: number
  c: number
  s: number
  lo: number
  hi: number
  camera: boolean
  solid: boolean
  impact?: string
}
// A padded cell contains all solids reachable during a physics frame. The
// mainland only changes when a district finishes loading. The moving meadow
// keeps its own small set of colliders in local coordinates.
export class CollisionGrid {
  private cells = new Map<number, Box[]>()
  private list: Box[] = []
  private indexed = 0
  near(blocks: Box[], x: number, z: number) {
    if (this.list !== blocks || blocks.length < this.indexed) {
      this.list = blocks
      this.cells.clear()
      this.indexed = 0
    }
    const coord = (n: number) => Math.floor(n / 4)
    for (; this.indexed < blocks.length; this.indexed++) {
      const b = blocks[this.indexed]
      const w = Math.abs(b.c) * b.w + Math.abs(b.s) * b.d + 1.6
      const d = Math.abs(b.c) * b.d + Math.abs(b.s) * b.w + 1.6
      for (let i = coord(b.x - w); i <= coord(b.x + w); i++)
        for (let j = coord(b.z - d); j <= coord(b.z + d); j++) {
          const key = i + j * 1024
          const cell = this.cells.get(key)
          if (cell) cell.push(b)
          else this.cells.set(key, [b])
        }
    }
    return this.cells.get(coord(x) + coord(z) * 1024) ?? []
  }
}
export function collider(
  x: number,
  z: number,
  w: number,
  d: number,
  angle = 0,
  lo = -1,
  hi = 6,
  camera = true,
  solid = true
): Box {
  return { x, z, w: w / 2, d: d / 2, c: Math.cos(angle), s: Math.sin(angle), lo, hi, camera, solid }
}
export function move(
  p: Point,
  dx: number,
  dz: number,
  feet: number,
  blocks: Box[],
  body = BODY,
  rise = 0.002,
  radius = RADIUS
) {
  let x = p.x + dx,
    z = p.z + dz
  for (let pass = 0; pass < 2; pass++) {
    for (const b of blocks) {
      if (!b.solid || b.hi <= feet + rise || b.lo >= feet + body - 0.0001) continue
      const rx = x - b.x,
        rz = z - b.z
      if (Math.abs(rx) > b.w + b.d + radius || Math.abs(rz) > b.w + b.d + radius) continue
      const u = rx * b.c - rz * b.s,
        v = rz * b.c + rx * b.s
      let a = u - clamp(u, -b.w, b.w),
        h = v - clamp(v, -b.d, b.d)
      const d2 = a * a + h * h
      if (d2 >= radius * radius) continue
      if (d2 < 1e-10) {
        if (b.w - Math.abs(u) < b.d - Math.abs(v)) a = (u < 0 ? -1 : 1) * (b.w + radius) - u
        else h = (v < 0 ? -1 : 1) * (b.d + radius) - v
      } else {
        const k = radius / Math.sqrt(d2) - 1
        a *= k
        h *= k
      }
      x += a * b.c + h * b.s
      z += h * b.c - a * b.s
    }
  }
  p.x = x
  p.z = z
}

// Low objects may be jumped onto. A descending foot finds the upper face
// before side contacts are considered again. Shallow steps follow the floor
// profile while the body is grounded.
export function overlaps(b: Box, x: number, z: number, radius = RADIUS) {
  const rx = x - b.x,
    rz = z - b.z
  if (Math.abs(rx) > b.w + b.d + radius || Math.abs(rz) > b.w + b.d + radius) return false
  const u = Math.max(0, Math.abs(rx * b.c - rz * b.s) - b.w)
  const v = Math.max(0, Math.abs(rz * b.c + rx * b.s) - b.d)
  return u * u + v * v < radius * radius - 1e-8
}
// Check a model change without moving a player through a wall, a low beam or a prop.
export function fitsHull(x: number, z: number, feet: number, blocks: Box[], hull: Hull, crouched = false) {
  const top = feet + (crouched ? hull.crouch : hull.height)
  return !blocks.some(
    (b) => b.solid && b.hi > feet + 0.002 && b.lo < top - 0.0001 && overlaps(b, x, z, hull.radius)
  )
}

export function support(
  x: number,
  z: number,
  feet: number,
  base: number,
  blocks: Box[],
  rise = 0.002,
  radius = RADIUS
) {
  let top = base
  if (feet + rise <= base) return top
  for (const b of blocks) {
    if (b.solid && b.hi > top && b.hi <= feet + rise && overlaps(b, x, z, radius)) top = b.hi
  }
  return top
}

// First solid underside above the feet. The same cylinder is used for a
// landing, a head strike, a step up and the attempt to stand after crouching.
export function ceiling(x: number, z: number, feet: number, blocks: Box[], radius = RADIUS) {
  let y = Infinity
  for (const b of blocks) {
    if (b.solid && b.lo >= feet + 0.01 && b.lo < y && overlaps(b, x, z, radius)) y = b.lo
  }
  return y
}

// Resolve the lateral part of one short physics step. Do not climb into a
// ceiling, across a tall drop while sneaking, or off the connected terrain.
export function stride(
  p: Point & { y: number },
  dx: number,
  dz: number,
  grounded: boolean,
  crouching: boolean,
  blocks: Box[],
  terrain: (x: number, z: number) => number,
  meadow = false,
  hull: Hull = standardBody
) {
  const x = p.x,
    z = p.z,
    feet = p.y
  const body = crouching ? hull.crouch : hull.height,
    rise = grounded ? RISER : 0.002
  move(p, dx, dz, feet, blocks, body, rise, hull.radius)
  let base = terrain(p.x, p.z)
  let floor = support(p.x, p.z, feet, base, blocks, rise, hull.radius)
  const cap = ceiling(p.x, p.z, feet, blocks, hull.radius)
  if (
    (!meadow && !onMap(p.x, p.z)) ||
    (crouching && grounded && feet - floor > 0.35) ||
    (floor > feet + 0.0001 && (floor + body > cap + 0.0001 || floor - feet > 0.41))
  ) {
    p.x = x
    p.z = z
    base = terrain(x, z)
    floor = support(x, z, feet, base, blocks, 0.002, hull.radius)
  }
  if (grounded && Math.abs(feet - floor) <= RISER + 0.001) p.y = floor
  return floor
}

// Intersect oriented slabs. Camera sweeps include a margin for the near
// plane, while the crosshair ray uses the physical faces without padding.
export function cameraLimit(
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  max: number,
  blocks: Box[],
  mode: 'camera' | 'aim' = 'camera'
) {
  const pad = mode === 'camera' ? 0.15 : 0
  for (const b of blocks) {
    if (
      !(mode === 'camera' ? b.camera : b.solid) ||
      Math.abs(x - b.x) > max + b.w + b.d + 0.3 ||
      Math.abs(z - b.z) > max + b.w + b.d + 0.3
    )
      continue
    const ux = (x - b.x) * b.c - (z - b.z) * b.s,
      uz = (x - b.x) * b.s + (z - b.z) * b.c
    const a = 1 / (dx * b.c - dz * b.s || 1e-9),
      h = 1 / (dx * b.s + dz * b.c || 1e-9),
      k = 1 / (dy || 1e-9)
    const x1 = (-b.w - pad - ux) * a,
      x2 = (b.w + pad - ux) * a
    const z1 = (-b.d - pad - uz) * h,
      z2 = (b.d + pad - uz) * h
    const y1 = (b.lo - pad - y) * k,
      y2 = (b.hi + pad - y) * k
    const near = Math.max(Math.min(x1, x2), Math.min(z1, z2), Math.min(y1, y2))
    const far = Math.min(Math.max(x1, x2), Math.max(z1, z2), Math.max(y1, y2))
    if (far >= near && far > 0 && near < max) max = Math.max(0, near)
  }
  return max
}

export function deviceNotice(width: number, height: number, touch: boolean, phone: boolean) {
  if (phone) return 'phone'
  if (touch && height > width) return 'rotate'
  if (width / height < 4 / 3 - 0.005) return 'narrow'
  if (width / height > 2.4) return 'wide'
  return ''
}

export const landZones = ['garden', 'town', 'courage', 'hill'] as const
export type LandZone = (typeof landZones)[number]
export type Zone = LandZone | 'meadow'
export const zones: Record<Zone, string> = {
  garden: '初雪花园',
  town: '迎新小镇',
  courage: '勇气花园',
  hill: '月铃坡',
  meadow: '花海',
}
export const zoneKeys = Object.keys(zones) as Zone[]
export function floorAt(zone: Zone, x: number, z: number) {
  if (zone === 'garden') return ground(x, z)
  if (zone === 'courage' && Math.abs(z - 1) < 1.91 && x > 3.0 && x < 9.0)
    return 0.118 * (6 - Math.round(Math.abs(x - 6) / 0.5))
  if (zone === 'hill' && Math.hypot(x, z + 10.683) < 3.67)
    return Math.hypot(x, z + 10.683) < 3.215 ? 0.27 : 0.135
  return 0
}
const pad = (n: number) => String(n).padStart(2, '0')
export function beijing(ms: number) {
  const date = new Date(ms + 8 * 3600000)
  const hh = date.getUTCHours(),
    mm = date.getUTCMinutes(),
    ss = date.getUTCSeconds()
  const hour = hh + mm / 60 + ss / 3600
  const day = smooth(5, 8, hour) * (1 - smooth(17, 20, hour))
  const dusk = Math.max(0, 1 - Math.abs(hour - 6.32) * 0.7, 1 - Math.abs(hour - 18.53) * 0.61)
  const clock = pad(hh) + ':' + pad(mm)
  return {
    hour,
    day,
    dusk,
    clock,
    ss,
    phase: hour < 5 ? '星夜' : hour < 8 ? '清晨' : hour < 17 ? '白昼' : hour < 20 ? '黄昏' : '星夜',
    input: date.toISOString().slice(0, 19),
  }
}
export class TestClock {
  override: number | null = null
  paused = false
  set(simulated: number, wall: number) {
    this.override = this.paused ? simulated : simulated - wall
  }
  now(wall: number) {
    if (this.override === null) return wall
    return this.paused ? this.override : wall + this.override
  }
  pause(value: boolean, wall: number) {
    const current = this.now(wall)
    this.paused = value
    this.set(current, wall)
  }
  reset() {
    this.override = null
    this.paused = false
  }
}

export const origins: Record<Zone, { x: number; z: number; d: number }> = {
  garden: { x: 0, z: 0, d: 1 },
  town: { x: 0, z: 37, d: -1 },
  courage: { x: 46, z: 0, d: 1 },
  hill: { x: -35, z: 0, d: 1 },
  meadow: { x: 0, z: 0, d: 1 },
}
export function globalPoint(zone: Zone, x: number, z: number) {
  const o = origins[zone]
  return { x: o.x + x * o.d, z: o.z + z * o.d }
}
export function zoneAt(x: number, z: number): LandZone {
  if (z > 20 && Math.abs(x) < 27) return 'town'
  if (x < -20) return 'hill'
  if (x > 24.33) return 'courage'
  return 'garden'
}
export function heightAt(x: number, z: number) {
  const zone = zoneAt(x, z),
    o = origins[zone]
  return floorAt(zone, (x - o.x) * o.d, (z - o.z) * o.d)
}

// Ground under accessible snow, steps, bridges and all five paths. Used
// by coordinate jumps so they cannot spawn a player behind the fence.
export function onMap(x: number, z: number) {
  const abs = Math.abs(x)
  if (x >= -17 && x < 15.86 && z >= -24 && z <= 14.49) return true
  if (abs <= 9.2 && z >= -28.4 && z < -23.9) return true
  if (x >= 15.85 && x <= 25.01 && Math.abs(z - BRIDGE) < (x > 23.7 ? 2.1 : 1.5)) return true
  if (x >= 20.55 && x < 23.84 && z > -16.91 && z < 10.41) return true
  if (x >= -47 && x <= -23 && Math.abs(z) <= 17) return true
  if (x < -17 && x > -23 && Math.abs(z - 5) < 2.11) return true
  if (x >= 25 && x <= 67 && Math.abs(z) <= 17) return Math.abs(x - 52) > 2.3 || Math.abs(z - 1) < 1.75
  if (abs < TOWN.width && z > 37 - TOWN.front && z < 37 + TOWN.back) return true
  if (abs < 2.12 && z > 14.38 && z <= 20.1) return true
  return (
    (Math.abs(abs - 34) <= 2.16 && z >= 17 && z <= 29.12) ||
    (abs >= TOWN.width && abs <= 34 && Math.abs(z - 27) < 2.12)
  )
}
