import type { Difficulty, Control } from '../tables/protocol.ts'
import type { Dress } from '../../../src/hooks.ts'
export type Region = 'town' | 'meadow' | 'ice'
export type Settings = {
  seats: number
  map: Region | 'random'
  minutes: number
  cash: number
  teams: boolean
  cards: 'off' | 'normal' | 'party'
  inflation: 'off' | 'slow' | 'normal' | 'fast'
  fill: boolean
}
export const defaults: Settings = {
  seats: 4,
  map: 'random',
  minutes: 30,
  cash: 10000,
  teams: false,
  cards: 'normal',
  inflation: 'normal',
  fill: false,
}
export const maps = { random: '随机地图', town: '迎新小镇', meadow: '月光花海', ice: '冰雪乐园' }
export const plotNames = ['普通住宅', '商业店铺', '高级商场', '地标建筑']
export const styles = ['空地', '小木屋', '双层商铺', '豪华建筑']
export const palette = ['#ff687c', '#4ebaff', '#ffb83e', '#53d39a', '#b18afb', '#ff8ed5']
export const shades = ['#b73453', '#216fbc', '#9e5610', '#198265', '#6936ad', '#b44080']
export const cash = (n: number) => n.toLocaleString('zh-CN')
export function timeText(ms: number) {
  const sec = Math.max(0, Math.ceil(ms / 1000))
  return [Math.floor(sec / 60), sec % 60].map((v) => String(v).padStart(2, '0')).join(':')
}
export const siteName = {
  clock: '跨年钟楼',
  plot: '地产',
  red: '新春红包',
  shop: '道具商店',
  wish: '许愿喷泉',
  slide: '冰雪道路',
  station: '观光车站',
  bank: '星愿银行',
  lodge: '暖冬小屋',
  news: '小镇新闻',
  wheel: '幸运转盘',
  card: '神秘卡片',
}
export type Site = keyof typeof siteName
export type Tile = {
  x: number
  z: number
  site: Site
  grade: number
  block: number
  next: number
  alt: number | null
}
export type Board = { map: Region; tiles: Tile[]; prices: number[] }
export const events = {
  red: '红包雨',
  trade: '商业繁荣',
  grant: '暖冬补贴',
  dark: '小镇停电',
  gifts: '冰雪嘉年华',
  renew: '建筑翻新',
  stars: '星愿流星雨',
  fireworks: '烟花庆典',
  fair: '钟楼庆典',
  harvest: '花田丰收',
  storm: '暴风雪',
}
export type News = keyof typeof events
export const districts = [
  '糖霜',
  '花灯',
  '铃兰',
  '星野',
  '月光',
  '长夜',
  '雪松',
  '南风',
  '极光',
  '白桃',
  '流萤',
  '暖阳',
  '风车',
  '星湖',
]
export function title(t: Tile, map: Region) {
  if (t.site === 'plot') return districts[t.block] + '街'
  if (t.site === 'station' && map === 'meadow') return '月光传送门'
  return siteName[t.site]
}
export const cards = [
  ['遥控骰子', '选定 1～6 点，立即按这个点数移动。'],
  ['双倍骰子', '同时掷两枚骰子，按点数之和移动。'],
  ['反向卡', '这一次掷骰后沿路反向行走。'],
  ['传送卡', '选择钟楼以外的公共设施，直接前往并触发落点效果。'],
  ['换位卡', '与一位对手互换位置，结算你抵达的格子。'],
  ['免租卡', '抵消一次租金。可在设置中切换自动使用。'],
  ['双倍租金卡', '下一次收到租金时，金额翻倍。'],
  ['打折卡', '下一次购入空地时享受五折。'],
  ['建筑卡', '选择自己的地块，免费升一级。'],
  ['红包卡', '立即得到 800 金币。'],
  ['路障卡', '选择前方六格内的空位放路障。对手经过时强制停下。'],
  ['冰冻卡', '选一位对手，下回合只能走一格。'],
  ['拆迁卡', '选一栋对手的建筑，降低一级。'],
  ['沉默卡', '选一位对手，让对方下一回合不能主动用卡。'],
  ['偷卡手套', '随机取得一位对手的一张道具。'],
  ['护盾卡', '抵消一次攻击。可在设置中切换自动防御。'],
  ['反弹卡', '将一次攻击返还给对方。每次攻击只能反弹一次。'],
  ['清扫卡', '清除前方八格内主路和岔路上的陷阱。'],
  ['幸运星', '接下来两次随机事件只出现好结果。'],
  ['月光铃', '清除负面状态，再抽取一张道具。'],
] as const
export type Action =
  | { op: 'roll' | 'skip' }
  | { op: 'card'; slot: number; target: number }
  | { op: 'road' | 'ride'; tile: number }
  | { op: 'buy' | 'upgrade'; cost: number }
  | { op: 'item'; card: number; cost: number }
  | { op: 'deposit' | 'withdraw'; value: number }
  | { op: 'mortgage'; tile: number; value: number }
  | { op: 'payoff'; tile: number; cost: number }
  | { op: 'guard' | 'wish'; card: number }
