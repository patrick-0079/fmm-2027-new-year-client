import type { Point3 } from './seats.ts'

// The garden is the world origin. A hoop is a sensor inside a physical rim,
// never an invisible collision box stretched across the opening.
export const hoopRadius = 0.808
export const minThrow = 2.35
export const rangeSpot = { x: -4.45, z: -6.12 }
export const hoops = [
  { id: 'hoopRose', name: '山茶', x: -9.32, z: -8.28, y: 1.487, angle: 1.236, color: 0xe95572 },
  { id: 'hoopGold', name: '金桂', x: -12.018, z: -5.897, y: 2.371, angle: 1.74, color: 0xffb644 },
  { id: 'hoopIce', name: '蓝雪', x: -8.23, z: -4.586, y: 3.365, angle: 2.167, color: 0x61cfe9 },
].map((q) => ({ ...q, s: Math.sin(q.angle), c: Math.cos(q.angle) }))
export const targets = hoops.map((q) => q.id)

export function hoopCrossing(p: Point3, v: Point3, limit: number, radius: number, travel: number) {
  if (p.x < -14 || p.x > -7 || p.z < -10 || p.z > -3 || travel < minThrow) return
  for (const q of hoops) {
    const dx = p.x - q.x,
      dz = p.z - q.z
    const speed = q.s * v.x + q.c * v.z
    if (Math.abs(speed) < 1e-5) continue
    // p is the end of this substep. A crossing exactly on the boundary
    // belongs to the earlier substep; starting in a ring is not a throw.
    const t = (dx * q.s + dz * q.c) / speed
    if (t < 0 || t >= limit || travel - t * Math.hypot(v.x, v.y, v.z) < minThrow) continue
    const along = (dx - t * v.x) * q.c - (dz - t * v.z) * q.s
    const lift = p.y - t * v.y - q.y
    if (along * along + lift * lift < (hoopRadius - 0.108 - radius) ** 2) return q.id
  }
}

// Use the depth under the reticle for the existing hand-to-camera parallax
// and gravity solver. Never snap a shot sideways or ignore a nearer wall.
export function hoopDepth(p: Point3, v: Point3, limit: number) {
  if (p.x < -29 || p.x > 7 || p.z < -25 || p.z > 12) return limit
  for (const q of hoops) {
    const speed = q.s * v.x + q.c * v.z
    if (Math.abs(speed) < 1e-5) continue
    const dx = q.x - p.x,
      dz = q.z - p.z
    const t = (dx * q.s + dz * q.c) / speed
    if (t <= 0 || t >= limit) continue
    const x = dx - v.x * t,
      y = q.y - p.y - v.y * t,
      z = dz - v.z * t
    if (x * x + y * y + z * z < hoopRadius ** 2) limit = t
  }
  return limit
}
