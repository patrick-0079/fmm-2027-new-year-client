import type { Supply, Suit } from '../.engine/src/inventory.ts'
export type Stock = Record<Supply, number>
export type Pose = {
  id: number
  x: number
  y: number
  z: number
  yaw: number
  grounded: boolean
  crouching: boolean
}
export type Presence = { value: string; order: number; x: number; y: number; z: number } | null
export type Player = Pose & {
  presence: Presence
  nickname: string
  look: number
  suit: string
  lantern: boolean
  sparkEnd: number
}
export type Welcome = {
  type: 'welcome'
  id: number
  players: Player[]
  wardrobe: Suit[]
  stock: Stock
  first: boolean
  now: number
  showAt: number | null
}
export type Effect = Omit<Pose, 'grounded'> & {
  type: 'effect'
  item: string
  at: number
  first: boolean
  pitch: number
  lantern?: boolean
  flight?: { pos: number[]; velocity?: number[]; yaw: number }
}
export type Message =
  | Welcome
  | Effect
  | { type: 'join'; player: Player }
  | { type: 'leave'; id: number }
  | { type: 'renamed'; id: number; nickname: string }
  | { type: 'renameError'; error: string }
  | { type: 'presence'; id: number; presence: Presence }
  | { type: 'wave'; id: number; at: number; gesture?: { target: string; x: number; y: number; z: number } }
  | { type: 'dress'; id: number; suit: string }
  | { type: 'show'; showAt: number }
  | { type: 'result'; key: string; ok: boolean; stock: Stock; error?: string }
  | { type: 'pong'; sent: number; now: number }
  | { type: 'error'; error: string }
