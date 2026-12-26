import type { Box, LandZone } from '../rules.ts'
import { type Action, type Point3, type Seat, slotsFor, withinReach } from './seats.ts'
import { badgeCount, type GameCommand } from './events.ts'
import { routing } from './hooks.ts'
import { sharedItems } from './profile.ts'
import { hangable, strands, isStrand } from './hanging.ts'
import { tendables, reachFor } from './tending.ts'
import { boxes, lanterns, trinkets, launchers } from './items.ts'
import { collectibles } from './collection.ts'
import { readFable } from './fable.ts'
import { suits } from '../wardrobe.ts'
import { hoops, hoopRadius, rangeSpot, minThrow } from './hoops.ts'
import { buds, sightDistance, aperture, parcels, focusDuration } from './trials.ts'
import { actionScope, targets } from './scene-events.ts'

// Copies for integrations, all positions and angles expressed in world space.
export function capabilities() {
  return {
    routing: { ...routing },
    items: [...sharedItems],
    supplies: [...boxes],
    lanterns: [...lanterns],
    trinkets: [...trinkets],
    launchers: [...launchers],
    hangable: [...hangable],
    tendables: [...tendables],
    suits: [...suits],
    badgeCount,
    collectibles: {
      pieces: [...collectibles.pieces],
      stamps: [...collectibles.stamps],
      rewards: [...collectibles.rewards],
      secrets: [...collectibles.secrets],
      journey: [...collectibles.journey],
    },
  }
}
export function challengeLayout() {
  return {
    trail: parcels.map(({ world, y, size }) => ({ ...world, y, size })),
    hoops: {
      spot: { ...rangeSpot },
      radius: hoopRadius,
      minThrow,
      rings: hoops.map(({ id, x, y, z, angle }) => ({ id, x, y, z, angle })),
    },
    focus: {
      duration: focusDuration,
      lamps: buds.map(({ id, key, star, sn, cs, ringY }) => ({
        id,
        key,
        star: { ...star },
        ring: { x: star.x + sn * aperture, y: ringY, z: star.z + cs * aperture },
        spot: { x: star.x + sn * sightDistance, z: star.z + cs * sightDistance },
      })),
    },
  }
}
export type District = { zone: LandZone; actions: Action[]; impacts: string[] }
export const districtIndex = (zone: LandZone, actions: Action[], blocks: Box[]): District => ({
  zone,
  actions: actions.map((a) => ({ ...a })),
  impacts: [
    ...new Set([
      ...blocks.flatMap((b) => (b.impact ? [b.impact] : [])),
      ...(zone === 'garden' ? targets : []),
    ]),
  ],
})

// Built once from the same transforms and colliders the client uses.
// The server can read the generated JSON without constructing a Three scene.
export class Catalog {
  readonly seats = new Map<string, Seat>()
  readonly actions = new Map<string, Action>()
  readonly zones = new Map<string, LandZone>()
  readonly impacts = new Set<string>()
  constructor(data: District[] = []) {
    for (const district of data) this.add(district)
  }
  add({ zone, actions, impacts }: District) {
    for (const a of actions) {
      if (actionScope(a.id) === 'unknown' || this.zones.has(a.id))
        throw Error('Unregistered or duplicate action ' + a.id)
      this.actions.set(a.id, a)
      this.zones.set(a.id, zone)
      for (const seat of slotsFor(a)) this.seats.set(seat.key, seat)
    }
    for (const id of impacts) {
      if (actionScope(id) !== 'scene') throw Error('Unregistered impact ' + id)
      this.impacts.add(id)
      this.zones.set(id, zone)
    }
  }
  target(id: string) {
    const hoop = hoops.find((h) => h.id === id)
    if (!hoop || !this.impacts.has(id)) return this.actions.get(id)
    return { id, x: hoop.x, y: hoop.y, z: hoop.z, angle: hoop.angle, range: 0, title: hoop.name + '环' }
  }
  allows(m: GameCommand, from?: Point3, margin = 0) {
    switch (m.type) {
      case 'fable':
        return !!readFable(m, from)
      case 'tripod':
        return (
          !m.stand ||
          !from ||
          (Math.abs(m.stand.y - from.y) < 0.65 + margin &&
            Math.hypot(m.stand.x - from.x, m.stand.z - from.z) <= 12.4 + margin)
        )
      case 'interact':
      case 'sit': {
        const a = m.type === 'sit' ? this.seats.get(m.key) : this.actions.get(m.target)
        return (
          !!a &&
          (m.type === 'sit' || this.zones.get(a.id) === m.zone) &&
          (!from || withinReach(a, from, false, margin))
        )
      }
      case 'align': {
        const bud = buds.find((b) => b.id === m.target)
        return (
          !!bud &&
          this.zones.get(m.target) === m.zone &&
          (!from || Math.hypot(from.x - bud.star.x, from.z - bud.star.z) <= 10.5 + margin)
        )
      }
      case 'tend': {
        if (!from) return true
        // Hanging positions point to the hook. A player reaches for the
        // centre of the string, which rises as each packet disappears.
        const hanging = isStrand(m.item)
        const y = m.pos.y + (isStrand(m.item) ? strands[m.item].bottom[0] * 0.5 : 0.46)
        return (
          Math.hypot(m.pos.x - from.x, y - from.y - 1.4, m.pos.z - from.z) <=
          reachFor(hanging) + 0.24 + margin
        )
      }
      case 'impact':
        return this.impacts.has(m.target) && this.zones.get(m.target) === m.zone
      default:
        return true
    }
  }
}
