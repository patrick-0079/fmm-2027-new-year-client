import { inHouse } from '../rules.ts'
export type Point3 = { x: number; y: number; z: number }
export interface Action extends Point3 {
  id: string
  range: number
  title: string
  angle: number
}
export type Seat = Action & { key: string; heading: number }
export const isSeat = (id: string) => id === 'bed' || id.startsWith('seat') || id.startsWith('bench')
export function seatHeading(a: Action) {
  return a.angle + (a.id === 'bed' ? Math.PI / 2 : a.id.startsWith('seat') ? Math.PI : 0)
}
export function slotsFor(action: Action): Seat[] {
  const { id, angle } = action
  if (!isSeat(id)) return []
  const bed = id === 'bed'
  const single =
    id.startsWith('seat') || id.startsWith('benchTea') || id === 'benchDesk' || id === 'benchStudy'
  const offsets = bed ? [-1.02, 0, 1.02] : id === 'benchSofa' ? [-1, 0, 1] : single ? [0] : [-0.52, 0.52]
  return offsets.map((d, i) => ({
    ...action,
    x: action.x + d * (bed ? Math.sin(angle) : Math.cos(angle)),
    z: action.z + d * (bed ? Math.cos(angle) : -Math.sin(angle)),
    key: id + '/' + i,
    heading: seatHeading(action),
  }))
}
export function withinReach(a: Action, point: Point3, meadow = false, margin = 0) {
  const dy = a.y - point.y
  return (
    dy >= -0.62 - margin &&
    dy <= 2.47 + margin &&
    Math.hypot(a.x - point.x, a.z - point.z) <= a.range + margin &&
    (meadow || inHouse(a.x, a.z) === inHouse(point.x, point.z))
  )
}
export function nearestAction(
  actions: Action[],
  point: Point3,
  yaw: number,
  meadow: boolean,
  picked?: ReadonlySet<string>,
  current = '',
  skip?: (id: string) => boolean
) {
  let best = Infinity,
    found: Action | undefined
  const sx = -Math.sin(yaw),
    sz = -Math.cos(yaw)
  for (const a of actions) {
    const dx = a.x - point.x,
      dz = a.z - point.z
    if (
      Math.abs(dx) > a.range ||
      Math.abs(dz) > a.range ||
      picked?.has(a.id) ||
      !withinReach(a, point, meadow) ||
      skip?.(a.id)
    )
      continue
    const dist = Math.hypot(dx, dz)
    const dot = (dx * sx + dz * sz) / Math.max(0.1, dist)
    const score = dist - 0.51 * dot - (a.id === current ? 0.054 : 0)
    if (score < best) {
      best = score
      found = a
    }
  }
  return found
}
