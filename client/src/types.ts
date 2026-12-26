import type { Picture } from './protocol/art.ts'
import type { ActorUpdate, Profile, Mark, RoomEvent } from '../../src/hooks.ts'
import type { LandZone } from '../../src/rules.ts'
export type Other = ActorUpdate & { id: number; name: string; art: number[]; starlight: boolean }
export type Publication = { event: RoomEvent; at: number }
export type Welcome = {
  type: 'welcome'
  service?: import('./reliability.ts').ServiceLimits
  id: number
  name: string
  first: boolean
  epoch?: number
  pending?: [string, string][]
  profile: Profile
  at: number
  peers: Other[]
  scenes: Record<LandZone, Mark[]>
  hanging: (Publication & { actor: number })[]
  starlight: boolean
  fireReady: [number, number, number]
  dressReady: number
  meadowSeed: number
  online: number
  snow?: boolean
  roomInvites?: boolean
  inSnow?: boolean
  mahjong?: boolean
  inMahjong?: boolean
  doudizhu?: boolean
  inDoudizhu?: boolean
  property?: boolean
  inProperty?: boolean
  returnTo?: { pose: import('../../src/hooks.ts').Pose; meadow: boolean } | null
}
export type ZoneChange = {
  type: 'zone'
  fromSnow?: boolean
  fromMahjong?: boolean
  fromDoudizhu?: boolean
  fromProperty?: boolean
  meadow: boolean
  at: number
  peers: Other[]
  hanging: Welcome['hanging']
  scenes?: Welcome['scenes']
}
export type Reply = {
  type: 'result'
  seq: number
  at: number
  event?: RoomEvent
  dressReady?: number
  error?: string
  retryMs?: number
  pending?: boolean
  name?: string
}
export type ServerMessage =
  | import('./reliability.ts').ServiceUpdate
  | { type: 'saved'; items: [string, string][] }
  | import('./arcade/club.ts').ArcadeMessage
  | import('./property/protocol.ts').PropertyMessage
  | import('./arcade/spectate.ts').PublicTable
  | import('./games/invites.ts').RoomInvitation
  | import('./mahjong/protocol.ts').MahjongMessage
  | import('./doudizhu/protocol.ts').CardMessage
  | import('./snow/protocol.ts').SnowMessage
  | Picture
  | Welcome
  | ZoneChange
  | { type: 'players'; people: [number, string, string, string, number | null][] }
  | { type: 'count'; online: number }
  | Reply
  | { type: 'join'; peer: Other; at: number }
  | { type: 'leave'; id: number }
  | { type: 'pattern'; id: number; at: number; art: number[] }
  | { type: 'renamed'; id: number; name: string }
  | ({ type: 'event'; id: number; art?: number[] } & Publication)
  | { type: 'volley'; at: number; shots: [number, Extract<RoomEvent, { type: 'launch' }>][] }
  | { type: 'pong'; at: number; ts: number }
