import type { Hooks, Pose, PeerId, SnowTrace, PrepareMovement } from '../../src/hooks.ts'
import { stride } from '../../src/rules.ts'
import { standardBody } from '../../src/avatar-models.ts'

type Point = { x: number; y: number; z: number }
type Hull = Point & { height: number; radius: number }
const width = (radius: number) => radius * 1.48 // allow for the sleeves and hair

// Intersect a swept sphere with a vertical cylinder. Include both caps so a
// projectile from upstairs cannot skip a seated or crouched player's head.
export function contact(b: Hull, p: Point, v: Point, limit: number, radius: number) {
  const x = p.x - b.x,
    z = p.z - b.z,
    r = width(b.radius) + radius
  if (Math.abs(x) > r + Math.abs(v.x) * limit || Math.abs(z) > r + Math.abs(v.z) * limit) return
  const low = b.y - radius - p.y,
    high = b.y + b.height + radius - p.y
  let enter = 0,
    exit = limit
  if (Math.abs(v.y) < 1e-9) {
    if (low > 0 || high < 0) return
  } else {
    enter = Math.max(enter, Math.min(low / v.y, high / v.y))
    exit = Math.min(exit, Math.max(low / v.y, high / v.y))
  }
  if (enter > exit) return
  const a = v.x * v.x + v.z * v.z,
    beta = x * v.x + z * v.z,
    c = x * x + z * z - r * r
  if (a < 1e-12) return c <= 0 ? enter : undefined
  const discriminant = beta * beta - a * c
  if (discriminant < 0) return
  const root = Math.sqrt(discriminant)
  enter = Math.max(enter, (-beta - root) / a)
  exit = Math.min(exit, (-beta + root) / a)
  if (enter <= exit) return enter
}

export function contacts(api: Hooks, own: number) {
  const bodies = new Map<PeerId | null, Hull>()
  const nearby: { id: number; body: Hull }[] = []
  function refresh() {
    bodies.clear()
    const local = api.readBody(null)
    if (!local) return
    bodies.set(null, local)
    for (const id of api.peers()) {
      const body = api.readBody(id)
      if (body) bodies.set(id, body)
    }
  }
  const trace: SnowTrace = (p, v, limit, radius, shooter) => {
    let first: number | undefined
    for (const [id, body] of bodies) {
      if (id === shooter) continue
      const hit = contact(body, p, v, first ?? limit, radius)
      if (hit !== undefined) first = hit
    }
    return first
  }
  const step: typeof stride = (p, dx, dz, grounded, crouch, blocks, terrain, away, hull = standardBody) => {
    const height = crouch ? hull.crouch : hull.height
    const beforeX = p.x,
      beforeZ = p.z,
      beforeY = p.y
    for (let pass = 0; pass < 2; pass++)
      for (const { id, body } of nearby) {
        if (p.y >= body.y + body.height || p.y + height <= body.y) continue
        const x = p.x - body.x,
          z = p.z - body.z,
          d = Math.hypot(x, z)
        const min = width(body.radius + hull.radius)
        if (d > min + Math.hypot(dx, dz) + 0.04) continue
        const nx = d > 1e-6 ? x / d : own < id ? -1 : 1,
          nz = d > 1e-6 ? z / d : 0
        // Remove only the inward component to slide along other players.
        const inward = dx * nx + dz * nz
        const correction = Math.min(0.034, min - d - inward)
        if (correction > 0) {
          dx += nx * correction
          dz += nz * correction
        }
      }
    const floor = stride(p, dx, dz, grounded, crouch, blocks, terrain, away, hull)
    for (const { body } of nearby) {
      if (p.y >= body.y + body.height || p.y + height <= body.y) continue
      const min = width(body.radius + hull.radius)
      const d = Math.hypot(p.x - body.x, p.z - body.z)
      if (d + 0.002 >= min || d >= Math.hypot(beforeX - body.x, beforeZ - body.z) - 0.0001) continue
      p.x = beforeX
      p.y = beforeY
      p.z = beforeZ
      return stride(p, 0, 0, grounded, crouch, blocks, terrain, away, hull)
    }
    return floor
  }
  const prepare: PrepareMovement = (p) => {
    nearby.length = 0
    for (const [id, b] of bodies) {
      if (typeof id === 'number' && (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < 9) nearby.push({ id, body: b })
    }
    if (nearby.length) return step
  }
  const off = [api.on('frame', refresh), api.contacts(prepare), api.trace(trace)]
  return () => {
    off.forEach((stop) => stop())
    bodies.clear()
  }
}

// Find a free spot on the current floor before the first movement packet.
// correctPose asks the engine to check walls, support, headroom and map limits.
export function makeSpace(api: Hooks, others: Pose[]) {
  const me = api.readPose()
  if (!me || !others.length) return
  for (let ring = 0; ring <= 5; ring++) {
    for (let i = 0; i < Math.max(1, ring * 6); i++) {
      const angle = (i * Math.PI) / (3 * ring || 1)
      const x = me.x + ring * Math.cos(angle) * 1.24,
        z = me.z + ring * Math.sin(angle) * 1.24
      if (others.some((p) => Math.abs(p.y - me.y) < 2.2 && (p.x - x) ** 2 + (p.z - z) ** 2 < 1.28)) continue
      if (!ring || api.correctPose({ ...me, x, z })) return
    }
  }
}
