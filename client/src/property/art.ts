import { portrait } from '../arcade/portrait.ts'
import type { Piece } from './protocol.ts'
import { palette } from './protocol.ts'

// Each mini illustration is drawn once in the same 24 unit grid as the HUD.
const lines = {
  settings:
    'M9 5 10 2h4l1 3 3 1 2-1 2 4-2 2v2l2 2-2 4-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-4 2-2v-2L2 9l2-4 3 1ZM16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z',
  hide: 'M2 12q10-15 20 0-10 15-20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  center: 'M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 11v2',
  wide: 'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
  star: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  bank: 'M2 9l10-6 10 6H2m3 3v6m7-6v6m7-6v6M2 21h20',
  gift: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C-3 7 9-5 12 8c15-1 3-13 0 0',
  home: 'M2 12 12 3l10 9M5 10v11h5v-6h4v6h5V10',
  arrow: 'M21 11H3m7-6-7 6 7 6M4 11h11q5 0 5 7',
  warp: 'm15 2-11 12h7l-2 8 11-13h-7z',
  swap: 'M3 7h17l-5-4m6 14H4l5 4',
  free: 'M20 5 5 20M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  up: 'M3 18l6-7 4 3 8-9m-7 0h7v7',
  sale: 'M4 20 20 4M9 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0m12 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  barrier: 'M2 7h20v8H2zM5 15v5m14-5v5m-17-8 5-5m0 8 8-8m0 8 7-7',
  snow: 'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3',
  demolish: 'm6 19 8-9m-6-4 6-3 7 7-4 4-7-7M4 20l2 1 3-3',
  silent: 'M3 9h4l6-5v16l-6-5H3zm14 0 5 6m0-6-5 6',
  glove: 'M6 13V6q1-4 3 0v5-7q2-4 3 0v7-6q2-4 3 0v6-4q2-3 3 0v8l-3 6H8l-5-7q0-3 3-1',
  shield: 'm12 2 8 3v7q-1 6-8 10-7-4-8-10V5zM8 11l3 3 5-5',
  mirror: 'M5 22V3m0 9h10a4 4 0 0 0 0-8h-3m-3 4-4 4 4 4',
  clean: 'M18 2l-7 10m2-3 5 5-6 7-10-7 6-6zm-4 5-3 3m6 0-2 2',
  bell: 'M6 10a6 6 0 0 1 12 0v3l3 4H3l3-4zM10 20h4M12 2v2',
  play: 'M5 4l15 8-15 8z',
}
export function symbol(key: keyof typeof lines) {
  return `<svg class="mj-ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke-width="2.1" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round"><path d="${lines[key]}"/></svg>`
}
const pips = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
export function dice(n: number) {
  return `<svg class="st-die" viewBox="0 0 40 42" role="img" aria-label="${n} 点"><rect x="1" y="4" width="38" height="37" rx="8" fill="#cb935f"/><rect x="1" y="1" width="38" height="37" rx="8" fill="#fff8de" stroke="#fffdf1" stroke-width="1.4"/>${pips[n - 1].map((k) => `<circle cx="${10 + (k % 3) * 10}" cy="${9.4 + Math.floor(k / 3) * 10}" r="${n === 1 ? 6.7 : 3.34}" fill="${n === 1 || n === 4 ? '#e04a58' : '#453557'}"/>`).join('')}</svg>`
}
const sigils = [
  'center',
  'play',
  'arrow',
  'warp',
  'swap',
  'free',
  'up',
  'sale',
  'home',
  'gift',
  'barrier',
  'snow',
  'demolish',
  'silent',
  'glove',
  'shield',
  'mirror',
  'clean',
  'star',
  'bell',
] as const
export const sigil = (id: number) =>
  id === 0 ? dice(5) : id === 1 ? `<span class="st-pair">${dice(3)}${dice(1)}</span>` : symbol(sigils[id])
export const family = (id: number) => ['#64d8ec', '#faca6d', '#ff8292', '#ac9cff'][Math.floor(id / 5)]
export function avatar(i: number, piece?: Piece | null) {
  return portrait(palette[i], piece?.dress)
}
