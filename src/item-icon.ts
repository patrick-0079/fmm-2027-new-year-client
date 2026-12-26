import { paint } from './icons.ts'
import { Build, LIGHT } from './blocks.ts'
import { heldModel } from './apparel.ts'
import {
  describe,
  isJourneyItem,
  isSupply,
  isTrinket,
  isLantern,
  isRocket,
  isWand,
  type Item,
} from './core/items.ts'
import { fableUses } from './fable-plan.ts'

const size = 112
const cache = new Map<Item, HTMLCanvasElement>()
type Vertex = { x: number; y: number; z: number }
type Face = { a: Vertex; b: Vertex; c: Vertex; ink: number; light: number }

// Orthographic miniature of the actual in-hand bricks. A tiny software depth
// buffer handles interpenetrating trims and angled panels. No WebGL context,
// scene readback, sprite sheet or per-frame upload is needed.
function thumbnail(id: Item) {
  const build = new Build()
  heldModel(build.root, id, true)
  const faces: Face[] = []
  const yaw = id === 'wheel' || id === 'lotus' || id === 'salute' ? 0.53 : id === 'tidefan' ? 0.087 : 0.25
  const pitch =
    id === 'wheel' || id === 'lotus'
      ? 0.825
      : id === 'express' || id === 'salute' || id === 'keepsakeFish3'
        ? 0.54
        : isRocket(id)
          ? 0.122
          : 0.215
  const roll =
    isRocket(id) || id === 'sparkler'
      ? 0.613
      : id === 'stardust' || id === 'drum' || id === 'doublekick' || (isWand(id) && id !== 'tidefan')
        ? 0.338
        : isLantern(id)
          ? -0.082
          : 0
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll)
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const brick of build.bricks) {
    const co = Math.cos(brick.angle),
      si = Math.sin(brick.angle)
    const corners: Vertex[] = []
    for (let i = 0; i < 8; i++) {
      const u = (i & 1 ? 0.5 : -0.5) * brick.w,
        v = (i & 4 ? 0.5 : -0.5) * brick.d
      const wx = brick.x + co * u + si * v,
        wy = brick.y + (i & 2 ? 0.5 : -0.5) * brick.h,
        wz = brick.z + co * v - si * u
      const right = cy * wx - sy * wz,
        front = sy * wx + cy * wz
      const up = cp * wy - sp * front,
        z = cp * front + sp * wy
      const x = right * cr + up * sr,
        y = right * sr - up * cr
      corners.push({ x, y, z })
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
    const face = (i: number, j: number, k: number, value: number) => {
      const a = corners[i],
        b = corners[j],
        c = corners[k]
      const light = brick.kind === LIGHT ? 0.62 + 0.49 * value : value
      faces.push({ a, b, c, ink: brick.color, light })
    }
    // Pick the near face of each opposing pair. b and c are its adjacent corners.
    const ix = corners[1].z > corners[0].z ? 1 : 0
    const iz = corners[4].z > corners[0].z ? 4 : 0
    face(ix, ix + 2, ix + 4, 0.715)
    face(2, 3, 6, 1.185)
    face(iz, iz + 1, iz + 2, 1.034)
  }
  const icon = document.createElement('canvas')
  icon.width = icon.height = size
  const ctx = icon.getContext('2d')
  if (!ctx || !faces.length) return
  const output = ctx.createImageData(size, size),
    pixels = output.data
  const depth = new Float32Array(size * size).fill(-Infinity)
  const scale = (size - 5) / Math.max(0.001, maxX - minX, maxY - minY)
  for (const { a, b, c, ink, light } of faces) {
    const x0 = size * 0.5 + (a.x - (minX + maxX) * 0.5) * scale,
      y0 = size * 0.5 + (a.y - (minY + maxY) * 0.5) * scale
    const ux = (b.x - a.x) * scale,
      uy = (b.y - a.y) * scale,
      vx = (c.x - a.x) * scale,
      vy = (c.y - a.y) * scale
    const det = ux * vy - uy * vx
    if (Math.abs(det) < 0.002) continue
    const left = Math.floor(x0 + Math.min(0, ux) + Math.min(0, vx)),
      right = Math.ceil(x0 + Math.max(0, ux) + Math.max(0, vx))
    const top = Math.floor(y0 + Math.min(0, uy) + Math.min(0, vy)),
      bottom = Math.ceil(y0 + Math.max(0, uy) + Math.max(0, vy))
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const dx = x + 0.5 - x0,
          dy = y + 0.5 - y0
        const u = (dx * vy - dy * vx) / det,
          v = (dy * ux - dx * uy) / det
        if (u < 0 || u > 1 || v < 0 || v > 1) continue
        const index = y * size + x,
          z = a.z + (b.z - a.z) * u + (c.z - a.z) * v
        if (z + 1e-6 < depth[index]) continue
        depth[index] = z
        const k = index * 4
        pixels[k] = (ink >> 16) * light
        pixels[k + 1] = ((ink >> 8) & 255) * light
        pixels[k + 2] = (ink & 255) * light
        pixels[k + 3] = 255
      }
    }
  }
  ctx.putImageData(output, 0, 0)
  // The seven fireworks keep the silhouette of the original find. A small
  // burst in the spare corner distinguishes them even on the touch belt.
  if (Object.hasOwn(fableUses, id)) {
    const rays = ['...#...', '.#...#.', '...#...', '#.###.#', '...#...', '.#...#.', '...#...']
    for (const edge of [2, 0])
      rays.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] !== '#') continue
          ctx.fillStyle = edge ? '#67304b' : Math.abs(i - 3) + Math.abs(j - 3) <= 1 ? '#fff8e4' : '#ffd34d'
          ctx.fillRect(size - 30 + 4 * i - edge, 2 + 4 * j - edge, 4 + 2 * edge, 4 + 2 * edge)
        }
      })
  }
  cache.set(id, icon)
  return icon
}

export function paintModel(el: Element, id: Item) {
  if (el.getAttribute('data-icon') === id && el.firstElementChild instanceof HTMLCanvasElement) return true
  const stamp = cache.get(id) ?? thumbnail(id)
  if (!stamp) return false
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')
  if (!ctx) return false
  ctx.drawImage(stamp, 0, 0)
  el.setAttribute('data-icon', id)
  el.replaceChildren(canvas)
  return true
}

export function paintItem(el: Element, id: Item) {
  if ((isSupply(id) || isLantern(id) || isTrinket(id) || isJourneyItem(id)) && paintModel(el, id)) return
  paint(el, describe(id)[2])
}
