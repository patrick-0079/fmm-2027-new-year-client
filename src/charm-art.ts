import type { Part } from './blocks.ts'
import { BEAM, LIGHT, NEON, SOFT, WOOD, cream, gold, oak, star, walnut } from './blocks.ts'

export const ink = 0x303355,
  green = 0x15946d,
  mint = 0x68efd3,
  blue = 0x64a9e0,
  berry = 0xf14654,
  pink = 0xff9fad,
  yellow = 0xffd360,
  purple = 0xae8be8
const tau = Math.PI * 2

export function snowBun(p: Part, col: number) {
  p.box(0, 0.158, 0, 0.342, 0.287, 0.396, cream, SOFT)
  p.box(0, 0.358, 0.064, 0.423, 0.257, 0.361, cream, SOFT)
  p.box(0, 0.256, 0.071, 0.443, 0.054, 0.376, col)
  p.cube(0, 0.333, 0.246, 0.039, pink)
  p.cube(0, 0.168, -0.179, 0.149, cream)
  for (const s of [-1, 1]) {
    p.box(s * 0.107, 0.572, 0.034, 0.107, 0.232, 0.109, cream, SOFT)
    p.box(s * 0.107, 0.566, 0.086, 0.043, 0.129, 0.031, pink)
    p.cube(s * 0.105, 0.392, 0.249, 0.054, ink)
    p.box(s * 0.127, 0.051, 0.14, 0.123, 0.096, 0.146, cream, SOFT)
    p.cube(s * 0.139, 0.332, 0.249, 0.037, col, LIGHT)
  }
}

export function holly(p: Part, stage: number) {
  if (stage === 0) {
    p.box(0, 0.318, 0, 0.109, 0.682, 0.089, walnut, BEAM)
    for (let i = 0; i < 9; i++) {
      const q = p.at(0, 0.167 + i * 0.057, 0, i * 2.419)
      q.box(0, 0.046, 0.189, 0.152, 0.079, 0.373, i % 2 ? green : 0x26644a)
      q.box(0, 0.106, 0.364, 0.094, 0.066, 0.117, green)
      q.box(0, 0.096, 0.171, 0.029, 0.018, 0.311, mint, LIGHT)
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const q = p.at(0, 0.257 + 0.07 * i, 0, i * 2.419).at(0, 0.069, 0.317)
      if (stage === 1) {
        q.cube(0, 0, 0.014, 0.089, yellow, LIGHT)
        for (const s of [-1, 1]) {
          q.cube(s * 0.064, 0, 0, 0.068, cream)
          q.cube(0, s * 0.064, 0, 0.068, pink)
        }
      } else {
        q.cube(0, 0.036, 0, 0.173, berry)
        q.cube(0.058, 0.091, 0.075, 0.048, cream, LIGHT)
      }
    }
  }
}

export function hatch(p: Part) {
  p.box(0, 0.115, 0.25, 0.342, 0.249, 0.104, 0xf2b35e, SOFT)
  p.box(0, 0.098, 0.317, 0.086, 0.052, 0.077, berry)
  for (const s of [-1, 1]) {
    p.cube(s * 0.089, 0.157, 0.308, 0.046, ink)
    for (let j = 0; j < 3; j++)
      p.box(s * (0.297 + 0.081 * j), 0.074 + 0.062 * j, 0.016, 0.125, 0.093, 0.219 - j * 0.048, cream, SOFT)
    p.box(s * 0.109, -0.143, 0, 0.047, 0.128, 0.041, oak)
    p.box(s * 0.109, -0.213, 0.051, 0.134, 0.051, 0.152, gold)
  }
  p.cube(0, 0.253, 0.176, 0.079, yellow, LIGHT)
}
export function plane(p: Part) {
  for (let i = 0; i < 12; i++) {
    const w = 0.069 + i * 0.078,
      z = 0.674 - 0.124 * i
    p.box(0, 0, z, w, 0.044, 0.136, i % 3 ? cream : 0xafd5f9, SOFT)
    p.box(0, -0.059, z, 0.052, 0.122, 0.135, blue)
    for (const s of [-1, 1]) p.box(w * 0.493 * s, 0.059, z, 0.051, 0.128, 0.141, i > 9 ? berry : mint, LIGHT)
  }
  p.box(0, 0.096, -0.437, 0.054, 0.229, 0.362, blue)
  p.glyph(star, 0, 0.154, -0.657, 0.036, 0.036, yellow, LIGHT)
}