export type Pawn = {
  pos: number
  team: number
  cash: number
  savings: number
  assets: number
  bust: boolean
  count: number
  rent2: boolean
  sale: boolean
  lucky: number
  freeze: boolean
  silent: boolean
  rest: boolean
  protected: number | null
  auto: boolean
  strikes: number
}
export type Motion = {
  seq: number
  who: number
  start: number
  ms: number
  path: number[]
  dice: number[]
  swap: number | null
  warp: boolean
}
export type Owned = [tile: number, owner: number, level: number, lien: boolean, rent: number]
export type Phase =
  'roll' | 'walking' | 'fork' | 'plot' | 'shop' | 'bank' | 'station' | 'defend' | 'meteor' | 'rest' | 'end'
export type Quote = [
  tile: number,
  baseRent: number,
  expense: number,
  afterRent: number,
  loan: number,
  repay: number,
  flags: number,
]
export type Bill = {
  at: number
  due: number
  cash: number
  savings: number
  mortgaged: [number, number][]
  sold: [number, number][]
  paid: number
  balance: number
  rebate: number
  owner: number | null
}
export type Play = {
  market: Quote[]
  bills: (Bill | null)[]
  subsidies: number[]
  nextRaise: number | null
  nextDouble: boolean
  source: number | null
  targetTile: number | null
  step: number
  map: Region
  round: number
  turn: number
  actor: number
  phase: Phase
  started: number
  end: number | null
  deadline: number
  due: number
  remaining: number
  reverse: boolean
  players: Pawn[]
  visibleHands?: number[][]
  hand: number[]
  autoRent: boolean
  autoGuard: boolean
  shieldFirst: boolean
  choices: Action[]
  offers?: [card: number, cost: number][]
  plots: Owned[]
  traps: [number, number][]
  motion: Motion
  event: { seq: number; kind: News; at: number } | null
  history: [number, string][]
  threat: number | null
  inflation: number
  final: boolean
  dark: boolean
  trade: boolean
  fair: boolean
  storm: boolean
  doubleClock: boolean
  used: boolean
}
export type Piece = { id: number; dress: Dress; art: number[] }
export type Seat = {
  control?: Control
  name: string
  points: number
  ready: boolean
  away: boolean
  bot: boolean
  piece?: Piece | null
}
export type Result = {
  bills: (Bill | null)[]
  bust: boolean[]
  subsidies: number[]
  controls?: import('../tables/protocol.ts').Control[]
  bots?: boolean[]
  names: string[]
  points: number[]
  winners: number[]
  totals: number[]
  duration: number
  round: number
  number: number
  map: Region
  teams: boolean
  reason: string
  final: Owned[]
}
export type Table = {
  type: 'property'
  op: 'table'
  key: number
  code: number
  epoch: number
  at: number
  number: number
  self: number
  difficulty?: Difficulty
  private?: boolean
  watch?: boolean
  host?: number
  fill?: boolean
  seats: (Seat | null)[]
  rules: Settings
  play: Play | null
  board?: Board
  report: Result | null
}
export type PropertyMessage =
  | Table
  | { type: 'property'; op: 'lobby'; openings: number; back: number | null }
  | { type: 'property'; op: 'notice'; message: string }
