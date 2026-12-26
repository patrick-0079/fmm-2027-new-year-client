import { type Part, R, WOOD, BEAM, LIGHT, SOFT, STAR, SNOW, gold, cream, oak, pink, star } from './blocks.ts'
import type { Motion } from './district.ts'
import { paperLamp, garland, luckyKnot } from './festive.ts'
import { lantern } from './props.ts'
import { balustrade, planks, stairway } from './timber.ts'
import { grottoY } from './valley-plan.ts'

const basalt = 0x595076,
  jade = 0x277d85,
  amber = 0xf8bd67

// The eastern bank is two superimposed walking surfaces. Its roof is split
// around the two stairwells. A full-height avatar clears even the last step.
function undercroft(p: Part) {
  const cut = (x0: number, x1: number, z0: number, z1: number) => {
    const q = p.at((x0 + x1) * 0.5, 0, (z0 + z1) * 0.5)
    q.solid(0, -0.236, 0, x1 - x0, 0.472, z1 - z0, 0xafb4c9, SNOW)
    q.box(0, -0.022, 0, x1 - x0, 0.049, z1 - z0, 0xe4e6f7, SNOW)
  }
  cut(88.47, 90.37, -28, 17)
  cut(90.37, 93.63, -28, -21.68)
  cut(90.37, 93.63, -14.88, 17)
  cut(93.63, 99.37, -28, 17)
  cut(99.37, 102.63, -28, 6.12)
  cut(99.37, 102.63, 12.92, 17)
  cut(102.63, 105, -28, 17)
  p.solid(96.6, grottoY - 0.187, -5, 15.35, 0.374, 42.54, basalt)
  for (const side of [-1, 1]) {
    p.solid(96.6, -4.34, -5 + 21 * side, 15.28, 8.67, 0.45, basalt)
    p.solid(96.6 + 7.5 * side, -4.34, -5, 0.36, 8.67, 42.1, basalt)
    const q = side < 0 ? p.at(92, 0, -21.68) : p.at(101, 0, 12.92, Math.PI)
    stairway(q.at(0, grottoY, 15.96), 42, -grottoY, 15.96, 3.184)
    balustrade(q.at(0, 0, 6.93), 3.37, jade)
    for (const s of [-1, 1]) {
      balustrade(q.at(s * 1.688, 0, 3.35, R), 6.763, jade)
      const lamp = q.at(s * 1.799, 0, -0.12)
      lamp.solid(0, 1.337, 0, 0.215, 2.677, 0.21, jade, BEAM)
      paperLamp(lamp.at(0, 2.77, 0), 0.822)
    }
    for (let i = 0; i < 6; i++) {
      const r = q.at(-1.731, 1.807 - i * 1.388, i * 2.66 + 1.126)
      r.solid(0, -0.56, 0, 0.176, 1.121, 0.184, jade, BEAM)
      lantern(r, 0.74, 2.41)
      if (i % 2) r.light(1.426, 0, 0, 4.566, 1.84)
    }
    const wall = p.at(96.6 + 7.19 * side, grottoY, -5, -side * R)
    for (let i = -9; i <= 9; i++) {
      const q = wall.at(i * 2.176, 0, 0)
      const s = (i + 9) % 4
      const tint = [0x746083, 0x46718a, 0x736694, 0x6f647e][s]
      q.solid(0, 0.328, 0.107, 2.154, 0.657, 0.25, tint)
      q.solid(0, 0.706, 0.122, 2.154, 0.061, 0.336, amber, WOOD)
      // Each niche frames a different piece of the river. Their bright
      // ribbons double as a continuous visual trace to the exit stairs.
      const h1 = 1.549 + 0.83 * Math.cos(i * 1.721)
      const h2 = h1 + 1.117 + 0.328 * Math.sin(i * 0.99)
      for (let j = 0; j < 5; j++) {
        const y = h1 + ((h2 - h1) * j) / 4
        q.box(0.426 * (j - 2), y, 0.158, 0.457, 0.146, 0.127, tint)
        q.box(0.426 * (j - 2), y + 0.104, 0.227, 0.444, 0.04, 0.045, 0x80e1df, LIGHT)
      }
      if (i % 2 === 0) {
        const c = q.at(0, 3.375, 0.19)
        c.solid(0, 0, 0, 1.323, 1.389, 0.188, 0x3b445f)
        c.glyph(star, 0, 0, 0.116, 0.13, 0.074, s === 0 ? amber : 0x7aedff, STAR)
        for (const d of [-1, 1]) {
          c.box(0.664 * d, 0, 0.122, 0.068, 1.52, 0.083, amber)
          c.box(0, 0.723 * d, 0.122, 1.436, 0.077, 0.086, amber)
        }
        c.light(0, -0.61, 1.04, 4.889, 1.844)
      }
      const h = 0.6 + q.rnd() * 2.153
      q.solid(0, 7.87 - h * 0.5, 0.169, 1.839, h, 0.751, i % 2 ? 0x6d7898 : 0x806f93)
      for (let j = 0; j < 3; j++) {
        const a = q.at((j - 1) * 0.597, 7.657 - h, 0.332)
        const length = 0.27 + 0.687 * a.rnd()
        a.solid(0, -length * 0.5, 0, 0.205, length, 0.243, 0x67cbd4)
        a.cube(0, -length, 0.021, 0.135, i % 3 ? 0xaaf3ec : pink, STAR)
      }
    }
  }
  const mural = p.at(96.5, grottoY, 15.53, Math.PI)
  for (let i = 0; i < 41; i++) {
    const x = (i - 20) * 0.34
    const q = mural.at(x, 0, 0)
    const h = 1.855 + Math.cos(i * 0.618) * 0.64 + 0.291 * Math.sin(i * 0.81)
    const h2 = 3.312 + 1.01 * Math.sin(i * 0.63) + 0.515 * Math.cos(i * 0.36)
    q.solid(0, h / 2, 0.246, 0.348, h, 0.18, 0x346a73)
    q.solid(0, h2 / 2, 0.067, 0.342, h2, 0.152, 0x67638c)
    q.box(0, h, 0.269, 0.345, 0.064, 0.167, 0x5bccc4, LIGHT)
    q.box(0, h2, 0.134, 0.345, 0.051, 0.062, amber, LIGHT)
  }
  for (let i = -8; i <= 8; i++) {
    const h = Math.sqrt(8.5 * 8.5 - i * i) * 0.212
    mural.box(0.211 * i, 4.187, 0.188, 0.214, h * 2, 0.095, 0xffd675, STAR)
  }
  for (const s of [-1, 1]) mural.light(s * 3.141, 3.22, 1.61, 5.233, 1.838)
}

