import * as T from 'three'
import {
  type Part,
  WOOD,
  LIGHT,
  SPRAY,
  SOFT,
  SNOW,
  R,
  cream,
  gold,
  walnut,
  oak,
  star,
  snow,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { bench, festoon } from './props.ts'
import { year } from './festive.ts'
import { brass, cherry, column, interact, lamp, midnight, teal, nearbyMotion } from './bay-kit.ts'
import { inkFont, uiFont, loadType } from './type.ts'
import { MIDNIGHT, SHOW } from './rules.ts'

function countScreen(m: Motion, p: Part) {
  for (const k of [-1, 1]) {
    column(p.at(k * 4.137, 0, 0), 6.924, teal, 0.496)
    for (let j = 0; j < 6; j++)
      p.cube(k * 5.393, 2.261 + j * 0.829, 0.364, 0.225, j % 2 ? gold : cream, LIGHT)
    p.light(k * 3.65, 3.367, 0.961, 6.49, 2.146)
  }
  const frame = p.at(0, 4.45, 0)
  frame.solid(0, 0, 0, 11.023, 5.277, 0.751, midnight)
  frame.solid(0, 0, 0.354, 10.591, 4.982, 0.226, brass)
  frame.solid(0, 0, 0.479, 10.394, 4.759, 0.121, cherry)
  frame.solid(0, 2.656, 0, 11.239, 0.166, 0.853, snow, SNOW)
  frame.glyph(star, 0, 3.098, 0, 0.237, 0.225, gold, LIGHT)
  frame.block(0, 0, 1.659, 0.225, 3.928, 2.268)
  if (typeof document === 'undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 456
  const ctx = canvas.getContext('2d')!
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.anisotropy = 4
  const display = new T.Mesh(new T.PlaneGeometry(10.189, 4.564), new T.MeshBasicMaterial({ map: tex }))
  const screen = frame.at(0, 0, 0.561)
  display.position.set(screen.x, screen.y, screen.z)
  display.rotation.y = p.angle
  m.scene.add(display)
  let previous = NaN
  void loadType().then(() => {
    previous = NaN
  })
  const paint = (seconds: number) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 456)
    sky.addColorStop(0, '#151d45')
    sky.addColorStop(1, '#52527a')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 1024, 456)
    for (let i = 0; i < 81; i++) {
      ctx.fillStyle = i % 3 ? '#a4ddea' : '#fde1ae'
      ctx.fillRect((i * 187 + 13) % 1024, (i * i * 97 + 51) % 456, i % 3 ? 2 : 4, i % 3 ? 2 : 4)
    }
    for (const sign of [-1, 1])
      for (let i = 0; i < 14; i++) {
        ctx.fillStyle = i % 3 ? '#ffb466' : '#ffdfc5'
        ctx.fillRect(512 + sign * (366 + i * 8), 60 + 361 * (i % 2), i % 4 === 0 ? 6 : 3, 4)
      }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const left = Math.max(0, -seconds),
      days = Math.floor(left / 86400)
    ctx.font = inkFont(57)
    ctx.fillStyle = '#ffdc99'
    ctx.fillText(seconds < 0 ? '星 湾 跨 年 夜' : '烟 花 照 星 湾', 512, 81)
    ctx.font = 'bold 164px Consolas,monospace'
    ctx.fillStyle = '#fff5cf'
    const time = [Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':')
    ctx.fillText(left ? time : '2027', 512, 235, 965)
    ctx.font = uiFont(41)
    ctx.fillStyle = '#a4ede1'
    ctx.fillText(
      seconds >= 0 ? '新 年 快 乐' : days ? '距离新年还有 ' + days + ' 天' : '距 离 零 点',
      512,
      371
    )
    tex.needsUpdate = true
  }
  // Repaint on demand. Turning toward the screen always reveals the correct
  // second without uploading a 1024px texture while it is outside the view.
  display.onBeforeRender = () => {
    const sec = Math.min(0, Math.floor((m.state.wall - MIDNIGHT) / 1000))
    if (sec === previous) return
    paint(sec)
    previous = sec
  }
}

