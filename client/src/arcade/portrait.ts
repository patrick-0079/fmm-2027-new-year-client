import type { Dress } from '../../../src/hooks.ts'
import { dyes, outfits, skinTones } from '../../../src/wardrobe.ts'

// Small HUD portrait using the same colors as the in-game character.
export function portrait(color: string, dress?: Dress) {
  const a = dress?.look
  const hex = (v: number) => '#' + v.toString(16).padStart(6, '0')
  const skin = a ? hex(skinTones[a.skin][1]) : '#fff3d6',
    hair = a ? hex(dyes[a.hair][1]) : '#ffe9ad',
    shirt = a ? hex(outfits[a.top].fabric) : color
  const ribbon =
    a && a.pin !== 'none'
      ? `<path fill="${color}" d="M12 3h2v2h2v2h-2v2h-2V7h-2V5h2z"/><path fill="#fff7c7" d="M12 5h2v2h-2z"/>`
      : ''
  return `<svg class="st-face" viewBox="0 0 20 20" shape-rendering="crispEdges" aria-hidden="true"><path d="M1 20v-3h3v-2h12v2h3v3" fill="${shirt}"/><path d="M3 5h14v10H3zM6 15h8v2H6z" fill="${skin}"/><path fill="${hair}" d="M2 17V4h2V2h12v2h2v13h-3v-7h-1V7h-2v2H8V7H6v3H5v7z"/><path d="M5 4h5v1H5z" fill="#fff" opacity=".42"/><path fill="#443150" d="M6 10h2v3H6zm6 0h2v3h-2zm-3 4h2v1H9z"/><path d="M5 13h3v1H5zm7 0h3v1h-3z" fill="#ff8991"/>${ribbon}</svg>`
}
