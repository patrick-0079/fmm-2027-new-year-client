import { seeded, SHOW, type LandZone } from '../rules.ts'
import type { Rocket } from './items.ts'

// World positions, in parade order. Opposite sides of the street light in pairs.
// No per-client RNG or network event is needed to join the show halfway through.
const sites: Record<LandZone, [number, number, number, number?][]> = {
  ridge: [
    [68, 84, 0.63],
    [68, 88, 2.45],
    [74, 87, 2.38],
    [79, 84, -0.55],
    [79, 88, -2.56],
    [60, 62, 0.09],
    [68, 62, 0.2],
    [72, 63, -0.21],
  ],
  // The book has paper tableaux, never a physical ignition inside a page.
  dream: [],
  tide: [
    [-20, 128, 1.59],
    [-29.8, 128, -1.5],
    [-16.74, 134.31, -1.17],
    [21, 130, 1.22],
    [25, 138, -1.58],
    [31, 152, 0.47],
    [25, 160, -1.51],
    [54, 142.32, -1.21],
    [85.62, 136.08, 2.59, 19],
    [101.5, 132.8, -2.36, 19],
    [84.54, 171.11, 2.73, 19],
    [105, 170, -2.59, 19],
  ],
  garden: [
    [-6.6, -13.8, 0.77],
    [6.6, -13.8, -0.76],
    [-5.65, -5.46, 0.35],
    [5.66, -5.935, -0.44],
    [6.61, -6.953, 0.28],
    [-5.772, 3.47, 1.733],
    [5.84, 3.49, -1.733],
    [-3.55, 11.07, 2.15],
    [3.55, 11.07, -2.15],
    [6.97, -10.517, -0.91],
    [15.08, 0.54, -1.02],
    [-14, -39.2, 1.69],
    [-6.1, -46, 0.411],
    [5.94, -47.71, -0.433],
    [11.45, -53.37, -1.41],
  ],
  town: [
    [-2.09, 25.985, 1.3],
    [3.996, 25.985, -1.3],
    [-4.594, 36.151, 1.32],
    [4.594, 36.151, -1.32],
    [-3.118, 43.7, 1.01],
    [3.118, 43.7, -1.01],
    [-3.159, 49.231, 2.13],
    [3.159, 49.231, -2.13],
    [-14.297, 51.947, 1.72],
    [14.297, 51.947, -1.72],
    [-4.851, 56.062, 1.8],
    [4.851, 56.062, -1.8],
    [-3.685, 63.611, 1.87],
    [3.685, 63.611, -1.87],
    [-2.814, 70.145, 1.97],
    [2.814, 70.145, -1.97],
    [-8.526, 82.526, 2.53],
    [9, 85, -2.53],
    [-16, 113.8, 2.83],
    [16, 113.8, -2.83],
    [-10, 114.5, 2.95],
    [10, 114.5, -2.95],
    [-5, 115.7, 3.06],
    [5, 115.7, -3.06],
    [-19.74, 106.75, 0.93],
    [19, 106, -1.81],
  ],
  courage: [
    [27.052, -5.22, 0.32],
    [28.212, 2.417, 1.993],
    [35.158, -4.659, 0.434],
    [38.969, 4.895, 2.71],
    [43.657, -5.402, -0.35],
    [44.295, 5.642, -2.34],
    [44.666, -6.486, -0.48],
    [55.26, 3.803, -1.89],
    [59.998, -7.476, -0.83],
    [60.932, 10.679, -2.14],
    [42.187, 13.542, 2.35],
    [71.86, 12.36, 2.41],
    [79.8, 6.6, -0.92],
    [77.54, -15.11, 0.372],
    [89.69, 12.26, -1.91],
  ],
  hill: [
    [-39.01, -7.062, 0.644],
    [-31.292, -6.354, -0.51],
    [-28.17, 7.06, 1.979],
    [-38.042, 7.016, -1.763],
    [-51, -12, 1.17],
    [-51, 8, 2.016],
    [-60, 14, 2.711],
  ],
}
export const links = 10
export const linkStep = 0.147
export const linkBase = 0.485
export const linkPitch = 0.102
export const stations = (Object.keys(sites) as LandZone[]).flatMap((zone) =>
  sites[zone].map(([x, z, yaw, y = 0], index) => {
    const row = zone === 'town' || zone === 'garden' ? Math.floor(index / 2) : index
    const t = (row % 6) * 9.47 + Math.floor(row / 6) * 0.318 + (index % 2) * 0.108
    return {
      zone,
      x,
      y,
      z,
      yaw,
      c: Math.cos(yaw),
      s: Math.sin(yaw),
      t,
      seed: 117 + index * 617,
      // Colour waves travel in opposite directions down the street before the finale.
      sprays: [
        0.128 + row * 0.26,
        11.962 + (row % 5) * 0.548,
        25.28 + (10 - row) * 0.208,
        38.414 + row * 0.243,
        SHOW - 6.98 + Math.abs(3 - row) * 0.217,
      ],
    }
  })
)
export type Station = (typeof stations)[number]
export const charges = stations
  .flatMap((site) =>
    Array.from({ length: links }, (_, i) => ({
      site,
      t: site.t + linkStep * i,
      side: i % 2 === 0 ? -1 : 1,
      y: site.y + linkBase + linkPitch * i,
    }))
  )
  .sort((a, b) => a.t - b.t)

