import { rank, ranks } from './rules.ts'

// Tiny, integer-aligned portraits are shared by the court cards and the
// three seats. The warm/cold jokers remain distinct even without their tint.
const portraits = [
  `<path fill="#a63358" d="M7 8h18v3h3v15H4V11h3z"/>
  <path fill="#f7839f" d="M5 11h22v13H5zm4-5h14v6H9z"/>
  <path fill="#ffe1bd" d="M8 14h16v10h-3v2H11v-2H8z"/>
  <path fill="#ffa5b8" d="M7 8h17v7h-4v-3h-2v5h-6v-4H9v4H7z"/>
  <path fill="#fff8df" d="M6 11V7h4V4h12v3h4v4h-3V8H9v3z"/>
  <path fill="#9b2145" d="M10 17h4v4h-4zm8 0h4v4h-4z"/>
  <path fill="#61833a" d="M10 18h4v3h-4z"/>
  <path fill="#e93b61" d="M18 18h4v3h-4zm1-8h2V8h2v2h2V8h2v4h-2v2h-2v-2h-2zM5 13H2v6h4v-4H5zm22 0h3v6h-4v-4h1z"/>
  <path fill="#fb7784" d="M8 21h3v2H8zm13 0h3v2h-3zM6 27h20v5H6z"/>
  <path fill="#fff2cf" d="M9 27h14v2H9z"/>
  <path fill="#d03558" d="M12 27h3v1h2v-1h3v4h-3v-1h-2v1h-3z"/>
  <path fill="#b64050" d="M14 22h4v2h-4z"/>`,
  `<path fill="#cc5963" d="M2 5h4v2h3v3h14V7h3V5h4v15H2z"/>
  <path fill="#ffb080" d="M3 4h2v2h3v3h3v2h10V9h3V6h3V4h2v18H3z"/>
  <path fill="#eb6470" d="M5 8h2v2h2v4H5zm22 0h-2v2h-2v4h4z"/>
  <path fill="#ffecc8" d="M6 16h3v2h4v1h6v-1h4v-2h3v2h4v4h-3v2h-4v2H9v-2H5v-2H2v-4h4z"/>
  <path fill="#452138" d="M8 15h3v4H8zm13 0h3v4h-3zm-7 5h4v2h-4z"/>
  <path fill="#ff8683" d="M6 20h4v2H6zm16 0h4v2h-4z"/>
  <path fill="#e34556" d="M8 26h16v4H8zm11 4h4v2h-4z"/>
  <path fill="#ffcd78" d="M9 27h14v1H9z"/>
  <path fill="#fff2d6" d="M12 30h7v2h-7z"/>`,
  `<path fill="#aac5e5" d="M7 11h18v3h3v9h-3v3H7v-3H4v-9h3zM7 29h18v3H7z"/>
 <path fill="#fff9ea" d="M7 13h18v10H7zm3 9h12v3H10zm0 7h12v3H10z"/>
 <path fill="#213454" d="M9 16h3v3H9zm11 0h3v3h-3z"/>
 <path fill="#ff9659" d="M14 19h4v1h3v1h-7z"/>
 <path fill="#f39ca4" d="M7 20h4v2H7zm14 0h4v2h-4z"/>
 <path fill="#39799a" d="M7 7h3V4h6V2h4v2h3v3h2v4H7zm1 18h16v4H8zm3 4h4v3h-4z"/>
 <path fill="#7ddfd5" d="M5 10h22v4H5zm4 16h14v1H9z"/>
 <path fill="#fff0d7" d="M19 1h4v4h-4z"/>`,
]
export function portrait(i: number, extra = '') {
  return `<svg class="dd-portrait ${extra}" shape-rendering="crispEdges" viewBox="0 0 32 32" aria-hidden="true">${portraits[i % 3]}</svg>`
}

const suits = [
  'M12 1a5 5 0 0 1 3.7 8.3A5.5 5.5 0 1 1 14 18l2.7 5H7.3l2.7-5a5.5 5.5 0 1 1-1.7-8.7A5 5 0 0 1 12 1Z',
  'M12 0 21 12 12 24 3 12Z',
  'M12 22C8 18 1 14 1 8A6 6 0 0 1 12 5 6 6 0 0 1 23 8C23 14 16 18 12 22Z',
  'M12 1C10 4 1 9 1 14a5.4 5.4 0 0 0 9.5 3.6L8 23h8l-2.5-5.4A5.4 5.4 0 0 0 23 14C23 9 14 4 12 1Z',
]
const names = ['梅花', '方块', '红桃', '黑桃']
export const cardName = (c: number) => (c < 52 ? names[c % 4] : '') + ranks[rank(c)]
const pip = (s: number) =>
  `<svg class="dd-pip" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${suits[s]}"/></svg>`
function center(k: number, s: number) {
  if (k >= 13) return portrait(1, k === 13 ? 'frost' : 'lucky')
  if (k >= 8 && k <= 10) return portrait([2, 0, 1][k - 8], 'royal')
  const count = k === 11 ? 1 : k === 12 ? 2 : k + 3
  if (count === 1) return `<span class="dd-ace">${pip(s)}<em>✦</em></span>`
  const perSide = count >= 9 ? 4 : count >= 6 ? 3 : count >= 4 ? 2 : 0
  const mid = count - 2 * perSide
  const points = (x: number, n: number) =>
    Array.from({ length: n }, (_, i) => {
      const y =
        n < 2
          ? count === 7
            ? 30
            : 50
          : x === 50 && perSide > 0
            ? count === 10
              ? 23 + 54 * i
              : 30 + 40 * i
            : 10 + (i * 80) / (n - 1)
      return `<i style="left:${x}%;top:${y}%;${y > 52 ? 'rotate:180deg' : ''}">${pip(s)}</i>`
    }).join('')
  return `<span class="dd-spots">${points(19, perSide)}${points(81, perSide)}${points(50, mid)}</span>`
}
const artwork = Array.from({ length: 54 }, (_, id) => {
  const r = rank(id),
    s = id % 4,
    wild = r >= 13
  const corner = wild
    ? `<b class="dd-joker">${ranks[r]}</b>`
    : `<b class="${r === 7 ? 'ten' : ''}">${ranks[r]}</b>${pip(s)}`
  const red = wild ? id === 53 : s === 1 || s === 2
  return `<span class="dd-face ${red ? 'red' : 'black'} ${wild ? 'wild' : ''}" aria-hidden="true"><span class="dd-index">${corner}</span>${center(r, s)}<span class="dd-index mirrored">${corner}</span></span>`
})
export function card(id: number) {
  return `<span class="dd-card" role="img" aria-label="${cardName(id)}">${artwork[id]}</span>`
}
export const back = `<span class="dd-card dd-back" aria-label="未公开底牌" role="img"><span>${portrait(1)}</span></span>`
export function row(ids: readonly number[], extra = '') {
  return `<div class="dd-row ${extra}" style="--len:${Math.max(1, ids.length - 1)}">${ids.map(card).join('')}</div>`
}
export function pocket(id: number, picked: boolean) {
  return `<button type="button" class="dd-card dd-pocket" aria-label="${cardName(id)}" aria-pressed="${picked}" data-card="${id}">${artwork[id]}</button>`
}
export const mini = (n: number) => `<span class="dd-mini">${pip(n)}</span>`
