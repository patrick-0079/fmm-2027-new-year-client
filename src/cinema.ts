import { inkFont, uiFont } from './type.ts'
import * as T from 'three'
import {
  type Part,
  BEAM,
  WOOD,
  SNOW,
  LIGHT,
  NEON,
  snow,
  oak,
  walnut,
  pine,
  pink,
  cream,
  gold,
  violet,
  heart,
  star,
} from './blocks.ts'
import { blueTV, cushion, lantern, parcel, shadeTent, balloon } from './props.ts'
import { seeded, CINEMA, cinemaDeck } from './rules.ts'

import { figures, poster, posterMode, type PosterMode } from './poster.ts'

// Size and position of the outdoor screen and its countdown band. Keep the
// lower edge of the digits above the parade stands even for the shortest view.
export const clockFace = {
  y: 2.89,
  z: 0.065,
  width: 6.63,
  height: 3.54,
  digitCenter: 0.536,
  digitWidth: 0.821,
  digitHeight: 0.285,
}

export class Screen {
  private art = new Map<PosterMode, HTMLImageElement>()
  private lastValue = ''
  private bright = false
  private canvas = document.createElement('canvas')
  private ctx = this.canvas.getContext('2d')!
  private map = new T.CanvasTexture(this.canvas)
  private last = '?'
  private small: boolean
  constructor(scene: T.Scene, p: Part, w: number, h: number, small: boolean) {
    this.small = small
    this.canvas.width = small ? 384 : matchMedia('(pointer:coarse)').matches ? 1536 : 2048
    this.canvas.height = Math.round((this.canvas.width * h) / w)
    this.map.colorSpace = T.SRGBColorSpace
    this.map.magFilter = T.LinearFilter
    this.map.minFilter = T.LinearMipmapLinearFilter
    this.map.anisotropy = 4
    if (!small) {
      // Parse each static SVG once. The seconds never wait for decoding.
      for (const mode of ['winter', 'ten', 'new-year'] as const) {
        const image = new Image()
        image.onload = () => {
          this.art.set(mode, image)
          if (posterMode(this.lastValue) === mode) this.draw()
        }
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(poster(mode, this.canvas.width))
      }
    }
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: this.map }))
    mesh.position.set(p.x, p.y, p.z)
    mesh.rotation.y = p.angle
    scene.add(mesh)
  }
  set(value: string, bright: boolean) {
    const key = value + Number(bright)
    if (this.last === key) return
    this.last = key
    this.lastValue = value
    this.bright = bright
    this.draw()
  }
  private draw() {
    const { width: w, height: h } = this.canvas,
      c = this.ctx
    const value = this.lastValue
    const year = value === '2027'
    c.save()
    c.fillStyle = '#171f4e'
    c.fillRect(0, 0, w, h)
    if (!this.small) {
      const image = this.art.get(posterMode(value))
      if (image) c.drawImage(image, 0, 0, w, h)
      else {
        // A readable fallback for browsers blocking data: images.
        c.textAlign = 'center'
        c.fillStyle = '#ffdec7'
        c.font = inkFont(w * 0.099)
        c.fillText(year ? '元旦快乐' : '跨年花火夜', w / 2, h * 0.303)
        c.font = uiFont(w * 0.047)
        c.fillText(year ? '新岁相逢 · 平安喜乐' : '12.31 跨年   ✦   01.01 元旦', w / 2, h * 0.86)
      }
    }
    if (!value) this.moon()
    else {
      const { width, glyphs } = figures(value)
      const scale = Math.min(
        ((this.small ? 0.884 : year ? 0.491 : clockFace.digitWidth) * w) / width,
        ((this.small ? 0.625 : clockFace.digitHeight) * h) / 154
      )
      c.translate((w - width * scale) / 2, h * (this.small ? 0.5 : clockFace.digitCenter) - scale * 77)
      c.scale(scale, scale)
      const ink = c.createLinearGradient(0, 0, 0, 154)
      ink.addColorStop(0, '#fff8cf')
      ink.addColorStop(0.42, this.bright ? '#ffefb4' : '#ffe08c')
      ink.addColorStop(1, this.bright ? '#ffcb74' : '#ffb455')
      const path = new Path2D()
      for (const glyph of glyphs) path.addPath(new Path2D(glyph.d), new DOMMatrix().translate(glyph.left, 0))
      c.lineJoin = 'round'
      c.translate(0, 7)
      c.strokeStyle = '#54203f'
      c.lineWidth = 10
      c.stroke(path)
      c.fillStyle = '#b04c45'
      c.fill(path, 'evenodd')
      c.translate(0, -7)
      c.lineWidth = 2.7
      c.strokeStyle = '#ffdb8a'
      c.stroke(path)
      c.fillStyle = ink
      c.fill(path, 'evenodd')
    }
    c.restore()
    this.map.needsUpdate = true
  }
  private moon() {
    const c = this.ctx,
      { width: w, height: h } = this.canvas,
      rnd = seeded(977)
    for (let i = 0; i < 29; i++) {
      c.fillStyle = '#fff2af'
      c.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), i % 4 ? 4 : 8, i % 4 ? 4 : 8)
    }
    c.fillStyle = '#ffe570'
    c.shadowColor = '#ff9b26'
    c.shadowBlur = 14
    for (let j = -6; j <= 6; j++)
      for (let i = -6; i <= 6; i++) {
        if (i * i + j * j < 43 && (i - 3) ** 2 + (j + 2) ** 2 > 34)
          c.fillRect(131 + i * 10, 105 + j * 10, 10, 10)
      }
    c.shadowBlur = 0
    for (let i = 0; i < w; i += 12) {
      const y = h - 98 + Math.round(Math.sin(i / 126) * 5 + rnd() * 1.2) * 12
      c.fillStyle = '#e7ccff'
      c.fillRect(i, y, 12, 115)
      c.fillStyle = '#ac92ee'
      c.fillRect(i, y + 12, 12, 105)
      c.fillStyle = '#6757c5'
      c.fillRect(i, y + 50, 12, 100)
    }
  }
}

