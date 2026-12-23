import { hearth, tentOffset } from './camp.ts'
import { globalPoint, origins, seeded, HOUSE_Z, TOWN, BRIDGE } from './rules.ts'
import { shopData } from './surfaces.ts'
import { meadowHeight } from './wild.ts'

export type Tile = { image: HTMLCanvasElement; x: number; z: number; span: number; id: string }
type Pair = [number, number]

// An illustrated chart in world metres. Only the paper is cached. The compass,
// labels and player pins stay sharp at every zoom and never need a GPU readback.
export function chart(
  id: string,
  field?: { x: number; z: number; ox: number; oz: number; seed: number }
): Tile {
  const x = field?.x ?? 7,
    z = field?.z ?? 24,
    span = field ? 64 : 132
  const image = document.createElement('canvas')
  const side = (image.width = image.height = field ? 1024 : 1536)
  const c = image.getContext('2d')!
  const k = side / span
  c.setTransform(k, 0, 0, k, side / 2 - x * k, side / 2 - z * k)
  c.lineCap = c.lineJoin = 'round'
  const ink = '#31496d',
    rim = '#9db6d6',
    cream = '#fff4d7',
    river = '#479abd'
  function rect(cx: number, cz: number, w: number, h: number, color: string, r = 0) {
    c.beginPath()
    c.roundRect(cx - w / 2, cz - h / 2, w, h, r)
    c.fillStyle = color
    c.fill()
  }
  function dot(cx: number, cz: number, r: number, color: string) {
    c.beginPath()
    c.arc(cx, cz, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function line(color: string, width: number, ...points: Pair[]) {
    c.beginPath()
    for (const [cx, cz] of points) c.lineTo(cx, cz)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  function polygon(color: string, ...points: Pair[]) {
    c.beginPath()
    for (const [cx, cz] of points) c.lineTo(cx, cz)
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  function pine(cx: number, cz: number, scale = 1) {
    c.save()
    c.translate(cx, cz)
    c.scale(scale, scale)
    rect(0, 1.6, 0.61, 1.8, '#855c63')
    for (const [i, w] of [
      [1.6, 1.7],
      [0.4, 1.38],
      [-0.68, 1.035],
    ]) {
      polygon('#2a6576', [-w, i], [0, i - 2.28], [w, i])
      polygon('#58a3a3', [-w, i], [0, i - 2.28], [0, i - 0.33])
    }
    polygon(
      '#fffefd',
      [-0.93, -0.88],
      [0, -3.13],
      [0.91, -0.88],
      [0.13, -1.26],
      [-0.18, -0.91],
      [-0.36, -1.27]
    )
    c.restore()
  }
  function flower(x: number, z: number, r: number, color: string) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4 + 0.93
      dot(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.8 * r, color)
    }
    dot(x, z, 0.65 * r, '#ffcb54')
  }
  function lodge(cx: number, cz: number, r: number, roof: string) {
    c.save()
    c.translate(cx, cz)
    c.scale(r, r)
    rect(0, 1.05, 7.62, 4.49, ink, 0.36)
    rect(0, 0.807, 6.92, 4.08, '#ffe4b9', 0.2)
    rect(1.974, -2.36, 0.907, 2.52, ink)
    rect(0, -0.49, 8.81, 2.45, ink, 0.26)
    polygon(ink, [-4.42, -0.24], [-2.893, -3.418], [2.846, -3.418], [4.42, -0.24])
    polygon(roof, [-4.04, 0.23], [-2.676, -3.05], [2.623, -3.05], [4.04, 0.23])
    line('#fffbef', 0.721, [-3.27, -1.95], [-2.642, -3.049], [2.61, -3.049], [3.04, -2.38])
    rect(0, 1.99, 1.452, 2.252, '#814458', 0.27)
    for (const dir of [-1, 1]) {
      rect(dir * 2.136, 1.557, 1.387, 1.448, '#a95d47', 0.141)
      rect(dir * 2.136, 1.557, 0.952, 0.97, '#ffcd64')
    }
    c.restore()
  }
  if (field) {
    const { ox, oz, seed } = field
    const left = Math.floor(x + ox - 32),
      top = Math.floor(z + oz - 32)
    // Use the same seeded elevation as the walkable field. Distant botanical
    // ornaments are intentionally omitted. Don't reveal hidden collectibles.
    for (let j = top; j <= top + 64; j++)
      for (let i = left; i <= left + 64; i++) {
        const h = meadowHeight(i, j, seed)
        const palette = ['#76bfbf', '#87c9c0', '#9ed4be', '#b1dec4', '#c4e4cd', '#d9efdb', '#e3f1e2']
        c.fillStyle = palette[Math.min(6, Math.max(0, Math.floor(h * 1.72 + 3)))]
        c.fillRect(i - ox, j - oz, 1.04, 1.04)
      }
    for (let j = Math.floor(top / 6); j <= (top + 64) / 6; j++)
      for (let i = Math.floor(left / 6); i <= (left + 64) / 6; i++) {
        const rnd = seeded((i * 73856093) ^ (j * 19349663) ^ seed)
        const u = i * 6 + 5 * rnd(),
          v = j * 6 + 5 * rnd()
        if (Math.hypot(u - hearth.x, v - hearth.z) < 7.5) continue
        if (rnd() > 0.33)
          flower(
            u - ox,
            v - oz,
            0.26 + 0.24 * rnd(),
            ['#fffbe3', '#f787aa', '#be8de2'][Math.floor(rnd() * 3)]
          )
        else
          line(
            '#639e91',
            0.16,
            [u - ox - 0.23, v - oz],
            [u - ox, v - oz + 0.44],
            [u - ox + 0.36, v - oz - 0.2]
          )
      }
    c.translate(hearth.x - ox, hearth.z - oz)
    dot(-0.82, -1.25, 5.57, '#e8dfb5')
    c.save()
    c.translate(tentOffset.x + 2.125, tentOffset.z + 3.62)
    polygon(ink, [-5.686, -1.62], [-2.125, -6.18], [0.976, -1.62])
    polygon('#f58a59', [-5.19, -1.96], [-2.124, -5.59], [0.37, -1.96])
    polygon(cream, [-3.59, -1.94], [-2.18, -4.16], [-0.869, -1.94])
    c.restore()
    for (let i = 0; i < 2; i++) rect(-4.65 + i * 1.71, 1.15, 1.23, 2.47, i ? '#fc9580' : '#4a9698', 0.32)
    dot(0, 0, 1.19, ink)
    dot(0, 0, 0.846, '#ff6555')
    polygon('#ffd450', [-0.53, 0.09], [0, -1.76], [0.536, 0.09], [0, 0.647])
    rect(2.39, 0.46, 0.725, 2.1, '#b76e57', 0.18)
    return { image, x, z, span, id }
  }
  // Four districts, light paving on snowy ground, deep-blue wooded edges.
  const dusk = c.createLinearGradient(0, -42, 0, 90)
  dusk.addColorStop(0, '#1f3659')
  dusk.addColorStop(1, '#334f78')
  c.fillStyle = dusk
  c.fillRect(-59, -42, 132, 132)
  const rng = seeded(2027)
  for (let i = 0; i < 465; i++) dot(rng() * 132 - 59, rng() * 132 - 42, 0.075 + rng() * 0.138, '#bed4f866')
  const town = origins.town.z
  const districts: [number, number, number, number, string][] = [
    [-0.65, -10.11, 32.76, 49.13, '#e5eff9'],
    [0, -34, 18.28, 8.824, '#e5eff9'],
    [-35, 0, 24, 34, '#c5d4f7'],
    [46, 0, 42, 34, '#c0e0d1'],
    [0, (TOWN.entryZ + town + TOWN.back) / 2, 2 * TOWN.width, town + TOWN.back - TOWN.entryZ, '#d2e8f7'],
    [22.13, -3.3, 3.6, 27.1, '#e5eff9'],
  ]
  for (const [a, b, w, h] of districts) rect(a, b + 0.78, w + 1.21, h + 1.405, rim, 3.967)
  for (const [a, b, w, h, color] of districts) rect(a, b, w, h, color, 3.614)
  const creek = (x: number, z: number, h: number) => {
    rect(x, z, 4.78, h, river, 1.628)
    for (let j = 0; j < h - 1; j += 3.336)
      rect(x + rng() * 2.3 - 1.1, z - h / 2 + 1.33 + j, 1.147, 0.31, '#94e8f6', 0.102)
  }
  creek(18, -7, 39)
  creek(52, 0, 34)
  const roads: Pair[][] = [
    [
      [0, HOUSE_Z],
      [0, town + 32],
    ],
    [
      [0, BRIDGE],
      [46.75, BRIDGE],
      [46.75, 1],
      [60.9, 1],
    ],
    [
      [-41.5, 5],
      [-3.44, 5],
      [0, 2],
    ],
    [
      [-35, -10.683],
      [-35, 12],
      [-34, 17],
      [-34, TOWN.sideZ],
      [-25, TOWN.sideZ],
      [-25, town - 10],
      [25, town - 10],
      [25, TOWN.sideZ],
      [34, TOWN.sideZ],
      [34, 9],
    ],
    [
      [31, -8.4],
      [31, 7],
      [36, 7],
    ],
    [
      [46.75, -12],
      [46.75, 10],
    ],
    [
      [58.1, -9],
      [58.1, 11.65],
      [62, 11.65],
    ],
    [
      [58.1, 5.4],
      [62.6, 5.4],
    ],
    [
      [-14, town - 13],
      [-14, town + 22.95],
      [14, town + 22.95],
      [14, town - 13],
    ],
    [
      [-19, town - 1.63],
      [19, town - 1.63],
    ],
    [
      [-19, town + 14.35],
      [19, town + 14.35],
    ],
    [
      [-7.3, town + 14.35],
      [-7.3, town + 37.5],
      [7.3, town + 37.5],
      [7.3, town + 14.35],
    ],
  ]
  for (const [color, width] of [
    ['#be9e91', 3.142],
    ['#ffe3b9', 2.424],
  ] as const) {
    for (const route of roads) line(color, width, ...route)
    c.beginPath()
    c.arc(40, -2, 6.3, 0, 2 * Math.PI)
    c.stroke()
  }
  for (const [a, b] of [
    [0, 1],
    [0, town],
    [0, -12],
  ]) {
    dot(a, b, 5.31, '#dfa08d')
    dot(a, b, 4.74, cream)
  }
  for (const [a, b] of [
    [18.4, BRIDGE],
    [52, 1],
    [-20, 5],
  ]) {
    rect(a, b, 6.7, 3.95, ink, 0.735)
    for (let i = -3; i <= 3; i++) rect(a + i * 0.864, b, 0.732, 3.19, i % 2 ? '#ffd683' : '#f1ae70')
  }
  for (const [a, b] of [
    [-10, -27],
    [10, -28],
    [-12, -12],
    [-13, 9],
    [13, 9],
    [-12, 11],
    [28, 12],
    [30, 13.6],
    [42, 10],
    [64, -9],
    [29, -13],
    [-42, -9],
    [-28, -6],
    [-43, 11],
    [-27, 12],
    [-11, 45],
    [11, 45],
    [-23, 72],
    [23, 72],
  ])
    pine(a, b, 1.22)
  // Small illustrated landmarks, no text baked into the image.
  for (const [a, b] of shopData) {
    const pos = globalPoint('town', a, b)
    lodge(pos.x, pos.z, 1.15, b < 0 ? '#db5b66' : '#42888b')
  }
  lodge(0, HOUSE_Z - 6, 1.493, '#bc435d')
  lodge(-9.6, -1.4, 0.817, '#e19252')
  rect(11.58, -3.789, 6.97, 4.383, ink, 0.57)
  rect(11.58, -3.99, 5.969, 3.033, '#7c79b5', 0.336)
  polygon(cream, [10.8, -4.98], [12.845, -4], [10.8, -3.06])
  dot(-35, -10.68, 4.22, ink)
  dot(-35, -10.7, 3.29, '#ffe076')
  dot(-33.959, -11.79, 2.811, ink)
  dot(40, -2, 4.48, '#317c6c')
  dot(39, -3, 3.056, '#65af7e')
  for (const [a, b] of [
    [39, -4],
    [42, -1],
    [37, -1],
  ])
    dot(a, b, 0.569, '#fdd895')
  flower(46.7, -12, 1.483, '#fb83a0')
  flower(61, -4.6, 1.893, '#ff977e')
  flower(0, 1, 1.78, '#f282a9')
  dot(0, town, 3.547, river)
  dot(0, town, 2.505, '#86d7e3')
  dot(0, town, 1.012, cream)
  lodge(0, town + 30.4, 1.378, '#9760a1')
  dot(0, town + 27.44, 2.317, ink)
  dot(0, town + 27.44, 1.884, '#fffbe0')
  line(ink, 0.367, [0, town + 26.2], [0, town + 27.44], [0.872, town + 28.21])
  return { image, x, z, span, id }
}
