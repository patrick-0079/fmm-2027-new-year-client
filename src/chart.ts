import { seeded } from './rules.ts'
import { inkTools, type Ink } from './chart-ink.ts'
import { drawLand, drawMine, drawGrotto } from './chart-land.ts'
import { drawTide, drawReef } from './chart-tide.ts'
import { drawMeadow, drawPage } from './chart-pages.ts'
import type { Sheet } from './chart-sites.ts'
import { constrain, type View } from './chart-navigation.ts'

export type Tile = View & { sheet: Sheet; image: HTMLCanvasElement; seed: number; frame?: View }

// The open water doubles as a night sky on the edges of the chart.
function dusk(q: Ink, { x, z, span }: View, main: boolean) {
  const { c, dot, star, line } = q
  const background = c.createLinearGradient(x, z - span / 2, x, z + span / 2)
  background.addColorStop(0, '#24365e')
  background.addColorStop(0.54, '#355686')
  background.addColorStop(1, '#192f5b')
  c.fillStyle = background
  c.fillRect(x - span / 2, z - span / 2, span, span)
  const rnd = seeded(2027)
  for (let i = 0; i < 588; i++) {
    const u = x + span * (rnd() - 0.5),
      v = z + span * (rnd() - 0.5)
    if (i % 21 === 0) star(u, v, 0.0043 * span, '#ffe3a455')
    else dot(u, v, span * (0.00021 + rnd() * 0.00096), '#d8f2ff74')
  }
  if (!main) return
  for (const [cx, cz, r, color] of [
    [-75, -56, 15, '#ffce8e'],
    [107, -54, 14, '#ff947f'],
    [138, 36, 11, '#82ded3'],
    [-88, 155, 17, '#ef99af'],
    [-69, 177, 11, '#ffd991'],
  ] as const) {
    star(cx, cz, r * 0.247, color)
    for (let i = 0; i < 18; i++) {
      const a = (i * Math.PI) / 9 + 0.16,
        dx = r * Math.sin(a),
        dz = r * Math.cos(a),
        s = i % 2 ? 0.94 : 0.74
      line(color + '9e', 0.518, [cx + dx * 0.296, cz + dz * 0.296], [cx + dx * s, cz + dz * s])
      dot(cx + dx * s * 1.21, cz + dz * s * 1.21, 0.754, color)
    }
  }
}

export function chart(sheet: Sheet, bounds: View, seed: number): Tile {
  const image = document.createElement('canvas')
  return { ...bounds, sheet, image, seed }
}

// Rasterize a padded crop, not a maximum-resolution copy of the whole world.
// Short drags reuse that paper. Rerender distant streets when zooming in so
// their linework stays sharp without keeping a second canvas in memory.
export function paper(tile: Tile, view: View, pixels: number) {
  const { sheet, image, seed, frame } = tile
  const side = Math.min(1664, Math.ceil((pixels * 1.46) / 64) * 64)
  if (
    frame &&
    image.width === side &&
    frame.span < view.span * 1.65 &&
    Math.max(Math.abs(view.x - frame.x), Math.abs(view.z - frame.z)) * 2 + view.span <= frame.span + 1e-6
  )
    return frame
  const crop = constrain({ ...view, span: view.span * 1.34 }, tile)
  const { x, z, span } = crop
  if (image.width !== side) image.width = image.height = side
  const c = image.getContext('2d')!
  const k = side / span
  c.setTransform(k, 0, 0, k, side / 2 - x * k, side / 2 - z * k)
  const pen = inkTools(c)
  if (sheet === 'bloom') drawMeadow(pen, tile, seed)
  else {
    dusk(pen, tile, sheet === 'main')
    if (sheet === 'mine') drawMine(pen)
    else if (sheet === 'grotto') drawGrotto(pen)
    else if (sheet === 'reef') drawReef(pen)
    else if (typeof sheet === 'number') drawPage(pen, sheet)
    else {
      drawLand(pen)
      drawTide(pen, sheet === 'sky')
    }
  }
  tile.frame = crop
  return crop
}
