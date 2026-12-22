import type { PrepareMovement } from '../.engine/src/game.ts'
import type { SnowTrace } from '../.engine/src/toys.ts'
import { BODY, CROUCH, clamp, stride, CollisionGrid, heightAt, type Box } from '../.engine/src/rules.ts'

// The map hull fits through small doors. The visible sleeves and hair need
// about one metre between centres, matching the spacing of sofa cushions.
export const clearance = 1
type Point = { x: number; y: number; z: number }
type GuestPose = {
  latest?: Point
  crouch?: number
  seated?: boolean
  air?: boolean
  age?: number
  velocity?: { x: number; z: number }
}
type Body = {
  id: number
  base: Point
  latest: Point
  seated: boolean
  grounded: boolean
  height: number
  dx: number
  dz: number
  length2: number
  vx: number
  vz: number
  horizon: number
  gain: number
}

function sharesHeight(body: Body, feet: number, height: number) {
  return feet < body.base.y + body.height + 0.08 && feet + height + 0.08 > body.base.y
}

// A moving guest is displayed slightly behind the network. Sweep from the
// visible centre to the latest sample instead of walking through either one.
function nearest(body: Body, x: number, z: number) {
  const { base, dx, dz, length2 } = body
  const u = x - base.x,
    v = z - base.z
  return length2 > 1e-8 ? clamp((u * dx + v * dz) / length2, 0, 1) : 0
}

function gapSquared(body: Body, x: number, z: number) {
  const t = nearest(body, x, z)
  return (x - body.base.x - t * body.dx) ** 2 + (z - body.base.z - t * body.dz) ** 2
}

// Clip a swept ball against the same upright cylinder used for players.
// Intersect the time inside the horizontal circle with the time between
// the feet and head. A stationary axis may already be inside its interval.
function snowContact(body: Body, p: Point, v: Point, limit: number, radius: number) {
  const x = p.x - body.base.x,
    z = p.z - body.base.z
  const r = clearance / 2 + radius
  if (Math.abs(x) > r + Math.abs(v.x) * limit || Math.abs(z) > r + Math.abs(v.z) * limit) return
  let enter = 0,
    exit = limit
  const low = body.base.y - radius - p.y,
    high = body.base.y + body.height + radius - p.y
  if (Math.abs(v.y) < 1e-9) {
    if (low > 0 || high < 0) return
  } else {
    enter = Math.max(enter, (v.y > 0 ? low : high) / v.y)
    exit = Math.min(exit, (v.y > 0 ? high : low) / v.y)
    if (enter > exit) return
  }
  const a = v.x * v.x + v.z * v.z
  const c = x * x + z * z - r * r
  if (a < 1e-14) return c <= 0 ? enter : undefined
  const b = x * v.x + z * v.z
  const discriminant = b * b - a * c
  if (discriminant < 0) return
  const root = Math.sqrt(discriminant)
  enter = Math.max(enter, (-b - root) / a)
  exit = Math.min(exit, (-b + root) / a)
  if (enter <= exit) return enter
}

export class PlayerContacts {
  private self = 0
  private grid = new CollisionGrid()
  private bodies: Body[] = []
  private nearby: Body[] = []
  reset(id: number) {
    this.self = id
    this.bodies.length = 0
    this.nearby.length = 0
  }
  add(
    id: number,
    base: Point,
    { crouch = 0, latest = base, age = 0, velocity, seated = false, air = false }: GuestPose = {}
  ) {
    this.bodies.push({
      id,
      base,
      latest,
      seated,
      grounded: !air,
      vx: velocity?.x ?? 0,
      vz: velocity?.z ?? 0,
      horizon: clamp(age * 1.5 + 0.08, 0.08, 0.4),
      gain: 1,
      height: BODY + (CROUCH - BODY) * crouch,
      dx: 0,
      dz: 0,
      length2: 0,
    })
  }

  // Interpolation can briefly put two guests in the same space even if their
  // own clients stopped correctly. Move only render copies, never snapshots.
  arrange(blocks: Box[]) {
    const actors = this.bodies
    if (actors.length < 2) return
    const slide = (body: Body, dx: number, dz: number) => {
      if (body.seated) return
      const p = body.base
      const y = p.y
      const steps = Math.ceil(Math.hypot(dx, dz) / 0.15)
      const nearby = this.grid.near(blocks, p.x, p.z)
      for (let i = 0; i < steps; i++) {
        stride(p, dx / steps, dz / steps, body.grounded, body.height < BODY, nearby, heightAt)
        p.y = y
      }
    }
    for (let pass = 0; pass < 3; pass++) {
      let changed = false
      for (let i = 1; i < actors.length; i++) {
        const a = actors[i]
        for (let j = 0; j < i; j++) {
          const b = actors[j]
          const x = a.base.x - b.base.x,
            z = a.base.z - b.base.z
          const d2 = x * x + z * z
          if (d2 >= clearance ** 2 - 1e-7 || (a.seated && b.seated) || !sharesHeight(b, a.base.y, a.height))
            continue
          const d = Math.sqrt(d2)
          const offset = (clearance - d) / (a.seated || b.seated ? 1 : 2)
          const dx = d > 1e-6 ? (x / d) * offset : a.id < b.id ? -offset : offset
          const dz = d > 1e-6 ? (z / d) * offset : 0
          slide(a, dx, dz)
          slide(b, -dx, -dz)
          changed = true
        }
      }
      if (!changed) break
    }
  }