function fountain(m: Motion, p: Part) {
  // Thirty-two faceted curb stones sit outside the water. The physically
  // supported centre keeps thrown snowballs and body contacts consistent.
  for (let j = 0; j < 32; j++) {
    const q = p.at(0, 0, 0, (j * Math.PI) / 16)
    q.solid(0, 0.28, 3.1, 0.632, 0.564, 0.359, teal)
    q.solid(0, 0.593, 3.1, 0.679, 0.167, 0.517, cream)
    q.box(0, 0.397, 3.292, 0.592, 0.081, 0.045, j % 4 ? brass : gold, LIGHT)
    if (j % 4 === 0) {
      q.box(0, 0.021, 4.047, 0.256, 0.038, 1.31, brass)
      q.box(0, 0.019, 5.092, 0.377, 0.034, 0.375, gold, SOFT, Math.PI / 4)
      q.light(0, 1.011, 2.322, 4.867, 1.216)
    }
  }
  for (let i = -13; i <= 13; i++) {
    const w = Math.sqrt(8.914 - (0.219 * i) ** 2) * 2
    p.solid(0, 0.18, 0.219 * i, w, 0.368, 0.22, i % 2 ? 0x539bc1 : 0x5ba5c5)
  }
  p.solid(0, 0.703, 0, 1.224, 0.703, 1.22, brass)
  p.solid(0, 1.179, 0, 1.622, 0.33, 1.628, cream)
  p.solid(0, 1.667, 0, 0.39, 0.809, 0.391, teal)
  for (const a of [0, R]) {
    const cap = p.at(0, 2.487, 0, a)
    cap.glyph(star, 0, 0, 0, 0.244, 0.234, 0xffcf72, LIGHT)
    cap.block(0, 0, 1.708, 0.234, 0.847, -0.847)
  }
  p.glow(0, 2.46, 0, 3.76, 0.476, 0xffd286)
  p.light(0, 2.131, 0, 6.781, 2.117)
  const control = p.at(-1.734, 0, -3.05, Math.PI + 0.513)
  control.solid(0, 0.627, 0, 0.654, 1.267, 0.427, teal)
  control.solid(0, 1.309, 0, 0.868, 0.168, 0.675, brass)
  for (let j = -2; j <= 2; j++)
    control.box(j * 0.145, 1.417, 0, 0.137, 0.068, 0.543, j % 2 ? midnight : cream)
  interact(control, 'bayFountain', 0, 1.36, 0.249)
  const colors = [0x83dbff, 0x99ffdb, 0xffcc82, 0xfca3d7]
  for (let i = 0; i < 4; i++) {
    nearbyMotion(
      m,
      68,
      p.at(0, 0.377, 0),
      (q) => {
        for (let j = 0; j < 6; j++) {
          const stream = q.at(0, 0, 0, ((j + i * 0.25) * Math.PI) / 3)
          for (let k = 0; k < 16; k++) {
            const u = (k + 0.5) / 16
            stream.box(0, 4 * u * (1 - u), 0.962 + 1.689 * u, 0.071, 0.047, 0.122, colors[i], SPRAY)
          }
        }
      },
      (o, s) => {
        const festival = (s.wall - MIDNIGHT) / 1000
        const age = festival >= 0 && festival < SHOW ? festival : s.age('bayFountain')
        const active = age < 12 || (festival >= 0 && festival < SHOW)
        const beat = s.slow ? 0.423 : active ? age : s.t * 0.21
        const u = (1 + Math.sin(Math.PI * beat - (i * Math.PI) / 2)) / 2
        const level = active ? 1.619 + u * 3.441 : 0.569 + u * 0.954
        o.scale.y = level
        o.rotation.y = p.angle + (active ? 0.386 : 0.129) * beat
      }
    )
  }
}

function portrait(m: Motion, p: Part) {
  for (const side of [-1, 1]) {
    column(p.at(side * 3.889, 0, 0), 4.513, cherry, 0.242)
    p.solid(side * 3.119, 0.33, 0.065, 1.439, 0.66, 0.833, teal, WOOD)
    p.solid(side * 3.119, 0.794, 0.065, 1.449, 0.295, 0.858, cream, WOOD)
    p.light(side * 2.874, 2.769, 1.786, 5.87, 1.48)
  }
  p.solid(0, 4.587, 0, 8.443, 0.38, 0.413, walnut, WOOD)
  p.solid(0, 4.61, 0.188, 3.786, 1.346, 0.284, cherry)
  year(p.at(0, 4.589, 0.362), 0.128)
  festoon(p.at(-3.821, 4.36, 0), 7.641, 12, 0.672)
  interact(p, 'bayPortrait', 3.183, 0.998, 0.576)
  nearbyMotion(
    m,
    52,
    p,
    (q) => {
      for (let i = -14; i <= 14; i++) q.cube(i * 0.281, 4.826, 0.258, 0.173, i % 2 ? gold : cream, LIGHT)
      for (const side of [-1, 1])
        for (let j = 0; j <= 6; j++)
          q.glyph(star, side * 3.899, 0.433 + j * 0.59, 0.139, 0.059, 0.073, j % 2 ? gold : cream, LIGHT)
    },
    (o, s) => {
      o.visible = s.age('bayPortrait') < 30
    }
  )
}
function terraces(p: Part) {
  // Four low tiers fan out to each side of the open harbour view. Pairs
  // of benches occupy only the centre of the top row, leaving stair aisles.
  for (const side of [-1, 1]) {
    for (let j = -2; j <= 2; j++) {
      const row = p.at(0, 0, 0, side * R + j * 0.226)
      for (let k = 0; k < 4; k++) {
        const radius = 11.56 + k * 0.769
        const h = 0.193 * (k + 1)
        row.solid(0, h / 2, radius, radius * 0.228, h, 0.804, k % 2 ? oak : 0xde9f62, WOOD)
        row.box(0, h - 0.037, radius - 0.402, radius * 0.218, 0.062, 0.033, cream)
      }
      if (j % 2 === 0) bench(row.at(0, 0.772, 14.003, Math.PI), 'Seaside' + side + '_' + j)
    }
    for (const j of [-1, 1]) lamp(p.at(15.918 * side, 0, j * 6.815))
  }
}

export function square(m: Motion, world: Part) {
  const p = world.at(0, 0, 104)
  countScreen(m, p.at(11.842, 0, -9.761, -0.467))
  fountain(m, p)
  portrait(m, p.at(-11.332, 0, -8.642, 0.357))
  terraces(p)
  for (const side of [-1, 1]) {
    for (const j of [-1, 1]) {
      const q = p.at(side * 8.281, 0, j * 5.69)
      for (let k = -2; k <= 2; k++)
        q.box(k * 0.54, 0.014, 0, 0.304, 0.026, 0.293, k % 2 ? brass : teal, SOFT, Math.PI / 4)
    }
    const deck = p.at(side * 19.739, 0, 11.202)
    deck.solid(0, 0.349, 0, 1.912, 0.696, 0.918, cherry)
    deck.solid(0, 0.743, 0, 2.051, 0.162, 0.965, brass)
    for (let j = -2; j <= 2; j++) {
      deck.solid(j * 0.392, 1.041, 0, 0.261, 0.513, 0.239, j % 2 ? teal : midnight)
      deck.cube(j * 0.392, 1.313, 0, 0.156, gold, LIGHT)
    }
    deck.light(0, 1.673, 0, 4.694, 1.241)
  }
}
