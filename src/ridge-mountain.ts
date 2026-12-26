import {
  type Part,
  BEAM,
  CASCADE,
  CHECK,
  LIGHT,
  NEON,
  R,
  SNOW,
  SOFT,
  WOOD,
  cream,
  gold,
  oak,
  pine,
  snow,
  star,
  walnut,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { fir } from './garden.ts'
import { lantern, parcel, planter } from './props.ts'
import {
  bow,
  candy,
  honey,
  indigo,
  plaque,
  railing,
  rock,
  rope,
  ruby,
  silk,
  stationArch,
  steps,
  tau,
  teal,
} from './ridge-kit.ts'
import { trackPose } from './rides.ts'
import { tint } from './lighting.ts'

// The lower train bore, intermediate adits, ridge and summit are ordinary
// solid terraces. Leave a two-metre shaft all the way through both terraces.
function terrace(p: Part, y: number, lo: number, start: number, end: number) {
  const floor = (a: number, b: number, c: number, d: number) => {
    const h = y - lo
    p.solid((a + b) / 2, y - h / 2, (c + d) / 2, b - a, h, d - c, rock)
    p.box((a + b) / 2, y - 0.085, (c + d) / 2, b - a + 0.021, 0.2, d - c + 0.021, snow, SNOW)
  }
  floor(start, 116.95, 23, end)
  floor(116.95, 119.05, 23, 28.73)
  floor(116.95, 119.05, 31.27, end)
  floor(119.05, 122, 23, end)
}
function bluff(p: Part, length: number, h: number, seed = 0) {
  const n = Math.ceil(length / 1.53)
  for (let j = 0; j < n; j++) {
    const w = length / n,
      x = (j + 0.5) * w - length / 2
    const layers = Math.ceil(h / 1.53)
    for (let i = 0; i < layers; i++) {
      const r = p.rnd(),
        d = 0.21 + r * 0.49
      p.solid(x, ((i + 0.5) * h) / layers, 0, w, h / layers, d, tint(rock, 0.78 + p.rnd() * 0.42))
      if (i === layers - 1 || p.rnd() < 0.23)
        p.box(x, ((i + 1) * h) / layers - 0.06, 0, w + 0.03, 0.135, d + 0.145, 0xd5e3fb, SNOW)
      if ((j + i + seed) % 6 === 1)
        p.box(x + w * 0.163, ((i + 0.28) * h) / layers, d * 0.498, w * 0.38, 0.162, 0.063, 0x968599)
    }
  }
}

function slopes(m: Motion) {
  const p = m.b.root
  terrace(p, 8.8, 7.95, 78, 55.5)
  terrace(p, 15, 8.8, 103, 45)
  for (const [z0, z1] of [
    [23, 40.76],
    [45.24, 55.5],
  ]) {
    p.solid(78.2, 4.1, (z0 + z1) / 2, 0.4, 8.2, z1 - z0, rock)
    bluff(p.at(78, 0, (z0 + z1) / 2, -R), z1 - z0, 8.8)
  }
  p.solid(78.25, 7.75, 43, 0.52, 1.45, 4.48, rock)
  p.solid(121.68, 4.1, 39.25, 0.64, 8.2, 32.5, rock)
  p.solid(100, 4.1, 23.28, 44, 8.2, 0.56, rock)
  for (const [a, b] of [
    [78, 80.3],
    [83.8, 122],
  ]) {
    p.solid((a + b) / 2, 4.08, 55.26, b - a, 8.16, 0.48, rock)
    bluff(p.at((a + b) / 2, 0, 55.47), b - a, 8.8)
  }
  p.solid(82.05, 5.91, 55.26, 3.5, 4.45, 0.48, rock)
  bluff(p.at(103, 8.8, 34, -R), 22, 6.2)
  bluff(p.at(112.5, 8.8, 45), 19, 6.2)
  // Pine path and a second, narrower shortcut above the forest.
  steps(p.at(60.4, 0, 53.5, R), 44, 0.4, 3.44)
  steps(p.at(60.4, 0, 25.8, R), 44, 0.4, 2.21, 0.2, false)
  steps(p.at(70, 0, 43, R), 20, 0.4, 3.46)
  stationArch(m, p.at(77.75, 4, 43, -R), '星晶矿洞', 4.1, 0x8c553f, 2.92)
  for (const s of [-1, 1]) silk(p.at(77.52, 6.2, 43 + 1.61 * s, -R), 0.736, 0.44)
  stationArch(m, p.at(60.5, 0, 53.5, -R), '星灯山', 3.91, teal)
  steps(p.at(90.6, 8.8, 27, R), 31, 0.4, 2.34, 0.2, false)
  steps(p.at(104.8, 8.8, 55.54, Math.PI), 31, 0.34, 3.19)
  // Rugged skirts soften the otherwise straight silhouettes. Keep the
  // bridge exits and the mouth of the two staircases clear.
  for (const [x, z, w, d, h] of [
    [77.1, 32.75, 1.72, 7.98, 6.7],
    [75.25, 32, 2, 5.5, 4.2],
    [75.3, 38.2, 4, 1.66, 5.8],
    [77, 48.94, 2.07, 4.71, 6.4],
    [75.27, 49.31, 1.63, 2.9, 4.27],
    [101.96, 35, 2.24, 10.36, 4.95],
    [100.33, 34, 1.19, 7.27, 2.79],
    [102.16, 43.22, 1.77, 3.57, 4.72],
    [107.71, 45.81, 2.52, 1.81, 4.78],
    [110, 45.95, 2.04, 2, 2.73],
    [119.5, 46, 3.1, 2, 4.82],
    [120.7, 48.9, 2.3, 3.8, 3.09],
  ]) {
    const y = x >= 90 ? 8.8 : 0
    p.solid(x, y + h / 2, z, w, h, d, rock)
    p.box(x, y + h - 0.045, z, w + 0.086, 0.121, d + 0.071, snow, SNOW)
  }
  for (const [x, y, z, h] of [
    [59, 0, 23, 5.1],
    [58, 0, 27.8, 7.4],
    [67, 0, 28.3, 4.6],
    [74.6, 0, 28.8, 4.1],
    [70, 0, 30, 6.6],
    [72, 0, 33, 6.4],
    [73.4, 0, 36, 4.3],
    [58.2, 0, 36, 4.5],
    [60.7, 0, 38.4, 3.6],
    [66, 0, 37.8, 6.2],
    [70, 0, 39.7, 4.3],
    [68, 0, 46.2, 5.9],
    [72, 0, 49.2, 4],
    [64.4, 0, 48, 5.3],
    [58.3, 0, 47.8, 5.1],
    [60.8, 0, 57.8, 6.3],
    [63.4, 0, 59, 3.8],
    [69.9, 0, 56.92, 4.85],
    [72.4, 0, 58.4, 6.67],
    [76.91, 0, 61.41, 5.2],
    [78.6, 8.8, 30.4, 4.24],
    [79.82, 8.8, 37.97, 5.5],
    [79.89, 8.8, 46.89, 6.3],
    [89.57, 8.8, 32.2, 4.2],
    [93.1, 8.8, 31.21, 5.89],
    [91.85, 8.8, 39.2, 3.9],
    [98.9, 8.8, 41.7, 5.78],
    [86.5, 8.8, 47.38, 6.75],
    [88.85, 8.8, 53.3, 4.5],
    [101.3, 8.8, 49.28, 5.71],
    [110.4, 8.8, 50.8, 4.25],
    [113.5, 8.8, 53.9, 4.65],
    [104.71, 15, 31.47, 5.32],
    [106.51, 15, 24.77, 4.83],
    [113.64, 15, 25.49, 5.4],
    [119.71, 15, 25.92, 4.35],
    [120.51, 15, 36.23, 6.15],
    [113.75, 15, 38.27, 3.41],
    [120.33, 15, 42.11, 5.42],
  ])
    fir(p.at(x, y, z), h, 1, true)
  for (let j = 0; j < 17; j++) {
    const x = 60 + j * 4
    const h = 8.2 + 4 * Math.cos(j * 1.17) + p.rnd() * 3
    if (x < 72) continue
    for (let k = 0; k < 3; k++) {
      const y = h + 3.1 * k
      // The south stairs out of the lantern river end just north of the
      // gorge fence at z=17. Reserve the strip behind it for the cliff.
      const z = x <= 108 ? 18.5 : 16.2
      const depth = x <= 108 ? 2.7 - k * 0.57 : 6 - k
      p.solid(x, (y - 0.8) / 2, z, 7 - k, y + 0.8, depth, rock)
      p.solid(x, y, z, 7.2 - k, 0.44, depth + 0.2, snow, SNOW)
    }
  }
  for (let j = 0; j < 12; j++) {
    const z = 21 + j * 3.94,
      h = 6.1 + Math.sin(j) * 2.1 + p.rnd() * 5
    p.box(128, h / 2, z, 7, h, 6.29, rock)
    p.box(128, h, z, 7.3, 0.47, 6.58, snow, SNOW)
    fir(p.at(126, h, z), 3 + p.rnd() * 4.5, 0)
  }
  // Prevent jumping into the narrow gap behind the shaft or onto the map seam.
  for (const [x, y, z, w, a] of [
    [90.5, 8.8, 23.25, 25, 0],
    [112.5, 15, 23.25, 19, 0],
    [121.75, 15, 34, 22, R],
    [121.75, 8.8, 50.25, 10.5, R],
    [78.18, 8.8, 39.4, 23, R],
  ])
    railing(p.at(x, y, z, a), w)
}

function camp(m: Motion) {
  const p = m.b.root.at(65, 0, 33.4)
  p.action('ridgeFire', '往篝火里添松果', 0, 0.83, 0, 2.43)
  for (let j = 0; j < 12; j++) {
    const q = p.at(0, 0, 0, (j * tau) / 12)
    q.box(0, 0.164, 1.17, 0.61, 0.34, 0.42, rock)
    if (j % 2) q.box(0, 0.19, 0.06, 0.24, 0.26, 1.61, walnut, WOOD)
  }
  p.block(0, 0, 2.12, 2.12, 0.52)
  p.light(0, 1.1, 0, 7.4, 4.7)
  p.glow(0, 0.83, 0, 4.2, 0.67, 0xff9140)
  for (let i = 0; i < 3; i++) {
    const q = p.at(Math.cos((i * tau) / 3) * 0.34, 0.24, Math.sin((i * tau) / 3) * 0.34)
    m.moving(
      q,
      (k) => {
        k.box(0, 0.37, 0, 0.48, 0.71, 0.48, 0xff6a30, NEON)
        k.box(0.073, 0.71, 0, 0.31, 0.38, 0.32, 0xffa42c, NEON)
        k.box(0, 0.91, -0.09, 0.17, 0.19, 0.134, honey, LIGHT)
      },
      (mesh, s) => {
        const t = s.age('ridgeFire')
        mesh.scale.y = s.slow ? 1 : 0.92 + Math.sin(s.t * 8.15 + i * 1.79) * 0.227 + Math.max(0, 1 - t / 4)
      }
    )
  }
  m.moving(
    p,
    (q) => {
      for (let i = 0; i < 36; i++)
        q.cube(
          q.rnd() * 1.24 - 0.62,
          q.rnd() * 1.54 + 0.42,
          q.rnd() * 1.24 - 0.62,
          0.064,
          i % 3 ? honey : 0xff7733,
          LIGHT
        )
    },
    (mesh, s) => {
      const f = s.age('ridgeFire') / 3.41
      mesh.visible = f < 1
      if (mesh.visible && !s.slow) {
        mesh.position.y = 4 * f
        mesh.rotation.y = 2 * f
        mesh.scale.setScalar(1 - f * f)
      }
    }
  )
  for (const side of [-1, 1]) {
    const q = p.at(-0.21, 0, side * 2.23)
    q.solid(0, 0.34, 0, 3.36, 0.45, 0.48, oak, WOOD)
    for (const end of [-1, 1]) q.box(end * 1.22, 0.15, 0, 0.27, 0.31, 0.46, walnut)
  }
  const tent = p.at(-4.1, 0, -2.27, -0.35)
  for (let i = 0; i < 10; i++) {
    const w = 3.01 - 0.288 * i
    for (const side of [-1, 1])
      tent.box((side * w) / 2, 0.153 + i * 0.266, 0, 0.22, 0.29, 3.2, i === 9 ? cream : ruby, CHECK)
    tent.box(0, 0.153 + i * 0.266, -1.49, w, 0.27, 0.19, cream)
  }
  tent.block(0, 0, 3.19, 3.21, 2.74)
  tent.box(0, 0.107, 0, 1.78, 0.19, 2.43, teal, CHECK)
  lantern(tent.at(1.2, 0, 1.98))
}

function cabin(m: Motion) {
  const p = m.b.root.at(84, 8.8, 31.4)
  for (let i = 0; i < 12; i++) {
    const h = 0.157 + i * 0.276
    for (const s of [-1, 1]) {
      p.box(s * 3, h, 0, 0.33, 0.269, 5.69 + (i % 2) * 0.33, i % 2 ? oak : pine, WOOD)
      p.box(s * 2.11, h, 2.71, 2.18, 0.269, 0.36, i % 2 ? pine : oak, WOOD)
    }
    p.box(0, h, -2.71, 6.51, 0.269, 0.38, i % 2 ? pine : oak, WOOD)
  }
  p.block(0, -2.71, 6.33, 0.38, 3.44, 0)
  for (const s of [-1, 1]) {
    p.block(s * 3, 0, 0.36, 5.6, 3.44, 0)
    p.block(s * 2.11, 2.71, 2.18, 0.36, 3.44, 0)
    p.box(s * 2.01, 1.77, 2.943, 1.29, 1.45, 0.13, 0xffbd58, LIGHT)
    p.box(s * 2.01, 1.78, 3.017, 1.41, 0.095, 0.086, walnut)
    p.box(s * 2.01, 1.77, 3.016, 0.075, 1.58, 0.069, walnut)
    planter(p.at(s * 2, 0, 3.19), 1.58)
  }
  p.box(0, 0.043, 0, 5.88, 0.092, 5.61, oak, WOOD)
  p.block(0, 0, 6.75, 6.5, 3.63, 3.24)
  for (let i = 0; i < 11; i++) {
    const w = 7.52 - i * 0.677
    const y = 3.4 + 0.189 * i
    p.solid(0, y, 0, w, 0.2, 6.8, teal, WOOD)
    p.box(0, y + 0.076, 0, w + 0.079, 0.094, 6.87, snow, SNOW)
  }
  p.solid(-1.97, 4.84, -1.41, 0.73, 2.18, 0.851, 0x9a5749)
  p.solid(-1.97, 5.95, -1.41, 0.93, 0.243, 1.04, walnut)
  p.solid(-1.87, 0.73, -1.83, 1.08, 1.46, 1.21, 0x493441)
  p.box(-1.87, 0.72, -1.217, 0.791, 0.65, 0.09, 0xff9533, LIGHT)
  p.solid(-1.87, 2.36, -1.83, 0.41, 1.943, 0.356, indigo)
  p.solid(0.83, 0.782, -1.67, 2.41, 0.18, 1.15, pine, WOOD)
  for (const s of [-1, 1]) p.solid(0.83 + s * 0.975, 0.38, -1.69, 0.16, 0.754, 0.857, walnut, BEAM)
  p.action('ridgeCabin', '煮一壶松针茶', 0.54, 1.05, -1.07)
  p.solid(0.44, 1.093, -1.53, 0.537, 0.454, 0.514, ruby)
  p.box(0.44, 1.319, -1.53, 0.423, 0.11, 0.418, cream)
  p.cube(0.44, 1.415, -1.53, 0.112, gold)
  p.box(0.111, 1.15, -1.51, 0.266, 0.15, 0.15, ruby)
  lantern(p.at(1.47, 0.87, -1.68), 0.72)
  p.light(0, 2.63, 1.43, 5.1, 3.84)
  p.light(-1.48, 1.58, -1.18, 5.15, 3.42)
  for (const side of [-1, 1]) {
    silk(p.at(2.74 * side, 2.536, 3.185), 0.756, 0.479)
    bow(p.at(2.01 * side, 2.62, 3.08), 1.09)
  }
  plaque(m, p.at(0, 3.244, 3.48), '松针小屋', 2.49, teal)
  rope(p.at(0, 3.22, 3.34), 6.96, 0.519, true)
  for (let k = 0; k < 3; k++)
    m.moving(
      p.at(-1.97, 6.1, -1.41),
      (q) => {
        q.cube(0, 0, 0, 0.49, 0xc3c7ea, SOFT)
        q.cube(0.29, 0.13, 0.031, 0.33, snow, SOFT)
      },
      (mesh, s) => {
        mesh.visible = s.age('ridgeCabin') < 15
        if (!mesh.visible) return
        const f = s.slow ? k / 3 : (s.t * 0.324 + k / 3) % 1
        mesh.position.set(p.x - 1.97 + 1.4 * f * f, p.y + 6.1 + 2.9 * f, p.z - 1.41)
        mesh.scale.setScalar(1.22 * (1 - f))
      }
    )
}

// Local +z points to the waterfall at either end. Keep the banks below a
// single step so both shallows stay walkable. No extra colliders or lights.
function shallows(p: Part, width: number, depth: number) {
  const half = width / 2
  const colors = [0x586781, 0x7887a2, 0x506584, 0x617b91, 0x758e9d]
  let n = 0
  function stone(x: number, z: number, length: number, span: number, angle: number) {
    const q = p.at(x, 0, z, angle)
    const h = 0.103 + 0.014 * ((3 * n) % 5)
    q.box(0, h / 2 - 0.02, 0, length, h + 0.04, span, colors[n % colors.length])
    if (n % 3 === 1) q.box(-0.056, h, 0, length * 0.78, 0.066, span * 0.81, snow, SNOW)
    n++
  }
  const end = (width - 1.04) / 5
  for (let i = -2; i <= 2; i++) {
    stone(i * end, 0.092 * Math.cos(i * 2), end + 0.163, 0.5 + 0.12 * Math.sin(i * 3.82), i * 0.075)
  }
  for (const s of [-1, 1]) {
    stone(s * (half - 0.265), 0.25, 1.619, 0.91, -s * 0.77)
    const count = Math.round(depth)
    const size = (depth - 0.48) / count
    for (let i = 0; i < count; i++) {
      const k = i * 2.12 + s
      const x = s * (half - 0.105 + 0.093 * Math.cos(k))
      stone(x, 0.48 + (i + 0.5) * size, size + 0.16, 0.61 + 0.14 * Math.sin(k), R + 0.107 * Math.sin(k))
    }
  }
}

function suspension(m: Motion) {
  const p = m.b.root
  // Two abutments remain open below for the train and mountain tunnel.
  for (const x of [83, 103.6]) {
    p.solid(x, 8.41, 57.73, 7.8, 0.78, 4.72, rock)
    p.box(x, 8.745, 57.73, 7.85, 0.13, 4.77, snow, SNOW)
  }
  for (let j = 0; j < 32; j++) {
    const f = (j + 0.5) / 32,
      x = 86.9 + 12.8 * f
    const y = 8.8 - 0.79 * Math.sin(f * Math.PI)
    p.solid(x, y - 0.105, 58, 0.394, 0.21, 2.35, j % 2 ? oak : pine, WOOD)
    for (const s of [-1, 1]) {
      const z = 58 + s * 1.13
      const h = 2.9 - 1.72 * Math.sin(f * Math.PI)
      p.box(x, y + h, z, 0.421, 0.098, 0.104, walnut, WOOD)
      p.box(x, y + 0.97, z, 0.428, 0.105, 0.117, gold)
      p.block(x, z, 0.4, 0.119, y + 1.17, y - 0.102)
      if (j % 2 === 0) {
        p.box(x, y + h / 2, z, 0.077, h, 0.081, walnut, BEAM)
        p.cube(x, y + h + 0.044, z, 0.142, honey, LIGHT)
      }
    }
  }
  for (const x of [86.77, 99.81])
    for (const s of [-1, 1]) {
      const q = p.at(x, 8.8, 58 + s * 1.23)
      q.solid(0, 1.506, 0, 0.29, 3.012, 0.314, pine, BEAM)
      lantern(q.at(0, 3.02, 0), 0.84)
    }
  // The cascade starts at the lip of the upper pond and falls behind
  // the rope bridge. Ripples are animated by the shared water shader.
  p.box(94, 8.801, 52.42, 5.09, 0.091, 6.49, 0x477893)
  shallows(p.at(94, 8.8, 49.175), 5.09, 6.49)
  for (let i = 0; i < 9; i++) {
    const x = 94 + 1.62 * Math.cos(2.31 * i)
    p.box(x, 8.847, 51.2 + 0.48 * i, 0.36 + 0.16 * Math.sin(i), 0.028, 0.069, 0x76c5db, CASCADE)
  }
  p.block(93.96, 55.76, 5.09, 0.82, 8.8, 0)
  p.block(93.96, 56.12, 5.09, 0.61, 0.49, 0)
  for (let i = 0; i < 16; i++) {
    const x = 91.59 + 0.316 * i
    const d = 0.37 + p.rnd() * 0.42
    const crest = 8.886 + 0.021 * Math.sin(i * 2.3)
    p.box(x, crest / 2, 55.754, 0.34, crest, d, 0x479fd4, CASCADE)
    const spray = 0.32 + p.rnd() * 0.3
    p.box(x, spray / 2 + 0.015, 56.107 + 0.077 * Math.cos(i * 2.4), 0.39, spray, 0.614, 0x79d7ff, CASCADE)
  }
  p.box(94, 0, 57.46, 6.19, 0.11, 3.82, 0x4897ab)
  shallows(p.at(94, 0, 59.37, Math.PI), 6.19, 3.82)
  // Keep each streak in the water and embed its base below the surface.
  // The same three draws per streak preserve the rest of the district.
  for (let j = 0; j < 24; j++) {
    const x = 94 + ((j % 4) - 1.5) * 1.14 + (p.rnd() - 0.5) * 0.94,
      z = 56.59 + (Math.floor(j / 4) + 0.9 * p.rnd()) * 0.361
    p.box(x, 0.056, z, 0.183 + p.rnd() * 0.39, 0.033, 0.074, j % 3 ? 0xc1e8ef : 0x77c6d6, NEON)
  }
}

function summit(m: Motion) {
  const p = m.b.root.at(109, 15, 34.6)
  fir(p, 10.79, 1, true)
  // Bright garlands sit just outside the rectangular leaf tiers. The
  // silhouette remains readable when tiny baubles are culled in the fog.
  for (let k = 0; k < 4; k++) {
    const radius = 3.12 - k * 0.59
    for (let j = 0; j < 24; j++) {
      const a = (tau * j) / 24
      const q = p.at(0, 3.334 + k * 2.048 + 0.34 * Math.cos(4 * a), 0, a)
      q.box(0, 0, radius, 0.273 * radius, 0.066, 0.066, honey, NEON)
      if (j % 3 === 0) q.cube(0, -0.177, radius, 0.211, candy[(k + j) % 5], LIGHT)
      if (j % 6 === 0 && k % 2 === 0) bow(q.at(0, 0, radius + 0.121), 1.071)
    }
  }
  p.action('ridgeSummit', '拉动星树的灯绳', 0.38, 1.13, 3.07, 2.23)
  p.box(0.38, 2.19, 2.99, 0.058, 2.57, 0.05, gold)
  p.glyph(star, 0.38, 1.16, 2.99, 0.118, 0.132, honey, LIGHT)
  for (let i = 0; i < 69; i++) {
    const f = i / 69
    const q = p.at(0, 2.36 + 7.74 * f, 0, 4.52 * tau * f)
    const z = 3.14 - f * 2.56
    q.cube(0, 0, z, 0.179, candy[i % 5], LIGHT)
    if (i % 5 === 0) q.glow(0, 0, z, 1.39, 0.49, candy[i % 5], true)
    if (i % 9 === 0) q.light(0, 0, z, 4.8, 2.79)
  }
  for (const a of [0, R]) p.at(0, 0, 0, a).glyph(star, 0, 11.51, 0, 0.426, 0.32, honey, LIGHT)
  for (const a of [0, R]) p.at(0, 0, 0, a).block(0, 0, 2.99, 0.32, 13.01, 10.03)
  p.glow(0, 11.51, 0, 7.15, 0.87, honey, true)
  for (let i = 0; i < 6; i++) {
    const q = p.at(0, 0, 0, (i * tau) / 6 + 0.52).at(0, 0, 3.55)
    parcel(q, 0.547 + p.rnd() * 0.48, candy[i % 5])
  }
  for (let j = 0; j < 5; j++)
    m.moving(
      p,
      (q) => {
        for (let i = 0; i < 13; i++) {
          const a = (i * tau) / 13 + j * 0.43
          const r = 3.67 - j * 0.484
          q.at(0, 2.89 + 1.64 * j, 0, a).glyph(star, 0, 0, r, 0.091, 0.078, honey, LIGHT)
        }
      },
      (mesh, s) => {
        const age = s.illumination
        mesh.visible = age > 2 + j * 0.38 && age < 16
        if (mesh.visible) mesh.rotation.y = s.slow ? 0 : age * 0.45
      }
    )
  m.moving(
    p,
    (q) => {
      q.glyph(star, 0, 0, 0, 0.18, 0.28, cream, LIGHT)
      q.glyph(star, 0, 0, -0.1, 0.234, 0.178, honey, LIGHT)
    },
    (mesh, s) => {
      const f = s.illumination
      mesh.visible = f >= 0 && f < 11
      if (!mesh.visible) return
      if (f < 5) {
        mesh.position.set(
          100 + 9 * Math.min(1, f * 0.42),
          4 + 22.9 * Math.pow(f / 5, 0.757),
          37 - (2.4 * f) / 5
        )
      } else if (f < 8.6) {
        const a = trackPose('ridgeCable', 1 - (f - 5) / 3.6)
        mesh.position.set(a.x, a.y + 3.34, a.z)
      } else {
        const t = (f - 8.6) / 2.4
        mesh.position.set(78 + 17 * t, 4.34 + 6.36 * t + Math.sin(t * Math.PI) * 6.61, 72 + 14 * t)
      }
      mesh.rotation.y = s.slow ? 0 : 2 * f
    }
  )
}

export function mountain(m: Motion) {
  slopes(m)
  camp(m)
  cabin(m)
  suspension(m)
  summit(m)
}
