import * as T from 'three'
import { type Part, LIGHT, NEON, SOFT, WOOD, model, cream, gold, star, walnut } from './blocks.ts'
import type { Trinket } from './core/passport.ts'

const ink = 0x293254,
  mint = 0x55ddcc,
  butter = 0xffda63,
  coral = 0xed5157,
  blush = 0xff9caa,
  iris = 0x9491ef,
  aqua = 0x78caef

function rabbit(p: Part) {
  p.box(0, 0.204, 0, 0.357, 0.358, 0.331, cream, SOFT)
  p.box(0, 0.222, 0.149, 0.214, 0.252, 0.074, butter, LIGHT)
  p.box(0, 0.317, 0, 0.401, 0.081, 0.406, coral, SOFT)
  p.box(-0.147, 0.261, 0.183, 0.093, 0.207, 0.051, coral, SOFT)
  p.cube(0.073, 0.282, 0.222, 0.069, gold)
  p.box(0, 0.489, 0.026, 0.465, 0.29, 0.399, cream, SOFT)
  p.box(0, 0.608, 0.022, 0.39, 0.127, 0.323, cream, SOFT)
  p.cube(0, 0.449, 0.233, 0.044, blush)
  p.cube(0, 0.262, -0.205, 0.146, cream)
  for (const s of [-1, 1]) {
    p.box(s * 0.135, 0.061, 0.057, 0.135, 0.107, 0.247, cream, SOFT)
    p.box(s * 0.211, 0.195, 0.094, 0.087, 0.156, 0.119, cream, SOFT)
    p.box(0.111 * s, 0.51, 0.231, 0.053, 0.069, 0.034, ink)
    p.box(0.148 * s, 0.448, 0.231, 0.063, 0.029, 0.024, blush)
    p.cube(0.109 * s, 0.525, 0.249, 0.019, cream, LIGHT)
  }
  p.box(0, 0.339, 0.218, 0.089, 0.091, 0.054, butter, NEON)
}
function ears(p: Part) {
  for (const s of [-1, 1]) {
    p.box(s * 0.123, 0.138, 0, 0.116, 0.321, 0.119, cream, SOFT)
    p.box(s * 0.123, 0.161, 0.054, 0.057, 0.228, 0.032, blush, LIGHT)
    p.box(s * 0.123, 0.321, 0, 0.084, 0.071, 0.077, cream)
  }
  p.box(0.136, 0.23, 0.069, 0.153, 0.044, 0.056, coral)
  p.cube(0.191, 0.233, 0.092, 0.061, butter, NEON)
}

function koi(p: Part, body: number, fin: number) {
  for (let i = 0; i <= 9; i++) {
    const u = i / 9,
      z = (4 - i) * 0.074
    const w = 0.107 + 0.199 * Math.sin(Math.PI * (0.16 + u * 0.833))
    const r = p.at(0, 0, z)
    r.box(0, 0, 0, w * 0.677, w, 0.078, i % 4 === 1 ? cream : body, SOFT)
    r.box(0, -0.414 * w, 0, w * 0.622, 0.223 * w, 0.082, cream, LIGHT)
    if (i > 2 && i < 8) r.box(0, w * 0.52, 0, 0.037, 0.073, 0.083, fin)
    if (i > 2 && i < 7)
      for (const s of [-1, 1]) {
        r.cube(s * w * 0.336, 0.034 * (i % 2), 0.014, 0.041, gold, NEON)
        if (i > 3) r.box(s * w * 0.451, -0.047, 0, w * 0.403, 0.048, 0.083, fin, SOFT)
      }
  }
  for (const s of [-1, 1]) {
    p.cube(s * 0.079, 0.04, 0.242, 0.081, cream)
    p.cube(s * 0.106, 0.048, 0.255, 0.043, ink)
    p.box(s * 0.044, -0.071, 0.314, 0.016, 0.116, 0.019, butter, LIGHT)
  }
  p.box(0, 0, 0.338, 0.137, 0.094, 0.042, gold)
  p.box(0, 0, 0.365, 0.076, 0.044, 0.019, coral)
}
function tail(p: Part, fin: number) {
  for (const s of [-1, 1])
    for (let j = 0; j < 5; j++) {
      p.box(
        0,
        s * (0.021 + j * 0.024),
        -0.036 - j * 0.054,
        0.044,
        0.068,
        0.066,
        j > 3 ? cream : fin,
        j === 4 ? LIGHT : SOFT
      )
    }
}
function lanternFish(p: Part, body: number, fin: number) {
  koi(p, body, fin)
  tail(p.at(0, 0, -0.355), fin)
  p.box(0, -0.184, -0.014, 0.117, 0.126, 0.121, butter, NEON)
  p.box(0, -0.257, -0.014, 0.027, 0.065, 0.029, walnut)
  for (let j = -1; j <= 1; j++) p.box(j * 0.025, -0.323, -0.015, 0.016, 0.102, 0.018, j ? coral : gold)
}
function starShoes(p: Part) {
  p.box(0, -0.137, 0, 0.676, 0.071, 0.329, ink, SOFT)
  p.box(0, -0.095, 0, 0.688, 0.057, 0.339, butter, NEON)
  p.box(0, -0.043, 0, 0.654, 0.118, 0.318, iris, SOFT)
  p.box(-0.122, 0.061, 0, 0.379, 0.146, 0.333, iris, SOFT)
  p.box(-0.155, 0.191, 0, 0.294, 0.176, 0.307, 0x527db2, SOFT)
  p.box(-0.155, 0.277, 0, 0.332, 0.079, 0.341, cream, SOFT)
  for (let i = 0; i < 3; i++) p.box(0.041 + i * 0.043, 0.143 - i * 0.049, 0, 0.055, 0.051, 0.326, cream)
  p.glyph(star, -0.108, 0.071, 0.169, 0.034, 0.053, butter, NEON)
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      p.box(-0.267 - 0.054 * i, 0.041 * i - 0.028, s * 0.126, 0.092, 0.062, 0.066, i % 2 ? aqua : mint, LIGHT)
    }
}

