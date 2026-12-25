import type { TableInfo, Message, TableOrder, Turn } from '../tables/protocol.ts'
export const patterns = {
  single: '单张',
  pair: '对子',
  triple: '三张',
  threeOne: '三带一',
  threePair: '三带一对',
  straight: '顺子',
  pairs: '连对',
  plane: '飞机',
  planeSingles: '飞机带单',
  planePairs: '飞机带对',
  fourSingles: '四带二',
  fourPairs: '四带两对',
  bomb: '炸弹',
  rocket: '王炸',
} as const
export type Shape = { kind: keyof typeof patterns; high: number; size: number }
export type Move = { seat: number; cards: number[]; shape: Shape | null }
export type Play = {
  step: number
  turn: number
  deadline: number
  bidder: number
  deals: number
  bids: (number | null)[]
  base: number
  landlord: number | null
  bottom: number[] | null
  lead: number | null
  moves: (Move | null)[]
  cards: number[]
  counts: number[]
  tips: number[][]
  multiple: number
  bombs: number
  rockets: number
  recent: Move[]
  out: number[]
  factors: [number, string][]
}
export type Report = {
  controls?: import('../tables/protocol.ts').Control[]
  bots?: boolean[]
  number: number
  reason: string
  winner: number
  landlord: number
  names: string[]
  base: number
  multiple: number
  unit: number
  spring: string
  bombs: number
  rockets: number
  bottom: number[]
  delta: number[]
  points: number[]
  factors: [number, string][]
  left: number[][]
  last: Move
}
export type Table = TableInfo & { type: 'doudizhu'; play: Play | null; report: Report | null }
export type CardMessage = Message<Table>
export type Act = Turn & ({ op: 'bid'; value: number } | { op: 'play'; cards: number[] } | { op: 'pass' })
export type Command = { type: 'doudizhu'; cmd: TableOrder | Act }
