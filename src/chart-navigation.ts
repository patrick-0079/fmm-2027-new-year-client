import { dreamChapter, dreamX, dreamZ } from './dream-layout.ts'
import { clamp, onMap, zoneAt } from './rules.ts'
import { underGorge } from './valley-plan.ts'
import {
  type Sheet,
  type Point,
  type Site,
  type District,
  chapterDistrict,
  districts,
  mine,
  mineDoor,
  meadow,
  underground,
  sky,
  reef,
  eastStair,
  westStair,
  skyStair,
  grotto,
  northFlight,
  southFlight,
} from './chart-sites.ts'

export type Spot = Point & { y: number }
export type View = Point & { span: number }
export type Destination = { site: Site; district: District }
export const mainland: View = { x: 24, z: 64, span: 292 }
const chapters = { 1: chapterDistrict(1), 2: chapterDistrict(2), 3: chapterDistrict(3) }
export function sheetAt({ x, y, z }: Spot, away: boolean): Sheet {
  if (away) return 'bloom'
  if (zoneAt(x, z) === 'dream') return dreamChapter(z)
  if (y < -1.67 && underGorge(x, z)) return 'grotto'
  if (z > 126 && y < -1.15 && x < 55) return 'reef'
  if (x >= 55 && z >= 119 && y >= 4) return 'sky'
  return underground(x, y, z) ? 'mine' : 'main'
}
export function areas(sheet: Sheet) {
  if (typeof sheet === 'number') return [chapters[sheet]]
  return sheet === 'bloom' ? [meadow] : districts
}
export function extent(sheet: Sheet, p: Point): View {
  if (sheet === 'main') return { ...mainland }
  if (sheet === 'mine' || sheet === 'grotto' || sheet === 'reef' || sheet === 'sky') {
    const { x, z, span } = { mine, grotto, reef, sky }[sheet]
    return { x, z, span }
  }
  if (sheet === 'bloom') {
    const { x, z, span } = meadow
    if (Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < span / 2 - 5) return { x, z, span }
    return { x: Math.round(p.x / 16) * 16, z: Math.round(p.z / 16) * 16, span }
  }
  return { x: dreamX, z: dreamZ[sheet], span: chapters[sheet].span }
}

// View coordinates stay in world metres even when the meadow origin moves.
// Keep the original point below a wheel or pinch gesture at its new position.
export function constrain(view: View, bounds: View): View {
  const span = clamp(view.span, Math.max(14, bounds.span / 8), bounds.span)
  const margin = (bounds.span - span) * 0.5
  return {
    span,
    x: clamp(view.x, bounds.x - margin, bounds.x + margin),
    z: clamp(view.z, bounds.z - margin, bounds.z + margin),
  }
}
export function magnify(view: View, bounds: View, factor: number, anchor: Point, move = anchor): View {
  const span = constrain({ ...view, span: view.span / factor }, bounds).span
  return constrain(
    {
      x: view.x + anchor.x * view.span - move.x * span,
      z: view.z + anchor.z * view.span - move.z * span,
      span,
    },
    bounds
  )
}

