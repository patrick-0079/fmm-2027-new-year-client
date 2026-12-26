import { buds, sightDistance } from './core/trials.ts'
import { rangeSpot } from './core/hoops.ts'
import { type Zone, TOWER, FLOOR, LOFT, THIRD, HOUSE_Z, TOWN } from './rules.ts'
import { shopData } from './surfaces.ts'
import { pieces } from './bell.ts'
import { ridgeMarks } from './ridge-layout.ts'
import { tideMarks } from './tide-plan.ts'
import { bayMarks } from './bay-plan.ts'
import { origins } from './rules.ts'
import { skyMarks } from './sky-plan.ts'
import { dreamSpawns, dreamNames, dreamChapters } from './dream-layout.ts'

type Marker = [string, Zone, number, number, number?, number?, number?]
export const marks: Marker[] = [
  ['花拱门', 'garden', 0, 11.09],
  ['爱心广场', 'garden', 0, 1],
  ['大屏观赏位', 'garden', 8.97, 4.82, -0.23, 0.157],
  ['飞雪穿环', 'garden', rangeSpot.x, rangeSpot.z, Math.PI / 2, 0.162],
  ['气球摊', 'garden', -8.632, 1.593, 0.45],
  ['团圆合照广场', 'garden', 0, -5.64, 0, 0.304],
  ['小屋门廊', 'garden', 0, HOUSE_Z + 1.199, 0, -0.081],
  ['小狐狸', 'garden', -1.215, HOUSE_Z - 3.114, 0, -0.519],
  ['粉色电视', 'garden', -4.993, HOUSE_Z - 9.861, 0.256, -0.116],
  ['月窗', 'garden', 0, HOUSE_Z - 11.328, 0, 0.074],
  ['小屋楼梯', 'garden', 6.088, HOUSE_Z - 1.107, 0, 0.285],
  ['小屋二楼', 'garden', 5.811, HOUSE_Z - 11.231, 1.57, -0.157, FLOOR + LOFT],
  ['二楼回廊', 'garden', -1.984, HOUSE_Z - 1.647, -0.303, -0.511, FLOOR + LOFT],
  ['二楼画廊', 'garden', -2.416, HOUSE_Z - 1.344, -2.17, 0.085, FLOOR + LOFT],
  ['三楼楼梯', 'garden', -6.11, HOUSE_Z - 10.99, Math.PI, 0.318, FLOOR + LOFT],
  ['小屋三楼', 'garden', -5.97, HOUSE_Z - 1.39, -0.975, -0.126, FLOOR + THIRD],
  ['三楼衣橱', 'garden', 4.96, HOUSE_Z - 3.26, Math.PI, -0.135, FLOOR + THIRD],
  ['星光卧室', 'garden', 1.9, HOUSE_Z - 6.25, -0.62, -0.182, FLOOR + THIRD],
  ['窗前书桌', 'garden', -1.585, HOUSE_Z - 9.694, -0.63, -0.249, FLOOR + THIRD],
  ['岁末储藏室', 'garden', 2.5, -39.4, 0.603, -0.11, -3.4],
  ['秘密阁楼', 'garden', -3.3, -29.44, -Math.PI / 2, 0.012, 13.66],
  ['屋顶星台', 'garden', -13.8, -20.64, -2.22, 0.08, 17.26],
  ['初雪松林', 'garden', -10, -35, 0, 0.18],
  ['松针溪', 'garden', -5.7, -47.22, -1.14, 0.035],
  ['冬青温室', 'garden', 5.5, -51, -0.19, 0.17, 0.066],
  ['雪兔地洞', 'garden', -10.12, -53.38, 0, 0.2],
  ['木桥', 'garden', 18.4, -8.4, -1.57, -0.216],
  ['烟花摊', 'garden', 8.922, 7.794, -1.269, -0.33],
  ['小镇入口', 'town', 0, TOWN.front - 3.6, 0, 0.119],
  ['许愿喷泉', 'town', 0, 2.939],
  ['雪夜踏星', 'town', 12.232, -11.827, 0.168, 0.063],
  ['钟楼大门', 'town', 0, TOWER.z + 8.156, 0, 0.294],
  ['钟楼楼梯', 'town', 3.969, TOWER.z + 3.985, 0, 0.26],
  ['敲钟', 'town', 0, TOWER.z + 3.263, 0, 0.228, TOWER.deck],
  ['观景台', 'town', 1.239, TOWER.z + 4.53, Math.PI, -0.278, TOWER.deck],
  ...bayMarks.map(
    ([name, x, z, yaw, pitch, y]) => [name, 'town', -x, origins.town.z - z, yaw - Math.PI, pitch, y] as Marker
  ),
  ...shopData.map(
    ([x, z, a, , name]) =>
      [name, 'town', x + 0.06 * Math.sin(a), z + 0.06 * Math.cos(a), a, -0.119, 0.0695] as Marker
  ),
  ['古树全景', 'courage', 0.26, 11.984, 0.371, 0.043],
  ['园丁和花圃', 'courage', -4.331, 10.498, 0, -0.332],
  ['石桥', 'courage', 5.94, 1, -1.57, -0.151],
  ['苹果树', 'courage', 14.528, -2.726, 0, 0.071],
  ['观星台', 'courage', -8.71, 7.914, -0.297, -0.045],
  ...buds.map(
    (b) =>
      [
        '借景寻星 · ' + b.name,
        'courage',
        b.x + b.sn * sightDistance,
        b.z + b.cs * sightDistance,
        b.angle,
        Math.atan2(b.starY - 1.53, sightDistance),
      ] as Marker
  ),
  ['五色风铃', 'courage', 13.119, 5.463, -Math.PI / 2, -0.08],
  ['溪上莲灯', 'courage', 0.658, -4.987, -1.694, -0.21],
  ['溪边水车', 'courage', 11.213, -8.878, 1.177, 0.111],
  ['勇气之花', 'courage', 1.025, -9.736],
  ['萤火峡谷', 'courage', 40, 8.8, 0, 0.15, 1.092],
  ['树冠邮局', 'courage', 30, -6.4, 0, 0.03, 6.8],
  ['星索吊桥', 'courage', 34.4, -9, -Math.PI / 2, -0.1, 6.8],
  ['萤火树屋', 'courage', 50, -6.41, 0, 0, 6.8],
  ['瀑后遗迹', 'courage', 51.86, -16.41, 0, 0.14, 0],
  ['地下灯河', 'courage', 47.067, -3.47, -0.203, 0.143, -8.4],
  ['拾光石窟', 'courage', 50.34, -22.48, 0, 0.21, -8.4],
  ['地心莲台', 'courage', 50.4, 7.7, Math.PI, -0.08, -8.188],
  ['月铃坡', 'hill', 0, 11.44, 0, -0.129],
  ['月牙亭', 'hill', 0, -9.62, 0, 0.126],
  ['风车山脊', 'hill', -29, -2, 1.57, 0.19, 8.8],
  ['月相天文台', 'hill', -26, -14, 0, 0.1, 8.8],
  ['追风雪道', 'hill', -38, 1, 3.14, -0.25, 8.8],
  ['云海栈桥', 'hill', -37, -12, 0, -0.28, 8.8],
  ...ridgeMarks.map(([name, x, z, yaw, pitch, y]) => [name, 'ridge', x, z, yaw, pitch, y] as Marker),
  ...[...tideMarks, ...skyMarks].map(
    ([name, x, z, yaw, pitch, y]) => [name, 'tide', x, z, yaw, pitch, y] as Marker
  ),
  ...dreamChapters.map((n) => {
    const { x, z, yaw, pitch, y } = dreamSpawns[n]
    return [dreamNames[n], 'dream', x, z, yaw, pitch, y] as Marker
  }),
  ...pieces.map((p) => ['收集 · ' + p.name, p.zone, p.x, p.z + 1.335, 0, -0.304] as Marker),
]
