import { festoon } from './props.ts'
import {
  type Part,
  WOOD,
  BEAM,
  SOFT,
  LIGHT,
  SNOW,
  LEAF,
  R,
  oak,
  pine,
  walnut,
  cream,
  gold,
  snow,
  star,
  heart,
} from './blocks.ts'

export const cinnabar = 0xc8394b
const ruby = 0xa02c43,
  honey = 0xffc868,
  silk = 0xf35457

const numbers = [
  ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
]
export function year(p: Part, pixel: number, color = honey) {
  numbers.forEach((glyph, i) =>
    p.glyph(glyph, (i - 1.5) * pixel * 6.2, 0, 0, pixel, pixel * 1.25, color, LIGHT)
  )
}

// Round, pleated silk paper, square brass end caps and a fine two-tone fringe.
export function paperLamp(p: Part, s = 1) {
  const tiers = [0.43, 0.59, 0.68, 0.715, 0.68, 0.59, 0.43]
  for (let i = 0; i < tiers.length; i++) {
    const y = (i - 3) * 0.088 * s,
      w = tiers[i] * s
    p.box(0, y, 0, w, 0.089 * s, w * 0.711, i % 2 ? 0xff6757 : 0xeb4143, SOFT)
    p.box(0, y + 0.002 * s, 0, w * 0.711, 0.088 * s, w, i % 2 ? 0xff735b : silk, SOFT)
    if (i === 1 || i === 5)
      for (let k = 0; k < 4; k++)
        p.at(0, 0, 0, k * R).box(0, y, w * 0.506, w * 0.71, 0.028 * s, 0.03 * s, gold, LIGHT)
  }
  for (const side of [-1, 1]) {
    p.box(0, 0.348 * s * side, 0, 0.335 * s, 0.091 * s, 0.335 * s, ruby, WOOD)
    p.box(0, 0.4 * s * side, 0, 0.322 * s, 0.038 * s, 0.322 * s, honey, LIGHT)
  }
  for (let i = 0; i < 4; i++) {
    const f = p.at(0, 0, 0, i * R)
    f.glyph(
      ['..#..', '.###.', '##.##', '.###.', '..#..'],
      0,
      0.002 * s,
      0.363 * s,
      0.059 * s,
      0.022 * s,
      honey,
      LIGHT
    )
    f.cube(0, 0, 0.365 * s, 0.049 * s, cream, LIGHT)
  }
  p.box(0, -0.502 * s, 0, 0.068 * s, 0.211 * s, 0.068 * s, gold)
  p.box(0, -0.704 * s, 0, 0.135 * s, 0.293 * s, 0.136 * s, cinnabar, SOFT)
  p.box(0, -0.597 * s, 0, 0.165 * s, 0.057 * s, 0.167 * s, honey, LIGHT)
  p.block(0, 0, 0.642 * s, 0.642 * s, 0.418 * s, -0.418 * s)
  p.glow(0, 0, 0, 2.47 * s, 0.351, 0xff491e, true)
  p.light(0, -0.06 * s, 0, 3.9 * s, 1.38)
}

export function lanternLine(p: Part, length: number, n: number, s = 0.83, sag = 0.55) {
  const span = length / n
  const curve = (t: number) => 4 * t * (t - 1) * sag
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * span
    const y = curve((i + 0.5) / n)
    p.bar(span * i, curve(i / n), 0, x, y, 0, 0.07, walnut)
    p.bar(x, y, 0, span * (i + 1), curve((i + 1) / n), 0, 0.07, walnut)
    p.box(x, y - 0.136, 0, 0.044, 0.272, 0.044, gold)
    paperLamp(p.at(x, y - 0.253 - 0.4 * s, 0), s)
  }
}

