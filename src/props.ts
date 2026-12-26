import {
  type Part,
  WOOD,
  BEAM,
  SOFT,
  LEAF,
  LIGHT,
  SNOW,
  STAR,
  GINGHAM,
  R,
  snow,
  oak,
  walnut,
  pine,
  gold,
  cream,
  pink,
  violet,
  heart,
  star,
} from './blocks.ts'
import { tint } from './lighting.ts'

export function lantern(p: Part, s = 1, power = 2.35) {
  p.block(0, 0, 0.51 * s, 0.51 * s, 0.815 * s, 0)
  const bronze = 0x67342b
  p.box(0, 0.054 * s, 0, 0.54 * s, 0.108 * s, 0.54 * s, bronze, WOOD)
  p.box(0, 0.348 * s, 0, 0.424 * s, 0.48 * s, 0.424 * s, 0xffda8a, LIGHT)
  for (const i of [-1, 1]) {
    for (const j of [-1, 1])
      p.box(i * 0.216 * s, 0.348 * s, j * 0.216 * s, 0.049 * s, 0.51 * s, 0.049 * s, bronze, BEAM)
    p.box(0, (0.35 + i * 0.113) * s, 0, 0.451 * s, 0.022 * s, 0.451 * s, 0xe8781b)
    p.box(0, 0.35 * s, i * 0.223 * s, 0.023 * s, 0.48 * s, 0.025 * s, 0xe2701a)
    p.box(i * 0.223 * s, 0.35 * s, 0, 0.025 * s, 0.48 * s, 0.023 * s, 0xe2701a)
  }
  p.box(0, 0.63 * s, 0, 0.565 * s, 0.1 * s, 0.565 * s, bronze, WOOD)
  p.box(0, 0.719 * s, 0, 0.36 * s, 0.08 * s, 0.36 * s, 0x995137)
  p.box(0, 0.796 * s, 0, 0.145 * s, 0.09 * s, 0.145 * s, gold)
  p.glow(0, 0.36 * s, 0, 2.5 * s, 0.577)
  if (power) p.light(0, 0.36 * s, 0, 2.3 + 1.9 * s, power * 0.858)
}

export function waylight(p: Part, s = 1) {
  p.box(0, 0.09 * s, 0, 0.71 * s, 0.18 * s, 0.71 * s, 0xdeac95)
  p.box(0, 0.375 * s, 0, 0.56 * s, 0.43 * s, 0.56 * s, 0xffd6b2)
  p.box(0, 0.64 * s, 0, 0.735 * s, 0.14 * s, 0.735 * s, cream)
  lantern(p.at(0, 0.71 * s, 0), s)
  p.block(0, 0, 0.63 * s, 0.63 * s, 1.51 * s)
}

export function flower(p: Part, x: number, y: number, z: number, s: number, col = pink, lying = false) {
  const center = col === cream ? 0xffbc43 : 0xffcf61
  if (lying) {
    p.box(x, y, z, s * 3, s, s, col, SOFT)
    p.box(x, y, z, s * 0.98, s, s * 3, col, SOFT)
    p.cube(x, y + s * 0.52, z, s * 0.8, center)
  } else {
    p.box(x, y, z, s * 3, s, s * 1.23, col, SOFT)
    p.box(x, y, z, s, s * 3, s * 1.22, col, SOFT)
    p.box(x, y, z, s * 0.82, s * 0.82, s * 1.62, center)
  }
}

