// Dimensions shared by the level builder, movement, snow cover and the atlas.
export const HOUSE_Z = -23
export function inHouse(x: number, z: number) {
  return Math.abs(x) < 7.8 && z < HOUSE_Z && z > HOUSE_Z - 12.96
}
export const atticDeck = 13.66
export const roofDeck = 17.26
export const cellarDepth = 3.4
export const cellarRun = 0.42
export const cellarSteps = 17
export const cellarEnd = 5.4 + cellarRun * cellarSteps
export const pineStream = -50.4
export const pineBridges = [-10, 5.5]
// Centre and size of the two reaches under the Moon Hill footbridges.
export const hillCreek: [number, number, number, number][] = [
  [-29.5, 18.6, 54, 2.8],
  [-21.9, 0.7, 2.6, 33],
]
export const millTop = 8.8
export const treeTop = 6.8
export const grottoY = -8.4
export function underGorge(x: number, z: number) {
  return x > 89.1 && x < 104.1 && z > -26 && z < 16
}

export function cellarFloor(x: number, z: number) {
  if (x >= -5.4 && x <= 5.4 && z >= -46.6 && z <= -36.6) return -cellarDepth
  if (x > 5.4 && x <= cellarEnd && Math.abs(z + 41) <= 1.48)
    return (Math.ceil((x - 5.4) / cellarRun - 1e-7) - cellarSteps) * 0.2
  return 0
}

export function inPines(x: number, z: number) {
  if (z < -70 || z > -34 || x < -17 || x > 15.8) return false
  return Math.abs(z - pineStream) > 1.65 || pineBridges.some((v) => Math.abs(x - v) <= 1.62)
}

export function inGorge(x: number, z: number) {
  if (x < 67 || x > 105 || z < -28 || z > 17) return false
  return Math.abs(x - 86) > 2.46 || Math.abs(z - 8.8) < 2.08 || Math.abs(z + 9) < 2.12
}

export const valleyActivities: Record<string, [string, string, ...string[]]> = {
  pineTea: ['冬青温室', '花蕊舒展开了，一朵一朵，像在打哈欠。', '轻轻转动花洒，下一轮花苞在温室里醒来。'],
  pineHare: [
    '雪兔地洞',
    '把胡萝卜放下，白绒绒的侦察兵钻出了洞口。',
    '雪兔回家了。洞穴深处还藏着一双长耳朵。',
  ],
  pineFloat: ['松针溪', '小松果顺着水流，穿过了两座桥。'],
  cellarJam: [
    '岁末储藏室',
    '罐头上的标签写着「留给明年的第一片吐司」。',
    '转一下罐子，背面还写着「和喜欢的人分一半」。',
  ],
  atticBox: [
    '秘密阁楼',
    '箱底亮起一小片星空。爬上外面的木梯，还能看见真的星星。',
    '那些小星星重新落进了老皮箱。',
  ],
  roofStar: ['屋顶星台', '找到了！那只弯成小勺子的星座正在往雪地里舀月光。'],
  pineGate: ['林间小径', '溪对岸有一间玻璃温室。雪地里的小脚印会把你领去另一个地方。'],
  gorgeBird: ['树冠邮局', '纸燕子带着信，沿着吊桥飞向另一棵树。'],
  gorgeChime: [
    '瀑后遗迹',
    '石环接住了一束光。水帘后的壁画露出了原来的金色。',
    '水雾漫过石壁，只剩一圈蓝色的月光。',
  ],
  gorgeLantern: [
    '萤火树屋',
    '玻璃罐打开了，萤火虫在树冠间跳起舞来。',
    '一只，两只，萤火虫慢慢回到了罐子里。',
  ],
  grottoFish: ['灯河码头', '水下的鱼灯醒了，跟着它逆流去找那朵莲花。'],
  grottoLotus: ['地心莲台', '花瓣绽开，点亮了整条地下灯河。', '花蕊熄了，灯盏里的光还在顺流而下。'],
  grottoStars: ['拾光石窟', '把愿望封进石壁。烟花升起时，这些小小的星星也会回应。'],
  millBreeze: ['风车山脊', '扳动木闸，风翼迎着山风转快了。', '木闸落下，风翼慢了下来。'],
  hillSky: [
    '月相天文台',
    '镜筒对准了弦月。',
    '又近了一点，能看清月面上的小环形山。',
    '满月升起来了，望远镜映出了一圈银光。',
    '一弯月牙挂在了风车上方。',
  ],
}

export const valleyRoofs: [number, number, number, number, number, string][] = [
  [0, -41.6, 5.4, 5, 0, '岁末储藏室'],
  [7.3, -61, 6.5, 6.8, 5.65, '冬青温室'],
  [-10.2, -62, 4.8, 4.6, 3.32, '雪兔地洞'],
  [-10.6, -31.2, 4.84, 2.68, atticDeck, '小屋外廊'],
  [-12.4, -20.1, 3.31, 1.52, roofDeck, '屋顶星台'],
  [-61, -23, 6.3, 6.3, 17.6, '月相天文台'],
  [-69, -2, 3.55, 3.58, 16, '风车'],
  [76, -9, 4.32, 4.27, 11.68, '树冠邮局'],
  [96, -9, 4.43, 4.41, 11.76, '萤火树屋'],
  [96, -21, 5.46, 3.4, 5.1, '瀑后遗迹'],
]

export function valleyName(x: number, y: number, z: number) {
  // The north windows extend into the pine district on the map.
  const house = inHouse(x, z) && y >= -0.35
  if (!house && z < -35 && x >= -17 && x < 16) {
    if (y < -0.35) return '岁末储藏室'
    if (z < -54 && x > 0) return '冬青温室'
    if (z < -56 && x < -4.5) return '雪兔地洞'
    if (Math.abs(z - pineStream) < 3) return '松针溪'
    return '初雪松林'
  }
  if (x >= -17 && x <= 8 && z < -18 && (z >= -35 || house) && y > 13.23)
    return y >= 17 || x < -7.8 ? '屋顶星台' : '秘密阁楼'
  if (x <= -47 && z < 18) {
    if (z < -15 && x > -70) return '月相天文台'
    if (z >= -13.68 && z < -7.95 && x < -62.82 && y > 7.5) return '云海栈桥'
    if ((z > 2 && x < -54) || (z > 0 && x < -71)) return '追风雪道'
    return '风车山脊'
  }
  if (x >= 67 && z < 18) {
    if (y < -1.67) return z < -11 ? '拾光石窟' : z < 4 ? '地下灯河' : '地心莲台'
    if (z < -16 && x > 88) return '瀑后遗迹'
    if (y > 5.9) return x < 81 ? '树冠邮局' : x > 91 ? '萤火树屋' : '星索吊桥'
    return '萤火峡谷'
  }
}
