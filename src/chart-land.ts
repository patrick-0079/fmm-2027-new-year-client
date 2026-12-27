import { bayRoads, canalBridges, harbourBridges } from './bay-plan.ts'
import { globalPoint, BRIDGE, HOUSE_Z, seeded } from './rules.ts'
import { hillCreek, pineBridges, pineStream } from './valley-plan.ts'
import { shopData } from './surfaces.ts'
import { trackPose } from './rides.ts'
import { mineLake, stationPath } from './ridge-layout.ts'
import type { Ink, Pair } from './chart-ink.ts'

function track(id: Parameters<typeof trackPose>[0], start = 0) {
  return Array.from({ length: 129 }, (_, i): Pair => {
    const p = trackPose(id, start + ((1 - start) * i) / 128)
    return [p.x, p.z]
  })
}

// Shared shorelines and entrances in world coordinates. Leave a dark seam
// under every bridge so a path over water reads clearly even at full extent.
export function drawLand(q: Ink) {
  const { rect, ring, line, dot, cream, ink, river, bridge, trail } = q
  const pads: [number, number, number, number, string][] = [
    [-0.57, -27.73, 32.79, 84.46, '#deeff8'],
    [-35, 0, 24, 34, '#cddaf6'],
    [-61.5, -8.5, 29, 51, '#abc3ed'],
    [22.19, -3.25, 3.29, 27.23, '#e5eff9'],
    [46, 0, 42, 34, '#bce4cd'],
    [86, -5.5, 38, 45, '#a0d9c7'],
    [0, 68.5, 112, 97, '#cce6ee'],
    [90, 69, 68, 98, '#cbd0ed'],
  ]
  for (const [x, z, w, h] of pads) rect(x, z + 1.08, w + 1.68, h + 1.97, '#5475a8', 3.12)
  for (const [x, z, w, h] of pads) rect(x, z, w, h, '#fffdf4', 2.68)
  for (const [x, z, w, h, tint] of pads) rect(x, z, w - 1.02, h - 1.23, tint, 2.21)
  rect(-63, -12.5, 24, 29, '#deedff', 4.3)
  rect(90, 91, 66, 50, '#f4dacf', 2.37)
  for (const [x, z, w, h] of [
    [-42, 71, 21, 17],
    [-41, 104, 24, 19],
    [16, 77, 18, 14],
    [0, 104, 41, 24],
    [44, 97, 18, 17],
  ]) {
    rect(x, z, w, h, '#e1c7b7', 2.3)
  }
  const rng = seeded(2027)
  const stream = (x: number, z: number, w: number, h: number) => {
    rect(x, z, w + 0.78, h + 0.67, '#6e8fb7', 0.53)
    rect(x, z, w, h, river, 0.42)
    const n = Math.round(Math.max(w, h) / 2.91)
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n - 0.5
      rect(
        x + (w > h ? t * w : rng() * 1.8 - 0.9),
        z + (w > h ? rng() * 1.4 - 0.7 : t * h),
        0.64 + rng() * 0.766,
        0.23,
        '#93e2f7',
        0.096
      )
    }
  }
  stream(-0.63, pineStream, 32.9, 3.3)
  stream(18.1, -7, 4.73, 37)
  stream(52, 0, 4.6, 34)
  stream(86, -5.5, 4.92, 45)
  stream(28.5, 68.5, 5, 97)
  stream(-15, 89, 82, 5)
  stream(-23.5, 104, 5, 27)
  for (const reach of hillCreek) stream(...reach)
  // The mineral path, the two forest crossings and the streets all follow
  // the same turns as their walkable counterparts, including the east quays.
  const roads: Pair[][] = [
    [
      [0, HOUSE_Z],
      [0, 20],
    ],
    [
      [-12.7, -20],
      [-13.2, -39],
      [-10, -44],
      [-10, -59],
    ],
    [
      [12, -18],
      [12.6, -41],
      [5.5, -48],
      [5.5, -59],
    ],
    [
      [-10, -46],
      [5.5, -46],
    ],
    [
      [-10, -55],
      [5.5, -55],
    ],
    [
      [0, BRIDGE],
      [46.75, BRIDGE],
      [46.75, 1],
      [66.92, 1],
    ],
    [
      [22.13, -15],
      [22.13, 9.3],
    ],
    [
      [-10, 5],
      [-41.5, 5],
      [-41.5, -1],
      [-35, -1],
    ],
    [
      [-35, -10.68],
      [-35, 11],
      [-34, 17],
      [-34, 22],
    ],
    [
      [-42, -6],
      [-49.5, -6.2],
      [-61.26, -6.2],
      [-61.26, -14],
      [-61, -19],
    ],
    [
      [-47, 1],
      [-54, 1],
    ],
    [
      [-47, 14],
      [-55, 14],
    ],
    [
      [-71, -12],
      [-61, -12],
    ],
    [
      [-69, -12],
      [-69, -2],
    ],
    [
      [31, -8.4],
      [31, 7],
      [39, 7],
    ],
    [
      [34, 7],
      [34, 20],
      [34, 38],
    ],
    [
      [46.75, -12],
      [46.75, 14],
    ],
    [
      [58.11, -9.2],
      [58.11, 11.67],
      [62, 11.67],
      [62, 20],
    ],
    [
      [58.11, 5.43],
      [62.83, 5.43],
    ],
    [
      [65, 1],
      [69, 1],
      [69, 10],
      [76, 10],
      [76, -9],
      [96, -9],
      [96, 10],
    ],
    [
      [67, 8.8],
      [96, 8.8],
      [99, 3],
      [99, -16],
      [96, -21],
    ],
    ...bayRoads,
    [
      [56, 42],
      [65, 42],
      [70, 43],
      [77.75, 43],
    ],
    [
      [62, 20],
      [62, 34],
      [65, 42],
      [60.5, 53.5],
      [60.5, 66],
    ],
    [
      [56, 86],
      [96, 86],
      [103, 80],
    ],
    [
      [56, 108],
      [61, 108],
    ],
    [
      [64, 77],
      [64, 90],
    ],
    [
      [75, 70],
      [75, 114],
    ],
    [
      [75, 114],
      [95, 114],
      [95, 86],
    ],
    [
      [75, 93],
      [101, 93.6],
    ],
  ]
  for (const [color, width] of [
    ['#be9e91', 3.49],
    ['#ffe6bc', 2.759],
  ] as const) {
    for (const road of roads) line(color, width, ...road)
    ring(40, -2, 6.31, width, color)
  }
  for (const [x, z] of [
    [0, 1],
    [0, -12],
    [0, 46.4],
    [0, 104],
  ]) {
    dot(x, z, 5.29, '#dba594')
    dot(x, z, 4.72, cream)
  }
  for (const x of pineBridges) bridge(x, pineStream, true, 5.46, 3.15)
  bridge(18.4, BRIDGE)
  bridge(-20, 5)
  bridge(52, 1)
  bridge(86, 8.8)
  bridge(86, -9, false, 11.82, 3.73)
  for (const x of [-34, 0, 34, 62]) bridge(x, x ? 18.5 : 17.2, true, x ? 4.56 : 6.51, 3.47)
  for (const z of [...canalBridges, 108]) bridge(28.5, z, false, 6.25, 4.04)
  for (const x of harbourBridges) bridge(x, 89, true, 6.36, x ? 4.11 : 6.57)
  bridge(-23.5, 104)
  trail(
    [
      [-44, 88],
      [-41, 88],
      [-41, 89],
      [-35, 89],
      [-35, 90],
      [-32, 90],
    ],
    ink,
    0.399,
    0.51
  )
  for (const z of [42, 86, 108]) bridge(56, z, false, 4.4, 4.45)
  hillAndGarden(q)
  town(q)
  park(q)
}