// The warm lights and their pools on the road bake with each district.
export function lampWalkway(p: Part, stars = false) {
  for (const side of [-1, 1]) {
    const q = p.at(0, 0, side * 1.84)
    q.solid(0, 2.095, 0, 0.159, 4.19, 0.159, walnut, WOOD)
    q.box(0, 0.22, 0, 0.354, 0.44, 0.354, 0x985052, WOOD)
    q.box(0, 0.432, 0, 0.381, 0.077, 0.381, gold)
    q.box(0, 4.163, 0, 0.32, 0.134, 0.32, gold)
    q.cube(0, 4.372, 0, 0.269, cream, LIGHT)
    q.glow(0, 4.37, 0, 1.26, 0.39, 0xffc36e, true)
    q.light(0, 1.74, 0, 4.186, 1.23)
  }
  const line = p.at(0, 4.144, -1.84, -R)
  if (stars) festoon(line, 3.68, 7, 0.342)
  else lanternLine(line, 3.68, 3, 0.619, 0.318)
}
// A square knot, long tails, beads and a small snow cap on the supporting post.
export function luckyKnot(p: Part, s = 1) {
  for (let i = 0; i < 3; i++) {
    const q = p.at(0, 0, 0.027 * i)
    const r = (0.54 - 0.16 * i) * s
    for (const j of [-1, 1])
      for (const k of [-1, 1]) q.bar(0, k * r, 0, j * r, 0, 0, 0.084 * s, i === 1 ? gold : cinnabar)
  }
  p.glyph(heart, 0, 0, 0.133 * s, 0.046 * s, 0.06 * s, honey, LIGHT)
  for (const j of [-1, 1]) {
    const q = p.at(j * 0.104 * s, -0.692 * s, 0)
    q.box(0, 0, 0, 0.075 * s, 0.57 * s, 0.079 * s, ruby)
    q.cube(0, -0.207 * s, 0, 0.149 * s, honey, LIGHT)
    q.box(0, -0.455 * s, 0, 0.137 * s, 0.339 * s, 0.141 * s, silk, SOFT)
  }
  p.block(0, 0, 0.913 * s, 0.123 * s, 0.53 * s, -0.64 * s)
}

export function garland(p: Part, w: number, snowy = true) {
  const n = Math.round(w / 0.26)
  for (let i = 0; i < n; i++) {
    const q = p.at(((i + 0.5) / n - 0.5) * w, Math.cos(((i + 0.5) / n) * Math.PI * 4) * 0.063, 0)
    q.box(0, 0, 0, w / n + 0.03, 0.256, 0.246, i % 2 ? 0x39734c : 0x216054, LEAF)
    if (snowy) q.box(0, 0.145, 0, w / n, 0.072, 0.217, snow, SNOW)
    if (i % 3 === 1) q.cube(0, 0, 0.164, 0.139, i % 2 ? 0xf24852 : gold, i % 2 ? SOFT : LIGHT)
  }
  for (const x of [-0.26, 0.26]) {
    const q = p.at(x * w, -0.02, 0.126)
    q.box(0, -0.15, 0.052, 0.116, 0.34, 0.123, cinnabar, SOFT)
    for (const j of [-1, 1]) q.box(0.126 * j, 0, 0, 0.199, 0.221, 0.129, silk, SOFT)
    q.cube(0, 0, 0.087, 0.133, gold, LIGHT)
  }
}