function wand(p: Part) {
  p.box(0, -0.19, 0, 0.052, 0.67, 0.051, walnut, WOOD)
  for (let j = 0; j < 5; j++) p.box(0, -0.469 + 0.047 * j, 0, 0.078, 0.047, 0.074, j % 2 ? coral : cream)
  p.box(0, 0.067, 0.037, 0.194, 0.041, 0.119, brass)
  p.box(0, 0.124, 0.062, 0.114, 0.107, 0.177, brass)
  p.cube(0, -0.547, 0, 0.079, butter, NEON)
}
const brass = 0xeaa64d
function wheel(p: Part) {
  const palette = [coral, mint, iris, butter]
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 5; j++) {
      const a = i * Math.PI * 0.5
      // Folded flaps step forwards over the next blade, so the reverse
      // remains recognisably a pinwheel in a mirror or a tripod portrait.
      const w = 0.042 + j * 0.032,
        u = 0.048 + j * 0.054
      p.box(
        Math.sin(a) * u + Math.cos(a) * w * 0.45,
        Math.cos(a) * u - Math.sin(a) * w * 0.45,
        j * 0.009,
        i % 2 ? 0.063 : w,
        i % 2 ? w : 0.063,
        0.043,
        j === 4 ? cream : palette[i],
        j === 4 ? LIGHT : SOFT
      )
    }
  p.cube(0, 0, 0.041, 0.114, brass)
  p.glyph(star, 0, 0, 0.113, 0.019, 0.034, butter, NEON)
}
function canopy(p: Part) {
  for (let i = 0; i < 16; i++) {
    const q = p.at(0, 0, 0, (i * Math.PI) / 8)
    for (let j = 0; j < 4; j++) {
      const r = 0.135 + 0.156 * j
      q.box(0, 0.391 - 0.025 * j * j, r, 0.392 * r + 0.054, 0.089, 0.207, i % 2 ? iris : aqua, SOFT)
    }
    q.box(0, 0.054, 0.638, 0.247, 0.124, 0.14, i % 2 ? iris : mint, SOFT)
    q.box(0, -0.019, 0.633, 0.25, 0.049, 0.134, i % 2 ? cream : mint, LIGHT)
    if (i % 4 === 0) q.cube(0, 0.323, 0.563, 0.063, butter, NEON)
  }
  p.box(0, 0.427, 0, 0.291, 0.127, 0.286, iris)
  p.cube(0, 0.554, 0, 0.137, butter, LIGHT)
  for (const s of [-1, 1]) {
    p.cube(0.132 * s, 0.191, 0.699, 0.073, ink)
    p.box(0.224 * s, 0.13, 0.641, 0.097, 0.043, 0.062, blush)
  }
  p.box(0, 0.111, 0.739, 0.079, 0.038, 0.037, cream, LIGHT)
}
function jellyThreads(p: Part) {
  for (let j = 0; j < 13; j++) {
    const q = p.at(0, 0, 0, ((j + 2) * Math.PI) / 8)
    const h = 0.349 + 0.114 * (j % 3)
    q.box(0, -h / 2, 0.668, 0.033, h, 0.032, j % 2 ? aqua : iris)
    q.cube(0, -h, 0.668, 0.079, j % 2 ? blush : mint, LIGHT)
    q.cube(0, -h - 0.087, 0.668, 0.042, cream, NEON)
  }
}

