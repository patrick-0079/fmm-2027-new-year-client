// Public coordinates in this file are world metres, south is +z. Shared by
// the map, paving, footsteps, walkable bounds and offline scene construction.
export type BayPath = [number, number][]
export const bayRoads: BayPath[] = [
  [
    [0, 20],
    [0, 25],
    [-3, 32],
    [0, 39],
    [0, 46.4],
    [1, 54],
    [-1.4, 62],
    [0, 68],
    [0, 72],
  ],
  [
    [-34, 20],
    [-34, 36],
    [-33, 46],
    [-34, 60],
    [-28, 67],
    [-28, 79],
    [-38, 81],
    [-38, 95],
  ],
  [
    [-40, 33],
    [-34, 33],
    [-32, 38],
    [-19, 39],
    [-7, 36],
    [6, 38],
    [19, 38],
    [34, 38],
    [40, 42],
    [56, 42],
  ],
  [
    [-22, 34],
    [-22, 39],
  ],
  [
    [-44, 43],
    [-34, 43],
    [-29, 42],
    [-23, 41],
  ],
  [
    [-38, 53],
    [-34, 53],
    [-30, 60],
    [-17, 59],
    [-13, 54],
    [-6, 46.4],
    [0, 46.4],
    [9, 44],
    [14, 46],
  ],
  [
    [-18, 50],
    [-14, 50],
    [-10, 46],
  ],
  [
    [-32, 71],
    [-26, 71],
    [-18, 72],
    [-6, 69],
    [0, 69],
    [6, 69],
    [16, 68],
    [16, 72],
  ],
  [
    [-24, 60],
    [-22, 71],
    [-19, 78],
    [-20, 85],
    [-10, 84],
    [0, 85],
    [0, 99],
  ],
  [
    [-7, 68],
    [-7.5, 78],
    [-10, 84],
  ],
  [
    [0, 62],
    [8, 59],
    [14, 60],
    [24, 60],
    [36, 60],
    [39, 63],
    [39, 80],
    [45, 85],
    [56, 86],
  ],
  [
    [13, 38],
    [12, 46],
    [14, 55],
    [13, 68],
  ],
  [
    [17, 35],
    [17, 38],
  ],
  [
    [24, 24],
    [24, 39],
    [24, 55],
    [23, 62],
    [24, 68],
    [24, 78],
    [24, 84],
    [21, 87],
    [21, 97],
    [17, 103],
    [0, 104],
  ],
  [
    [34, 20],
    [34, 38],
    [34, 48],
    [36, 58],
    [36, 79],
    [34, 84],
    [32, 91],
    [34, 105],
    [37, 108],
    [56, 108],
  ],
  [
    [0, 85],
    [16, 85],
    [23, 84],
    [36, 84],
    [43, 85],
  ],
  [
    [39, 52],
    [40, 52],
  ],
  [
    [39, 72],
    [40, 72],
  ],
  [
    [-31, 104],
    [0, 104],
    [12, 111],
    [18, 111],
  ],
  [
    [-17, 111],
    [-12, 111],
    [0, 104],
    [0, 115],
  ],
]
export const bayLandmarks: [string, number, number][] = [
  ['面包坡', -34, 34],
  ['屋顶书街', -34, 55],
  ['星湾图书馆', -43, 72],
  ['运河夜市', 35, 38],
  ['机巧街', 38, 69],
  ['玩具工厂', 44, 97],
  ['钟楼总站', 16, 77],
  ['白鲸大剧院', -41, 104],
  ['海湾广场', 0, 104],
]
export const canalBridges = [38, 60, 84]
export const harbourBridges = [-38, 0, 21]
export function bayWater(x: number, z: number) {
  if (z < 20 || z > 118 || Math.abs(x) > 56) return false
  if (z > 117) return Math.abs(x + 18) > 2.25 && Math.abs(x - 23) > 3
  if (x > 26 && x < 31) return !canalBridges.some((at) => Math.abs(z - at) <= 2.3) && Math.abs(z - 108) > 2.3
  if (z > 86.5 && z < 91.5 && x <= 26) {
    // Low lamplit passage makes two turns *under* the high theatre bridge.
    if (x >= -44 && x <= -32 && z >= (x <= -41 ? 86.5 : 87.9) && z <= (x >= -35 ? 91.5 : 90.1)) return false
    return !harbourBridges.some((at) => Math.abs(x - at) <= (at === 0 ? 3.8 : 2.3))
  }
  return z >= 91.5 && x > -26 && x < -21 && Math.abs(z - 104) > 2.3
}
export function bayDeck(x: number, z: number) {
  return (
    (x >= 26 && x <= 31) ||
    (z >= 86.5 && z <= 91.5 && x <= 26) ||
    (z >= 91.5 && ((x >= -26 && x <= -21) || Math.abs(x + 23.5) < 5 || Math.abs(x - 28.5) < 5 || z >= 114)) ||
    (x >= 6.7 && x <= 24.3 && z >= 70.5 && z <= 83.4) ||
    (x >= -53 && x <= -33 && z >= 63 && z <= 80) ||
    (x >= -53 && x <= -30 && z >= 95 && z <= 113)
  )
}