export function festiveGate(p: Part, width: number) {
  for (const k of [-1, 1]) {
    const post = p.at((k * width) / 2, 0, 0)
    post.solid(0, 2.32, 0, 0.328, 4.657, 0.323, cinnabar, BEAM)
    post.solid(0, 0.367, 0, 0.656, 0.759, 0.649, walnut, WOOD)
    for (const y of [0.738, 3.66, 4.521]) post.box(0, y, 0, 0.519, 0.145, 0.528, gold)
    post.box(0, 4.832, 0, 0.777, 0.13, 0.791, snow, SNOW)
    for (const j of [-1, 1]) luckyKnot(post.at(0, 2.843, j * 0.235, j === 1 ? 0 : Math.PI), 0.701)
    paperLamp(post.at(k * 0.83, 3.72, 0), 1.26)
  }
  p.solid(0, 4.584, 0, width + 2.8, 0.291, 0.427, walnut, WOOD)
  p.box(0, 4.752, 0, width + 2.95, 0.117, 0.56, snow, SNOW)
  p.solid(0, 4.117, 0, 3.075, 1.29, 0.392, ruby, BEAM)
  for (const k of [-1, 1]) {
    p.box(0, 4.117 + 0.591 * k, 0, 3.124, 0.085, 0.415, gold)
    p.box(k * 1.498, 4.117, 0, 0.086, 1.21, 0.428, gold)
    const q = p.at(0, 4.126, k * 0.233, k === 1 ? 0 : Math.PI)
    year(q, 0.103)
    for (const side of [-1, 1])
      q.glyph(star, (width * 0.25 + 0.74) * side, 0.028, 0, 0.089, 0.123, gold, LIGHT)
  }
  garland(p.at(0, 4.51, 0.277), width + 1)
  p.light(0, 3.453, 0.312, 5.482, 1.603)
}

export function balustrade(p: Part, w: number, festive = false, snowy = false) {
  p.block(0, 0, w, 0.16, 1.09, 0, false)
  for (const y of [0.158, 1.017]) p.box(0, y, 0, w, 0.145, 0.189, y > 0.7 ? pine : oak, WOOD)
  const n = Math.ceil(w / 0.391)
  for (let i = 0; i <= n; i++) {
    const q = p.at((i / n - 0.5) * w, 0, 0),
      end = i === 0 || i === n
    q.box(0, 0.538, 0, end ? 0.173 : 0.094, end ? 1.159 : 0.896, end ? 0.169 : 0.09, end ? walnut : oak, BEAM)
    if (end) q.cube(0, 1.183, 0, 0.192, honey, LIGHT)
    else q.cube(0, 0.584, 0, 0.113, i % 2 ? cream : gold)
  }
  if (festive) garland(p.at(0, 0.789, 0.138), w - 0.19, snowy)
}

// The origin is the foot of the run. Each tread is a real landing, with an
// open underside, handrail and a woven red runner continuing over the riser.
export function stairs(p: Part, n: number, run: number, w: number, side: number = 1) {
  const dz = run / n
  for (let i = 0; i < n; i++) {
    const q = p.at(0, (i + 1) * 0.22, -(i + 0.5) * dz)
    q.solid(0, -0.166, 0, w, 0.332, dz + 0.002, i % 2 ? oak : 0xc27f56, WOOD)
    q.box(0, -0.035, 0.032, w + 0.02, 0.089, dz + 0.062, 0xe5ab77, WOOD)
    q.box(0, 0.017, 0, w * 0.581, 0.026, dz + 0.046, ruby, SOFT)
    q.box(0, -0.101, dz / 2 + 0.064, w * 0.581, 0.236, 0.014, ruby, SOFT)
    for (const k of [-1, 1]) q.box(k * w * 0.24, 0.031, 0, 0.038, 0.012, dz + 0.03, honey)
    if (i % 3 === 0) q.box(0, -0.115, dz / 2 + 0.074, w * 0.417, 0.044, 0.038, honey, LIGHT)
    const x = side * (w / 2 - 0.062)
    q.box(x, 0.446, 0, 0.106, 0.941, 0.093, walnut, BEAM)
    q.box(x, 0.258, 0, 0.131, 0.054, 0.138, gold)
    q.block(x, 0, 0.154, dz + 0.005, 1.02, 0, false)
    q.bar(x, 0.839, dz / 2, x, 1.059, -dz / 2, 0.117, 0xdd9c5a)
    if (i % 5 === 0) {
      q.cube(x, 0.994, 0, 0.162, honey, LIGHT)
      q.light(x, 1.179, 0, 2.758, 0.812)
    }
  }
}