function cover(p: Part) {
  p.box(0, -0.028, 0, 0.807, 0.094, 0.537, ink, WOOD)
  p.box(0, 0.027, 0, 0.763, 0.059, 0.494, cream)
  for (const s of [-1, 1]) {
    p.box(0.323 * s, 0.058, 0.014, 0.031, 0.014, 0.468, coral)
    p.box(0.389 * s, -0.024, 0, 0.059, 0.084, 0.551, iris)
    p.box(0.218 * s, 0.064, 0.216, 0.173, 0.021, 0.032, brass)
  }
  p.box(0, 0.039, 0, 0.073, 0.079, 0.543, brass)
  p.box(0.083, 0.038, 0.247, 0.066, 0.019, 0.157, coral)
  p.glyph(star, 0, -0.02, 0.289, 0.022, 0.038, butter, LIGHT)
}
function page(p: Part) {
  p.box(0.183, 0.007, 0, 0.374, 0.031, 0.484, cream)
  for (let j = 0; j < 4; j++) {
    p.box(0.163, 0.029, -0.108 + j * 0.074, j === 3 ? 0.134 : 0.187, 0.021, 0.017, iris)
    p.box(0.154, -0.016, 0.1 - j * 0.076, j === 0 ? 0.102 : 0.211, 0.014, 0.031, j % 2 ? aqua : mint)
  }
  p.box(0.306, 0.006, 0.157, 0.056, 0.058, 0.077, brass)
}
function whale(p: Part) {
  for (let i = 0; i < 11; i++) {
    const t = i / 10,
      w = 0.109 + Math.sin((0.157 + 0.839 * t) * Math.PI) * 0.301
    const y = 0.149 * t ** 3,
      z = 0.317 - i * 0.067
    const r = p.at(0, y, z)
    r.box(0, 0, 0, w, w * 0.642, 0.074, i % 3 ? 0x548dbb : 0x62acd4, SOFT)
    r.box(0, w * 0.314, 0, w * 0.787, w * 0.177, 0.073, aqua, SOFT)
    r.box(0, -w * 0.294, 0, w * 0.816, w * 0.21, 0.076, cream)
    if (i >= 4 && i < 7) for (const s of [-1, 1]) r.box(0.516 * s * w, -0.047, 0, 0.22, 0.073, 0.074, iris)
  }
  for (const s of [-1, 1]) {
    p.cube(s * 0.187, 0.017, 0.182, 0.073, ink)
    p.cube(s * 0.219, 0.027, 0.194, 0.021, cream, LIGHT)
    for (let j = 0; j < 4; j++)
      p.box(s * (0.047 + 0.041 * j), 0.181 + 0.022 * j, -0.366 - 0.043 * j, 0.067, 0.05, 0.117, aqua, SOFT)
  }
  p.glyph(star, 0, 0.208, 0.079, 0.024, 0.056, butter, LIGHT)
}

export function trinketRig(id: Trinket, material: T.Material) {
  const root = new T.Group()
  root.name = 'trinket-' + id
  const add = (build: (p: Part) => void) => {
    const mesh = model(material, build)
    root.add(mesh)
    return mesh
  }
  switch (id) {
    case 'hare':
      add(rabbit)
      add(ears)
      break
    case 'kite':
      add((p) => koi(p, coral, butter))
      add((p) => tail(p, coral))
      add((p) => p.box(0, 0, 0, 0.017, 1, 0.017, cream))
      break
    case 'fish':
      add((p) => lanternFish(p, mint, iris))
      add((p) => lanternFish(p, coral, butter))
      break
    case 'comet':
      add(starShoes)
      break
    case 'wheel':
      add(wand)
      add(wheel)
      break
    case 'jelly':
      add(canopy)
      add(jellyThreads)
      break
    case 'whale':
      add(cover)
      add(page)
      add(whale)
      break
  }
  return root
}