const spines = bayRoads.flatMap((path) =>
  path.slice(1).map(([x, z], i) => {
    const [a, b] = path[i],
      u = x - a,
      v = z - b
    return { a, b, u, v, len: u * u + v * v }
  })
)
export function bayPaving(x: number, z: number) {
  if (Math.hypot(x, z - 46.4) < 5.1 || (z >= 92 && Math.abs(x) < 21) || (x > 30 && x < 40 && z < 48))
    return true
  for (const { a, b, u, v, len } of spines) {
    const dx = x - a,
      dz = z - b
    const t = Math.max(0, Math.min(1, (dx * u + dz * v) / len))
    if ((dx - u * t) ** 2 + (dz - v * t) ** 2 < (Math.abs(x) < 5 ? 5.8 : 3.5)) return true
  }
  return false
}

// The first string is the interaction prompt. Subsequent strings follow
// the shared scene counter, starting at one. No local animation owns state.
export const bayActivities: Record<string, readonly [string, ...string[]]> = {
  bayBloom: ['给温室送暖', '花苞在暖风中舒展开了。', '阀门关上了，花朵收起光点。'],
  bayShelf: ['抽出蓝色藏书', '书架移开，露出一间小小的阅览室。', '书架轻轻合拢。另一边的窄门一直开着。'],
  bayGlobe: ['拨动星图仪', '你拨动了小行星，金色星轨开始旋转。'],
  bayBerry: ['蘸一串糖葫芦', '红山楂裹了一层亮晶晶的糖衣。', '这串是藏着糯米心的白草莓。'],
  bayYam: ['翻一翻烤红薯', '红薯烤得滋滋作响，热气飘到桥上。'],
  bayLatte: ['调一杯夜市可可', '小熊棉花糖浮了上来。', '这杯撒了满满的星星糖。'],
  bayBoat: ['放一盏河灯', '河灯钻进桥洞，跟着水流去看海了。'],
  bayWheel: ['拉动水车闸柄', '水车飞快地转了起来。', '水车重新慢了下来。'],
  bayToy: ['启动玩具流水线', '传送带送来一只发条兔。', '这次出厂的是一颗会转的星星。'],
  bayTicket: ['打印纪念车票', '星湾总站 → 星光矿道。检票口在大厅东南角。'],
  bayCase: ['打开行李柜', '是谁把一条小鲸鱼忘在这里了？', '你把小鲸鱼安顿好，合上柜门。'],
  bayWhale: ['唤醒机械鲸', '机械鲸朝天窗摆了摆尾巴。'],
  bayCurtain: ['拉动舞台幕绳', '大幕拉开，舞台交给你了。', '帷幕合拢，下一幕正在准备。'],
  bayLights: ['切换舞台灯光', '灯光变成了珊瑚粉。', '灯光变成了极光蓝。', '暖金色的灯光照上舞台。'],
  bayEncore: ['放出谢幕彩带', '金色彩带从舞台上方飘落。'],
  bayFountain: ['指挥音乐喷泉', '喷泉跟着节拍绽开，水珠像一串珍珠。'],
  bayPortrait: ['点亮合影装置', '合影灯亮了，按相机键留下这一刻吧。'],
}

// Indoor footprints for the snow shader, location label and ambient mix.
// Width and depth are half extents in world space.
export const bayRoofs: [number, number, number, number, number, string][] = [
  [-8.03, 25.92, 3.33, 3.83, 9.42, '面包坡阁楼'],
  [-53.52, 33, 2.05, 6.9, 4.5, '冬日温室'],
  [-43, 72, 10, 8, 14.6, '星湾图书馆'],
  [45.4, 29.4, 7.5, 6.1, 6.8, '临河餐厅'],
  [44.4, 96.6, 8.2, 7.7, 9.6, '玩具工厂'],
  [16.5, 77, 8.5, 6.6, 10.1, '钟楼总站'],
  [-41, 104, 10, 8.5, 10.1, '白鲸大剧院'],
]

// World-space camera stops. Stacked floors share x/z coordinates, so every
// entry supplies the actual landing height instead of the underlying terrain.
export const bayMarks: [string, number, number, number, number, number][] = [
  ['面包坡', -25.9, 41.1, -0.408, 0.303, 0],
  ['面包坡阁楼', -5.45, 25.93, -1.557, -0.188, 5.52],
  ['冬日温室', -53.52, 39.1, 0, 0.125, 0.025],
  ['屋顶书街', -36, 61.73, 0, 0.126, 4.8],
  ['积雪屋顶', -21.6, 49, -1.742, -0.259, 10.548],
  ['星湾图书馆', -34.52, 73, 1.59, 0.125, 0.04],
  ['旋梯书廊', -41.31, 69.44, 2.243, 0.186, 0.04],
  ['星图露台', -32.2, 74.2, -1.752, -0.212, 9.6],
  ['运河夜市', 33.1, 38.8, 0, 0.17, 0],
  ['临河餐厅', 39.7, 29.4, -1.571, 0.111, 0.053],
  ['水车河灯', 24.2, 55.2, -0.578, 0.131, 0],
  ['机巧街', 39.1, 79.4, 0.012, 0.287, 0],
  ['玩具工厂', 37.6, 96.6, -1.578, 0.27, 0.05],
  ['钟楼总站', 16.5, 82.88, 0, 0.4, 0.056],
  ['车站天桥', 12.2, 71.8, -2.608, -0.11, 4.456],
  ['剧院拱桥', -38, 81, Math.PI, 0.223, 0],
  ['桥下小径', -39.7, 89, -1.57, 0.013, 0.069],
  ['白鲸大剧院', -32.25, 104, 1.57, 0.23, 0.046],
  ['剧院包厢', -35.985, 99.81, 2.056, -0.164, 4.046],
  ['海湾广场', -3.8, 113, -0.304, 0.105, 0],
  ['海边观景台', 0, 114.7, Math.PI, 0.161, 0],
]
