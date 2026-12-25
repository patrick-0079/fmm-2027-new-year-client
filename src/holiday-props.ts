import { type Part, LIGHT, SOFT, WOOD, BEAM, cream, star, gold, heart, walnut, snow } from './blocks.ts'
import type { Lantern, Trinket, Wand, Picture } from './core/items.ts'

const red = 0xdb2134,
  ruby = 0xa61833,
  coral = 0xff603a,
  rose = 0xff84a7,
  jade = 0x28b7a4,
  ink = 0x40243d,
  violet = 0x7f59d8
const seal = [
  '####.#######',
  '..#..#.....#',
  '####.#######',
  '..#.........',
  '####.#######',
  '.##..#..#..#',
  '.###.#######',
  '..#..#..#..#',
  '..#..#######',
]

function tassel(p: Part, len = 0.114) {
  p.box(0, -0.024, 0, 0.016, 0.063, 0.016, gold)
  p.cube(0, -0.045, 0, 0.038, ruby)
  p.box(0, -0.057, 0, 0.043, 0.018, 0.043, gold)
  for (let j = -1; j <= 1; j++)
    p.box(j * 0.017, -0.057 - len / 2, 0, 0.016, len - 0.019 * Math.abs(j), 0.041, j ? red : coral, SOFT)
}

