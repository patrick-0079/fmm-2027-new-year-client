import { isEmote, type Emote } from './emotes.ts'
import { buds, type Challenge } from './trials.ts'
import type { Find } from './collection.ts'
import { targets } from './hoops.ts'
import { balloons } from '../ridge-events.ts'
import { tideActivities } from '../tide-plan.ts'
import { skyActivities } from '../sky-plan.ts'
import { readForm, type Form } from '../avatar-models.ts'
import { readLook, type Appearance, type Unlock } from '../wardrobe.ts'
import { landZones, onMap, type LandZone, type Zone } from '../rules.ts'
import { type Fable, readFable } from './fable.ts'
import {
  isItem,
  isSupply,
  isLantern,
  isTrinket,
  type Lantern,
  type Trinket,
  type Secret,
  type Slot,
} from './items.ts'
import { actionScope, type SceneIntent, type SceneEvent } from './scene-events.ts'
import type { Point3 } from './seats.ts'
import type { Mark } from './timeline.ts'
import type { Flight } from './flight.ts'
import { isMount, isStrand } from './hanging.ts'
import { isTendable, type Tendable } from './tending.ts'

// Only the current look belongs to a public actor. A wardrobe also contains private
// favorites and unlocks. Commands never include an actor or a room sequence.
// A room can assign a permanent mark independent of all interchangeable layers.
export const badgeCount = 12 * 8 * 8
export const validBadge = (id: number) => Number.isInteger(id) && id >= 0 && id < badgeCount
export type Dress = Readonly<{ form: Form; look: Appearance; badge?: number }>
export type Pose = Readonly<Point3 & { yaw: number; grounded: boolean; crouching: boolean }>
export type PoseSample = Readonly<{ actor: number; at: number; pose: Pose }>
export type Stand = Readonly<Point3 & { yaw: number }>
export type Carry = Readonly<{
  lamp: boolean
  lampStyle?: Lantern
  balloon: number
  bouquet: boolean
  sparkUntil: number
}>
export const emptyCarry = (): Carry => ({ lamp: false, balloon: -1, bouquet: false, sparkUntil: 0 })
export type VisibleItem = 'sparkler' | 'flowers' | 'helium' | Lantern | Trinket
export type Player = Readonly<{
  actor: number
  visible: boolean
  seat: string | null
  hand: Slot
  dress?: Dress
  carry: Carry
  pose?: PoseSample
  tripod?: Stand | null
}>
export type PlayCommand =
  | Fable
  | { type: 'gesture'; kind: Emote | 'swing' }
  | { type: 'held'; item: Slot }
  | { type: 'presence'; visible: boolean }
  | { type: 'tripod'; stand: Stand | null }
  | { type: 'dress'; dress: Dress }
  | { type: 'launch'; flight: Flight }
  | { type: 'tend'; item: Tendable; pos: Point3; seed: number }
  | { type: 'use'; item: VisibleItem }
  | { type: 'sit'; key: string }
  | { type: 'rise' }
export type GameCommand = PlayCommand | SceneIntent
export function isFirework(m: GameCommand) {
  return (
    (m.type === 'launch' && m.flight.item !== 'snowball') ||
    (m.type === 'use' && m.item === 'sparkler') ||
    (m.type === 'interact' && m.target === 'sparks') ||
    (m.type === 'tend' && isStrand(m.item))
  )
}

export type RoomEvent =
  | Exclude<PlayCommand, { type: 'use' }>
  | { type: 'use'; item: VisibleItem; carry: Carry }
  | (SceneEvent & { carry?: Carry })
  | { type: 'join' }
  | { type: 'leave' }
export type Envelope = Readonly<{ scope: 'room'; actor: number; seq: number; at: number; event: RoomEvent }>
// Private notifications are local observations, never client commands. No
// pictures, free text, local storage, credentials or UI objects belong here.
export type LocalEvent =
  | Find
  | Challenge
  | { type: 'travel'; zone: Zone }
  | { type: 'district'; zone: Zone }
  | { type: 'menu'; page: string | null }
  | { type: 'view'; first: boolean }
  | { type: 'context'; state: 'lost' | 'restored' }
  | { type: 'inventory'; revision: number }
  | { type: 'respawn'; zone: Zone }
  | { type: 'secret'; key: Secret }
  | { type: 'collect'; piece: string; ready: boolean }
  | { type: 'camera'; action: 'tripod' | 'pack' | 'shutter' | 'saved' | 'error' }
  | { type: 'postcard'; action: 'write' | 'send' }
  | { type: 'shell' }
  | { type: 'wardrobe'; target: string }
  | { type: 'accessory'; target: 'gift' | 'craft' | 'wreath' }
  | { type: 'festival'; phase: 'countdown' | 'midnight' | 'finish' }
export type Notice =
  Envelope | Readonly<{ scope: 'private'; actor: number; at: number; event: LocalEvent | RoomEvent }>
export type Snapshot = Readonly<{
  seq: number
  at: number
  players: readonly Player[]
  scenes: Record<LandZone, readonly Mark[]>
}>

const unlocked = new Set<Unlock>(['tide', 'clip', 'crown'])
export const publicDress = (state: Dress): Dress => ({
  form: readForm(state.form),
  look: readLook(state.look, unlocked),
  ...(state.badge !== undefined && validBadge(state.badge) ? { badge: state.badge } : {}),
})
export const validId = (n: number) => Number.isSafeInteger(n) && n > 0
export const validTime = (n: number) => Number.isSafeInteger(n) && n >= 0
export const validPoint = (p: Point3) =>
  !!p && [p.x, p.y, p.z].every((v) => Number.isFinite(v) && Math.abs(v) < 1e5)