export function blossoms(p: Part, width = 1, s = 0.95, frost = true) {
  const n = Math.max(1, Math.round(width / (0.28 * s))),
    step = width / n
  for (let i = 0; i < n; i++) {
    const x = -width / 2 + (i + 0.5) * step,
      z = (p.rnd() - 0.5) * s * 0.11
    const h = (0.26 + p.rnd() * 0.165) * s
    p.box(x, h * 0.4, z, step * 1.16, h * 0.89, 0.38 * s, 0x245134, LEAF)
    for (const j of [-1, 1]) {
      p.cube(
        x + 0.058 * j * s,
        h * 0.72,
        z + 0.136 * j * s,
        (0.17 + 0.07 * p.rnd()) * s,
        p.rnd() > 0.4 ? 0x4f8a39 : 0x6c9e41,
        LEAF
      )
    }
    const col = [0xff5896, 0xff91bb, 0xff69ae, 0xffacd4, cream][Math.floor(p.rnd() * 5)]
    flower(p, x, h + 0.035 * s, z + 0.198 * s, (0.074 + p.rnd() * 0.025) * s, col)
    if (frost && p.rnd() < 0.61)
      p.box(x, h + 0.005 * s, z - 0.062 * s, step * 1.1, s * 0.084, s * 0.28, snow, SNOW)
    else flower(p, x, h + 0.05 * s, z - 0.06 * s, s * 0.076, p.rnd() > 0.48 ? pink : cream, true)
  }
}
export function planter(p: Part, width = 1.55, s = 1, frost = true) {
  p.block(0, 0, width + 0.052 * s, 0.665 * s, 0.567 * s, 0)
  p.box(0, 0.17 * s, 0, width, 0.34 * s, 0.64 * s, pine, WOOD)
  p.box(0, 0.331 * s, 0, width + 0.069 * s, 0.085 * s, 0.7 * s, oak, WOOD)
  for (const i of [-1, 1])
    p.box(i * (width / 2 - 0.084), 0.19 * s, 0, 0.083 * s, 0.37 * s, 0.66 * s, walnut, BEAM)
  blossoms(p.at(0, 0.35 * s, 0), width, s, frost)
}
export function bouquet(p: Part, s = 1) {
  p.block(0, 0, 0.418 * s, 0.369 * s, 0.754 * s, 0)
  p.box(0, 0.13 * s, 0, 0.33 * s, 0.26 * s, 0.33 * s, cream)
  p.box(0, 0.29 * s, 0, 0.225 * s, 0.14 * s, 0.225 * s, 0xffd9b5)
  p.box(0, 0.365 * s, 0, 0.28 * s, 0.044 * s, 0.28 * s, cream)
  for (let i = -2; i <= 2; i++) {
    const h = (0.63 + p.rnd() * 0.24) * s,
      x = i * 0.125 * s,
      z = (p.rnd() - 0.5) * 0.18 * s
    p.bar(0, 0.37 * s, 0, x, h, z, 0.026 * s, 0x619346)
    flower(p, x, h, z, s * 0.054, i % 2 ? 0xff9daf : cream)
  }
}

export function parcel(p: Part, size = 0.6, col = pink, ribbon = cream) {
  p.block(0, 0, 1.055 * size, 1.055 * size, 1.031 * size, 0)
  p.box(0, size * 0.39, 0, size, 0.78 * size, size, col, SOFT)
  p.box(0, size * 0.864, 0, 1.055 * size, 0.17 * size, 1.055 * size, tint(col, 1.12))
  p.box(0, size * 0.48, 0, 0.18 * size, 0.965 * size, 1.07 * size, ribbon)
  p.box(0, size * 0.48, 0, 1.07 * size, 0.964 * size, 0.18 * size, ribbon)
  for (const i of [-1, 1]) {
    p.box(0.16 * i * size, 1.037 * size, 0, 0.22 * size, 0.146 * size, 0.21 * size, ribbon)
    p.cube(0.205 * i * size, 1.14 * size, 0, 0.114 * size, ribbon)
  }
  p.cube(0, 1.029 * size, 0, 0.136 * size, tint(ribbon, 0.85))
}

export function balloon(p: Part, col: number, s = 1, cord = 1.25) {
  p.block(0, 0, 0.628 * s, 0.628 * s, 0.41 * s, -0.41 * s)
  p.box(0, -0.45 * s - cord / 2, 0, 0.019, cord, 0.019, cream)
  p.cube(0, -0.43 * s, 0, 0.15 * s, tint(col, 0.85))
  for (const [i, w] of [0.23, 0.43, 0.59, 0.7, 0.7, 0.58, 0.36].entries()) {
    const j = (i - 3) * s * 0.117
    p.box(0, j, 0, w * s, 0.117 * s, w * s * 0.71, col, SOFT)
    p.box(0, j, 0, w * 0.72 * s, 0.116 * s, w * s, col, SOFT)
  }
  p.box(-0.13 * s, 0.181 * s, 0.29 * s, 0.11 * s, 0.083 * s, 0.021 * s, 0xffefeb, SOFT)
}

export function bench(p: Part, id: string) {
  for (const i of [-1, 1]) {
    p.box(i * 0.86, 0.3, 0, 0.115, 0.6, 0.62, pine, BEAM)
    p.box(i * 0.86, 0.74, -0.27, 0.12, 0.93, 0.11, pine, BEAM)
  }
  for (let j = -1; j <= 1; j++) p.box(0, 0.53, j * 0.226, 2.2, 0.108, 0.213, 0xe4aa77, WOOD)
  for (const y of [0.83, 1.083]) p.box(0, y, -0.275, 2.2, 0.206, 0.126, 0xf3c49b, WOOD)
  p.box(0, 1.205, -0.275, 2.25, 0.063, 0.148, snow, SNOW)
  p.block(0, 0, 2.2, 0.663, 0.584)
  p.block(0, -0.275, 2.23, 0.141, 1.24, 0.58)
  p.action('bench' + id, '坐一会儿', 0, 0.596, 0.073, 1.738)
}

