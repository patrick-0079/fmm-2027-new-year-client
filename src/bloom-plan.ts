export const hearth = { x: 4.166, z: 10.44 }
export const tentOffset = { x: -2.845, z: -4.896, angle: 0.558 }

// Global meadow coordinates. A moving origin only affects rendering.
export const bloomLocations: [string, number, number][] = [
  ['蝶翼花冠', -16, 5],
  ['云上花屿', 5, -25],
  ['星空湖', 29, 1],
  ['藤蔓拱廊', 20, 32],
  ['守望塔', -12, 32],
]
export const bloomActivities: Record<string, [string, string, ...string[]]> = {
  bloomPetal: ['敲响花蕊', '金蝶飞向北边的浮岛。', '蓝蝶飞回东边的营地。'],
  bloomKite: ['放飞纸鸢', '云上的纸鸢指向东南，那里有一片倒映星光的湖。'],
  bloomPond: ['点亮湖心星座', '星光连成一尾小鱼，游向南边的遗迹。', '星光连成一叶小舟，船头朝向营地。'],
  bloomVine: ['唤醒藤蔓', '小花沿着拱廊一朵朵亮起，西边的塔也回应了。'],
  bloomBeacon: ['点亮归营灯', '塔灯在营地上空画出一颗星。跟着地上的金色灯路就能回去。'],
}

export const bloomRoutes: [number, number][][] = [
  [
    [6, 14],
    [0, 16],
    [-6, 14],
    [-11, 14],
    [-15.44, 12.7],
    [-15.44, 10.35],
  ],
  [
    [8, 9],
    [8, 6],
    [7.39, 4],
    [7.39, 0.26],
    [4, -3],
    [5, -11.6],
    [5, -25],
  ],
  [
    [10, 10],
    [17, 8],
    [19.1, 2.5],
    [20.18, 1],
    [29, 1],
  ],
  [
    [10, 14],
    [14, 17],
    [17, 21],
    [20, 26],
    [20, 32],
  ],
  [
    [6, 14],
    [1, 18],
    [-3, 23],
    [-9, 22],
    [-12, 22],
    [-12, 23.3],
  ],
]
const radii = [6.25, 5.9, 8.85, 6.4, 5.7]
// Signed clearance, used by the relief and procedural population together.
// Include the floating island's stair and the lake's western landing.
export function bloomClearance(x: number, z: number) {
  if (x < -54 || x > 69 || z < -63 || z > 71) return Infinity
  let nearest = Math.min(
    Math.hypot(x - 5, Math.max(0, z + 12, -24 - z)) - 2.35,
    Math.hypot(x + 12, Math.max(0, z - 31, 23 - z)) - 1.85
  )
  for (let i = 0; i < bloomLocations.length; i++) {
    const [, a, b] = bloomLocations[i]
    nearest = Math.min(nearest, Math.hypot(x - a, z - b) - radii[i])
  }
  return nearest
}

// A narrow clearing along each walk makes the way home visible even with
// the dense grass setting. Skip distant paths when generating endless tiles.
const walks = bloomRoutes.flatMap((path) =>
  path.slice(1).map(([x, z], i) => {
    const [a, b] = path[i],
      dx = x - a,
      dz = z - b
    return { a, b, dx, dz, inverse: 1 / (dx * dx + dz * dz) }
  })
)
export function nearTrail(x: number, z: number, radius: number) {
  if (x < -19 || x > 32 || z < -28 || z > 35) return false
  for (const { a, b, dx, dz, inverse } of walks) {
    const u = x - a,
      v = z - b
    const t = Math.max(0, Math.min(1, (u * dx + v * dz) * inverse))
    if ((u - dx * t) ** 2 + (v - dz * t) ** 2 < radius * radius) return true
  }
  return false
}
