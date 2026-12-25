// Hand-drawn vector marks stay legible on a discard and on a full-size tile.
// Red fives use their own IDs so a call never silently consumes a red tile.
const ink = '#163151',
  vermillion = '#c7263d',
  jade = '#007556',
  blue = '#0965a0'
const numerals = '一二三四五六七八九'
export function face(t: number) {
  return t >= 34 ? 4 + (t - 34) * 9 : t
}
export function tileName(t: number) {
  const k = face(t)
  if (k >= 27) return ['东风', '南风', '西风', '北风', '白板', '发财', '红中'][k - 27]
  return (t >= 34 ? '赤' : '') + numerals[k % 9] + '万筒索'[Math.floor(k / 9)]
}
export function dora(t: number) {
  const f = face(t)
  return f === 30 ? 27 : f === 33 ? 31 : f < 27 && f % 9 === 8 ? f - 8 : f + 1
}
const char = (x: number, y: number, size: number, text: string, fill: string) =>
  `<text x="${x}" y="${y}" text-anchor="middle" fill="${fill}" font-family="KaiTi,STKaiti,SimSun,serif" font-weight="900" font-size="${size}" stroke="${fill}" stroke-width=".7">${text}</text>`
function characters(k: number, red: boolean) {
  if (k < 9) return char(33, 38, 34, numerals[k], red ? vermillion : ink) + char(33, 74, 34, '萬', vermillion)
  if (k === 31)
    return '<rect x="11" y="12" width="42" height="60" rx="3" fill="none" stroke="#124774" stroke-width="5"/><rect x="16" y="17" width="32" height="50" fill="none" stroke="#3180a4" stroke-width="2" stroke-dasharray="6 3"/>'
  return char(32, 60, 52, '東南西北白發中'[k - 27], k === 32 ? jade : k === 33 ? vermillion : ink)
}
function pin(x: number, y: number, r: number, color: string) {
  return `<g transform="translate(${x} ${y}) scale(${r / 10})"><circle r="10" fill="${color}"/><circle r="6.3" fill="none" stroke="#fffbed" stroke-width="1.8"/><circle r="2.2" fill="#fffbed"/></g>`
}
// Keep an ivory gap between neighbouring stems even on a small discard.
// The silhouette of each group carries the rank as well as the corner numeral.
function bamboos(n: number, red: boolean) {
  const s = (x: number, y: number, h: number, angle = 0, accent = false) =>
    `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${Math.min(1.15, h / 21)} ${h / 24})" fill="${red || accent ? vermillion : jade}">
      <path d="M-5-12Q0-10 5-12V-8H3.6V-2H5V2H3.6V8H5V12Q0 10-5 12V8H-3.6V2H-5V-2H-3.6V-8H-5Z"/>
      <path d="M-1.2-8v6M-1.2 2v6" stroke="#fff8d0" stroke-width="1.8"/></g>`
  const pair = (y: number) => s(18, y, 25) + s(46, y, 25)
  const row = (y: number, h: number, middle = false) => s(14, y, h) + s(32, y, h, 0, middle) + s(50, y, h)
  switch (n) {
    case 2:
      return s(32, 25, 30) + s(32, 62, 30)
    case 3:
      return s(32, 24, 28) + s(18, 60, 30) + s(46, 60, 30)
    case 4:
      return pair(25) + pair(61)
    case 5:
      return pair(22) + s(32, 43, 25, 0, true) + pair(64)
    case 6:
      return row(25, 26) + row(61, 26)
    case 7:
      return s(32, 17, 19, 0, true) + row(42, 19) + row(67, 19)
    case 8:
      return [0, 1]
        .map((i) => {
          const y = i ? 61 : 25,
            sign = i ? -1 : 1
          return s(9, y, 23) + s(24, y, 21, 25 * sign) + s(40, y, 21, -25 * sign) + s(55, y, 23)
        })
        .join('')
    default:
      return row(18, 18, true) + row(43, 18, true) + row(68, 18, true)
  }
}
function patterns(n: number, bamboo: boolean, red: boolean) {
  if (n === 1) {
    if (!bamboo)
      return (
        pin(32, 43, 24, jade) +
        `<circle cx="32" cy="43" r="19" stroke="#f7df91" stroke-width="4" stroke-dasharray="3 3" fill="none"/>` +
        pin(32, 43, 11, vermillion)
      )
    return '<path d="M49 34L61 29 49 27" fill="#cb8932"/><path d="M24 55L6 75 24 67 38 49" fill="#224b7c"/><path d="M9 51Q17 36 31 36Q30 20 43 20Q55 21 52 37Q46 68 9 51" fill="#077753"/><path d="M11 46Q24 54 39 41Q29 60 11 46M47 43Q42 56 25 55" fill="#fefbe9"/><path d="M34 22 45 12 48 22" fill="#ca2739"/><circle cx="44" cy="29" r="3" fill="#fff6df"/><circle cx="45" cy="29" r="1.7" fill="#0a2242"/><path d="M30 56 29 66H36M39 55 39 64H45" fill="none" stroke-width="3" stroke="#ac302e"/>'
  }
  if (bamboo) return bamboos(n, red)
  const mark = (x: number, y: number, c: string) =>
    pin(x, y, n >= 6 ? 8 : n >= 4 ? 10 : 12, red ? vermillion : c)
  const two = (y: number, c: string) => mark(18, y, c) + mark(46, y, c)
  const three = (y: number, c: string) => mark(14, y, c) + mark(32, y, c) + mark(50, y, c)
  const base = ink
  switch (n) {
    case 2:
      return mark(32, 25, base) + mark(32, 61, jade)
    case 3:
      return mark(18, 21, base) + mark(32, 43, vermillion) + mark(46, 65, base)
    case 4:
      return two(24, base) + two(62, jade)
    case 5:
      return two(20, base) + mark(32, 43, vermillion) + two(66, base)
    case 6:
      return two(19, base) + two(43, vermillion) + two(67, vermillion)
    case 7:
      return (
        mark(17, 18, base) +
        mark(32, 27, base) +
        mark(47, 36, base) +
        two(51, vermillion) +
        two(71, vermillion)
      )
    case 8:
      return two(14, blue) + two(33, blue) + two(53, blue) + two(72, blue)
    default:
      return three(20, base) + three(43, vermillion) + three(66, jade)
  }
}
const marks = Array.from({ length: 37 }, (_, t) => {
  const k = face(t),
    red = t >= 34
  const body = k < 9 || k >= 27 ? characters(k, red) : patterns((k % 9) + 1, k >= 18, red)
  const rank =
    k < 27
      ? `<text class="mj-rank" x="3" y="21" font-family="Arial,sans-serif" font-size="22" font-weight="900" fill="${red ? vermillion : k >= 18 ? jade : ink}">${(k % 9) + 1}</text>`
      : ''
  const glyph = rank ? `<g transform="translate(6 15) scale(.82 .81)">${body}</g>` : body
  return `<svg aria-hidden="true" viewBox="0 0 64 86">${rank}${glyph}${red ? '<path fill="#df343c" d="M53 3l7 7-7 7-7-7z"/>' : ''}</svg>`
})
export function tile(t: number, extra = '') {
  return `<span class="mj-tile ${extra}" data-face="${face(t)}" title="${tileName(t)}">${marks[t]}</span>`
}
export const back = '<span class="mj-tile mj-back" aria-hidden="true"></span>'
export function tiles(ns: number[]) {
  return ns.map((t) => tile(t)).join('')
}
export function fox(i: number) {
  const [fur, shade, ear] = [
    ['#ffb183', '#dd785e', '#df5a67'],
    ['#98dbce', '#579796', '#337586'],
    ['#ffb3cc', '#e57e9d', '#b34e74'],
    ['#c2b5ff', '#8b80d1', '#6a5fa7'],
  ][i % 4]
  return `<svg aria-hidden="true" class="mj-fox" viewBox="0 0 32 32" shape-rendering="crispEdges">
 <path fill="${shade}" d="M3 4h4v2h3v2h2v2h8V8h2V6h3V4h4v14h2v5h-3v3h-4v2H8v-2H4v-3H1v-5h2Z"/>
 <path fill="${fur}" d="M4 4h3v2h3v2h2v2h8V8h2V6h3V4h3v15h2v3H2v-4h2Z"/>
 <path fill="${ear}" d="M6 9h2v2h2v2H8v2H6ZM26 9h-2v2h-2v2h2v2h2Z"/>
 <path fill="#fff5d7" d="M2 19h6v2h4v-2h2v-2h4v2h2v2h4v-2h6v3h-3v2h-4v2H9v-2H5v-2H2Z"/>
 <path fill="#37253b" d="M9 16h3v4H9zm11 0h3v4h-3zm-6 5h4v2h-4z"/><path fill="#ff9193" d="M6 21h4v1H6zm16 0h4v1h-4z"/>
 <path fill="#ffde83" d="M23 4h2v2h2v2h-2v2h-2V8h-2V6h2Z"/></svg>`
}