function hillAndGarden(q: Ink) {
  const {
    rect,
    dot,
    line,
    ring,
    flower,
    trail,
    polygon,
    pine,
    clock,
    star,
    lodge,
    tower,
    ink,
    cream,
    gold,
    berry,
  } = q
  for (const [x, z] of [
    [-14, -67],
    [-12, -39],
    [13, -35],
    [-12, -12],
    [-14, 10],
    [13, 10],
    [-43, -13],
    [-28, -6],
    [-42, 10],
    [-50, -27],
    [-71, -28],
    [-73, 12],
    [27, 12],
    [42, 10],
    [63, -11],
    [29, -13],
    [74, -22],
    [94, 11],
  ])
    pine(x, z, 1.314)
  lodge(0, HOUSE_Z - 5.83, 1.61, '#c34462')
  rect(-11, -19, 5.91, 2.68, ink, 0.58)
  star(-11, -19, 1.35)
  lodge(7.3, -61, 1.236, '#31a29c')
  rect(-10.2, -61.5, 9.634, 6.3, '#7285a1', 2.31)
  dot(-10.2, -60.73, 2.28, ink)
  for (const d of [-1, 1]) {
    rect(-10.2 + d * 1.36, -65, 1.5, 4.03, cream, 0.779)
    rect(-10.2 + d * 1.36, -65, 0.7, 2.51, '#ff9b91', 0.38)
  }
  rect(8.86, -41, 8.14, 2.98, '#90656a', 0.43)
  trail(
    [
      [5.42, -41],
      [12.63, -41],
    ],
    cream,
    2.35,
    0.52
  )
  lodge(-9.65, -1.3, 0.791, '#ec9152')
  rect(11.58, -3.789, 6.94, 4.38, ink, 0.53)
  rect(11.58, -4, 5.959, 3.029, '#7c79b5', 0.33)
  polygon(cream, [10.8, -4.98], [12.845, -4], [10.8, -3.06])
  flower(0, 1, 1.91, '#fb719f')
  star(0, -12, 2.48, berry)
  dot(-35, -10.68, 4.22, ink)
  dot(-35, -10.7, 3.29, cream)
  dot(-33.959, -11.79, 2.811, ink)
  tower(-69, -2, 0.96, '#287596')
  for (let i = 0; i < 4; i++) {
    const a = 0.67 + (i * Math.PI) / 2
    const u = Math.cos(a),
      v = Math.sin(a)
    line(ink, 0.96, [-69, -3], [-69 + u * 4.4, -3 + v * 4.4])
    line(berry, 0.618, [-69 + u * 1.91, -3 + v * 1.91], [-69 + u * 4.1, -3 + v * 4.1])
  }
  dot(-69, -3, 0.917, gold)
  const ski = track('hillSki')
  line('#7aaadf', 3.61, ...ski)
  line(cream, 2.11, ...ski)
  trail(ski, berry, 0.57, 1.37)
  dot(-61, -23, 5.57, ink)
  dot(-61, -23, 4.92, '#869bcb')
  clock(-61, -23, 2.7)
  star(-61, -28, 1.38)
  dot(40, -2, 4.47, '#257473')
  dot(39, -3, 3.021, '#60b291')
  for (const [x, z] of [
    [39, -4],
    [42, -1],
    [37, -1],
  ])
    dot(x, z, 0.66, gold)
  for (const [x, z] of [
    [46.7, -12],
    [61, -4.6],
    [38, 6.77],
    [60, 6.04],
  ])
    flower(x, z, 1.452, '#fc8cad')
  for (const x of [76, 96]) {
    ring(x, -9, 4.96, 2.3, '#4a9e8d')
    lodge(x, -9, 1.006, x === 76 ? berry : '#6670c8')
  }
  for (let i = 0; i < 3; i++) rect(92.6 + i * 3.32, -21, 2.07, 5.4, i === 1 ? '#3c6c82' : '#6d93a3', 0.464)
  star(96, -22, 1.335)
  for (const [x, z] of [
    [92, -21.97],
    [101, 13.24],
  ]) {
    rect(x, z, 3.2, 3.46, ink, 0.814)
    trail(
      [
        [x, z - 0.911],
        [x, z + 1.118],
      ],
      gold,
      2.05,
      0.359
    )
  }
}