export interface Feature {
  id: Rocket
  t: number
  x: number
  y: number
  z: number
  yaw: number
  tilt: number
  scale: number
  seed: number
}
export const greetingTime = 44.09
export type Gallery = { px: number; pz: number; py?: number; x: number; y: number; z: number; scale: number }
// Each audience has its own sight line. Raised platforms use a different
// tilt, so the words remain upright even from the airship's deck.
export const galleries: Gallery[] = [
  { px: 0, pz: 105, x: 0, y: 30, z: 153, scale: 3.35 },
  { px: -38, pz: 85, x: -70, y: 33, z: 119, scale: 3.06 },
  { px: 88, pz: 80, x: 94, y: 41, z: 119, scale: 3.36 },
  { px: 106, pz: 41, py: 15, x: 144, y: 44, z: 43, scale: 3.02 },
  { px: 93, pz: 156, py: 19, x: 93, y: 47, z: 202, scale: 3.48 },
  { px: 25, pz: 163, x: 26, y: 33, z: 207, scale: 3.25 },
  { px: -26, pz: 141, x: -35, y: 36, z: 184, scale: 3.18 },
  { px: 87, pz: -8, py: 6, x: 94, y: 32, z: -49, scale: 3.08 },
  { px: -61, pz: -11, py: 9, x: -86, y: 36, z: -54, scale: 3.23 },
  { px: -3, pz: -51, x: -5, y: 34, z: -92, scale: 3.24 },
  { px: -86, pz: 183, py: 9, x: -86, y: 29, z: 145, scale: 2.86 },
  { px: -86, pz: 246, py: 12, x: -86, y: 37, z: 206, scale: 2.98 },
  { px: -86, pz: 301, py: 7, x: -86, y: 28, z: 264, scale: 2.96 },
]
export const greetings: Gallery[] = [
  { px: 8, pz: 5, x: 20, y: 31, z: -44, scale: 3.39 },
  { px: 0, pz: 45, x: 0, y: 37, z: 88, scale: 3.21 },
  { px: -35, pz: 5, x: -36, y: 31, z: -41, scale: 2.98 },
  { px: 47, pz: 4, x: 55, y: 30, z: -39, scale: 3.05 },
  ...galleries,
]
function program() {
  const list: Feature[] = []
  // Centre each picture on its local audience. It remains fixed in space when
  // players turn away or cross into another neighbourhood.
  function stage(
    px: number,
    pz: number,
    x: number,
    y: number,
    z: number,
    scale: number,
    line: ReadonlyArray<[number, Rocket]>,
    py = 0
  ) {
    const yaw = Math.atan2(px - x, pz - z),
      tilt = Math.atan2(y - 2 - py, Math.hypot(x - px, z - pz))
    for (const [t, id] of line) list.push({ id, t, x, y, z, yaw, tilt, scale, seed: 274 + list.length * 37 })
  }
  // Midnight, starlit sea, lucky gifts, galaxy, greeting and gold curtain.
  stage(8, 5, 20, 31, -44, 3.39, [
    [0, 'digits'],
    [2.48, 'bluewhale'],
    [10.96, 'medusa'],
    [18.87, 'airmail'],
    [26.22, 'peony'],
    [28.71, 'lucky'],
    [35.08, 'nebula'],
    [41.76, 'butterfly'],
    [51.68, 'frost'],
    [54.11, 'sakura'],
    [56.56, 'digits'],
  ])
  stage(0, 45, 0, 37, 88, 3.26, [
    [0, 'chime'],
    [6.38, 'saturn'],
    [8.92, 'lucky'],
    [15.31, 'nebula'],
    [22.11, 'chime'],
    [28.39, 'bluewhale'],
    [36.89, 'airmail'],
    [51.71, 'peony'],
    [54.06, 'comet'],
    [56.56, 'digits'],
  ])
  stage(47, 4, 55, 30, -39, 3.05, [
    [0, 'butterfly'],
    [2.62, 'medusa'],
    [10.48, 'airmail'],
    [17.88, 'bluewhale'],
    [26.24, 'frost'],
    [28.67, 'chime'],
    [35.08, 'comet'],
    [37.42, 'lucky'],
    [51.76, 'saturn'],
    [54.067, 'peony'],
    [56.65, 'butterfly'],
  ])
  stage(-35, 5, -36, 31, -41, 2.98, [
    [0, 'saturn'],
    [2.42, 'nebula'],
    [9.23, 'chime'],
    [15.62, 'lucky'],
    [22.02, 'butterfly'],
    [24.61, 'comet'],
    [27.38, 'medusa'],
    [35.29, 'bluewhale'],
    [51.68, 'butterfly'],
    [54.06, 'peony'],
    [56.2, 'willow'],
  ])
  stage(0, 43, -24, 24, 79, 1.74, [
    [2.86, 'comet'],
    [11.47, 'frost'],
    [19.28, 'peony'],
    [27.82, 'willow'],
    [31.26, 'saturn'],
    [37.04, 'butterfly'],
    [42.58, 'comet'],
    [46.65, 'sakura'],
    [51.64, 'frost'],
    [56.73, 'willow'],
  ])
  stage(0, 43, 24, 24, 79, 1.74, [
    [3.17, 'sakura'],
    [11.89, 'butterfly'],
    [19.52, 'saturn'],
    [27.82, 'willow'],
    [32.86, 'peony'],
    [37.38, 'frost'],
    [43.07, 'sakura'],
    [46.8, 'sakura'],
    [51.69, 'comet'],
    [56.73, 'willow'],
  ])
  stage(50, 1, 82, 24, 3, 2.35, [
    [0.32, 'willow'],
    [7.55, 'peony'],
    [15.72, 'frost'],
    [22.32, 'sakura'],
    [27.82, 'willow'],
    [32.89, 'butterfly'],
    [38.97, 'frost'],
    [44.22, 'chime'],
    [52.18, 'peony'],
    [56.72, 'willow'],
  ])
  stage(0, 17, -16, 24, -54, 2.11, [
    [1.66, 'willow'],
    [8.81, 'sakura'],
    [16.48, 'saturn'],
    [22.74, 'comet'],
    [27.73, 'willow'],
    [33.22, 'frost'],
    [39.59, 'peony'],
    [44.6, 'sakura'],
    [50.97, 'comet'],
    [56.64, 'willow'],
  ])
  const themes: Rocket[][] = [
    ['bluewhale', 'medusa', 'saturn', 'comet', 'willow'],
    ['chime', 'airmail', 'lucky', 'nebula', 'sakura'],
    ['peony', 'butterfly', 'frost', 'saturn', 'chime'],
    ['comet', 'saturn', 'nebula', 'bluewhale', 'peony'],
  ]
  for (const [i, box] of galleries.entries()) {
    const { px, pz, x, y, z, scale, py } = box
    const [a, b, c, d, e] = themes[[0, 1, 2, 3, 3, 0, 0, 2, 3, 1, 1, 2, 0][i]]
    stage(
      px,
      pz,
      x,
      y,
      z,
      scale,
      [
        [0, 'digits'],
        [3.07, a],
        [8.47, b],
        [14.26, c],
        [20.92, d],
        [26.93, e],
        [32.76, a],
        [38.96, c],
        [51.93, b],
        [56.54, 'digits'],
      ],
      py
    )
  }
  return list.sort((a, b) => a.t - b.t)
}
export const features = program()