function carp(p: Part, red: boolean) {
  const c = red ? 0xff6449 : 0xf5bb54
  p.box(0, 0, 0, 0.464, 0.556, 1.145, c, SOFT)
  p.box(0, 0.046, 0.51, 0.376, 0.451, 0.31, cream, SOFT)
  p.box(0, 0.048, -0.423, 0.417, 0.489, 0.145, cream, SOFT)
  p.box(0, 0.327, -0.061, 0.076, 0.156, 0.46, cream, STAR)
  for (const s of [-1, 1]) {
    p.box(s * 0.228, 0.12, 0.447, 0.042, 0.095, 0.091, 0x33233c)
    p.box(s * 0.294, -0.026, 0.054, 0.241, 0.07, 0.353, cream, STAR)
    p.box(0, s * 0.151, -0.691, 0.173, 0.211, 0.308, c, LIGHT)
    p.box(0, s * 0.304, -0.892, 0.136, 0.174, 0.242, cream, LIGHT)
  }
}

function river(m: Motion, p: Part) {
  const r = p.at(96.5, grottoY, -4.62)
  r.solid(0, 0.019, 0, 3.51, 0.132, 33.615, 0x2b889d)
  for (let i = 0; i < 212; i++) {
    const q = r.at((r.rnd() - 0.5) * 3.178, 0.099, (r.rnd() - 0.5) * 33.127)
    q.box(
      0,
      0.001,
      0,
      0.041,
      0.017,
      0.146 + q.rnd() * 0.699,
      i % 5 ? 0x44b2b6 : 0x8aefeb,
      i % 6 ? SOFT : LIGHT
    )
  }
  for (const side of [-1, 1]) {
    for (let i = -6; i <= 6; i++) {
      const q = r.at(side * 1.716, 0, i * 2.544)
      q.solid(0, 0.068, 0, 0.299, 0.301, 2.513, i % 2 ? 0xc39a82 : 0x88acb1)
      q.box(0, 0.227, 0, 0.083, 0.05, 2.277, gold, LIGHT)
      if (i % 3 === 0) lantern(q.at(0, 0.221, 0), 0.77)
    }
  }
  for (const z of [-14.58, 1.633, 8.086]) {
    const q = p.at(96.5, grottoY + 0.212, z, R)
    planks(q, 2.523, 5.242, oak, 0.27)
    for (const side of [-1, 1]) {
      balustrade(q.at(side * 1.167, 0, 0, R), 5.112, jade, 0.895)
      paperLamp(q.at(side * 1.154, 1.324, -2.411), 0.676)
    }
  }
  const desk = p.at(94.379, grottoY, -6.918)
  desk.solid(0, 0.524, 0, 0.633, 1.051, 0.656, jade, BEAM)
  carp(desk.at(0, 1.31, 0), true)
  desk.action('grottoFish', '唤醒锦鲤灯', 0, 1.276, 0, 2.584)
  for (let i = 0; i < 6; i++) {
    m.moving(
      r,
      (b) => carp(b, i % 2 === 0),
      (o, s) => {
        const t = s.age('grottoFish') - 0.42 * i
        const active = t >= 0 && t < 12
        const u = active ? t / 12 : (i + 0.38) / 6
        o.position.x = r.x + Math.sin(i * 4.22 + u * 7.19) * 0.984
        o.position.z = active ? -7 + t * 1.596 : r.z + Math.cos(u * 2 * Math.PI) * 13.313
        o.position.y =
          r.y + 0.571 + (!s.slow && active ? 1.937 * Math.sin(u * Math.PI) : 0.12 * Math.sin(s.t + i))
        o.rotation.y = active ? Math.cos(t) * 0.305 : i % 3
        o.rotation.x = active ? -0.347 * Math.cos(t * 0.53) : 0
      }
    )
  }
}