function town(q: Ink) {
  const { dot, ring, line, lantern, lodge, pine, tower, clock, book, star, whale, ink, cream, river, berry } =
    q
  for (const [x, z] of [
    [-52, 42],
    [-13, 31],
    [8, 26],
    [-11, 47],
    [-39, 85],
    [17, 92],
    [-18, 100],
    [14, 114],
    [36, 98],
    [53, 57],
    [31, 30],
  ])
    pine(x, z, 1.47)
  for (const [a, b, , , , id] of shopData) {
    const { x, z } = globalPoint('town', a, b)
    lodge(x, z, 1.08, id === 'pyro' || id === 'post' ? berry : id === 'baker' ? '#dc7641' : '#418f94')
    if (id === 'books') book(x, z + 0.33, 0.93)
  }
  for (const [x, z, scale, color] of [
    [-43, 72, 1.748, '#735490'],
    [45.4, 29.4, 1.531, '#ef8866'],
    [44.4, 96.6, 1.628, '#5489ba'],
    [16.5, 77, 1.75, '#935a95'],
    [-41, 104, 1.864, berry],
  ] as const)
    lodge(x, z, scale, color)
  book(-43, 72, 1.26)
  whale(-41, 104, 1.094)
  tower(0, 76.8, 1.512, '#835490')
  clock(0, 76.8, 2.171)
  clock(16.5, 77, 1.63)
  for (const [x, z] of [
    [0, 46.4],
    [0, 104],
  ]) {
    dot(x, z, 3.373, ink)
    dot(x, z, 2.991, river)
    ring(x, z, 1.938, 0.49, '#9beffe')
    star(x, z, 1.315, cream)
  }
  // New Year lantern streets and the theatre's twin strings of lights.
  for (const x of [-1, 1]) {
    line(ink, 0.18, [x * 5, 95.7], [x * 11, 97.61], [x * 18, 95.7])
    for (let j = 0; j < 3; j++) lantern(x * (5 + j * 6.4), 95.7 + (j === 1 ? 1.94 : 0), 0.94)
    for (const z of [98.88, 103.92, 109.94]) lantern(x * 16.92, z, 0.97)
  }
  for (let i = 0; i < 4; i++) {
    const z = 24.75 + i * 5.33
    q.rect(37, z, 3.6, 3.41, ink, 0.433)
    q.rect(37, z, 3.03, 2.842, i % 2 ? '#e26962' : '#5797ad', 0.27)
    q.trail(
      [
        [35.79, z + 0.569],
        [38.33, z + 0.569],
      ],
      cream,
      1.02,
      0.38
    )
    lantern(33.05, z, 0.779)
  }
  for (const [x, z] of [
    [-7.2, 37.47],
    [5.31, 42.2],
    [-4.848, 50.67],
    [4.978, 55.56],
    [-4.472, 62.36],
    [4.079, 66.033],
  ])
    lantern(x, z, 0.77)
}