export function cinema(scene: T.Scene, p: Part) {
  for (const [i, row] of cinemaDeck.entries()) {
    const { back, front, height, seat } = row,
      depth = front - back
    p.block(0, (back + front) * 0.5, CINEMA.width, depth, height, -0.035)
    p.box(0, height / 2 - 0.038, (back + front) * 0.5, CINEMA.width, height - 0.04, depth, walnut, WOOD)
    const boards = Math.ceil(depth / 0.297)
    for (let j = 0; j < boards; j++)
      p.box(
        0,
        height - 0.034,
        back + ((j + 0.5) * depth) / boards,
        CINEMA.width - 0.016,
        0.068,
        depth / boards - 0.006,
        j % 2 ? oak : 0xb88050,
        WOOD
      )
    if (seat === undefined) {
      for (const s of [-1, 1])
        p.box(s * 3.339, height + 0.008, front - 0.072, 0.792, 0.019, 0.072, 0xffcc6b, LIGHT)
      continue
    }
    for (let x = -3; x <= 3; x++) {
      const offset = x * 1.048,
        q = p.at(offset, height, seat)
      cushion(q, [pink, violet, 0x73b5b7][(i + Math.abs(x)) % 3])
      // Keep cushions aligned in their rows, but face the centre of the screen.
      q.at(0, 0, 0, Math.atan2(offset, seat + 1.312)).action(
        'seat' + i + '-' + x,
        '坐上软垫',
        0,
        0.21,
        0,
        1.09
      )
    }
  }
  p.block(0, 0, 7.67, 0.78, 4.98)
  p.box(0, 2.89, -0.092, 6.73, 3.84, 0.28, 0x23192c)
  p.box(0, 0.851, -0.111, 6.73, 0.91, 0.21, pine, WOOD)
  for (const i of [-1, 1]) {
    const q = p.at(i * 3.455, 0, 0)
    q.box(0, 2.58, 0, 0.332, 4.69, 0.45, pine, BEAM)
    q.solid(i * 0.49, 2.58, 0, 0.147, 4.8, 0.297, walnut, BEAM)
    q.solid(i * 0.217, 0.54, 0, 0.966, 0.51, 0.8, oak, WOOD)
    q.solid(i * 0.28, 4.978, 0, 0.856, 0.205, 0.671, oak, WOOD)
    q.solid(i * 0.269, 5.137, 0, 0.77, 0.176, 0.59, snow, SNOW)
    for (let k = 0; k < 7; k++) {
      const y = 1.27 + k * 0.49
      if (k % 3 !== 1) {
        q.bar(0.12 * i, y - 0.21, 0, 0.45 * i, y + 0.21, 0, 0.082, oak)
        q.bar(0.12 * i, y + 0.21, 0, 0.45 * i, y - 0.21, 0, 0.082, oak)
      } else {
        q.cube(0.29 * i, y, 0, 0.256, gold, LIGHT)
        q.glow(0.29 * i, y, 0.11, 1.41, 0.71)
      }
    }
    for (const k of [-1, 1]) {
      const y = 2.89 + k * 1.876
      q.box(-0.169 * i, y, 0.244, 0.705, 0.23, 0.134, gold)
      q.box(0.036 * i, y - k * 0.188, 0.241, 0.303, 0.57, 0.133, gold)
      q.cube(-0.07 * i, y - k * 0.08, 0.24, 0.31, gold)
      for (const [x, t] of [
        [0, 0],
        [-0.417, 0],
        [0, -0.381],
      ])
        q.cube(i * x, y + t * k, 0.333, 0.102, cream)
    }
    for (const [z, h, s] of [
      [0.23, 1.34, 0.82],
      [1.213, 0.427, 0.69],
      [4.857, 0.45, 0.654],
      [6.628, 0.597, 0.67],
      [8.013, 0.562, 0.55],
    ]) {
      const lamp = p.at(i * 3.634, h, z)
      lamp.box(0, -h * 0.5, 0, 0.609, h, 0.637, pine, BEAM)
      lamp.box(0, 0.013, 0, 0.646, 0.117, 0.671, oak, WOOD)
      lantern(lamp.at(0, 0.073, 0), s, 1.74)
      lamp.block(0, 0, 0.58, 0.61, s * 0.82, -h)
    }
  }
  for (const y of [1.001, 4.793]) p.box(0, y, 0, 6.69, 0.284, 0.446, oak, WOOD)
  for (let i = 0; i < 16; i++)
    p.box(-3.15 + i * 0.42, 4.981 + p.rnd() * 0.036, 0, 0.423, 0.135, 0.499, snow, SNOW)
  blueTV(p.at(0, 5.043, 0.074), 1.12)
  p.light(0, 2.52, 1, 5, 1.26)
  p.action('cinema', '查看跨年钟', 0, 1.42, 0.46, 1.72)
  const { y, z, width, height } = clockFace
  return typeof document === 'undefined' ? null : new Screen(scene, p.at(0, y, z), width, height, false)
}
export function stall(p: Part) {
  p.box(0, 0.47, 0, 3.35, 0.94, 1.97, oak, WOOD)
  p.box(0, 0.53, 1, 2.99, 0.815, 0.095, cream, BEAM)
  p.glyph(heart, 0, 0.53, 1.076, 0.094, 0.078, 0xf44481)
  p.box(0, 1.015, 0, 3.54, 0.16, 2.12, 0xffdcac, WOOD)
  p.block(0, 0, 3.4, 2.08, 1.095)
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) p.solid(i * 1.48, 1.99, j * 0.79, 0.14, 2, 0.14, oak, BEAM)
    for (const j of [0, 1]) {
      const q = p.at(i * (1.76 + j * 0.52), 3.91 - j * 0.64, 0.4 - j * 0.24)
      balloon(q, j ? pink : i > 0 ? 0xffaedc : 0x72b8ff, 1.34, 2.9)
    }
    lantern(p.at(i * 1.18, 1.1, 0.57), 0.68)
    p.box(i * 1.91, 0.315, 0.138, 0.55, 0.63, 0.537, pine, BEAM)
    p.block(i * 1.91, 0.138, 0.56, 0.55, 0.63)
  }
  shadeTent(p.at(0, 2.963, 0), 4.19, 2.56)
  balloon(p.at(0, 4.25, 0), 0xff518d, 1.65, 0.34)
  p.light(0, 1.879, 0.34, 4, 2.57)
  p.glow(0, 1.94, 0.15, 3, 0.39)
  for (let j = 0; j < 5; j++)
    parcel(p.at((j - 2) * 0.42, 1.099, j % 2 ? 0.74 : 0.51), j % 2 ? 0.314 : 0.414, j % 2 ? pink : gold)
  for (let j = 0; j < 3; j++)
    parcel(
      p.at(-1.92 - (j % 2) * 0.55, 0, 0.82 + Math.floor(j / 2) * 0.672),
      j ? 0.57 : 0.7,
      j === 1 ? violet : pink
    )
  const sign = p.at(2.163, 0, 1.28, -0.18)
  sign.box(0, 0.73, 0, 1.12, 1.23, 0.11, oak, WOOD)
  sign.box(0, 0.732, 0.06, 0.938, 1.044, 0.08, 0x2c385b)
  sign.glyph(star, 0, 0.807, 0.116, 0.087, 0.047, gold, NEON)
  for (const i of [-1, 1]) sign.box(i * 0.48, 0.37, -0.088, 0.09, 0.74, 0.22, pine)
  sign.block(0, 0, 1.13, 0.32, 1.41)
  p.action('balloons', '挑一个气球', 0, 1.24, 1.13, 2.12)
}