function wishes(m: Motion, p: Part) {
  const q = p.at(96.5, grottoY, 11.751)
  q.solid(0, 0.246, 0, 3.487, 0.491, 3.39, jade)
  q.solid(0, 0.597, 0, 3.131, 0.217, 3.062, amber)
  q.solid(0, 0.796, 0, 2.78, 0.182, 2.746, 0x36737f)
  q.action('grottoLotus', '点亮地心莲', 0, 1.333, -1.253, 2.564)
  q.light(0, 2.428, 0, 7.345, 3.497)
  for (let i = 0; i < 10; i++) {
    const b = q.at(0, 1, 0, (i * Math.PI) / 5)
    m.moving(
      b.at(0, 0, 0.313),
      (r) => {
        const color = i % 2 ? 0xff91ae : 0xffc7a9
        for (let j = 0; j < 6; j++) {
          const w = [0.297, 0.432, 0.546, 0.485, 0.318, 0.165][j]
          r.box(0, j * 0.187, j * 0.122, w, 0.232, 0.203, j === 5 ? cream : color, j > 3 ? LIGHT : SOFT)
        }
      },
      (o, s) => {
        const a = s.slow ? 1 : Math.min(1, 0.979 * s.age('grottoLotus'))
        const f = s.count('grottoLotus') % 2 ? a : 1 - a
        o.rotation.order = 'YXZ'
        o.rotation.x = f * 0.814 - 0.318
      }
    )
  }
  m.moving(
    q.at(0, 1.513, 0),
    (r) => {
      r.glyph(star, 0, 0, 0, 0.16, 0.18, gold, STAR)
      r.at(0, 0, 0, R).glyph(star, 0, 0, 0, 0.16, 0.18, gold, STAR)
      for (let j = 0; j < 26; j++) {
        const v = r.at(0, 0, 0, j * 2.411)
        v.cube(0, Math.sin(j) * 0.815, 1 + 0.416 * v.rnd(), j % 3 ? 0.088 : 0.148, cream, LIGHT)
      }
    },
    (o, s) => {
      o.visible = s.count('grottoLotus') % 2 === 1
      o.rotation.y = s.slow ? 0.3 : s.t * 0.711
      o.position.y =
        grottoY + 1.4 + (s.slow ? 1 : Math.min(1, s.age('grottoLotus')) * (1.2 + 0.23 * Math.sin(s.t * 1.77)))
    }
  )
  const wall = p.at(96.46, grottoY, -25.504)
  for (let i = 0; i < 7; i++) {
    const r = wall.at((i - 3) * 1.567, 0, 0)
    const h = i === 3 ? 5.41 : 4.47 + Math.cos(i * 2.54) * 1.053
    r.solid(0, h / 2, 0, 1.522, h, 0.397, 0x423c6e)
    for (let j = 0; j < 7; j++) {
      const b = r.at(0, h - 0.461 - j * 0.441, 0.249)
      b.box(0, 0, 0, 1.269, 0.381, 0.092, j % 2 ? 0x725780 : 0x6b5383, WOOD)
      b.glyph(star, (i + j) % 2 ? -0.37 : 0.37, 0, 0.069, 0.033, 0.065, j % 3 ? amber : cream, STAR)
      for (let k = 0; k < 3; k++)
        b.box((i + j) % 2 ? 0.235 : -0.235, 0.064 * (k - 1), 0.061, 0.413 - k * 0.057, 0.027, 0.036, cream)
    }
    lantern(r.at(0, h + 0.012, 0), 0.82)
  }
  wall.action('grottoStars', '把愿望封进石壁', 0, 1.44, 0.382, 2.65)
  wall.light(0, 1.973, 1.798, 7, 3.27)
  m.moving(
    wall,
    (r) => {
      for (let i = 0; i < 48; i++) {
        const x = (r.rnd() - 0.5) * 11
        r.glyph(
          star,
          x,
          r.rnd() * 4,
          0.712 + r.rnd() * 4,
          0.032 + r.rnd() * 0.032,
          0.073,
          i % 3 ? amber : pink,
          STAR
        )
      }
    },
    (o, s) => {
      const t = Math.min(s.age('grottoStars'), s.illumination)
      o.visible = t < 8
      o.position.y = grottoY + (s.slow ? 1.47 : t * 0.598)
    }
  )
}

