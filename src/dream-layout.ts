// The three leaves of the book live in disjoint rectangles. All geometry,
// walks and atlas labels are derived from these world-space page centres.
export type DreamChapter = 1 | 2 | 3
export type DreamPoint = { x: number; y: number; z: number }
export type DreamPose = DreamPoint & { yaw: number; pitch: number }
export const dreamChapters = [1, 2, 3] as const
export const dreamNames = { 1: '灯火小屋', 2: '树梢乐园', 3: '倒悬鲸海' } as const
export const dreamX = -86
export const dreamZ = { 1: 172, 2: 232, 3: 292 } as const

export function dreamChapter(z: number): DreamChapter {
  return z < 202 ? 1 : z < 262 ? 2 : 3
}

export function onDreamMap(x: number, z: number) {
  return Math.abs(x - dreamX) <= 30 && Math.abs(z - dreamZ[dreamChapter(z)]) <= 27
}

// Raised walkways, steps, decks and book stacks are real colliders. The
// luminous sky under them is a second walkable surface for missed jumps.
export function dreamFloor(_x: number, _z: number) {
  return 0
}

export function dreamPose(
  chapter: DreamChapter,
  x: number,
  y: number,
  z: number,
  yaw = 0,
  pitch = -0.075
): DreamPose {
  return { x: dreamX + x, y, z: dreamZ[chapter] + z, yaw, pitch }
}

export const dreamSpawns: Record<DreamChapter, DreamPose> = {
  1: dreamPose(1, 0, 0, 19.7, 0.085, 0.042),
  2: dreamPose(2, 0, 0, 19.7, -0.045, 0.197),
  3: dreamPose(3, 0, 0, 19.7, 0, 0.21),
}

// Shared dimensions keep the animated and physical stair treads aligned.
export const folds = { x: -4, start: 9.9, depth: 0.5, width: 3.8, step: 0.2, count: 18 }
export const deskTop = folds.count * folds.step
export const treeStairs = { x: 0, z: -3.5, radius: 6.6, count: 52, step: 0.2 }
export const treetop = treeStairs.count * treeStairs.step
export const skyWheel = { x: 17.5, y: treetop + 7, z: -3, radius: 7 }
export const cloudDock = { x: 0, y: 5.6, z: -8 }
export const bubbleCount = 28
export function bubbleStep(i: number) {
  const a = ((i + 0.5) * Math.PI) / bubbleCount
  return {
    x: -2 - Math.sin(a) * 9.5,
    y: ((i + 1) * cloudDock.y) / bubbleCount,
    z: 2 + Math.cos(a) * 9.5,
    angle: -a,
  }
}

const fixed = [
  [1, 'dreamHome1', '回到相册书屋', 3.75, 1, 18.35],
  [1, 'dreamIndex2', '翻到树梢乐园', 8, 1, 17.5],
  [1, 'dreamIndex3', '翻到倒悬鲸海', 12, 1, 17.5],
  [1, 'dreamFold', '折起信纸', -4, 0.84, 10.65],
  [1, 'dreamTrain', '登上玩具火车', -10, 1.1, 18.4],
  [1, 'dreamBoat', '坐上茶杯纸船', -8.3, deskTop + 1, -5.9],
  [1, 'dreamLight', '点亮桌边的小夜灯', -3.25, deskTop + 0.97, -10.1],
  [1, 'dreamWindow', '从窗台跃入云海', 15, 7.45, -20.2],
  [2, 'dreamHome2', '回到相册书屋', 3.75, 1, 18.35],
  [2, 'dreamBack1', '回到灯火小屋', -4, 1, 18.35],
  [2, 'dreamSeed', '抓住蒲公英升空', 9, 1.25, 13.7],
  [2, 'dreamLeaf', '乘树叶滑翔', 9.4, treetop + 1.04, 4.6],
  [2, 'dreamWheel', '乘摩天轮送星星', skyWheel.x, treetop + 1.04, -1.2],
  [2, 'dreamWind', '给风车吹一口气', -16.5, treetop / 2 + 1, -10.15],
  [2, 'dreamNest', '打开云端信箱', -17.5, 1.06, 12.1],
  [2, 'dreamSea', '沿星光去鲸海', 13.8, treetop + 1.2, 3.65],
  [3, 'dreamHome3', '回到相册书屋', 3.75, 1, 18.35],
  [3, 'dreamBack2', '回到树梢乐园', -4, 1, 18.35],
  [3, 'dreamBubble', '跳进上升的气泡', 2.2, 1.1, 11.35],
  [3, 'dreamJelly', '唤醒水母灯群', 13.9, 1.2, 3.7],
  [3, 'dreamEcho', '听听海螺里的声音', -18.5, 1, -6],
  [3, 'dreamWhale', '登上白鲸回到书屋', cloudDock.x, cloudDock.y + 1.12, cloudDock.z - 1.5],
] as const

export type DreamAction = (typeof fixed)[number][1]
export const dreamLocations = fixed.map(([chapter, id, title, x, y, z]) => ({
  chapter,
  id,
  title,
  x: dreamX + x,
  y,
  z: dreamZ[chapter] + z,
  range: id === 'dreamFold' || id === 'dreamWindow' ? 2.7 : 2.3,
}))
const actionIds = new Set<string>(dreamLocations.map((m) => m.id))
export const isDreamAction = (id: string): id is DreamAction => actionIds.has(id)
