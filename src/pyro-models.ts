import { type Part, BEAM, WOOD, LIGHT, SOFT, gold, cream, walnut, pine, star, heart } from './blocks.ts'
import type { Display, Launcher } from './inventory.ts'

export const platforms = {
  fan: { w: 0.564, d: 0.238, height: 0.597, clear: 4.25 },
  lotus: { w: 0.439, d: 0.439, height: 0.31, clear: 3.44 },
  waterfall: { w: 1.022, d: 0.194, height: 2.05, clear: 2.36 },
  pinwheel: { w: 0.61, d: 0.256, height: 1.476, clear: 2.63 },
  spiral: { w: 0.328, d: 0.328, height: 0.427, clear: 4.87 },
} as const
const aqua = 0x34c7cc,
  rose = 0xff7193,
  violet = 0x7953c3,
  ink = 0x3d436a,
  ruby = 0xeb4354

export function launcherModel(p: Part, id: Launcher) {
  const colour = id === 'stardust' ? violet : id === 'meteor' ? 0x207cba : rose
  p.box(0, 0.021, 0, 0.095, 0.403, 0.094, ink, BEAM)
  for (const y of [-0.171, 0.08, 0.121]) p.box(0, y, 0, 0.121, 0.034, 0.122, gold)
  if (id === 'stardust') {
    p.box(0, 0.277, 0, 0.089, 0.34, 0.086, colour, SOFT)
    p.glyph(star, 0, 0.487, 0, 0.052, 0.105, gold, LIGHT)
    for (const s of [-1, 1]) {
      p.glyph(star, 0, 0.487, s * 0.059, 0.035, 0.032, cream, LIGHT)
      p.cube(0, 0.49, s * 0.084, 0.073, 0x87feff, LIGHT)
      p.box(0.081 * s, 0.254, 0, 0.068, 0.062, 0.081, rose)
      p.box(0.142 * s, 0.288, 0, 0.059, 0.059, 0.047, cream)
    }
  } else {
    const r = id === 'confetti' ? 0.212 : 0.177
    p.box(0, 0.327, 0, r, 0.407, r, colour, WOOD)
    for (let i = 0; i < 6; i++) {
      p.box(0, 0.125 + i * 0.074, 0, r + 0.012, 0.025, r + 0.012, i % 2 ? gold : cream)
      p.box((i - 2.5) * 0.026, 0.158 + i * 0.069, r * 0.51, 0.051, 0.054, 0.011, i % 2 ? aqua : violet, LIGHT)
    }
    p.box(0, 0.545, 0, r + 0.048, 0.069, r + 0.048, ink)
    p.box(0, 0.588, 0, r + 0.032, 0.022, r + 0.032, gold)
    p.box(0, 0.603, 0, r * 0.74, 0.019, r * 0.74, 0x342638)
    if (id === 'meteor') {
      for (const k of [-1, 1]) p.box(k * 0.116, 0.212, 0, 0.071, 0.194, 0.072, aqua, SOFT)
      p.cube(0, 0.614, 0, 0.071, 0x9efffa, LIGHT)
    } else
      for (let i = -1; i <= 1; i++)
        p.box(i * 0.042, 0.62, 0.018 * i, 0.032, 0.084 - 0.03 * i, 0.031, [aqua, rose, violet][i + 1], LIGHT)
  }
}

// The loop spins around a pin in the upright frame. The legs never rotate.
export function flowerWheel(p: Part, s = 1) {
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18
    p.cube(0.476 * s * Math.cos(a), 0.476 * s * Math.sin(a), 0, 0.092 * s, i % 3 ? ruby : gold, WOOD)
    if (i % 3 === 0)
      p.cube(0.477 * s * Math.cos(a), 0.477 * s * Math.sin(a), 0.059 * s, 0.058 * s, cream, LIGHT)
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    for (let j = 1; j < 6; j++)
      p.cube(0.081 * s * j * Math.cos(a), 0.081 * s * j * Math.sin(a), 0, 0.093 * s, i % 2 ? gold : 0xf7893d)
    p.cube(0.417 * s * Math.cos(a), 0.417 * s * Math.sin(a), 0.041 * s, 0.128 * s, i % 2 ? rose : gold)
  }
  p.cube(0, 0, 0.045 * s, 0.225 * s, gold)
  p.glyph(heart, 0, 0, 0.166 * s, 0.024 * s, 0.024 * s, ruby, LIGHT)
}

export function displayModel(p: Part, id: Display, s = 1) {
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    k = WOOD,
    a = 0
  ) => p.box(s * x, s * y, s * z, s * w, s * h, s * d, c, k, a)
  if (id === 'fan') {
    box(0, 0.066, 0, 1.11, 0.132, 0.437, ink)
    for (let i = -3; i <= 3; i++) {
      const y = 0.329 - 0.024 * Math.abs(i)
      box(i * 0.14, y, 0, 0.136, 2 * y - 0.11, 0.213, [0x306598, aqua, 0x3f987c, gold][3 - Math.abs(i)])
      box(i * 0.14, 2 * y - 0.083, 0, 0.14, 0.041, 0.218, cream)
      box(i * 0.14, 2 * y - 0.049, 0, 0.107, 0.027, 0.12, gold, LIGHT)
    }
    box(0, 0.23, 0.13, 0.913, 0.069, 0.047, gold)
  } else if (id === 'lotus') {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      for (let j = 0; j < 3; j++) {
        const u = 0.136 + j * 0.102
        box(
          u * Math.sin(a),
          0.069 + j * 0.082,
          u * Math.cos(a),
          0.203,
          0.142,
          0.183,
          [0x31735a, ruby, rose][j],
          SOFT,
          a
        )
      }
    }
    box(0, 0.143, 0, 0.293, 0.263, 0.295, gold, LIGHT)
  } else if (id === 'waterfall') {
    for (const side of [-1, 1]) {
      box(0.823 * side, 0.068, 0, 0.362, 0.136, 0.379, walnut)
      box(0.823 * side, 1.018, 0, 0.124, 1.927, 0.118, 0x28779d, BEAM)
      for (const y of [0.26, 1.53, 1.88]) box(0.823 * side, y, 0, 0.165, 0.073, 0.16, gold)
    }
    box(0, 1.902, 0, 2.032, 0.136, 0.182, ink)
    box(0, 2, 0, 2.041, 0.069, 0.19, aqua)
    for (let j = -5; j <= 5; j++) box(j * 0.135, 1.801, 0, 0.085, 0.099, 0.101, j % 2 ? cream : gold, LIGHT)
  } else if (id === 'pinwheel') {
    box(0, 0.072, 0, 0.712, 0.144, 0.414, walnut)
    box(0, 0.55, -0.083, 0.118, 1, 0.118, pine, BEAM)
    box(0, 0.901, 0, 0.218, 0.215, 0.295, gold)
    if (s !== 1) flowerWheel(p.at(0, 0.901 * s, 0.113 * s), s)
  } else {
    for (let j = 0; j < 5; j++)
      box(
        0,
        0.035 + 0.07 * j,
        0,
        0.453 - 0.044 * j,
        0.07,
        0.453 - 0.044 * j,
        j % 2 ? gold : violet,
        WOOD,
        (j * Math.PI) / 4
      )
    for (const k of [-1, 1]) {
      box(0.225 * k, 0.263, 0, 0.109, 0.278, 0.116, k > 0 ? aqua : rose)
      box(0.225 * k, 0.396, 0, 0.121, 0.048, 0.128, cream, LIGHT)
    }
  }
}
