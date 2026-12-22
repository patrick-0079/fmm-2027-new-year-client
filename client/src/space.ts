import type { GameCommand, RoomEvent } from '../../src/hooks.ts'
export type Origin = Readonly<{ x: number; z: number }> | undefined

// The renderer periodically recenters its small local coordinate system. Only
// absolute points cross the boundary. Never translate a velocity or an angle.
export function shift<T extends { x: number; z: number }>(p: T, origin: Origin, sign: 1 | -1): T {
  if (!origin) return p
  return { ...p, x: p.x + sign * origin.x, z: p.z + sign * origin.z }
}
export function transform<T extends GameCommand | RoomEvent>(m: T, origin: Origin, sign: 1 | -1): T {
  if (!origin) return m
  if (m.type === 'launch') return { ...m, flight: { ...m.flight, pos: shift(m.flight.pos, origin, sign) } }
  if (m.type === 'tend') return { ...m, pos: shift(m.pos, origin, sign) }
  return m
}