export const validPose = (p: Pose) =>
  validPoint(p) &&
  Number.isFinite(p.yaw) &&
  typeof p.grounded === 'boolean' &&
  typeof p.crouching === 'boolean'
export const validCarry = (p: Carry) =>
  !!p &&
  typeof p.lamp === 'boolean' &&
  (p.lampStyle === undefined || (p.lamp && isLantern(p.lampStyle))) &&
  typeof p.bouquet === 'boolean' &&
  Number.isInteger(p.balloon) &&
  p.balloon >= -1 &&
  p.balloon <= 3 &&
  validTime(p.sparkUntil)
export const copyCarry = ({ lamp, lampStyle, balloon, bouquet, sparkUntil }: Carry): Carry => ({
  lamp,
  ...(lamp && lampStyle ? { lampStyle } : {}),
  balloon,
  bouquet,
  sparkUntil,
})
const point = ({ x, y, z }: Point3) => ({ x, y, z })
export function poseSample({ actor, at, pose }: PoseSample): PoseSample {
  return {
    actor,
    at,
    pose: { ...point(pose), yaw: pose.yaw, crouching: pose.crouching, grounded: pose.grounded },
  }
}
export function validFlight(f: Flight) {
  return (
    !!f &&
    (f.item === 'snowball' || (isSupply(f.item) && (f.item as string) !== 'sparkler')) &&
    validPoint(f.pos) &&
    validPoint(f.velocity) &&
    (f.mount === undefined ||
      (isMount(f.mount) &&
        isStrand(f.item) &&
        f.velocity.x === 0 &&
        f.velocity.y === 0 &&
        f.velocity.z === 0)) &&
    Math.hypot(f.velocity.x, f.velocity.y, f.velocity.z) < 64 &&
    Number.isFinite(f.yaw) &&
    validTime(f.seed)
  )
}
export const validHand = (id: unknown) => id === null || isItem(id)
export const validStand = (stand: Stand) =>
  validPoint(stand) && Number.isFinite(stand.yaw) && Math.abs(stand.y) < 200 && onMap(stand.x, stand.z)
export const copyStand = (stand: Stand): Stand => ({ ...point(stand), yaw: stand.yaw })
export function sceneKey(key: string) {
  return (
    actionScope(key) === 'scene' ||
    buds.some((b) => key === b.key) ||
    ['hoopsWin', 'bloom', 'drumWin', 'lotusFlow', 'ridgeIllumination', 'ridgePerfect'].includes(key)
  )
}
export function validMark(row: Mark) {
  return (
    !!row && typeof row.key === 'string' && sceneKey(row.key) && validTime(row.at) && validTime(row.count)
  )
}

// Rebuild values from allowed fields for both outbound and inbound messages.
// The application owns authentication, inventory and rate policy.
export function readCommand(raw: unknown): GameCommand | undefined {
  if (!raw || typeof raw !== 'object') return
  const m = raw as GameCommand
  const { type } = m
  switch (type) {
    case 'fable':
      return readFable(m)
    case 'tripod':
      if (m.stand === null || validStand(m.stand)) return { type, stand: m.stand && copyStand(m.stand) }
      break
    case 'align':
      if (m.zone === 'courage' && buds.some((b) => b.id === m.target))
        return { type, zone: m.zone, target: m.target }
      break
    case 'interact':
    case 'impact':
      if (type === 'interact' && (targets.includes(m.target) || balloons.includes(m.target))) return
      if (typeof m.target === 'string' && (m.zone === 'ridge') !== m.target.startsWith('ridge')) return
      if (m.zone === 'dream') return
      if (
        typeof m.target === 'string' &&
        (m.zone === 'tide') !==
          (Object.hasOwn(tideActivities, m.target) || Object.hasOwn(skyActivities, m.target))
      )
        return
      if (
        landZones.includes(m.zone as LandZone) &&
        typeof m.target === 'string' &&
        actionScope(m.target) === 'scene'
      )
        return { type, zone: m.zone, target: m.target }
      break
    case 'presence':
      if (typeof m.visible === 'boolean') return { type, visible: m.visible }
      break
    case 'gesture':
      if (isEmote(m.kind) || m.kind === 'swing') return { type, kind: m.kind }
      break
    case 'held':
      if (validHand(m.item)) return { type, item: m.item }
      break
    case 'dress':
      if (
        m.dress?.form &&
        typeof m.dress.form === 'object' &&
        !Array.isArray(m.dress.form) &&
        m.dress.look &&
        typeof m.dress.look === 'object' &&
        !Array.isArray(m.dress.look) &&
        (m.dress.badge === undefined || validBadge(m.dress.badge))
      )
        return { type, dress: publicDress(m.dress) }
      break
    case 'tend':
      if (isTendable(m.item) && validPoint(m.pos) && validTime(m.seed))
        return { type, item: m.item, pos: point(m.pos), seed: m.seed }
      break
    case 'launch': {
      const f = m.flight
      if (validFlight(f))
        return {
          type,
          flight: {
            item: f.item,
            pos: point(f.pos),
            velocity: point(f.velocity),
            yaw: f.yaw,
            seed: f.seed,
            ...(f.mount ? { mount: f.mount } : {}),
          },
        }
      break
    }
    case 'use':
      if (isLantern(m.item) || isTrinket(m.item) || ['sparkler', 'flowers', 'helium'].includes(m.item))
        return { type, item: m.item }
      break
    case 'rise':
      return { type }
    case 'sit':
      if (typeof m.key === 'string' && /^(?:seat|bench|bed)[\w-]{0,60}\/\d$/.test(m.key))
        return { type, key: m.key }
  }
}