function park(q: Ink) {
  const { rect, dot, rail, line, ink, ring, gold, cream, berry, trail, star, lodge, polygon, pine } = q
  rect(100, 39.25, 44, 32.5, '#7795c0', 2.38)
  rect(100, 37.89, 43.71, 31.25, '#a8ceeb', 2.38)
  rect(112.5, 34, 19, 22, '#7690b6', 2.37)
  rect(112.5, 32, 18.33, 21.17, '#e4f3ff', 2.67)
  for (const [x, z] of [
    [68, 29],
    [72, 38],
    [65, 47],
    [82, 48],
    [95, 31],
    [99, 39],
    [90, 49],
    [98, 52],
    [63, 61],
    [105, 67],
    [74, 115],
  ])
    pine(x, z, 1.42)
  for (const [x, z, u, v] of [
    [60.4, 53.5, 78, 53.5],
    [60.4, 25.8, 78, 25.8],
    [70, 43, 78, 43],
    [90.6, 27, 103, 27],
    [104.8, 55.5, 104.8, 45],
  ]) {
    line(ink, 2.944, [x, z], [u, v])
    trail(
      [
        [x, z],
        [u, v],
      ],
      cream,
      2.335,
      0.61
    )
  }
  lodge(84, 31.4, 0.925, '#a4624c')
  rect(77.8, 43, 5.73, 4.87, ink, 1.874)
  q.crystal(77.8, 43, 1.492, '#5adbcf')
  q.bridge(92, 58, false, 16.41, 3.14)
  const raft = track('ridgeRaft')
  line('#3a729e', 4.22, ...raft)
  line('#69c5db', 3.238, ...raft)
  trail(raft, cream, 0.37, 0.96)
  rail(track('ridgeTrain', 0.74), 0.96)
  rail(track('ridgeCoaster'), 1.058, '#b74066')
  const cable = track('ridgeCable')
  line(ink, 0.508, ...cable)
  for (let i = 0; i <= 128; i += 32) {
    const [x, z] = cable[i]
    rect(x, z, 2, 1.85, ink, 0.373)
    rect(x, z, 1.527, 1.398, gold, 0.31)
  }
  const sled = track('ridgeSled')
  line('#859ad0', 3.71, ...sled)
  line('#f6fbff', 2.51, ...sled)
  trail(sled, '#718cc2', 0.464, 1.375)
  pine(108, 37.32, 2.27)
  star(108, 32.39, 1.758)
  q.wheel(95, 86, 6.926)
  dot(64, 73, 5.35, ink)
  dot(64, 73, 4.81, '#ea687c')
  ring(64, 73, 3.544, 0.35, cream)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    line(cream, 0.586, [64, 73], [64 + 4.32 * Math.sin(a), 73 + 4.32 * Math.cos(a)])
  }
  star(64, 73, 1.812)
  rect(65.5, 98.6, 12, 12.27, ink, 1.43)
  line(
    '#98ebf9',
    0.659,
    [59.6, 98],
    [63, 98],
    [63, 95.4],
    [68.4, 95.4],
    [68.4, 102.8],
    [63, 102.8],
    [63, 100.4],
    [65.8, 100.4],
    [65.8, 98.1],
    [68.4, 98.1]
  )
  lodge(65.5, 112.75, 1.359, '#876394')
  rect(84.25, 104, 15.5, 18, '#886695', 2.627)
  rect(84.25, 104, 14.17, 16.69, '#c0b8ed', 2.527)
  for (let j = 0; j < 4; j++) {
    const x = j % 2 ? 87.6 : 81.6,
      z = j < 2 ? 100.37 : 107.2
    dot(x, z, 2.29, ink)
    dot(x, z, 1.877, j % 3 ? berry : gold)
    dot(x, z, 1.052, cream)
  }
  for (let i = 0; i < 3; i++) {
    const x = 74.331 + i * 1.8,
      z = 78.25 + (i % 2)
    line(ink, 0.186, [76, 81], [x, z])
    dot(x, z, 0.948, [berry, cream, '#498dbe'][i])
  }
  polygon(ink, [59, 36], [65, 29.6], [71, 36])
  polygon('#f68f4c', [60.18, 35.48], [65, 30.747], [69.824, 35.48])
}

