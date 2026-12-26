// World metres. The two boardwalks and the ship's deck sit exactly at zero.
// The seabed under them is a second walkable storey, reached by two stairways.
export const tideMarks: [string, number, number, number, number, number][] = [
  ['潮汐湾', 23, 125, Math.PI, 0.105, 0],
  ['守岁灯塔', -18.38, 129, Math.PI / 2, 0.418, 0],
  ['灯塔观景台', -35, 125, -1.115, -0.164, 12],
  ['星帆号', 27.4, 156, -Math.PI / 2, 0.227, 0],
  ['玻璃海廊', -18, 158, Math.PI, 0.128, -11.953],
  ['珊瑚遗迹', -31, 170, Math.PI, 0.273, -12],
  ['月贝花园', 0, 154, Math.PI, 0.116, -12],
  ['水母森林', 31, 168, -Math.PI * 0.74, 0.203, -12],
]
export const tideRoofs: [number, number, number, number, number, string][] = [
  [-36, 129, 5.16, 5.16, 12.04, '守岁灯塔'],
  [35, 162, 5.4, 3.58, 4.21, '星帆号船舱'],
]
export const tideActivities: Record<string, readonly [string, ...string[]]> = {
  tideLens: ['校准灯塔透镜', '金色灯束扫过海湾，星帆号亮起了彩灯。', '灯塔换上了冰蓝色的光。'],
  tideLog: ['翻阅航海日志', '末页画着一枚月贝。海廊尽头往东走，听听海底的祝福。'],
  tideHelm: ['转动船舵', '船舵咔哒一声，桅杆上的迎新旗升了起来。'],
  tideBottle: ['打开漂流瓶', '“愿你下一次靠岸，也有人提灯来迎。”'],
  tideShoal: ['敲响海廊风铃', '一群彩鱼从珊瑚后游出来，绕过透明穹顶。'],
  tidePearl: ['唤醒月贝', '贝壳缓缓张开，珍珠托起一圈金色星光。', '月贝合拢，珍珠沉入花瓣之间。'],
  tideCoral: ['点亮珊瑚琴', '珊瑚拱门一座接一座亮了起来。'],
  tideJelly: ['触碰水母灯', '水母们一齐浮起，海底挂满了小灯笼。'],
}
export function onTide(x: number, z: number) {
  return (
    x >= -49 &&
    x <= 55 &&
    z >= 117 &&
    z <= 199 &&
    (z >= 123 || Math.abs(x + 18) <= 2.25 || Math.abs(x - 23) <= 3)
  )
}
export function tideFloor(x: number, z: number) {
  // Below the two short shore necks there is no public seabed.
  return z < 123 && (Math.abs(x + 18) <= 2.25 || Math.abs(x - 23) <= 3) ? 0 : -12
}
export function tideName(x: number, y: number, z: number) {
  if (y < -0.9) {
    if (Math.abs(x + 18) < 3.45 && z < 181) return '玻璃海廊'
    if (x < -21 && z > 164) return '珊瑚遗迹'
    if (x > 22 && z > 157) return '水母森林'
    if (Math.abs(x) < 11 && Math.abs(z - 162) < 12) return '月贝花园'
    return '潮汐湾海底'
  }
  if (x < -29 && z < 137) return y >= 11.95 ? '灯塔观景台' : '守岁灯塔'
  if (x >= 29 && x <= 41 && z >= 144 && z < 169) return z > 158 && y < 4 ? '星帆号船舱' : '星帆号'
  if (x > 26 && Math.abs(z - 141) <= 3) return '登云码头'
  if (x > 26 && Math.abs(z - 180) <= 3) return '游船码头'
  return '潮汐湾'
}