export const gold = 0xffac39,
  pink = 0xff3b87,
  lilac = 0xae79ff,
  mint = 0x66ffe3,
  ice = 0x5fbcff
export interface Burst {
  t: number
  x: number
  y: number
  z: number
  r: number
  color: number
  heart: boolean
  seed: number
}
function schedule() {
  const list: Burst[] = []
  const add = (t: number, x: number, y: number, z: number, r: number, color: number, heart = false) => {
    list.push({ t, x, y, z, r, color, heart, seed: 805 + list.length * 291 })
  }
  // The first trio hangs over the screen. The northern sequence is also
  // visible through the cottage glazing. All coordinates remain world-space.
  add(0, -4.25, 22, -41, 8.67, gold)
  add(0.51, 35, 19.15, -32, 8.5, pink, true)
  add(0.91, 44, 18, -9, 8.6, lilac)
  add(1.34, -15, 15, -54, 5.6, mint)
  add(1.93, 2, 9, -58, 5.9, gold)
  add(2.21, 47, 18, 1, 6.4, pink)
  add(2.35, 15, 10, -32, 3.4, ice)
  const rnd = seeded(771)
  for (let i = 0; i < 17; i++) {
    const t = 3.17 + i * 2.993
    const colors = [pink, gold, ice, lilac, mint]
    const x = rnd() * 9 - 4.5
    add(t, x, i % 2 === 0 ? 11 : 16, -57, 7.4, colors[i % 5], i % 3 === 0)
    add(t + 0.382, 35 + rnd() * 9, 13 + rnd() * 9, -29, 7.2, colors[(i + 1) % 5])
    add(t + 0.68, -21 - rnd() * 8, 14, -36, 6.5, colors[(i + 2) % 5])
    add(t + 1.03, 11 + rnd() * 10, 10 + rnd() * 4, -39, 5.2, i % 2 ? pink : gold, i % 2 === 1)
    add(t + 1.62, 34, 13, 20, 5 + rnd() * 3, colors[(i + 3) % 5])
    add(t + 1.865, -24, 16, 33, 7.2, colors[i % 5])
    add(t + 2.04, 4, 14, -43, 5.7, colors[(i + 1) % 5])
    add(t + 2.37, -46, 14, -7, 8.6, colors[(i + 3) % 5])
  }
  add(27.36, -18, 16, -46, 9, lilac)
  add(27.83, 43, 17, -18, 8, ice)
  add(28, 2, 23, -52, 9, gold)
  add(28.54, 37, 18, -35, 7.2, pink, true)
  add(28.77, 40, 11, -32, 5, gold)
  add(28.87, -32, 17, 22, 8, pink, true)
  // Additional volleys face the southern clock tower and the two outskirts.
  add(0.184, -2.216, 9.331, -57, 4.183, gold)
  for (let i = 0; i < 14; i++) {
    const start = 0.062 + i * 4.08
    add(start, 0, 17, 83, 7.4, i % 2 ? lilac : gold)
    add(start + 2.011, -31, 18 + (i % 3) * 2, 38, 8.55, i % 2 ? mint : ice)
    add(start + 2.445, 32, 16 + (i % 4), 41, 7.65, i % 2 ? pink : gold, i % 3 === 2)
    add(start + 2.939, i % 2 ? -22 : 21, 22, 85, 8.71, i % 2 ? gold : lilac)
    add(start + 0.662, -19, 21, 75, 7.64, pink, true)
    add(start + 1.614, 21, 19, 69, 7.472, i % 2 ? ice : mint)
    add(start + 0.27, -39, 19, -48, 9.55, i % 2 ? pink : gold, i % 2 === 1)
    add(start + 0.343, 70, 18, -43, 8.96, i % 2 ? ice : gold)
    add(start + 1.301, 85, 16, -9, 8.22, i % 2 ? lilac : pink, i % 2 === 0)
  }
  // Synchronized curtain. The central band stays clear for the numerals.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const t = SHOW - 6.04 + i * 0.529
      add(t, 17 + side * (19 + i * 1.77), 19 + i * 1.49, -36 - i, 5.7 + i * 0.59, i % 2 ? gold : mint)
      add(t + 0.08, side * (18 + i * 2.29), 19 + i * 1.57, 73, 6.32, i % 2 ? ice : pink)
      add(t + 0.164, 55 + side * (15 + i * 1.54), 19 + i * 1.53, -34, 5.17, i % 2 ? pink : gold)
    }
    add(SHOW - 3.02, 20 + side * 22.75, 21.81, -33, 9.21, gold)
    add(SHOW - 2.86, side * 31.25, 23.19, 69, 8.28, gold)
    add(SHOW - 2.97, -34 + side * 15, 21, -35, 8.39, side === 1 ? pink : ice)
  }
  // Side blooms keep the main silhouette and the four greeting glyphs clear.
  for (const [i, box] of galleries.entries()) {
    const { x, z, y, px, pz } = box
    const angle = Math.atan2(px - x, pz - z)
    const palette = [gold, ice, mint, lilac, pink]
    for (let j = 0; j < 19; j++) {
      const t = 0.43 + j * 3.063 + (i % 3) * 0.19
      const side = j % 2 ? 1 : -1
      const spread = 14.3 + rnd() * 6
      const sx = x + Math.cos(angle) * side * spread
      const sz = z - Math.sin(angle) * side * spread
      const h = y - 10.4 + rnd() * 5
      add(t, sx, h, sz, 5.5 + rnd() * 2.7, palette[(i + j) % 5], j % 7 === 4)
    }
    for (const d of [-1, 1]) {
      add(56.84, x + 18 * d * Math.cos(angle), y - 9, z - 18 * d * Math.sin(angle), 8.6, gold)
    }
  }
  return list
}

export const bursts = schedule().sort((a, b) => a.t - b.t)
