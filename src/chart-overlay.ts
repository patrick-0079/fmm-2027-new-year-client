import { pieces } from './bell.ts'
import { buds } from './core/trials.ts'
import { globalPoint } from './rules.ts'
import { inkFont, uiFont } from './type.ts'
import type { Game } from './game.ts'
import { paper, type Tile } from './chart.ts'
import type { District, Sheet } from './chart-sites.ts'
import type { WalkingRoute } from './chart-route.ts'
import {
  areas,
  edgeMarker,
  fitLabel,
  sheetAt,
  type Bounds,
  type Destination,
  type View,
} from './chart-navigation.ts'

export type Hit = { box: Bounds; target: Destination | District }
const symbol = (x: number, y: number, r: number): Bounds => ({ x: x - r, y: y - r, w: r * 2, h: r * 2 })
const visibleOn = (sheet: Sheet, other: Sheet) => sheet === other || (sheet === 'main' && other === 'sky')

export function renderChart(
  game: Game,
  canvas: HTMLCanvasElement,
  scale: HTMLElement,
  tile: Tile,
  view: View,
  selected?: Destination,
  route?: WalkingRoute
) {
  const size = canvas.clientWidth
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const c = canvas.getContext('2d')!
  if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr)
  c.setTransform(canvas.width / size, 0, 0, canvas.height / size, 0, 0)
  c.clearRect(0, 0, size, size)
  const u = size / view.span
  const px = (x: number) => size * 0.5 + (x - view.x) * u
  const py = (z: number) => size * 0.5 + (z - view.z) * u
  c.imageSmoothingQuality = 'high'
  const frame = paper(tile, view, canvas.width)
  const w = u * frame.span
  c.drawImage(tile.image, px(frame.x) - w / 2, py(frame.z) - w / 2, w, w)
  const metres = [50, 25, 10, 5, 2, 1].find((m) => m * u < Math.min(96, size * 0.284)) ?? 1
  scale.style.width = metres * u + 'px'
  scale.textContent = metres + ' m'
  const used: Bounds[] = [
    { x: 4, y: 4, w: 51, h: 51 },
    { x: 4, y: size - 37, w: metres * u + 18, h: 33 },
    { x: size - 145, y: size - 54, w: 144, h: 53 },
  ]
  const labels: Hit[] = [],
    icons: Hit[] = []
  function dot(x: number, y: number, r: number, fill: string) {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
  }
  if (route && route.points.length > 1) {
    c.save()
    c.beginPath()
    c.lineCap = c.lineJoin = 'round'
    let pen = false
    for (let i = route.first; i < route.points.length; i++) {
      const waypoint = route.points[i]
      if (!visibleOn(tile.sheet, sheetAt(waypoint, false))) {
        pen = false
        continue
      }
      if (pen) c.lineTo(px(waypoint.x), py(waypoint.z))
      else c.moveTo(px(waypoint.x), py(waypoint.z))
      pen = true
    }
    c.strokeStyle = '#772b50'
    c.lineWidth = 5.2
    c.stroke()
    c.strokeStyle = '#ffe794'
    c.setLineDash([4.7, 4.7])
    c.lineWidth = 2.49
    c.stroke()
    c.restore()
  }
  if (tile.sheet === 'main' && u >= 7) {
    for (const piece of pieces) {
      if (game.pieces.has(piece.id)) continue
      const p = globalPoint(piece.zone, piece.x, piece.z)
      c.save()
      c.translate(px(p.x), py(p.z))
      c.rotate(Math.PI / 4)
      c.fillStyle = '#164257'
      c.fillRect(-5, -5, 10, 10)
      c.fillStyle = '#85fff4'
      c.fillRect(-3.4, -3.4, 6.8, 6.8)
      c.restore()
      used.push(symbol(px(p.x), py(p.z), 7))
    }
    for (const bud of buds) {
      const pos = globalPoint('courage', bud.x, bud.z)
      dot(px(pos.x), py(pos.z), 6, '#142346')
      dot(px(pos.x), py(pos.z), 4, '#' + bud.color.toString(16).padStart(6, '0'))
      used.push(symbol(px(pos.x), py(pos.z), 6))
    }
  }
  if (!game.away)
    for (const [id, p] of game.session.roster) {
      if (id === game.session.actor || !p.visible || !p.pose) continue
      const other = p.pose.pose
      if (!visibleOn(tile.sheet, sheetAt(other, false))) continue
      const x = px(other.x),
        y = py(other.z)
      dot(x, y, 6.1, '#153354')
      dot(x, y, 4.36, '#66f6e1')
      used.push(symbol(x, y, 6.33))
    }
  const player = visibleOn(tile.sheet, sheetAt({ x: game.worldX, y: game.pos.y, z: game.worldZ }, game.away))
  const playerX = px(game.worldX),
    playerY = py(game.worldZ)
  const edge = player ? edgeMarker(size, playerX, playerY, used) : undefined
  if (player) used.push(edge ?? symbol(playerX, playerY, 16))
  const small = size < 410
  const overview = tile.sheet === 'main' && view.span > 150
  function label(target: Destination | District, featured = false) {
    const area = !('site' in target)
    const place = area ? target : target.site
    const pos = area ? target : (target.site.approach ?? target.site)
    const x = px(pos.x),
      y = py(pos.z)
    if (x < 0 || y < 0 || x > size || y > size) return
    icons.push({ box: symbol(x, y, small ? 14 : 12), target })
    if (!area && !featured && overview) {
      if (small || !target.site.major || target.district.name === place.name) return
      if (
        view.span > 220 &&
        !['相册书屋', '星湾图书馆', '迎新钟楼', '星环摩天轮', '守岁灯塔', '登云长阶'].includes(place.name)
      )
        return
    }
    const fs = area || featured ? (small ? 15 : 18) : small ? 12 : 14
    c.font = area ? inkFont(fs) : uiFont(fs)
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    const text = place.name
    const width = Math.ceil(c.measureText(text).width) + (area || featured ? 13 : 5)
    const height = fs + (area || featured ? 8 : 5)
    const gap = featured ? 13 : Math.min(23, Math.max(7, u * 2.49))
    const box = fitLabel(used, size, x, y, width, height, gap, area)
    if (!box) return
    const cx = box.x + width / 2,
      cy = box.y + height / 2
    labels.push({ box, target })
    c.lineJoin = 'round'
    if (area || featured) {
      c.beginPath()
      c.roundRect(box.x, box.y, width, height, 6)
      c.fillStyle = featured ? '#a43054' : '#19294eea'
      c.fill()
      c.lineWidth = 1.1
      c.strokeStyle = featured ? '#ffefa8' : '#ffdfa7e0'
      c.stroke()
    } else {
      c.strokeStyle = '#192645f4'
      c.lineWidth = 3.63
      c.strokeText(text, cx, cy)
    }
    c.fillStyle = featured ? '#ffffff' : area ? '#fff0c8' : '#fff9eb'
    c.fillText(text, cx, cy)
  }
  if (selected && visibleOn(tile.sheet, selected.district.sheet)) {
    const pos = selected.site.approach ?? selected.site
    const x = px(pos.x),
      y = py(pos.z)
    dot(x, y, 10.5, '#7c2846')
    dot(x, y, 8.5, '#ffdb81')
    dot(x, y, 5.4, '#e0456c')
    dot(x, y, 1.92, '#ffed95')
    used.push(symbol(x, y, 10.5))
    label(selected, true)
  }
  const groups = areas(tile.sheet).filter((a) => visibleOn(tile.sheet, a.sheet))
  if (overview) for (const group of groups) label(group)
  for (const major of [true, false])
    for (const district of groups)
      for (const site of district.sites) {
        if (major === site.major && selected?.site !== site) label({ site, district })
      }
  if (edge) {
    c.save()
    c.translate(edge.x + 15, edge.y + 15)
    c.rotate(Math.atan2(playerX - size / 2, size / 2 - playerY))
    dot(0, 0, 14.4, '#222044ed')
    dot(0, 3.5, 5.1, '#fff2e9')
    dot(0, 3.5, 3.37, '#ff4381')
    c.beginPath()
    c.moveTo(-6, -4)
    c.lineTo(0, -9.5)
    c.lineTo(6, -4)
    c.strokeStyle = '#ffabb8'
    c.lineWidth = 2.89
    c.lineCap = c.lineJoin = 'round'
    c.stroke()
    c.restore()
  } else if (player) {
    c.save()
    c.translate(playerX, playerY)
    c.rotate(-game.yaw)
    dot(0, 0, 15, '#211a40da')
    c.beginPath()
    c.moveTo(0, -12)
    c.lineTo(8, 9)
    c.lineTo(0, 6)
    c.lineTo(-8, 9)
    c.closePath()
    c.lineWidth = 2.42
    c.strokeStyle = '#fff7f1'
    c.stroke()
    c.fillStyle = '#ff4381'
    c.fill()
    c.restore()
  }
  return { labels, icons, edge }
}