export function handLamp(p: Part, id: Exclude<Lantern, 'lantern'>, lit: boolean) {
  const paper = lit ? LIGHT : SOFT
  const silk = lit ? 0xff5731 : 0xd72739
  const warm = lit ? 0xffda74 : 0xf4a347
  for (const s of [-1, 1]) p.box(0.076 * s, 0.048, 0, 0.021, 0.191, 0.021, walnut)
  p.box(0, 0.141, 0, 0.169, 0.026, 0.027, gold)
  p.box(0, -0.038, 0, 0.199, 0.039, 0.117, gold)
  const q = p.at(0, -0.195, 0)
  if (id === 'palace') {
    for (let i = -3; i <= 3; i++) {
      const span = [0.346, 0.328, 0.278, 0.196][Math.abs(i)]
      q.box(0, i * 0.043, 0, span, 0.044, span, silk, paper)
      for (let j = 0; j < 8; j++) {
        const f = q.at(0, i * 0.043, 0, j * Math.PI * 0.25)
        f.box(0, 0, span * (j % 2 ? 0.69 : 0.5), 0.019, 0.045, 0.017, j % 2 ? ruby : gold)
      }
    }
    for (const k of [-1, 1]) {
      q.box(0, k * 0.158, 0, 0.236, 0.044, 0.236, ruby, WOOD)
      q.box(0, k * 0.171, 0, 0.247, 0.015, 0.247, gold)
      tassel(q.at(k * 0.073, -0.185, 0))
    }
    q.glyph(heart, 0, 0, 0.186, 0.016, 0.016, warm, paper)
  } else if (id === 'fortuneLight') {
    q.cube(0, 0, 0, 0.279, lit ? 0xffdb85 : 0xe7964b, paper)
    for (let j = 0; j < 4; j++) {
      const f = q.at(0, 0, 0, j * Math.PI * 0.5)
      f.box(-0.137, 0, 0.137, 0.038, 0.341, 0.038, ruby, WOOD)
      f.glyph(seal, 0, 0, 0.145, 0.017, 0.009, red)
      tassel(f.at(-0.138, -0.145, 0.138), 0.075)
    }
    for (const s of [-1, 1]) {
      q.box(0, s * 0.142, 0, 0.34, 0.042, 0.341, red)
      q.box(0, s * 0.16, 0, 0.303, 0.017, 0.303, gold)
    }
    tassel(q.at(0, -0.16, 0))
  } else if (id === 'hare') {
    for (const s of [-1, 1]) {
      q.box(s * 0.084, 0.116, 0, 0.076, 0.181, 0.078, cream, paper)
      q.box(s * 0.084, 0.126, 0.043, 0.044, 0.119, 0.014, rose, paper)
      q.cube(s * 0.071, -0.149, 0.077, 0.074, snow, paper)
    }
    q.box(0, -0.038, 0, 0.274, 0.191, 0.246, cream, paper)
    q.box(0, -0.044, 0, 0.329, 0.103, 0.216, cream, paper)
    q.box(0, -0.046, 0, 0.216, 0.148, 0.268, cream, paper)
    for (const s of [-1, 1]) {
      q.box(0.064 * s, -0.019, 0.135, 0.029, 0.045, 0.02, ink)
      q.box(0.104 * s, -0.056, 0.133, 0.046, 0.022, 0.018, rose)
    }
    q.cube(0, -0.046, 0.135, 0.026, red)
    q.box(0, -0.132, 0, 0.257, 0.032, 0.23, ruby)
    q.cube(0, -0.145, 0.131, 0.046, gold)
    q.cube(0, -0.065, -0.144, 0.078, snow, paper)
    tassel(q.at(0, -0.167, 0), 0.057)
  } else if (id === 'koi') {
    q.box(-0.033, 0, 0, 0.32, 0.159, 0.149, silk, paper)
    q.box(-0.024, 0.003, 0, 0.217, 0.237, 0.156, coral, paper)
    q.box(-0.044, -0.073, 0, 0.24, 0.058, 0.162, cream, paper)
    q.box(0.009, 0.109, 0, 0.132, 0.074, 0.071, gold)
    for (const k of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        q.box(
          0.122 + 0.033 * j,
          k * (0.021 + 0.018 * j),
          0,
          0.04,
          0.06 + j * 0.009,
          0.073,
          j % 2 ? coral : gold,
          paper
        )
        q.cube(-0.052 + 0.04 * j, j % 2 ? 0.014 : 0.036, k * 0.077, 0.043, j % 2 ? cream : gold, paper)
      }
      q.cube(-0.13, 0.025, 0.078 * k, 0.081, cream, paper)
      q.cube(-0.14, 0.023, 0.108 * k, 0.046, ink)
      q.cube(-0.145, 0.035, 0.132 * k, 0.016, snow)
      q.box(0.014, -0.032, 0.093 * k, 0.093, 0.069, 0.051, red, SOFT, k * 0.34)
    }
    q.box(-0.197, -0.023, 0, 0.043, 0.035, 0.069, ruby)
    tassel(q.at(-0.033, -0.115, 0))
  } else if (id === 'lotusLight') {
    for (let j = 0; j < 8; j++) {
      const f = q.at(0, 0, 0, (Math.PI * j) / 4)
      for (let i = 0; i < 3; i++) {
        f.box(
          0,
          -0.106 + i * 0.051,
          0.111 + 0.026 * i,
          0.123 - i * 0.032,
          0.069,
          0.078,
          [0xc93668, rose, 0xffb7c8][i],
          paper
        )
        f.box(
          0,
          -0.063 + i * 0.065,
          0.074 + 0.014 * i,
          0.083 - i * 0.018,
          0.081,
          0.054,
          i === 2 ? cream : rose,
          paper
        )
      }
      f.box(0, -0.146, 0.117, 0.132, 0.042, 0.188, 0x309771)
    }
    q.box(0, 0.033, 0, 0.128, 0.19, 0.133, warm, paper)
    tassel(q.at(0, -0.134, 0))
  } else {
    const moon = [
      '..#####...',
      '.###......',
      '###.......',
      '##........',
      '##........',
      '###.......',
      '.###.....#',
      '..####.###',
      '...######.',
    ]
    q.glyph(moon, 0, 0, 0, 0.038, 0.085, warm, paper)
    q.glyph(star, 0.087, 0.03, 0, 0.023, 0.096, lit ? 0x97eaff : 0x5bbbee, paper)
    q.cube(0.169, 0.133, 0, 0.034, cream, paper)
    tassel(q.at(0, -0.141, 0))
  }
}
export function keepsake(p: Part, id: Trinket) {
  if (id === 'drum') {
    p.box(0, 0.063, 0, 0.061, 0.477, 0.062, walnut, WOOD)
    for (const y of [-0.16, 0.097, 0.135]) p.box(0, y, 0, 0.072, 0.029, 0.074, gold)
    const q = p.at(0, 0.331, 0)
    for (let j = -3; j <= 3; j++) {
      const w = [0.356, 0.337, 0.271, 0.168][Math.abs(j)]
      q.box(0, j * 0.051, 0, w, 0.052, 0.151, red)
      for (const k of [-1, 1]) {
        q.box(0, j * 0.051, k * 0.074, w, 0.052, 0.024, gold)
        if (Math.abs(j) < 3) q.box(0, j * 0.051, k * 0.088, w - 0.061, 0.052, 0.017, cream)
      }
    }
    for (const k of [-1, 1]) {
      q.glyph(heart, 0, 0, k * 0.097, 0.026, 0.012, red)
      q.box(0.219 * k, 0, 0, 0.113, 0.013, 0.022, gold)
      q.cube(0.276 * k, 0, 0, 0.066, jade)
    }
    tassel(p.at(0, -0.143, 0), 0.072)
  } else {
    p.box(0, 0.095, 0, 0.191, 0.352, 0.19, ruby, WOOD)
    for (const y of [-0.081, -0.039, 0.235, 0.267]) p.box(0, y, 0, 0.212, 0.027, 0.212, gold)
    for (let i = 0; i < 8; i++) {
      const y = [0.133, 0.201, 0.109, 0.18, 0.14, 0.156, 0.19, 0.138][i]
      const q = p.at((i % 4) * 0.047 - 0.071, 0.254, Math.floor(i / 4) * 0.074 - 0.038)
      q.box(0, y * 0.5, 0, 0.037, y, 0.039, cream, WOOD)
      q.box(0, y, 0, 0.04, 0.056, 0.04, i === 1 ? gold : red)
    }
    for (const k of [-1, 1]) p.glyph(seal, 0, 0.091, 0.098 * k, 0.013, 0.012, gold)
  }
}

