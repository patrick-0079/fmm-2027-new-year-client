// The two piers and the stair landings are at different heights. These
// envelopes describe walkable decks only. Air routes can cross open water.
type SkyDeck = [number, number, number, number, number]
export const skyIsles: SkyDeck[] = [
  [84.5, 103, 120, 137, 19],
  [82, 111, 153, 175, 19],
  [65, 76, 159, 173, 19],
]
export const skyWalks: SkyDeck[] = [
  [55, 58, 138, 144, 0],
  [55, 58, 144, 177, 0],
  [55, 69, 177, 183, 0],
  [80, 85, 139, 143, 11],
  [80.5, 84.5, 120, 123, 19],
  [94, 98, 137, 153, 19],
  [76, 82, 163, 167, 19],
]
export const skyFlights: SkyDeck[] = [
  [58, 80, 139, 143, 11],
  [80.5, 84.5, 123, 139, 19],
]
const decks = [...skyWalks, ...skyIsles, ...skyFlights]
export function onSky(x: number, z: number) {
  if (x < 55 || z < 120 || x > 111 || z > 183) return false
  return decks.some(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d)
}
export function skyName(x: number, y: number, z: number) {
  if (x < 55 || z < 119 || z > 199) return
  if (y > 25) return '云帆巡航'
  if (y < 3 && z > 155) return '流金船埠'
  if (z < 138 && y > 17) return '晨钟云岛'
  if (x >= 94 && x <= 98 && z < 153 && y > 18) return '流星天桥'
  if (z > 156 && x < 78 && y > 16) return '飞鱼跳台'
  if (y > 17 && z >= 153) return '浮鲸空港'
  if (z < 145 && x < 86) return '登云长阶'
  return '流光海'
}

export const skyMarks: [string, number, number, number, number, number][] = [
  ['登云长阶', 56.48, 141, -1.57, 0.31, 0],
  ['晨钟云岛', 93, 132.3, 0, 0.33, 19],
  ['流星天桥', 96, 139.2, Math.PI, -0.16, 19],
  ['浮鲸空港', 108.9, 166, -1.57, 0.12, 19],
  ['飞鱼跳台', 66.6, 166, 1.57, -0.14, 19],
  ['流金船埠', 66, 178.3, 0, -0.13, 0],
]
const safeLandings = [
  ...skyMarks,
  ['望海台', 82.5, 141, 0, 0, 11],
  ['入云台', 82.5, 121.5, 0, 0, 19],
  ['海面栈道', 56.5, 159, 0, 0, 0],
  ['云灯台', 87.5, 162, 0, 0, 19],
] as const
export function skyRescue(x: number, z: number) {
  let best = Infinity
  let point = { x: 56.48, y: 0, z: 141 }
  for (const [, u, v, , , y] of safeLandings) {
    const d = (x - u) ** 2 + (z - v) ** 2
    if (d < best) {
      best = d
      point = { x: u, y, z: v }
    }
  }
  return point
}
export const skyRoofs: [number, number, number, number, number, string][] = [
  [93, 127, 3.68, 3.68, 28.62, '晨钟亭'],
  [90.5, 170.1, 4.4, 3.64, 24.78, '空港候船室'],
]
export const skyActivities: Record<string, readonly [string, ...string[]]> = {
  skyBell: ['敲响迎年云钟', '钟声荡开云雾，一尾金鱼从云海里跃了出来。'],
  skyBeacon: ['点亮流星航标', '一串小星星沿着天桥奔向云钟。'],
  skyKite: ['放飞锦鲤风筝', '风把锦鲤风筝托过了船桅。', '锦鲤风筝收起尾巴，回到码头。'],
}
