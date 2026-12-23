import { chart, type Tile } from './chart.ts'
import { pieces } from './bell.ts'
import { buds } from './core/trials.ts'
import { globalPoint } from './rules.ts'
import { shopData } from './surfaces.ts'
import type { Game } from './game.ts'
import { byId } from './input.ts'
import { hearth } from './camp.ts'
import './atlas.css'

export function atlas(game: Game) {
  const canvas = byId<HTMLCanvasElement>('atlas-view'),
    c = canvas.getContext('2d')!
  const page = byId('map-page')
  const scale = byId('map-scale')
  const panel = byId<HTMLDialogElement>('panel')
  let tile: Tile | undefined
  let zoom = 1,
    centerX = 0,
    centerZ = 0,
    next = 0
  let drag: { pointer: number; x: number; y: number } | undefined
  function clamp() {
    if (!tile) return
    const radius = tile.span * (1 - 1 / zoom) * 0.5
    centerX = Math.min(tile.x + radius, Math.max(tile.x - radius, centerX))
    centerZ = Math.min(tile.z + radius, Math.max(tile.z - radius, centerZ))
  }
  function change(n: number, x = 0.5, y = 0.5) {
    if (!tile) return
    const old = zoom
    zoom = Math.max(1, Math.min(4, zoom * n))
    const delta = tile.span * (1 / old - 1 / zoom)
    centerX += (x - 0.5) * delta
    centerZ += (y - 0.5) * delta
    clamp()
    next = 0
  }
  canvas.onwheel = (e) => {
    if (e.ctrlKey) return
    e.preventDefault()
    change(e.deltaY < 0 ? 1.25 : 0.8, e.offsetX / canvas.clientWidth, e.offsetY / canvas.clientHeight)
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY }
  }
  canvas.onpointermove = (e) => {
    if (!tile || drag?.pointer !== e.pointerId) return
    const k = tile.span / (zoom * canvas.clientWidth)
    centerX += (drag.x - e.clientX) * k
    centerZ += (drag.y - e.clientY) * k
    drag.x = e.clientX
    drag.y = e.clientY
    clamp()
    next = 0
  }
  canvas.onlostpointercapture = () => (drag = undefined)
  byId('atlas-plus').onclick = () => change(1.4)
  byId('atlas-minus').onclick = () => change(1 / 1.4)
  byId('atlas-center').onclick = () => {
    centerX = game.pos.x
    centerZ = game.pos.z
    clamp()
    next = 0
  }
  function tick(now: number) {
    if (now < next || !panel.open || page.hidden || !canvas.clientWidth) return
    next = now + 100
    const key = game.away ? 'm' + game.seed + ':' + game.field!.revision : 'g'
    if (!tile || tile.id !== key) {
      tile = chart(
        key,
        game.away
          ? { x: game.pos.x, z: game.pos.z, ox: game.field!.ox, oz: game.field!.oz, seed: game.seed }
          : undefined
      )
      centerX = tile.x
      centerZ = tile.z
      zoom = 1
    }
    const size = canvas.clientWidth,
      dpr = Math.min(2, window.devicePixelRatio || 1)
    if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr)
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, size, size)
    const u = (size / tile.span) * zoom
    const px = (x: number) => size * 0.5 + (x - centerX) * u
    const py = (z: number) => size * 0.5 + (z - centerZ) * u
    c.imageSmoothingQuality = 'high'
    c.drawImage(tile.image, px(tile.x - tile.span / 2), py(tile.z - tile.span / 2), size * zoom, size * zoom)
    const span = u > 14 ? 5 : 10
    scale.style.width = u * span + 'px'
    scale.textContent = span + ' m'
    const label = (title: string, x: number, z: number) => {
      const a = px(x),
        b = py(z)
      if (
        a < 20 ||
        b < 12 ||
        a > size - 20 ||
        b > size - 10 ||
        Math.hypot(px(game.pos.x) - a, py(game.pos.z) - b) < 39
      )
        return
      c.font = 'bold ' + Math.max(11, Math.min(15, size / 44)) + 'px system-ui'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineJoin = 'round'
      c.lineWidth = 4
      c.strokeStyle = '#141e3fee'
      c.strokeText(title, a, b)
      c.fillStyle = '#fff6de'
      c.fillText(title, a, b)
    }
    if (game.away) label('花海营地', hearth.x - game.field!.ox, hearth.z - game.field!.oz - 5)
    else {
      label('初雪花园', 0, -21)
      label('勇气花园', 46, -20)
      label('月铃坡', -35, -20)
      label('迎新小镇', 0, 40)
      if (u >= 8) {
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
        }
        for (const bud of buds) {
          const pos = globalPoint('courage', bud.x, bud.z)
          c.beginPath()
          c.arc(px(pos.x), py(pos.z), 5, 0, Math.PI * 2)
          c.fillStyle = '#' + bud.color.toString(16).padStart(6, '0')
          c.fill()
          c.strokeStyle = '#142346'
          c.lineWidth = 1.81
          c.stroke()
        }
        for (const [x, z, , , name] of shopData) {
          const pos = globalPoint('town', x, z)
          label(name, pos.x, pos.z + 5)
        }
        label('跨年钟', 11.58, 1.4)
        label('月牙亭', -35, -5)
        label('石桥', 52, 5)
        label('木桥', 18.4, -13)
        label('五色风铃', 62, 10)
      }
    }
    for (const [id, p] of game.session.roster) {
      if (id === game.session.actor || !p.pose) continue
      const dot = p.pose.pose
      c.beginPath()
      c.arc(px(dot.x), py(dot.z), 4.5, 0, Math.PI * 2)
      c.fillStyle = '#66f6e1'
      c.fill()
      c.lineWidth = 2
      c.strokeStyle = '#153354'
      c.stroke()
    }
    c.save()
    c.translate(px(game.pos.x), py(game.pos.z))
    c.rotate(-game.yaw)
    c.beginPath()
    c.arc(0, 0, 15, 0, Math.PI * 2)
    c.fillStyle = '#211a40d9'
    c.fill()
    c.beginPath()
    c.moveTo(0, -12)
    c.lineTo(8, 9)
    c.lineTo(0, 6)
    c.lineTo(-8, 9)
    c.closePath()
    c.lineWidth = 2.5
    c.strokeStyle = '#fff7f1'
    c.stroke()
    c.fillStyle = '#ff4085'
    c.fill()
    c.restore()
  }
  return {
    open() {
      zoom = 1
      if (tile) {
        centerX = tile.x
        centerZ = tile.z
      }
      if (game.away) tile = undefined
      next = 0
      tick(performance.now())
    },
    tick,
  }
}