export function wandModel(p: Part, id: Wand) {
  if (id === 'snap') {
    p.cube(0, 0.116, 0, 0.156, cream)
    p.box(0, 0.115, 0, 0.179, 0.071, 0.17, red)
    for (const s of [-1, 1]) {
      p.cube(0, 0.116, 0.083 * s, 0.061, gold)
      p.box(0, 0.115 + 0.117 * s, 0, 0.076, 0.091, 0.073, gold, SOFT, 0.6)
      p.box(0, 0.116 + 0.158 * s, 0, 0.153, 0.056, 0.096, rose)
    }
    return
  }
  if (id === 'treasure') {
    for (let j = 0; j < 4; j++) {
      p.box(0, 0.139, j * -0.043, 0.247, 0.362, 0.046, j % 2 ? ruby : red, WOOD)
      p.box(0.149 * j * 0.18, 0.127 + 0.033 * j, -j * 0.042, 0.216, 0.365, 0.035, 0xf82d2b)
    }
    p.box(0, 0.274, 0.032, 0.236, 0.066, 0.021, ruby)
    p.cube(0, 0.245, 0.039, 0.072, gold)
    p.glyph(seal, 0, 0.103, 0.039, 0.014, 0.019, gold)
    return
  }
  const shade = id === 'mic' ? 0xe4528a : id === 'foxwand' ? red : id === 'skywriter' ? 0x365abd : ruby
  p.box(0, 0.019, 0, 0.078, 0.421, 0.082, shade, BEAM)
  for (const y of [-0.164, 0.121, 0.202]) p.box(0, y, 0, 0.094, 0.037, 0.098, gold)
  if (id === 'mic') {
    const q = p.at(0, 0.372, 0)
    for (let i = -3; i <= 3; i++) {
      const d = [0.285, 0.268, 0.209, 0.131][Math.abs(i)]
      q.box(0, 0.041 * i, 0, d, 0.04, d, i === 0 ? gold : i % 2 ? rose : 0xd64578)
      if (i % 2 !== 0)
        for (let j = -1; j <= 1; j++) q.box(j * 0.052, i * 0.041, d * 0.5, 0.018, 0.016, 0.012, cream, LIGHT)
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        q.box(s * (0.146 + 0.046 * j), -0.12 + 0.043 * j, 0, 0.065, 0.112 - j * 0.019, 0.068, 0x67cfff, LIGHT)
        q.box(s * (0.175 + 0.046 * j), -0.085 + 0.036 * j, 0, 0.069, 0.035, 0.073, cream)
      }
      p.glyph(heart, 0, 0.043, 0.048 * s, 0.01, 0.014, cream, LIGHT)
    }
  } else if (id === 'tidefan') {
    // Overlapping bricks form the fan silhouette. Step their thickness on
    // both faces, raising the two gold rims above the fabric. Every other
    // fold also overlaps its neighbour near the pivot.
    const depth = [0.032, 0.036, 0.04, 0.054, 0.034, 0.038, 0.042, 0.046, 0.054]
    for (let i = -8; i <= 8; i++) {
      const a = i * 0.142
      const fold = (i % 2) * 0.024 + (Math.abs(i) % 4 < 2 ? -0.002 : 0.002)
      for (let j = 0; j < depth.length; j++) {
        const r = 0.135 + 0.045 * j
        p.box(
          r * Math.sin(a),
          0.111 + r * Math.cos(a),
          fold,
          0.015 + 0.154 * r,
          j === 6 ? 0.062 : 0.066,
          depth[j],
          j === 8 || j === 3 ? gold : j < 3 ? walnut : j === 6 && i % 3 === 0 ? cream : i % 2 ? red : ruby
        )
      }
    }
    p.box(-0.156, 0.172, 0, 0.372, 0.026, 0.026, gold)
    tassel(p.at(-0.329, 0.18, 0), 0.188)
    p.glyph(star, 0, 0.44, 0.061, 0.017, 0.021, cream)
  } else if (id === 'foxwand') {
    const f = p.at(0, 0.35, 0)
    f.box(0, 0, 0, 0.33, 0.233, 0.215, rose, SOFT)
    f.box(0, -0.055, 0.052, 0.348, 0.109, 0.137, cream)
    for (const k of [-1, 1]) {
      f.box(k * 0.142, 0.139, 0, 0.093, 0.126, 0.097, rose)
      f.cube(k * 0.145, 0.209, 0, 0.063, red)
      f.box(k * 0.142, 0.146, 0.052, 0.054, 0.08, 0.026, cream)
      f.cube(k * 0.073, 0.009, 0.112, 0.038, ink)
      f.cube(k * 0.142, -0.006, 0.12, 0.04, 0xff6577)
      f.box(k * 0.091, -0.142, 0, 0.124, 0.083, 0.083, red)
    }
    f.cube(0, -0.031, 0.119, 0.045, ink)
    f.cube(0, -0.154, 0.059, 0.073, gold)
  } else {
    for (let i = 0; i < 6; i++) {
      const size = i < 2 ? 0.103 + i * 0.042 : 0.146 - 0.033 * (i - 2)
      p.box(0, 0.233 + 0.044 * i, 0, size, 0.048, size, i % 2 ? 0xa1eaff : violet, SOFT, Math.PI / 4)
    }
    p.glyph(star, 0, 0.517, 0, 0.022, 0.082, 0x9af5ff, LIGHT)
    for (let i = 0; i < 4; i++) p.box(0, i * 0.045 - 0.062, 0.04, 0.068, 0.019, 0.016, i % 2 ? cream : jade)
    tassel(p.at(0, -0.166, 0), 0.063)
  }
}

