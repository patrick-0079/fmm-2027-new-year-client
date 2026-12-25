import type { Shape } from './protocol.ts'
export function rank(id: number) {
  return id < 52 ? Math.floor(id / 4) : id - 39
}
export const ranks = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王']
export function identify(cards: readonly number[]): Shape | null {
  const size = cards.length
  if (size < 1 || size > 20 || new Set(cards).size !== size) return null
  const n = Array<number>(15).fill(0)
  for (const c of cards) {
    if (!Number.isInteger(c) || c < 0 || c > 53) return null
    n[rank(c)]++
  }
  const of = (kind: Shape['kind'], high: number): Shape => ({ kind, high, size })
  if (size === 2 && n[13] && n[14]) return of('rocket', 14)
  const faces = n.flatMap((v, i) => (v ? [i] : []))
  const first = faces[0],
    last = faces[faces.length - 1]
  if (last === first) return of((['single', 'pair', 'triple', 'bomb'] as const)[size - 1], first)
  const pairs = n.filter((v) => v === 2).length
  const four = n.indexOf(4)
  if (four >= 0) {
    if (size === 6) return of('fourSingles', four)
    if (size === 8 && pairs === 2) return of('fourPairs', four)
    return null
  }
  const core = faces.filter((i) => n[i] === 3)
  if (core.length === 1) {
    if (size === 4) return of('threeOne', core[0])
    if (size === 5 && pairs === 1) return of('threePair', core[0])
    return null
  }
  if (core.length >= 2) {
    const high = core[core.length - 1]
    if (high >= 12 || high - core[0] + 1 !== core.length) return null
    if (size === core.length * 3) return of('plane', high)
    if (size === core.length * 4) return of('planeSingles', high)
    if (size === core.length * 5 && pairs === core.length) return of('planePairs', high)
    return null
  }
  if (last >= 12 || last - first + 1 !== faces.length) return null
  if (faces.length >= 5 && size === faces.length) return of('straight', last)
  if (faces.length >= 3 && pairs === faces.length) return of('pairs', last)
  return null
}
export function beats(play: Shape, target: Shape | null) {
  if (!target) return true
  if (play.kind === target.kind) return play.size === target.size && play.high > target.high
  return play.kind === 'rocket' || (play.kind === 'bomb' && target.kind !== 'rocket')
}

export function invalidReason(cards: readonly number[]) {
  const n = Array<number>(15).fill(0)
  for (const c of cards) n[rank(c)]++
  const triples = n.flatMap((v, i) => (v === 3 ? [i] : []))
  if (n.includes(4)) {
    if (triples.length) return '飞机主牌不能带自己的第四张'
    if (cards.length === 8) return '四带两对需两副不同点数的对子'
    return '四张可单出，或带两张、两对'
  }
  if (triples.length >= 2) {
    if (triples.at(-1)! >= 12) return '飞机主牌不能含 2 或王'
    if (triples.at(-1)! - triples[0] + 1 !== triples.length) return '飞机主牌必须连续，三张不能作机翼'
    if (cards.length === 5 * triples.length) return '飞机带对时每组需配不同点数的一对'
    return '飞机每组带一单或一对，不能混带'
  }
  if (triples.length === 1) return '三张可带一张或一对，飞机至少两组'
  if (cards.length === 2) return '对子需要相同点数，双王可作王炸'
  if (n.slice(12).some(Boolean)) return '顺子和连对不能包含 2 或王'
  const faces = n.flatMap((v, i) => (v ? [i] : []))
  if (faces.at(-1)! - faces[0] + 1 !== faces.length) return '顺子和连对需要连续点数'
  if (n.includes(2)) return n.includes(1) ? '连对每个点数需两张' : '连对至少需要三对'
  return '顺子至少需要五张连续的牌'
}
export function unplayed(cards: number[], out: number[]) {
  const n = Array.from({ length: 15 }, (_, i) => (i >= 13 ? 1 : 4) - (out[i] ?? 0))
  for (const c of cards) n[rank(c)]--
  return n
}