export function festoon(p: Part, length: number, count: number, sag = 0.51, flags = false) {
  const h = (t: number) => 4 * sag * t * (t - 1)
  const n = Math.ceil(length / 0.135)
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    p.box(
      t * length,
      h(t),
      0,
      length / n + 0.004,
      0.034 + Math.abs(h(t + 0.5 / n) - h(t - 0.5 / n)),
      0.038,
      walnut
    )
  }
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count,
      x = t * length,
      y = h(t)
    if (flags && i % 2 === 1) {
      for (let j = 0; j < 4; j++)
        p.box(x, y - 0.039 - j * 0.077, 0, 0.45 - j * 0.112, 0.079, 0.035, i % 4 === 1 ? violet : pink, SOFT)
    } else {
      p.box(x, y - 0.071, 0, 0.035, 0.147, 0.035, gold)
      p.glyph(star, x, y - 0.246, 0, 0.05, 0.08, 0xffdb65, STAR)
      p.cube(x, y - 0.238, 0.027, 0.133, 0xfff4c2, STAR)
      p.glow(x, y - 0.244, 0, 1.45, 0.62, 0xff8d12, true)
      if (i % 2 === 0) p.light(x, y - 0.25, 0, 2.6, 0.93)
    }
  }
}

export function pennants(p: Part, width: number, n: number) {
  const step = width / n
  for (let i = 0; i < n; i++) {
    const x = -width / 2 + step * (i + 0.5)
    const y = -0.24 * (1 - (x / (width * 0.5)) ** 2)
    p.box(x, y, 0, step + 0.008, 0.052, 0.037, gold)
    for (let j = 0; j < 5; j++)
      p.box(
        x,
        y - step * 0.08 - j * step * 0.15,
        0,
        step * (0.94 - 0.17 * j),
        step * 0.151,
        0.05,
        i % 2 ? 0xff6095 : 0xff97b6,
        SOFT
      )
  }
}

export function fence(p: Part, length: number, collide = true) {
  const n = Math.max(1, Math.round(length / 2.75)),
    step = length / n
  p.box(length / 2, 0.67, 0, length, 0.158, 0.137, cream, WOOD)
  p.box(length / 2, 0.216, 0, length, 0.132, 0.137, cream, WOOD)
  for (let i = 0; i <= n; i++) {
    const x = i * step
    p.box(x, 0.548, 0, 0.254, 1.096, 0.254, 0xf2d8c8, BEAM)
    p.box(x, 1.088, 0, 0.384, 0.126, 0.38, cream)
    p.box(x, 1.18, 0, 0.276, 0.096, 0.272, snow, SNOW)
    if (i === n) break
    for (let j = 1; j <= 5; j++) {
      const xx = x + (j * step) / 6
      if (j === 3) {
        p.box(xx, 0.54, 0.02, 0.512, 0.7, 0.16, cream)
        p.glyph(heart, xx, 0.55, 0.11, 0.055, 0.043, 0xee598b)
      } else {
        p.box(xx, 0.5, 0, 0.19, 0.886, 0.156, cream, BEAM)
        p.box(xx, 0.96, 0, 0.204, 0.071, 0.164, snow, SNOW)
      }
    }
  }
  if (collide) p.block(length / 2, 0, length, 0.24, 1.16)
}

export function arch(p: Part) {
  for (const side of [-1, 1]) {
    const post = p.at(2.24 * side, 0, 0)
    post.box(0, 1.475, 0, 0.42, 2.95, 0.53, pine, BEAM)
    post.box(0, 0.25, 0, 0.72, 0.5, 0.76, walnut, WOOD)
    post.block(0, 0, 0.6, 0.63, 3.1)
    for (let i = 0; i < 16; i++) {
      const x = side * (2.24 - Math.max(0, i - 9) * 0.318)
      const y = i < 10 ? 0.47 + i * 0.266 : 3 + (i - 10) * 0.184
      p.box(x, y, 0, 0.54, 0.45, 0.53, pine, BEAM)
      if (i >= 10) p.block(x, 0, 0.543, 0.707, y + 0.329, y - 0.225)
      for (const j of [-1, 1]) {
        const q = p.at(x, y, j * 0.257, j < 0 ? Math.PI : 0)
        q.cube((p.rnd() - 0.5) * 0.26, 0, 0, 0.42, 0x446d26, LEAF)
        q.cube((p.rnd() - 0.5) * 0.55, 0.09, 0.18, 0.265, 0x689337, LEAF)
        flower(q, (q.rnd() - 0.5) * 0.22, 0.025, 0.312, 0.122, i % 3 === 1 ? cream : 0xff68a3)
      }
      if (i > 9) p.box(x, y + 0.27, 0, 0.46, 0.119, 0.73, snow, SNOW)
    }
  }
  p.box(0, 3.99, 0, 0.79, 0.59, 0.55, 0x53812a, LEAF)
  p.box(0, 4.326, 0, 0.808, 0.13, 0.69, snow, SNOW)
  p.block(0, 0, 0.808, 0.67, 4.391, 3.695)
  for (const side of [-1, 1]) {
    p.light(side * 2.01, 2.62, 1.12, 3.7, 2.48)
    for (let j = 0; j < 12; j++) {
      const v = Math.max(0, j - 6)
      const q = p.at(side * (2.108 - v * 0.23), 1.075 + j * 0.245, 0.09, -side * 1.067)
      q.cube(0, 0, 0.16, 0.349, 0x537929, LEAF)
      flower(q, 0, 0, 0.316, j % 3 ? 0.127 : 0.098, j % 3 ? 0xff699f : cream)
    }
  }
  p.glyph(heart, 0, 3.99, 0.33, 0.101, 0.15, pink)
}