  // Keep the thrower's identity, not a snapshot of the targets. Players
  // can move, sit down or leave while the snowball is in the air.
  snowTrace(thrower: number): SnowTrace {
    return (origin, velocity, limit, radius) => {
      let first: number | undefined
      for (const body of this.bodies) {
        if (body.id === thrower) continue
        const t = snowContact(body, origin, velocity, first ?? limit, radius)
        if (t !== undefined) first = t
      }
      return first
    }
  }

  prepare: PrepareMovement = (p, grounded, crouching, blocks, terrain, stepSeconds) => {
    // Limit per-substep work to the immediate area. The sweep stays short
    // across a teleport and never blocks the path between distant locations.
    // Distant bodies are still needed for snowballs after this movement step.
    this.nearby.length = 0
    for (const body of this.bodies) {
      const { base, latest } = body
      if (body.id === this.self || (base.x - p.x) ** 2 + (base.z - p.z) ** 2 > 4 ** 2) continue
      this.nearby.push(body)
      body.dx = latest.x - base.x
      body.dz = latest.z - base.z
      const length2 = body.dx ** 2 + body.dz ** 2
      body.length2 = length2 > 2.25 ? 0 : length2
    }
    if (!this.nearby.length) return stride
    const height = crouching ? CROUCH : BODY
    // Slow only the inward part of a step while waiting for the next 10 Hz
    // snapshot. The 2 cm band between braking and separation prevents the
    // centimetre-quantized peers from repeatedly nudging each other apart.
    for (const body of this.nearby) body.gain = 1 - Math.exp(-stepSeconds / body.horizon)
    // Joining, standing up, or delayed snapshots may put both players at the
    // same point. Take short legal steps, never teleport through scenery or
    // turn the separation correction into running speed.
    for (let step = 0; step < 16; step++) {
      let pushX = 0,
        pushZ = 0,
        depth = 0.00001
      for (const body of this.nearby) {
        if (!sharesHeight(body, p.y, height)) continue
        const t = nearest(body, p.x, p.z)
        const x = p.x - body.base.x - t * body.dx,
          z = p.z - body.base.z - t * body.dz
        const distance = Math.hypot(x, z)
        if (clearance - distance <= depth) continue
        depth = clearance - distance
        const length = Math.min(depth, 0.07)
        // Coincident centres have no normal. Choose opposite directions on
        // the two clients using the public IDs, independent of camera yaw.
        pushX = distance > 1e-6 ? (x / distance) * length : this.self < body.id ? -length : length
        pushZ = distance > 1e-6 ? (z / distance) * length : 0
      }
      if (!pushX && !pushZ) break
      const { x, y, z } = p
      const tryStep = (dx: number, dz: number) => {
        stride(p, dx, dz, grounded, crouching, blocks, terrain)
        if (
          Math.hypot(p.x - x, p.z - z) > 1e-6 &&
          !this.nearby.some(
            (b) => sharesHeight(b, p.y, height) && gapSquared(b, p.x, p.z) <= (clearance - depth) ** 2 + 1e-10
          )
        )
          return true
        p.set(x, y, z)
        return false
      }
      if (tryStep(pushX, pushZ)) continue
      // Pinned by a wall or squeezed between two neighbours. Try both
      // tangents instead of oscillating between two opposing normals.
      if (!tryStep(-pushZ, pushX) && !tryStep(pushZ, -pushX)) break
    }
    return this.walk
  }

  private walk: typeof stride = (p, dx, dz, grounded, crouching, blocks, terrain, meadow) => {
    const height = crouching ? CROUCH : BODY
    const x = p.x,
      z = p.z,
      y = p.y
    // Never add players to ground/ceiling geometry. Slide along the tangent,
    // and recheck neighbours at corners where two contact normals meet.
    for (let pass = 0; pass < 3; pass++) {
      let clipped = false
      for (const body of this.nearby) {
        if (!sharesHeight(body, y, height)) continue
        const t = nearest(body, x, z)
        const nx = x - body.base.x - t * body.dx,
          nz = z - body.base.z - t * body.dz
        const d2 = nx * nx + nz * nz
        if (d2 < 1e-12) continue
        const distance = Math.sqrt(d2)
        const inward = -(nx * dx + nz * dz) / distance
        const approach = Math.max(0, (nx * body.vx + nz * body.vz) / distance)
        const allowed = Math.max(0, distance - clearance - 0.02 - approach * body.horizon) * body.gain
        if (inward <= allowed + 1e-9) continue
        const correction = (inward - allowed) / distance
        dx += nx * correction
        dz += nz * correction
        clipped = true
      }
      if (!clipped) break
    }
    const floor = stride(p, dx, dz, grounded, crouching, blocks, terrain, meadow)
    // A map wall or a second player can deflect the proposed slide. Reject
    // only a worsening overlap, so an already trapped player can walk away.
    for (const body of this.nearby) {
      if (!sharesHeight(body, p.y, height)) continue
      const after = gapSquared(body, p.x, p.z)
      if (after >= clearance ** 2 - 1e-8) continue
      const before = gapSquared(body, x, z)
      if (after >= before - 1e-8) continue
      p.x = x
      p.y = y
      p.z = z
      return stride(p, 0, 0, grounded, crouching, blocks, terrain, meadow)
    }
    return floor
  }
}