export function leaf(p: Part) {
  for (let j = -4; j <= 4; j++) {
    const w = 0.531 - 0.102 * Math.abs(j)
    p.box(0, 0.036, 0.089 * j, w, 0.043, 0.093, j % 2 ? green : 0x5abb76)
    if (j < 3)
      for (const s of [-1, 1]) p.box(w * 0.257 * s, 0.067, 0.088 * j, 0.071, 0.029, 0.061, mint, LIGHT)
  }
  p.box(0, 0.076, 0, 0.045, 0.041, 0.91, yellow, LIGHT)
  for (const s of [-1, 1])
    for (let j = 0; j < 3; j++)
      p.box(s * j * 0.059, 0.106, 0.511 - 0.057 * j, 0.079, 0.041, 0.076, cream, NEON)
}
export function moon(p: Part, index: number) {
  for (let j = -7; j <= 7; j++) {
    const w = 0.062 * Math.sqrt(7.33 ** 2 - j ** 2)
    const y = j * 0.062
    const cut = [0.421, 0, -0.483, -1][index] * w
    p.box(0, y, 0, 2 * w, 0.063, 0.103, ink)
    p.box((w + cut) / 2, y, 0.051, w - cut, 0.061, 0.074, yellow, LIGHT)
  }
  for (let i = 0; i < 19; i++)
    p.cube(
      0.516 * Math.sin((i * tau) / 19),
      0.516 * Math.cos((i * tau) / 19),
      0,
      0.058,
      i % 3 ? mint : cream,
      LIGHT
    )
}
export function raceTrack(p: Part) {
  p.box(0, 0, -0.119, 1.53, 1.01, 0.109, ink)
  for (const h of [-0.461, -0.019, 0.457]) {
    p.box(0, h, -0.039, 1.529, 0.039, 0.091, gold)
    for (let i = 0; i < 10; i++) p.cube(-0.696 + i * 0.153, h, 0.016, 0.027, cream, NEON)
  }
  for (let i = 0; i < 16; i++) p.box(0.638, i * 0.057 - 0.413, 0, 0.104, 0.056, 0.024, i % 2 ? cream : ink)
  p.glyph(star, 0, 0.571, 0, 0.046, 0.051, yellow, LIGHT)
}

export function pony(p: Part, col: number) {
  p.box(0, 0, 0, 0.31, 0.162, 0.127, col, SOFT)
  p.box(0.122, 0.116, 0, 0.083, 0.153, 0.129, col, SOFT)
  p.box(0.166, 0.17, 0, 0.151, 0.091, 0.111, col, SOFT)
  p.cube(0.131, 0.176, 0.059, 0.044, ink)
  p.box(0.084, 0.151, 0, 0.031, 0.169, 0.129, cream)
  p.cube(0.104, 0.233, 0, 0.051, gold)
  p.box(-0.181, 0.029, 0, 0.071, 0.146, 0.074, cream)
  p.box(-0.039, 0.081, 0, 0.113, 0.057, 0.139, cream)
  for (const s of [-1, 1]) {
    p.box(s * 0.11, -0.101, 0, 0.052, 0.101, 0.064, col)
    p.box(s * 0.11, -0.152, 0, 0.073, 0.031, 0.073, ink)
  }
}
export function mandala(p: Part, index: number) {
  const n = [6, 8, 12][index]
  const colors = [
    [berry, yellow, pink],
    [mint, blue, cream],
    [purple, pink, blue],
  ][index]
  for (let i = 0; i < n; i++) {
    const angle = (i * tau) / n
    for (let j = 0; j < 8; j++) {
      const d = 0.077 + j * 0.076
      const a = angle + Math.sin((Math.PI * j) / 7) * 0.117
      const side = 0.047 + 0.047 * Math.sin((Math.PI * j) / 7)
      p.cube(d * Math.cos(a), d * Math.sin(a), 0.017 * j, side, colors[j % 3], j % 3 === 1 ? NEON : SOFT)
      if (j > 2 && j < 6)
        p.cube(
          d * Math.cos(2 * angle - a),
          d * Math.sin(2 * angle - a),
          0.011 * j,
          0.069,
          colors[(j + 1) % 3],
          LIGHT
        )
    }
  }
  p.glyph(star, 0, 0, 0.168, 0.043, 0.059, cream, LIGHT)
}
export function marker(p: Part) {
  p.box(0, 0.811, 0, 0.061, 1.622, 0.059, oak, BEAM)
  p.box(0, 0.179, 0, 0.328, 0.343, 0.361, walnut, WOOD)
  p.box(0, 1.533, 0, 0.466, 0.582, 0.455, yellow, LIGHT)
  for (const y of [1.232, 1.854]) p.box(0, y, 0, 0.532, 0.094, 0.521, berry)
  p.glyph(star, 0, 2.147, 0, 0.071, 0.103, yellow, NEON)
}
export function needle(p: Part) {
  for (let i = 0; i < 6; i++) {
    const w = 0.216 - 0.032 * i
    p.box(0, 0.088 + i * 0.059, 0.019, w, 0.061, 0.054, berry)
    p.box(0, -0.088 - i * 0.059, 0.019, w, 0.061, 0.054, mint, LIGHT)
  }
  p.cube(0, 0.433, 0.039, 0.077, yellow, LIGHT)
  p.cube(0, 0, 0.059, 0.109, cream, NEON)
}
export function dial(p: Part) {
  for (let j = -7; j <= 7; j++) {
    const w = 0.146 * Math.sqrt(7.388 ** 2 - j ** 2)
    p.box(0, 0.073 * j, 0, w, 0.074, 0.103, ink)
  }
  for (let k = 0; k < 24; k++) {
    const a = (k * tau) / 24
    p.cube(
      0.542 * Math.cos(a),
      0.542 * Math.sin(a),
      0,
      k % 6 ? 0.059 : 0.109,
      k % 6 ? gold : yellow,
      k % 6 ? SOFT : LIGHT
    )
  }
}