export function blueTV(p: Part, s = 1) {
  p.block(0, 0, 1.026 * s, 0.563 * s, 0.887 * s, 0)
  p.box(0, 0.38 * s, 0, 1.01 * s, 0.74 * s, 0.49 * s, 0x598bea)
  p.box(0, 0.38 * s, 0.252 * s, 0.853 * s, 0.54 * s, 0.045 * s, 0x8cdfff, LIGHT)
  p.box(0, 0.38 * s, 0.28 * s, 0.798 * s, 0.48 * s, 0.026 * s, 0x235eeb, LIGHT)
  for (const i of [-1, 1]) {
    p.glyph(
      ['..#..', '.###.', '##.##', '#...#'],
      0.193 * i * s,
      0.39 * s,
      0.3 * s,
      0.053 * s,
      0.032 * s,
      0xeaffff,
      LIGHT
    )
    p.bar(i * 0.064 * s, 0.73 * s, 0, i * 0.313 * s, 1.073 * s, 0, s * 0.064, 0x40405d)
    p.cube(i * 0.313 * s, 1.074 * s, 0, 0.131 * s, 0x85afff)
  }
  p.glow(0, 0.4 * s, 0.3 * s, 2.2 * s, 0.37, 0x427cff)
}
export function cushion(p: Part, col: number) {
  p.block(0, 0, 0.794, 0.697, 0.193, 0, false)
  p.box(0, 0.088, 0, 0.93, 0.176, 0.835, col, SOFT)
  p.box(0, 0.19, 0, 0.84, 0.047, 0.75, tint(col, 1.08), SOFT)
  flower(p, 0, 0.227, 0, 0.08, cream, true)
}

export function shadeTent(p: Part, w: number, d: number) {
  p.block(0, 0, w, d, 0.117, -0.34)
  for (let j = 1; j < 5; j++)
    p.block(0, 0, w * (1 - 0.17 * j), d * (1 - 0.17 * j), 0.117 + j * 0.117, j * 0.117)
  for (let i = 0; i < 11; i++) {
    const a = ((i - 5) * w) / 11
    const color = i % 2 === 0 ? 0xff6aa3 : cream
    p.box(a, -0.142, 0, w / 11, 0.29, d, color)
    p.box(a, -0.307, 0, (w / 11) * 0.72, 0.067, d * 0.99, color)
    for (let j = 0; j < 5; j++) {
      const scale = 1 - 0.17 * j
      p.box(a * scale, 0.058 + j * 0.117, 0, (scale * w) / 11, 0.118, d * scale, color, SOFT)
    }
  }
}

export function cafe(p: Part, id: string) {
  p.solid(0, 1.42, 0, 0.116, 2.84, 0.12, pine, BEAM)
  p.solid(0, 0.92, 0, 1.65, 0.11, 1.64, cream, WOOD)
  shadeTent(p.at(0, 2.83, 0), 3.6, 2.6)
  lantern(p.at(0.376, 0.98, 0.22), 0.6, 1.53)
  for (const i of [-1, 1]) {
    const q = p.at(1.44 * i, 0, 0, -R * i)
    q.solid(0, 0.323, 0, 0.72, 0.646, 0.67, pine, WOOD)
    q.solid(0, 0.676, 0, 0.8, 0.148, 0.8, pink, GINGHAM)
    q.action('benchTea' + id + i, '在茶桌边坐坐', 0, 0.748, 0.048, 1.45)
    q.solid(0, 1.045, -0.31, 0.823, 0.87, 0.147, 0xef76ab, WOOD)
  }
}
