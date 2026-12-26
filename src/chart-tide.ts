import { skyFlights, skyIsles, skyWalks } from './sky-plan.ts'
import { trackPose } from './rides.ts'
import type { Ink, Pair } from './chart-ink.ts'

function voyage(id: 'skyShip' | 'skyGlider' | 'skyBoat') {
  return Array.from({ length: 193 }, (_, i): Pair => {
    const { x, z } = trackPose(id, i / 192)
    return [x, z]
  })
}

// Sea-level piers, the high flights and underwater stairs share footprints;
// the dedicated depth chart only shows the entrances and floor below them.
export function drawTide(q: Ink, air = false) {
  const {
    rect,
    line,
    dot,
    trail,
    polygon,
    cream,
    ink,
    berry,
    gold,
    star,
    tower,
    whale,
    clock,
    ring,
    pine,
    lodge,
    lantern,
  } = q
  rect(37, 161, 172, 76, air ? '#275383' : '#296394', 5.25)
  for (let j = 0; j < 8; j++) {
    for (let i = 0; i < 11; i++) {
      const x = -41 + i * 15.1 + (j % 2) * 5,
        z = 127.5 + j * 9.33
      line('#4788b8', 0.334, [x - 1.63, z], [x, z - 0.482], [x + 1.34, z])
    }
  }
  trail(voyage('skyBoat'), '#97e8ed', 0.485, 1.02)
  const pier = (x: number, z: number, a: number, b: number, w: number) => {
    line(ink, w + 0.71, [x, z], [a, b])
    line('#d58a73', w, [x, z], [a, b])
    trail(
      [
        [x, z],
        [a, b],
      ],
      cream,
      w - 0.88,
      1.39
    )
  }
  pier(-18, 116, -18, 137, 4.5)
  pier(-18, 129, -36, 129, 4.38)
  pier(23, 116, 23, 180, 5.91)
  for (const z of [141, 180]) pier(23, z, 56.5, z, 5.5)
  pier(23, 156, 35, 156, 4.23)
  for (const [x, z] of [
    [-18, 137],
    [20, 172],
  ]) {
    ring(x, z, 2.713, 0.89, '#92edff')
    q.crystal(x, z, 1.877, '#9decff')
  }
  for (let i = 0; i < 6; i++) lantern(25.6, 129 + i * 9.04, 0.701)
  dot(-36, 129, 6.84, '#87b4bf')
  dot(-36, 129, 5.53, '#dbe4cb')
  polygon('#ffea9945', [-36, 123], [-11, 124], [-11, 117])
  tower(-36, 128, 1.613)
  rect(-36, 124, 6.22, 1.52, berry, 0.24)
  rect(35, 156, 11.79, 24.6, ink, 5.4)
  rect(35, 156, 10.477, 23.71, '#c27f6c', 5.23)
  rect(35, 161.24, 7.57, 8.03, '#ffce82', 1.22)
  line(ink, 0.541, [35, 159], [35, 146])
  polygon(cream, [34.63, 146.3], [29.2, 155], [34.63, 155])
  polygon('#ff996f', [35.25, 147.66], [40.15, 153.9], [35.25, 153.9])
  star(35, 162.37, 1.77, berry)
  for (const [x0, x1, z0, z1, y] of skyWalks) {
    rect((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y > 0 ? '#f4d4ed' : '#f4bb81', 0.17)
  }
  for (const [x0, x1, z0, z1] of skyIsles) {
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2
    rect(x, z + 2.1, x1 - x0 + 1.3, z1 - z0 + 1.05, '#968eda', 2.81)
    rect(x, z, x1 - x0, z1 - z0, '#ece0f8', 2.74)
    for (let i = 0; i < 4; i++) {
      const u = x0 + 1.6 + ((x1 - x0 - 3.2) * i) / 3
      dot(u, z1 + 0.67, 1.34 + (i % 2) * 0.59, '#d3d9ff')
    }
  }
  for (const [x0, x1, z0, z1] of skyFlights) {
    const vertical = z1 - z0 > x1 - x0
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2
    rect(x, z, x1 - x0, z1 - z0, '#897ec9')
    trail(
      vertical
        ? [
            [x, z0],
            [x, z1],
          ]
        : [
            [x0, z],
            [x1, z],
          ],
      cream,
      3.48,
      0.67
    )
  }
  if (air) trail(voyage('skyGlider'), '#ffc85f', 0.52, 1.47)
  trail(voyage('skyShip'), air ? '#ff93b7' : '#ae4368aa', air ? 0.599 : 0.474, 2.07)
  line('#b577bb', 0.334, [96, 137], [96, 153])
  for (const z of [138.5, 144.5, 150.5]) star(96, z, 1.45, gold)
  pine(99, 124, 1.08)
  tower(93, 127, 1.319)
  clock(93, 127, 1.74)
  lodge(90.5, 169.6, 0.921, '#8460a3')
  whale(101, 162, 1.69)
  star(69, 165, 2.68)
  for (const x of [58, 64]) lantern(x, 178.15, 0.874)
  line(ink, 0.592, [66, 178.2], [66, 182.6])
  polygon(berry, [66.31, 178.27], [68.94, 179.41], [66.31, 180.54])
}

export function drawReef(q: Ink) {
  const { line, rect, dot, ring, trail, star, polygon, cream, berry, foam, ink } = q
  rect(3, 161, 104, 76, '#2a6f9b', 5.2)
  for (const [x, z, r] of [
    [-30, 173, 11],
    [0, 160, 9],
    [31, 168, 14],
  ]) {
    for (let j = 0; j < 3; j++) ring(x, z, r + j * 2.1, 0.174, '#86c7cf')
  }
  rect(-18, 169.5, 6.74, 23.33, '#59bac5', 1.28)
  rect(-18, 169.5, 5.62, 23.03, '#295480', 0.458)
  for (let i = 0; i <= 7; i++) line(foam, 0.245, [-21, 159.58 + i * 2.86], [-15, 159.58 + i * 2.86])
  for (const points of [
    [
      [-18, 137],
      [-18, 157.4],
    ],
    [
      [20, 172],
      [-0.4, 172],
    ],
  ] as const) {
    const [a, b] = points
    line(ink, 4.16, [...a], [...b])
    trail([[...a], [...b]], foam, 3.71, 0.73)
  }
  for (let j = 0; j < 8; j++) {
    const x = -35 + Math.sin(j * 3.36) * 6,
      z = 168 + j * 2.16
    line(ink, 0.688, [x, z], [x, z - 2.61])
    line(berry, 0.445, [x - 1, z - 1.232], [x, z - 0.66], [x + 1.184, z - 1.97])
    dot(x, z - 2.61, 0.533, cream)
  }
  for (let i = 0; i < 7; i++) {
    const t = (i * Math.PI) / 6
    line('#f9acc3', 1.442, [0, 161], [4.48 * Math.cos(t), 161 - 5.72 * Math.sin(t)])
  }
  dot(0, 160, 1.768, cream)
  for (let j = 0; j < 6; j++) {
    const x = 31 + 7.63 * Math.sin(j * 3.48),
      z = 159 + j * 3.38
    const color = j % 2 ? '#fa9eb9' : '#68ebd8'
    rect(x, z, 4, 2.81, color, 1.02)
    for (const side of [-1, 0, 1])
      line(color, 0.414, [x + side, z], [x + side, z + 2.11], [x + side + 0.54, z + 3.38])
    dot(x - 0.71, z - 0.42, 0.286, cream)
  }
  for (let i = 0; i < 8; i++) {
    const x = -34.42 + i * 11.29,
      z = 189.2 + Math.sin(i * 2.37) * 2.46
    star(x, z, 0.884)
    polygon(foam, [x - 2.5, z], [x - 0.94, z - 0.584], [x - 1.49, z + 0.526])
  }
}