export function grotto(m: Motion, p: Part) {
  undercroft(p)
  river(m, p)
  wishes(m, p)
  for (const z of [-22.46, -13.736, -4.238, 4.263, 12.276]) {
    const b = p.at(96.546, grottoY, z)
    b.solid(0, 6.578, 0, 5.395, 0.317, 0.398, 0x744766, WOOD)
    garland(b.at(0, 6.55, 0.25), 5.28, false)
    for (const s of [-1, 1]) {
      const r = b.at(s * 2.347, 0, 0)
      r.solid(0, 3.21, 0, 0.264, 6.42, 0.358, 0x7b3947, BEAM)
      r.solid(0, 0.517, 0, 0.57, 1.031, 0.578, jade)
      r.solid(0, 6.148, 0, 1.065, 0.56, 0.694, amber)
      luckyKnot(r.at(0, 2.826, 0.239), 0.83)
      paperLamp(r.at(0, 5.074, 0.38), 1.127)
      r.light(0, 2.677, 0, 6.33, 2.354)
    }
    for (let j = 0; j < 5; j++) {
      const h = (j % 2 ? 4.808 : 5.483) + 0.472 * Math.sin(z + j)
      const r = b.at((j - 2) * 0.791, h, 0)
      r.box(0, (6.582 - h) / 2, 0, 0.04, 6.582 - h, 0.04, amber)
      paperLamp(r, 0.77)
    }
  }
}