export function drawMine(q: Ink) {
  const { rect, ink, rail, bridge, dot, trail, ring, cream, crystal, line, gold } = q
  rect(100, 39.25, 44, 32.5, '#9475b1', 2.22)
  rect(100, 39.25, 43.1, 31.68, '#493c71', 1.88)
  for (const [x, w, color] of [
    [84.5, 12.67, '#746091'],
    [100, 10, '#655895'],
    [115, 12.67, '#496991'],
  ] as const) {
    rect(x, 44.76, w, 20.75, color, 0.81)
  }
  rect(82, 48, 3.53, 31.731, '#332f60', 0.512)
  rail(track('ridgeTrain'))
  line(ink, 1.14, ...stationPath)
  line('#b598ae', 0.82, ...stationPath)
  line(ink, 3.1, [70, 43], [120, 43])
  line('#b598ae', 2.61, [70, 43], [120, 43])
  trail(stationPath, '#b8f2ff', 0.25, 0.49)
  const { x, z, rx, rz } = mineLake
  q.c.save()
  q.c.translate(x, z)
  q.c.scale(1, rz / rx)
  dot(0, 0, rx + 0.27, ink)
  dot(0, 0, rx - 0.15, '#26649a')
  ring(0, 0, rx - 0.61, 0.18, '#80dfed')
  q.c.restore()
  q.whale(x - 0.55, z + 0.35, 0.51)
  rect(x, z + 3.23, 3.58, 1.86, '#a25b3f', 0.21)
  rect(x, z + 3.23, 3.22, 1.51, gold, 0.13)
  for (const x of [93, 107]) bridge(x, 43, false, 4.38, 3.08)
  trail(
    [
      [70, 43],
      [119.7, 43],
    ],
    cream,
    0.317,
    0.513
  )
  trail(
    [
      [82, 58],
      [82, 34],
    ],
    '#6d6a92',
    0.437,
    0.764
  )
  rail(track('ridgeCart'), 0.93)
  for (const [x, z] of [
    [86.3, 36.7],
    [90.17, 39.03],
    [96.49, 38.45],
    [102.658, 36.39],
    [99.11, 53],
    [109.861, 47.43],
    [119.72, 40.06],
  ]) {
    crystal(x - 0.845, z + 0.21, 0.948, '#6bc6ef')
    crystal(x + 0.194, z, 1.426, '#b580ef')
  }
  dot(118, 30, 1.669, ink)
  ring(118, 30, 1.382, 0.184, gold)
  line(cream, 0.387, [117.34, 30.41], [118, 29.65], [118.66, 30.41])
  q.lodge(110, 27, 0.64, '#e27e77')
}

