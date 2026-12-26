import { cloudDock, deskTop, dreamPose, skyWheel, treetop } from './dream-layout.ts'
import type { DreamChapter, DreamPose, DreamPoint } from './dream-layout.ts'

// A ride is evaluated from its elapsed fraction, not integrated frame by frame.
// Track, moving model, avatar and test sweep all sample these same curves.
export type DreamSample = DreamPoint & { heading: number }
export type DreamRide = keyof typeof dreamRides
export const tau = Math.PI * 2

export function ease(t: number) {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}

const corner = 2 * Math.PI
const across = 40
const along = 33.2
const half = across + along + 2 * corner
export const trackLength = 2 * half
export function trainAt(metres: number): DreamSample {
  // Start in front of the platform. The second half is the first half
  // rotated about the centre of the room's racetrack.
  let d = (((metres + 10) % trackLength) + trackLength) % trackLength
  const sign = d < half ? 1 : -1
  d %= half
  let x = 20
  let z = 16.6
  let heading = Math.PI / 2
  if (d < across) {
    x = d - 20
    z += 4
  } else if ((d -= across) < corner) {
    const a = d / 4
    x += 4 * Math.sin(a)
    z += 4 * Math.cos(a)
    heading += a
  } else if ((d -= corner) < along) {
    x += 4
    z -= d
    heading = Math.PI
  } else {
    const a = (d - along) / 4
    x += 4 * Math.cos(a)
    z = -16.6 - 4 * Math.sin(a)
    heading = Math.PI + a
  }
  return { x: sign * x, y: 0.68, z: 0.8 + sign * z, heading: heading + (sign < 0 ? Math.PI : 0) }
}

const ride = (page: DreamChapter, seconds: number, stop: DreamPose, at: (u: number) => DreamSample) => ({
  page,
  seconds,
  stop,
  at,
})

export const cup = { x: -13, z: -5.9, r: 4.4 }
export const dreamRides = {
  dreamTrain: ride(1, 24, dreamPose(1, -10, 0, 17.5, -0.31), (u) =>
    trainAt(trackLength * (u - (Math.sin(tau * u) * 0.78) / tau))
  ),
  dreamBoat: ride(1, 10, dreamPose(1, -7.35, deskTop, -5.9, -Math.PI / 2), (u) => ({
    x: cup.x + Math.cos(tau * u) * 2.45,
    y: deskTop + 1.13 + 0.055 * Math.sin(4 * tau * u),
    z: cup.z - Math.sin(tau * u) * 2.45,
    heading: Math.PI + tau * u,
  })),
  dreamSeed: ride(2, 6.5, dreamPose(2, 9.7, treetop, 2.3, -1.03, 0.19), (u) => ({
    x: 9 + 0.7 * ease(u) - 1.81 * Math.sin(Math.PI * u),
    y: 0.14 + treetop * ease(u) + 4.4 * Math.sin(Math.PI * u),
    z: 13.7 - 11.4 * ease(u),
    heading: Math.PI - 0.3 * Math.sin(tau * u),
  })),
  dreamLeaf: ride(2, 7.7, dreamPose(2, -14, 0, 10.2, 1.04), (u) => ({
    x: 9.4 - 23.4 * u,
    y: 0.18 + treetop * (1 - ease(u)) + 1.9 * Math.sin(Math.PI * u),
    z: 4.6 + 5.6 * u + 6.5 * Math.sin(Math.PI * u),
    heading: Math.atan2(-23.4, 5.6 + Math.PI * 6.5 * Math.cos(Math.PI * u)),
  })),
  dreamWheel: ride(2, 16, dreamPose(2, skyWheel.x, treetop, 0.2, 1.97), (u) => {
    const a = tau * ease(u)
    return {
      x: skyWheel.x + Math.sin(a) * skyWheel.radius,
      y: skyWheel.y - Math.cos(a) * skyWheel.radius + 0.16,
      z: skyWheel.z,
      heading: -2.14,
    }
  }),
  dreamBubble: ride(3, 6.8, dreamPose(3, 1.7, cloudDock.y, -7, 0.54, 0.01), (u) => ({
    x: 2.2 - 0.5 * u + 3.35 * Math.sin(Math.PI * u),
    y: 0.17 + cloudDock.y * ease(u) + 3.8 * Math.sin(Math.PI * u),
    z: 11.35 - 18.35 * ease(u),
    heading: Math.PI - Math.cos(Math.PI * u) * 0.42,
  })),
  dreamWhale: ride(3, 23, dreamPose(3, 0, cloudDock.y, cloudDock.z, 0, 0.18), (u) => {
    const a = tau * u
    return {
      x: 21 * Math.sin(a),
      y: 6 + 10.55 * Math.sin(u * Math.PI) ** 2 + 0.47 * Math.sin(3 * a),
      z: 1.6 - 15.55 * Math.cos(a),
      heading: Math.atan2(21 * Math.cos(a), 15.55 * Math.sin(a)),
    }
  }),
}
export function isDreamRide(id: string): id is DreamRide {
  return Object.hasOwn(dreamRides, id)
}
