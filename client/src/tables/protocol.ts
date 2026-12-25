export type GameId = 'mahjong' | 'doudizhu'
export type MahjongMode = 'endless' | 'hanchan'
export type Difficulty = 'easy' | 'normal' | 'hard'
export type Control = 'bot' | 'away' | 'left' | 'reconnecting' | 'player'
export type Seat = {
  control?: Control
  name: string
  points: number
  ready: boolean
  away: boolean
  bot?: boolean
}
// The host explicitly marks a reserved human seat as away and non-bot.
// A stand-in is always labelled, including in the spectator's scoreboard.
export function seatStatus(s: Pick<Seat, 'bot' | 'away' | 'control'>) {
  if (s.control)
    return { bot: '机器人', away: '离线托管', left: '退出托管', reconnecting: '重连中', player: '' }[
      s.control
    ]
  if (s.bot) return '机器人'
  if (!s.away) return ''
  return s.bot === false ? '重连中' : '托管'
}
export function resultStatus(r: { controls?: Control[]; bots?: boolean[] }, i: number) {
  const status = seatStatus({ control: r.controls?.[i], bot: r.bots?.[i], away: false })
  return status ? ' · ' + status : ''
}
export type TableInfo = {
  type: GameId
  op: 'table'
  key: number
  code: number
  self: number
  difficulty?: Difficulty
  private?: boolean
  watch?: false
  host?: number
  fill?: boolean
  scoreReset?: boolean
  initialPoints?: number
  mode?: MahjongMode
  finished?: boolean
  at: number
  seats: (Seat | null)[]
  epoch: number
  number: number
  play: { step: number; deadline: number } | null
  report: object | null
}
export type Message<T extends TableInfo> =
  | T
  | { type: T['type']; op: 'lobby'; openings: number; back: number | null }
  | { type: T['type']; op: 'notice'; message: string }
export type TableOrder =
  | { op: 'lobby' | 'return' }
  | { op: 'create'; difficulty?: Difficulty; private?: boolean; fill?: boolean; mode?: MahjongMode }
  | { op: 'join'; code?: number }
  | { op: 'ready'; key: number; epoch: number; yes: boolean }
  | { op: 'leave'; key: number }
export type Turn = { key: number; hand: number; step: number }
export function rank<T extends { points: number }>(seats: (T | null)[]) {
  return seats.flatMap((s, i) => (s ? [{ ...s, i }] : [])).sort((a, b) => b.points - a.points || a.i - b.i)
}
export function delta(n: number) {
  return n === 0 ? '±0' : n > 0 ? '+' + n : String(n).replace('-', '−')
}
