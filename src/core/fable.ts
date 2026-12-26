import { fableUses } from '../fable-plan.ts'
import type { Point3 } from './seats.ts'

// The only shared souvenir effect. No inventory, challenge history, profile or
// camera data beyond the orientation needed to reproduce the light picture.
export type Fable = {
  type: 'fable'
  id: string
  center: Point3
  yaw: number
  pitch: number
  size: number
}
export function readFable(plan: Fable, from?: Point3): Fable | undefined {
  const { id, center, yaw, pitch, size } = plan
  if (typeof id !== 'string' || !Object.hasOwn(fableUses, id) || !center) return
  const { x, y, z } = center
  if (
    ![x, y, z, yaw, pitch, size].every(Number.isFinite) ||
    Math.abs(x) > 172 ||
    z < -122 ||
    z > 354 ||
    y < 1 ||
    y > 72 ||
    Math.abs(yaw) > Math.PI ||
    Math.abs(pitch) > Math.PI / 2 ||
    size < 1 ||
    size > 9
  )
    return
  if (from && Math.hypot(from.x - x, from.y - y, from.z - z) > 31) return
  return { type: 'fable', id, center: { x, y, z }, yaw, pitch, size }
}
