import * as T from 'three'
import type { Board, Site, Tile } from './protocol.ts'
import { Blocks } from '../snow/rink.ts'

export const pitch = 2.18
export const coord = (v: number) => v * (pitch / 10)
export const square = (t: Tile, y = 0.22) => new T.Vector3(coord(t.x), y, coord(t.z))
const themes: Record<Site, [string, string, string]> = {
  plot: ['#fff0cb', '#e7af75', '#633944'],
  clock: ['#fbd678', '#fc9455', '#8c3241'],
  red: ['#ff8e73', '#db345a', '#fff2a8'],
  shop: ['#fece77', '#e88448', '#a3334a'],
  wish: ['#7bedeb', '#1eaaa8', '#ffffff'],
  slide: ['#acf1ff', '#54a4e7', '#fbffff'],
  station: ['#9cafff', '#5368cc', '#fbfcff'],
  bank: ['#80e0c1', '#299f8a', '#fcffef'],
  lodge: ['#ffbe9c', '#ec7351', '#8e3b42'],
  news: ['#afa9ec', '#7158b4', '#fff9e8'],
  wheel: ['#ff94a6', '#df4377', '#ffe190'],
  card: ['#cdacff', '#8156c2', '#fff0c1'],
}
const zones = [
  ['#ffedca', '#ffce98', '#8c5247'],
  ['#f6e1f7', '#e9b9ee', '#744782'],
  ['#d6f4ff', '#a7dafa', '#2b628c'],
  ['#ffdcda', '#ffadba', '#a83b53'],
]
function paint(c: CanvasRenderingContext2D, t: Tile, price: number, used: boolean) {
  const [light, dark, ink] = t.site === 'plot' ? zones[t.grade] : themes[t.site]
  const grad = c.createLinearGradient(0, 0, 48, 240)
  grad.addColorStop(0, light)
  grad.addColorStop(1, dark)
  function box(x: number, y: number, w: number, h: number, color: string | CanvasGradient, r = 0) {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  const white = '#fff8de',
    gold = '#ffce5f',
    ruby = '#d54a61'
  box(0, 0, 256, 256, grad, 8)
  c.strokeStyle = '#fff8e085'
  c.lineWidth = 5
  c.beginPath()
  c.roundRect(7, 7, 242, 242, 10)
  c.stroke()
  if (used) return
  const line = (color: string, width: number, ...pts: number[]) => {
    c.beginPath()
    c.lineWidth = width
    c.strokeStyle = color
    c.lineJoin = 'round'
    c.lineCap = 'round'
    for (let k = 0; k < pts.length; k += 2)
      if (k === 0) c.moveTo(pts[k], pts[k + 1])
      else c.lineTo(pts[k], pts[k + 1])
    c.stroke()
  }
  const disc = (x: number, y: number, r: number, color: string) => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function star(x: number, y: number, r: number, color: string) {
    c.beginPath()
    for (let k = 0; k < 10; k++) {
      const a = Math.PI * 0.2 * k,
        rr = k % 2 ? r * 0.51 : r
      c.lineTo(x + Math.sin(a) * rr, y - Math.cos(a) * rr)
    }
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  function label(text: string, size: number, y: number, color = ink) {
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '900 ' + size + 'px "Segoe UI", "Microsoft YaHei", sans-serif'
    c.fillText(text, 128, y)
  }
  c.save()
  c.shadowColor = '#43204824'
  c.shadowBlur = 3
  c.shadowOffsetY = 4
  switch (t.site) {
    case 'plot': {
      if (t.grade === 0) {
        box(87, 69, 82, 61, ink, 4)
        line(ink, 16, 69, 81, 128, 35, 187, 81)
        box(116, 93, 25, 38, light)
      } else if (t.grade === 1) {
        box(74, 57, 109, 76, ink, 5)
        box(88, 88, 41, 31, light, 3)
        box(139, 87, 29, 46, light, 3)
        for (let j = 0; j < 5; j++) box(63 + j * 26, 41, 26, 38, j % 2 ? white : ink, 7)
      } else {
        box(93, 38, 70, 95, ink, 4)
        for (const x of [65, 167]) box(x, 61, 25, 72, ink, 4)
        for (let j = 0; j < 3; j++) for (const x of [106, 136]) box(x, 49 + j * 25, 14, 13, light, 2)
        if (t.grade === 3) star(128, 35, 30, white)
      }
      label(String(price), 58, 182)
      box(64, 218, 128, 11, ink, 5)
      break
    }
    case 'clock':
      disc(128, 125, 88, ink)
      disc(128, 125, 71, white)
      for (let i = 0; i < 12; i++)
        disc(128 + Math.sin((i * Math.PI) / 6) * 56, 125 + Math.cos((i * Math.PI) / 6) * 56, 5, ink)
      line(ink, 14, 98, 111, 128, 125, 128, 76)
      disc(128, 125, 9, ruby)
      break
    case 'red':
      box(66, 40, 124, 176, '#af2745', 13)
      box(66, 35, 124, 96, ruby, 12)
      line(gold, 7, 71, 99, 128, 126, 184, 99)
      disc(128, 127, 25, gold)
      disc(128, 127, 9, white)
      break
    case 'bank':
      for (const x of [65, 104, 143, 181]) box(x, 99, 17, 82, ink, 3)
      line(ink, 16, 54, 92, 128, 44, 202, 92, 54, 92)
      box(48, 189, 160, 18, ink, 3)
      break
    case 'shop':
      box(65, 85, 126, 116, ink, 11)
      box(76, 104, 52, 52, white)
      box(142, 116, 34, 85, white)
      for (let j = 0; j < 5; j++) box(48 + j * 32, 55, 32, 55, j % 2 ? white : ruby, 9)
      break
    case 'station':
      box(65, 39, 126, 141, ink, 22)
      box(81, 58, 94, 55, dark, 6)
      for (const x of [91, 165]) disc(x, 143, 12, dark)
      line(ink, 14, 93, 179, 66, 209)
      line(ink, 14, 163, 179, 190, 209)
      break
    case 'lodge':
      box(67, 110, 122, 92, ink, 8)
      box(113, 135, 30, 68, white)
      line(ink, 19, 46, 128, 128, 55, 210, 128)
      line(white, 11, 42, 116, 128, 43, 214, 116)
      break
    case 'wish':
      line(white, 13, 60, 108, 80, 79, 106, 85, 128, 132, 150, 85, 177, 79, 196, 108)
      box(118, 117, 20, 78, white)
      box(58, 139, 140, 25, white, 10)
      box(80, 183, 96, 20, white, 8)
      star(129, 55, 24, gold)
      break
    case 'news':
      box(46, 57, 158, 147, white, 11)
      box(63, 77, 120, 18, dark)
      box(64, 109, 55, 48, dark, 3)
      for (let j = 0; j < 3; j++) box(130, 108 + 18 * j, 57, 13, dark)
      box(64, 170, 123, 13, dark)
      break
    case 'card':
      c.translate(128, 128)
      c.rotate(-0.22)
      box(-58, -77, 116, 154, white, 14)
      c.translate(-128, -128)
      label('?', 108, 126, dark)
      break
    case 'slide':
      for (let i = 0; i < 6; i++) {
        c.translate(128, 128)
        c.rotate(Math.PI / 3)
        line(ink, 13, 0, 0, 0, 82)
        line(ink, 11, -23, 43, 0, 63, 23, 43)
        c.translate(-128, -128)
      }
      break
    case 'wheel':
      disc(128, 125, 90, gold)
      for (let i = 0; i < 8; i++) {
        c.fillStyle = [ruby, white, '#54b5cf', white][i % 4]
        c.beginPath()
        c.moveTo(128, 125)
        c.arc(128, 125, 77, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4)
        c.fill()
      }
      disc(128, 125, 24, gold)
      star(128, 125, 19, '#c75554')
      line('#883e65', 16, 128, 37, 128, 69)
      break
  }
  c.restore()
}
export function streets(board: Board, base: Blocks, scene: T.Scene) {
  const positions: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 2048
  const ctx = c.getContext('2d')!
  const all = board.tiles
  all.forEach((t, i) => {
    const x = coord(t.x),
      z = coord(t.z),
      h = 0.953
    // Illuminated inset trims and deep foundations give the board real relief.
    base.box(x, -0.056, z, 2.136, 0.33, 2.136, 0x4a4876)
    base.box(x, 0.117, z, 2.055, 0.14, 2.055, t.alt !== null ? 0xffd451 : 0xbdecff, 1.23)
    base.box(x, 0.184, z, 1.97, 0.064, 1.97, 0x534568)
    positions.push(x - h, 0.221, z - h, x + h, 0.221, z - h, x + h, 0.221, z + h, x - h, 0.221, z + h)
    const u = (i % 8) / 8,
      v = 1 - Math.floor(i / 8) / 8
    const p = 1 / 8,
      e = 0.001
    uv.push(u + e, v - e, u + p - e, v - e, u + p - e, v - p + e, u + e, v - p + e)
    const j = i * 4
    idx.push(j, j + 2, j + 1, j, j + 3, j + 2)
    for (const next of [t.next, t.alt]) {
      if (next === null) continue
      const b = all[next],
        dx = coord(b.x - t.x),
        dz = coord(b.z - t.z)
      const turn = Math.atan2(dx, dz),
        px = x + dx / 2,
        pz = z + dz / 2
      const branch = t.alt === next || i >= 36
      base.box(px, 0.022, pz, 1.03, 0.18, 1.26, branch ? 0xffb969 : 0xa9dbf7, 1, turn)
      if (branch) {
        for (const sign of [-1, 1]) {
          base.box(
            px + sign * 0.18 * Math.cos(turn),
            0.131,
            pz - sign * 0.18 * Math.sin(turn),
            0.113,
            0.022,
            0.53,
            0xffedb1,
            1.35,
            turn
          )
        }
      }
    }
  })
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const material = new T.MeshBasicMaterial({ map: tex })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(idx)
  const mesh = new T.Mesh(geometry, material)
  scene.add(mesh)
  const blank = new Set<number>()
  function edit(i: number, used: boolean) {
    if (blank.has(i) === used && tex.version > 1) return
    if (used) blank.add(i)
    else blank.delete(i)
    const t = all[i]
    ctx.save()
    ctx.translate((i % 8) * 256, Math.floor(i / 8) * 256)
    ctx.fillStyle = '#faf0da'
    ctx.fillRect(0, 0, 256, 256)
    paint(ctx, t, board.prices[t.grade], used)
    ctx.restore()
  }
  all.forEach((_, i) => edit(i, false))
  tex.needsUpdate = true
  return {
    tex,
    material,
    update(owned: number[]) {
      // Only repaint a tile on purchase or repossession, never per frame.
      let changed = false
      for (let i = 0; i < all.length; i++)
        if (blank.has(i) !== owned.includes(i)) {
          edit(i, owned.includes(i))
          changed = true
        }
      if (changed) tex.needsUpdate = true
    },
  }
}
