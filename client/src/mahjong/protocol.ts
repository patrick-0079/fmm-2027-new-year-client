import type { MahjongMode, TableInfo, Message, Turn, TableOrder, Seat } from '../tables/protocol.ts'
export { rank, delta } from '../tables/protocol.ts'
export const modes: Record<MahjongMode, string> = { endless: '无尽', hanchan: '半庄' }
export const startingPoints: Record<MahjongMode, number> = { endless: 50_000, hanchan: 25_000 }
export type Rules = Pick<TableInfo, 'mode' | 'initialPoints' | 'finished'>
export function initialPoints(t: Rules) {
  return t.initialPoints ?? startingPoints[t.mode ?? 'endless']
}
export function netPoints(points: number, t: Rules) {
  return points - initialPoints(t)
}
export function tableLabel(t: Rules & { round: number }) {
  return modes[t.mode ?? 'endless'] + ' · ' + roundName(t.round) + (t.finished ? ' · 已结束' : '')
}
export const restartNote = '房间保留，全员准备后自动开始新半庄。'
export function carryNote(carried: number) {
  return carried ? `立直棒 ${carried} 点留在桌上，仅原阵容续局时带入。` : ''
}
export type Player = Seat
// The wire carries public tiles and the viewer's own legal menu, never the wall.
// Face, copies not publicly accounted for, server legality and furiten mask.
export type Wait = [number, number, number]
export type Action =
  | { kind: 'discard'; tile: number; waits: number[]; info?: Wait[] }
  | { kind: 'riichi' | 'added' | 'closed'; tile: number }
  | { kind: 'chi' | 'pon' | 'kan'; tiles: number[] }
  | { kind: 'ron' | 'tsumo' | 'pass' | 'abort' }
export type Meld = {
  kind: 'chi' | 'pon' | 'kan' | 'closed' | 'added'
  tiles: number[]
  from: number
  called: number
}
export type Play = {
  step: number
  turn: number
  remaining: number
  dora: number[]
  claim: number | null
  event: { seat: number; kind: string; tile: number } | null
  deadline: number
  hands: {
    count: number
    river: { tile: number; side: boolean; taken: boolean }[]
    melds: Meld[]
    riichi: number
  }[]
  tiles: number[]
  draw: number | null
  waits: number[]
  waitInfo: Wait[]
  furiten: boolean
  choices: Action[]
}
export type Win = {
  seat: number
  points: number
  award: number
  bonus: number
  payments: number[]
  liable: [number, number] | null
  riichi: number
  tiles: number[]
  melds: Meld[]
  win: number
  score: {
    han: number
    fu: number
    limit: string
    yakuman: number
    yaku: [string, number][]
    fuParts: [string, number][]
  }
}
export type Report = {
  ranking?: number[]
  finalSticks?: number
  finalRecipient?: number
  controls?: import('../tables/protocol.ts').Control[]
  bots?: boolean[]
  number: number
  round: number
  dealer: number
  honba: number
  repeat: boolean
  reason: string
  delta: number[]
  names: string[]
  points: number[]
  deposits: number[]
  carried: number
  wins?: Win[]
  from?: number
  ready?: number[]
  nagashi?: number[]
  dora?: number[]
  ura?: number[]
}

export type Table = TableInfo & {
  type: 'mahjong'
  round: number
  dealer: number
  honba: number
  sticks: number
  play: Play | null
  report: Report | null
}
export type MahjongMessage = Message<Table>
export type Act = Turn & { op: 'act'; choice: number }
export type Command = { type: 'mahjong'; cmd: TableOrder | Act }
export const winds = '东南西北'
export function wind(i: number, dealer: number) {
  return winds[(i + 4 - dealer) % 4]
}
export function roundName(n: number) {
  return winds[Math.floor(n / 4) % 4] + '一二三四'[n % 4] + '局'
}
