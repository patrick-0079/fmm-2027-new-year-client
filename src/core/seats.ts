import { inHouse } from '../rules.ts'
import { isRide, type RideId } from '../rides.ts'
export type Point3 = { x: number; y: number; z: number }
export interface Action extends Point3 {
  id: string
  range: number
  title: string
  angle: number
}
export type Seat = Action & { key: string; heading: number }
export const isSeat = (id: string) =>
  id === 'bed' || id.startsWith('seat') || id.startsWith('bench') || isRide(id)
// Book a place at the boarding platform. Its key stays stable for the server,
// while passengers broadcast their actual position for the duration of the ride.
const capacity: Record<RideId, number> = {
  ridgeWheel: 10,
  ridgeFox: 3,
  ridgeWhale: 3,
  ridgeLamb: 3,
  ridgeBumper: 8,
  ridgeRaft: 6,
  ridgeTrain: 5,
  ridgeTrainBack: 5,
  ridgeCoaster: 4,
  ridgeCart: 3,
  ridgeCartBack: 3,
  ridgeCable: 3,
  ridgeCableBack: 3,
  ridgeLift: 2,
  ridgeLiftBack: 2,
  ridgeSled: 1,
  hillSki: 4,
  skyShip: 6,
  skyBoat: 6,
  skyGlider: 4,
}
export function resting(id?: string) {
  return id === 'bed' || id === 'benchTent' || id?.startsWith('benchLounger') === true
}
export function seatHeading(a: Action) {
  return a.angle + (a.id.startsWith('seat') ? Math.PI : 0)
}
export function slotsFor(action: Action): Seat[] {
  const { id, angle } = action
  if (!isSeat(id)) return []
  if (isRide(id))
    return Array.from({ length: capacity[id] }, (_, i) => ({
      ...action,
      key: 'seatRide' + id + '/' + i,
      heading: angle,
    }))
  const single =
    id.startsWith('seat') ||
    id.startsWith('benchTea') ||
    id === 'benchDesk' ||
    id === 'benchStudy' ||
    id.startsWith('benchLounger')
  const offsets =
    id === 'bed'
      ? [-0.57, 0.57]
      : id === 'benchTent'
        ? [-1.28, 0, 1.28]
        : id === 'benchSofa'
          ? [-1, 0, 1]
          : single
            ? [0]
            : [-0.52, 0.52]
  return offsets.map((d, i) => ({
    ...action,
    // Prefer the closest free place. Interaction starts at the centre of
    // the furniture, so the outer sleeping places must also be in reach.
    range: action.range + (resting(id) ? Math.abs(d) : 0),
    x: action.x + d * Math.cos(angle),
    z: action.z - d * Math.sin(angle),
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
    // Adjacent cinema cushions overlap. Only use facing to break close ties
    // there, so the previous prompt cannot pull the player back a seat.
    const score = a.id.startsWith('seat')
      ? dist - 0.12 * dot
      : dist - 0.51 * dot - (a.id === current ? 0.054 : 0)
    if (score < best) {
      best = score
      found = a
    }
  }
  return found
}
