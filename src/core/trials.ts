import { globalPoint } from '../rules.ts'
import type { Point3 } from './seats.ts'
import type { SceneRead } from './timeline.ts'

// Local coordinates are shared by construction, physics and the map. Sensors
// use world coordinates, including the half turn at the entrance to town.
export const parcels = [
  [12.39, -14.177, 0.18, 2.07],
  [12.16, -16.7, 0.72, 1.94],
  [10.365, -18.42, 1.39, 1.86],
  [7.78, -18.05, 1.99, 1.94],
  [5.647, -19.577, 2.61, 1.87],
  [6.031, -22.17, 3.21, 1.84],
  [8.519, -22.839, 3.83, 1.91],
  [10.967, -21.955, 4.449, 1.88],
  [13.245, -20.601, 5.08, 2.19],
].map(([x, z, y, size]) => ({ x, z, y, size, world: globalPoint('town', x, z) }))
export type Challenge = Readonly<{
  type: 'challenge'
  game: 'trail' | 'hoops' | 'focus'
  phase: 'start' | 'step' | 'finish' | 'reset'
  current: number
  total: number
  elapsedMs?: number
  bestMs?: number
}>

export class StarTrail {
  current = 0
  elapsed = 0
  bestMs = 0
  age = Infinity
  private airborne = false
  private last = -1
  private notice(phase: Challenge['phase']): Challenge {
    return {
      type: 'challenge',
      game: 'trail',
      phase,
      current: this.current,
      total: parcels.length,
      elapsedMs: Math.round(this.elapsed * 1000),
      bestMs: this.bestMs || undefined,
    }
  }
  reset() {
    const active = this.current > 0 && this.current < parcels.length
    this.current = this.elapsed = 0
    this.age = Infinity
    this.last = -1
    this.airborne = false
    if (active) return this.notice('reset')
  }
  advance(p: Point3, grounded: boolean, dt: number) {
    this.age += dt
    if (this.current && this.current < parcels.length) this.elapsed += dt
    if (!grounded) {
      this.airborne = true
      return
    }
    // A jump can land slightly off centre. Wait until both feet are over the
    // ribbon, but do not count touching the side, running under it or skipping.
    const i = parcels.findIndex((q) => Math.abs(p.y - q.y) < 0.035)
    if (i < 0) return this.current ? this.reset() : undefined
    const q = parcels[i]
    if (Math.abs(q.world.x - p.x) > q.size * 0.5 || Math.abs(q.world.z - p.z) > q.size * 0.5) return
    if (i === this.last) return
    if (i === 0) {
      this.current = 1
      this.elapsed = this.age = 0
      this.airborne = false
      this.last = i
      return this.notice('start')
    }
    if (i !== this.current || !this.airborne) return this.current ? this.reset() : undefined
    this.airborne = false
    this.last = i
    this.current++
    this.age = 0
    if (this.current < parcels.length) return this.notice('step')
    this.bestMs = Math.min(this.bestMs || Infinity, Math.round(this.elapsed * 1000))
    return this.notice('finish')
  }
}

// Sight lines are defined by a far star and a nearer floating aperture.
// The mark in the snow is a hint, not a trigger or a camera constraint.
export const sightDistance = 6.3
export const aperture = 3.02
export const buds = [
  {
    id: 'budDawn',
    key: 'lightDawn',
    name: '朝霞',
    hint: '西北角的雪松旁',
    x: -17.45,
    z: -13.04,
    angle: 0.43,
    starY: 3.48,
    color: 0xff798e,
  },
  {
    id: 'budSun',
    key: 'lightSun',
    name: '暖阳',
    hint: '西南小径的尽头',
    x: -17.24,
    z: 12.26,
    angle: 1.964,
    starY: 4.12,
    color: 0xffbf54,
  },
  {
    id: 'budDusk',
    key: 'lightDusk',
    name: '月色',
    hint: '过桥后往果园南边走',
    x: 16.6,
    z: 12.36,
    angle: -1.716,
    starY: 2.995,
    color: 0x92bfff,
  },
].map((b) => {
  const { x, z } = globalPoint('courage', b.x, b.z),
    sn = Math.sin(b.angle),
    cs = Math.cos(b.angle)
  return {
    ...b,
    sn,
    cs,
    star: { x, z, y: b.starY },
    ringY: b.starY + ((1.63 - b.starY) * aperture) / sightDistance,
  }
})
export type ViewRay = { from: Point3; dir: Point3 }
export function litBuds(s: SceneRead) {
  return buds.filter((b) => s.count(b.key) > 0).length
}
export function inFocus({ from, dir }: ViewRay, b: (typeof buds)[number]) {
  const x = from.x - b.star.x,
    z = from.z - b.star.z,
    y = from.y - b.star.y
  const depth = x * b.sn + z * b.cs
  if (depth < aperture + 1 || depth > 13) return false
  const ratio = aperture / depth
  const dx = (x * b.cs - z * b.sn) * ratio,
    dy = b.starY + y * ratio - b.ringY
  if (dx * dx + dy * dy > 0.394 * 0.394) return false
  return -(x * dir.x + y * dir.y + z * dir.z) > 0.9964 * Math.hypot(x, y, z)
}
export const focusDuration = 0.67
export class Stargazing {
  near?: (typeof buds)[number]
  held = 0
  private triggered = false
  reset() {
    this.near = undefined
    this.held = 0
    this.triggered = false
  }
  advance(p: Point3, view: ViewRay | undefined, state: SceneRead, dt: number) {
    const near = buds.find((b) => Math.hypot(p.x - b.star.x, p.z - b.star.z) < 10.5)
    if (!near || near !== this.near) this.reset()
    this.near = near
    if (!near || !view || state.count(near.key) || !inFocus(view, near)) {
      this.held = 0
      this.triggered = false
      return
    }
    // A deferred handler may be waiting. Dispatch once per alignment, never
    // once per frame. Looking away and back permits another attempt.
    this.held = Math.min(focusDuration, this.held + dt)
    if (this.held >= focusDuration && !this.triggered) {
      this.triggered = true
      return near.id
    }
  }
}