// A larger crest and asymmetric fins make the picture shells readable at belt size.
const marks: Record<Picture, [number, number, string[]]> = {
  bluewhale: [
    0x285dc4,
    0x57ddfc,
    ['..#....##', '.###...##', '######.#.', '########.', '.#####...', '..###....'],
  ],
  medusa: [
    0xc54299,
    0x95f3ff,
    ['...###...', '.#######.', '#########', '#..#.#..#', '#########', '.#..#..#.', '..#..#..#'],
  ],
  airmail: [
    0xff7c91,
    0xd33067,
    ['.......##', '...######', '######.#.', '..###.#..', '..####...', '..#..#...'],
  ],
  lucky: [0xdb2425, 0xff8b29, ['#########', '##.....##', '.##...##.', '..#####..', '..#####..', '...###...']],
  chime: [0xe49a24, 0xa72c29, ['....#....', '..#####..', '.#######.', '.#######.', '#########', '...###...']],
  nebula: [
    0x51249c,
    0xff7693,
    ['...###...', '..#...#.#', '.#...##..', '..#####..', '##.....#.', '..#...#..', '...###...'],
  ],
}
export function pictureTube(p: Part, id: Picture) {
  const [base, border, mark] = marks[id]
  p.box(0, 0.094, 0, 0.039, 0.711, 0.04, walnut, WOOD)
  p.box(0, 0.248, 0, 0.207, 0.361, 0.206, base, BEAM)
  for (let j = 0; j < 4; j++) {
    const q = p.at(0, 0.239, 0, j * Math.PI * 0.5)
    q.glyph(mark, 0, 0.015, 0.107, 0.019, 0.019, id === 'lucky' || id === 'nebula' ? gold : cream)
    for (let k = 0; k < 3; k++)
      q.box(0.11 + k * 0.022, -0.104 - 0.044 * k, 0, 0.054, 0.059, 0.077, k === 2 ? gold : border)
  }
  for (const y of [0.091, 0.389]) p.box(0, y, 0, 0.215, 0.044, 0.216, gold)
  for (let j = 0; j < 4; j++) {
    const size = 0.271 - 0.061 * j
    p.box(0, 0.448 + 0.059 * j, 0, size, 0.06, size, j === 2 ? cream : j % 2 ? base : border)
  }
}
