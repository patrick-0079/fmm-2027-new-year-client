/** All coordinates in this district are world coordinates. The mine and
 * mountain share a footprint. Their floors are colliders, never a height map. */
export function onRidge(x: number, z: number) {
  if (x < 56 || z < 20 || x > 124 || z > 118) return false
  // Fence thickness is 16 cm. The movement solver already expands it by
  // the current avatar radius, including compact outfits near the gates.
  if (x < 56.08 && ![42, 86, 108].some((gate) => Math.abs(z - gate) <= 3)) return false
  if (z < 20.08 && Math.abs(x - 62) > 2) return false
  return true
}

export function ridgeArea(x: number, y: number, z: number) {
  if (z >= 64) {
    if (z > 90 && x < 74) return z < 106 ? '月镜迷宫' : '布丁幽灵宅'
    if (z > 93 && x > 97) return '流光漂流'
    if (z > 94 && x > 76) return '星糖碰碰车'
    if (Math.hypot(x - 95, z - 86) < 5) return '星环摩天轮'
    return '星轨游乐园'
  }
  if (x >= 78 && z <= 55.5 && y < 8.6) {
    if (z < 32 && y < 2) return '遗忘车站'
    if (x >= 108) return '地下星湖'
    if (x > 93) return '流光水晶洞'
    return '旧矿场'
  }
  if (y > 13) return '星灯山顶'
  if (y > 7 && z >= 55.5 && x > 87 && x < 100) return '星瀑吊桥'
  if (x < 73 && z <= 40) return '松林营地'
  return '星灯山'
}

// World coordinates used by the pond mesh, its rim, and the mine map.
export const mineLake = { x: 115, z: 38.4, rx: 4.78, rz: 3 }
export const stationPath: [number, number][] = [
  [109.46, 43],
  [109.46, 36.5],
  [112, 34.7],
  [112, 30],
]

// [caption, x, z, yaw, pitch, floor]. These are also safe arrival points
// for controllers and accessibility shortcuts. No point lies in a vehicle.
export const ridgeMarks: [string, number, number, number, number, number][] = [
  ['星轨游乐园', 57, 86, -1.57, 0.15, 0],
  ['星环摩天轮', 92.2, 86, -1.57, 0.43, 0],
  ['山谷过山车', 103, 80.1, 0, 0, 0],
  ['旋转木马', 64, 78.8, 0, -0.12, 0],
  ['星糖碰碰车', 84, 93.3, 3.14, -0.1, 0],
  ['气球射击', 76, 81, 0, 0.03, 0],
  ['月镜迷宫', 61, 90.8, 3.14, -0.08, 0],
  ['布丁幽灵宅', 65.5, 107.4, 3.14, -0.1, 0],
  ['流光漂流', 101, 93.6, 3.14, -0.12, 0],
  ['松林营地', 62, 34, -1.57, -0.1, 0],
  ['星灯山索道', 76, 72, -1.57, 0.32, 0],
  ['半山木屋', 84, 37, 0, 0.05, 8.8],
  ['星瀑吊桥', 86, 58, -1.57, -0.22, 8.8],
  ['山顶星树', 105.8, 41.21, -0.458, 0.45, 15],
  ['雪橇坡', 115, 42, 3.14, -0.25, 15],
  ['旧矿场', 83, 43, -1.57, -0.1, 4],
  ['旧矿车', 85, 46.5, 3.14, -0.18, 4],
  ['流光水晶洞', 100, 43, 0, -0.1, 2],
  ['地下星湖', 114, 45, 0, -0.15, 0],
  ['遗忘车站', 110, 30, 0, 0, 0],
  ['山顶升降梯', 116, 30, -1.57, 0.21, 0],
]
export const ridgeRoofs: [number, number, number, number, number, string][] = [
  [100, 39.25, 22, 16.25, 8.8, '星晶矿洞'],
  [112.5, 34, 9.5, 11, 15, '星灯山顶'],
  [84, 31.4, 3.4, 3.25, 13.4, '松针小屋'],
  [65.5, 112.75, 6.5, 4.25, 4.86, '布丁幽灵宅'],
  [65.5, 98.6, 6.5, 6.35, 3.85, '月镜迷宫'],
  [64, 73, 5.22, 5.22, 4.65, '旋转木马'],
  [108.5, 57.8, 4.5, 2, 7.78, '山谷隧道'],
  [116.5, 97.7, 5.9, 5.2, 5.17, '流光洞穴'],
]
export const ridgeLaunches: [number, number][] = [
  [68, 84],
  [68, 88],
  [74, 87],
  [79, 84],
  [79, 88],
  [60, 62],
  [68, 62],
  [72, 63],
]
