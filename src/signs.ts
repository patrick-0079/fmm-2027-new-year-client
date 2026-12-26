import * as T from 'three'
import { inkFont, loadType, uiFont } from './type.ts'

// The physical plaques have the same proportions as the carpenter's frame.
// Measure glyphs individually to keep Chinese characters square. Compressing
// the entire line with fillText(maxWidth) used to distort long street names.
export const plateWidth = 512
export const plateHeight = 132

export function paintPlate(ctx: CanvasRenderingContext2D, caption: string, color: string, wood: string) {
  const w = plateWidth,
    h = plateHeight,
    mid = h / 2
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  const rim = (inset: number, step: number) => {
    const edge = w - inset,
      bottom = h - inset
    ctx.beginPath()
    ctx.moveTo(inset + step, inset)
    ctx.lineTo(edge - step, inset)
    ctx.lineTo(edge, inset + step)
    ctx.lineTo(edge, bottom - step)
    ctx.lineTo(edge - step, bottom)
    ctx.lineTo(inset + step, bottom)
    ctx.lineTo(inset, bottom - step)
    ctx.lineTo(inset, inset + step)
    ctx.closePath()
  }
  rim(0, 15)
  ctx.fillStyle = wood
  ctx.fill()
  ctx.clip()
  const shade = ctx.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, '#ffda962e')
  shade.addColorStop(0.48, '#52202718')
  shade.addColorStop(1, '#120e26a9')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#ffda8a'
  ctx.lineWidth = 3.5
  ctx.globalAlpha = 0.84
  rim(5, 13)
  ctx.stroke()
  const glyphs = Array.from(caption)
  const hasSpace = glyphs.length <= 5
  const max = hasSpace ? 396 : 470
  const large = glyphs.length <= 7
  const type = large ? inkFont : uiFont
  ctx.font = type(100)
  const advances = glyphs.map((g) => ctx.measureText(g).width)
  const tracking = hasSpace ? 6 : 3
  const total = advances.reduce((a, b) => a + b, 0) + tracking * (glyphs.length - 1)
  const size = Math.min(92, (100 * max) / Math.max(1, total))
  const scale = size / 100
  ctx.font = type(size)
  ctx.globalAlpha = 1
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const a = ctx.measureText(caption)
  const y = mid + (a.actualBoundingBoxAscent - a.actualBoundingBoxDescent) * 0.5
  ctx.lineWidth = Math.max(1.3, size * 0.037)
  ctx.lineJoin = 'round'
  ctx.strokeStyle = color
  ctx.fillStyle = color
  // One short offset shadow keeps ivory strokes separate from the inlay.
  for (const shadow of [true, false]) {
    let x = (w - total * scale) / 2
    ctx.fillStyle = shadow ? '#200f21b8' : color
    for (let i = 0; i < glyphs.length; i++) {
      if (!shadow) ctx.strokeText(glyphs[i], x, y)
      ctx.fillText(glyphs[i], x, y + (shadow ? 4 : 0))
      x += (advances[i] + tracking) * scale
    }
  }
  if (hasSpace) {
    for (const x of [32, w - 32]) {
      ctx.fillStyle = '#ffc869'
      ctx.beginPath()
      ctx.moveTo(x, mid - 18)
      for (const s of [1, -1]) {
        ctx.quadraticCurveTo(x + s * 2, mid - s * 2, x + s * 13, mid)
        ctx.quadraticCurveTo(x + s * 2, mid + s * 2, x, mid + s * 18)
      }
      ctx.fill()
      ctx.fillStyle = '#fff2cd'
      ctx.fillRect(x - 2, mid - 3, 4, 6)
    }
  }
  ctx.restore()
}

export function plaque(caption: string, width: number, fg: string, bg: string) {
  const canvas = document.createElement('canvas')
  canvas.width = plateWidth
  canvas.height = plateHeight
  const ctx = canvas.getContext('2d')!
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const paint = () => {
    paintPlate(ctx, caption, fg, bg)
    map.needsUpdate = true
  }
  const pending = document.fonts?.status === 'loading'
  paint()
  if (pending) void loadType().then(paint)
  const mat = new T.MeshBasicMaterial({
    map,
    alphaTest: 0.32,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const sign = new T.Mesh(new T.PlaneGeometry(width, (width * plateHeight) / plateWidth), mat)
  sign.name = '路牌 · ' + caption
  return sign
}