const cardinals = ['北', '东北', '东', '东南', '南', '西南', '西', '西北']
export function bearing(start: Spot, end: Point & { y?: number }, yaw: number) {
  const dx = end.x - start.x,
    dz = end.z - start.z
  const distance = Math.hypot(dx, dz)
  const angle = Math.atan2(dx, -dz)
  const direction = cardinals[(Math.round((angle * 4) / Math.PI) + 8) % 8]
  const height = (end.y ?? start.y) - start.y
  const floor = height > 2.45 ? '高处' : height < -2.45 ? '低处' : ''
  const close = distance < 2.8
  const label = close
    ? floor
      ? '在' + floor
      : '已到附近'
    : direction + ' · ' + Math.round(distance) + ' m' + (floor ? ' · ' + floor : '')
  return { angle: angle + yaw, distance, label, close: close && !floor }
}
export function connected(from: Sheet, to: Sheet) {
  const mainland = (a: Sheet) => typeof a === 'string' && a !== 'bloom'
  return from === to || (mainland(from) && mainland(to))
}
// A surface pin above a tunnel must never point through its ceiling.
export function nextStop(
  sheet: Sheet,
  target: Destination,
  p: Spot,
  story?: { folded: boolean; star: boolean }
) {
  const to = target.district.sheet
  if (!connected(sheet, to)) return
  if (sheet === to) {
    if (story && sheet === 1 && !story.folded && (target.site.y ?? 0) > 1.4)
      return chapters[1].sites.find((a) => a.name === '信纸阶梯')!
    if (story && sheet === 2 && !story.star && target.site.name === '星星门')
      return chapters[2].sites.find((a) => a.name === '星星摩天轮')!
    return target.site
  }
  if (sheet === 'sky') return skyStair
  if (sheet === 'mine') return mine.sites[0]
  if (sheet === 'grotto') return p.x < 96.5 ? northFlight : southFlight
  if (sheet === 'reef') return p.x < -9 ? westStair : eastStair
  if (to === 'grotto') {
    const gate = target.site.z < -5 ? northFlight : southFlight
    return p.y < -0.05 || Math.hypot(p.x - gate.x, p.z - gate.z) < 2.6 ? target.site : gate
  }
  if (to === 'mine') return Math.hypot(p.x - mineDoor.x, p.z - mineDoor.z) < 2 ? mine.sites[1] : mineDoor
  if (to === 'reef') {
    const gate = target.site.x < -9 ? westStair : eastStair
    return p.y < -0.05 || Math.hypot(p.x - gate.x, p.z - gate.z) < 3 ? target.site : gate
  }
  if (to === 'sky' && p.x < 54) return skyStair
  return target.site
}
export function pinnable(sheet: Sheet, p: Point) {
  if (sheet === 'bloom') return true
  if (sheet === 'mine') return p.x >= 70 && p.x <= 122 && p.z >= 23 && p.z <= 56
  if (sheet === 'grotto') return underGorge(p.x, p.z)
  if (sheet === 'reef') return p.x >= -49 && p.x <= 55 && p.z >= 126 && p.z <= 199
  if (sheet === 'sky') return p.x >= 55 && p.x <= 123 && p.z >= 119 && p.z <= 199
  if (typeof sheet === 'number') return Math.abs(p.x - dreamX) < 29 && Math.abs(p.z - dreamZ[sheet]) < 26
  return zoneAt(p.x, p.z) !== 'dream' && onMap(p.x, p.z)
}

export type Bounds = { x: number; y: number; w: number; h: number }
export function inside(box: Bounds, x: number, y: number, pad = 0) {
  return x >= box.x - pad && y >= box.y - pad && x <= box.x + box.w + pad && y <= box.y + box.h + pad
}
export function overlaps(a: Bounds, b: Bounds, pad = 2) {
  return a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad
}
export function edgeMarker(size: number, x: number, y: number, used: Bounds[]) {
  const c = size * 0.5,
    border = 19
  const scale = (c - border) / Math.max(Math.abs(x - c), Math.abs(y - c))
  if (scale >= 1) return
  const u = c + (x - c) * scale,
    v = c + (y - c) * scale
  let nearest = Infinity
  let marker: Bounds | undefined
  for (let i = border; i <= size - border; i += 8) {
    for (const [a, b] of [
      [i, border],
      [i, size - border],
      [border, i],
      [size - border, i],
    ]) {
      const d = (a - u) ** 2 + (b - v) ** 2
      if (d >= nearest) continue
      const rect = { x: a - 15, y: b - 15, w: 30, h: 30 }
      if (used.some((box) => overlaps(rect, box))) continue
      nearest = d
      marker = rect
    }
  }
  return marker
}
// Reserve player, controls and higher-priority captions before fitting small
// labels. A crowded point remains selectable from its icon or the index.
export function fitLabel(
  used: Bounds[],
  size: number,
  x: number,
  y: number,
  w: number,
  h: number,
  gap: number,
  centred = false
) {
  const d = gap + h / 2
  const options = [
    [0, -d],
    [0, d],
    [gap + w / 2, 0],
    [-gap - w / 2, 0],
    [w * 0.36, -d],
    [-w * 0.36, -d],
    [w * 0.36, d],
    [-w * 0.36, d],
  ]
  if (centred) options.unshift([0, 0])
  for (const [dx, dy] of options) {
    const box = { x: Math.round(x + dx - w / 2), y: Math.round(y + dy - h / 2), w, h }
    if (
      box.x < 4 ||
      box.y < 4 ||
      box.x + w > size - 4 ||
      box.y + h > size - 4 ||
      used.some((a) => overlaps(box, a))
    )
      continue
    used.push(box)
    return box
  }
}