export function drawGrotto(q: Ink) {
  const { rect, ink, cream, line, flower, gold, star, dot, bridge, crystal, lantern, polygon } = q
  rect(96.55, -5, 16.22, 43.14, '#b8b5e6', 1.76)
  rect(96.55, -5, 15.55, 42.51, '#5b5188', 1.48)
  rect(96.55, -5, 13.95, 40.411, '#9581a6', 1.21)
  rect(96.5, -4.62, 4.12, 33.99, '#31647e', 1.08)
  rect(96.5, -4.62, 3.53, 33.615, '#46abae', 0.96)
  const rng = seeded(417)
  for (let i = 0; i < 74; i++) {
    const x = 96.5 + rng() * 2.87 - 1.44,
      z = -4.62 + (rng() - 0.5) * 32.86
    rect(x, z, 0.098, 0.097 + rng() * 0.463, '#a6fff0', 0.04)
  }
  for (const [x, z, d] of [
    [92, -21.68, 1],
    [101, 12.92, -1],
  ]) {
    rect(x, z + 7.98 * d, 3.29, 16.056, ink, 0.25)
    for (let j = 0; j < 21; j++)
      rect(x, z + (0.376 + j * 0.76) * d, 2.86, 0.529, j % 2 ? '#be917e' : '#eac49b', 0.058)
    for (let j = 0; j < 4; j++) lantern(x - d * 1.746, z + d * (0.27 + j * 4.1), 0.437)
    for (let j = -4; j <= 4; j++) {
      const u = 96.5 - d * 7.29,
        v = -5 + j * 4.093
      crystal(u - 0.27, v + 0.18, 0.617, '#68e2d2')
      crystal(u + 0.24, v, 0.82, '#a894e3')
    }
    star(x, z, 1.04, cream)
  }
  for (const z of [-14.58, 1.633, 8.086]) bridge(96.5, z, false, 5.242, 2.523)
  for (const [x, z, d] of [
    [96.12, -6.912, 1],
    [97.02, -11.122, -1],
    [96.71, 4.994, 1],
  ]) {
    polygon(ink, [x, z - 1.65 * d], [x + 0.66, z - 0.32 * d], [x, z + 1.126 * d], [x - 0.66, z - 0.32 * d])
    polygon(
      '#f67559',
      [x, z - 1.251 * d],
      [x + 0.502, z - 0.32 * d],
      [x, z + 0.776 * d],
      [x - 0.493, z - 0.32 * d]
    )
    polygon(
      gold,
      [x, z + 0.729 * d],
      [x + 0.486, z + 1.451 * d],
      [x, z + 1.223 * d],
      [x - 0.486, z + 1.451 * d]
    )
    line(cream, 0.276, [x - 0.427, z - 0.493 * d], [x + 0.427, z - 0.493 * d])
    dot(x + 0.166, z - 0.724 * d, 0.103, ink)
  }
  flower(96.5, 11.75, 1.66, '#ffadbd')
  for (let i = -3; i <= 3; i++) star(96.46 + i * 1.07, -24.49 + Math.cos(i) * 0.6, 0.59 + Math.sin(i) * 0.17)
}
