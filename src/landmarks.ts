import { type Zone, TOWER, FLOOR, LOFT } from './rules.ts'
import { shopData } from './surfaces.ts'
import { pieces } from './bell.ts'

type Marker = [string, Zone, number, number, number?, number?, number?]
export const marks: Marker[] = [
  ['花拱门', 'garden', 0, 11.09],
  ['爱心广场', 'garden', 0, 1],
  ['大屏观赏位', 'garden', 1.27, 1.475, -0.658, 0.245],
  ['气球摊', 'garden', -8.569, 1.593, 0.45],
  ['小屋门廊', 'garden', 0, -11.801, 0, -0.081],
  ['小狐狸', 'garden', -1.215, -16.114, 0, -0.519],
  ['粉色电视', 'garden', -4.993, -22.861, 0.256, -0.116],
  ['月窗', 'garden', 0, -24.328, 0, 0.074],
  ['小屋楼梯', 'garden', 6.088, -14.107, 0, 0.285],
  ['小屋二楼', 'garden', 5.811, -24.231, 1.57, -0.157, FLOOR + LOFT],
  ['二楼衣橱', 'garden', -4.717, -23.539, 1.576, -0.115, FLOOR + LOFT],
  ['二楼回廊', 'garden', -1.984, -14.647, -0.303, -0.511, FLOOR + LOFT],
  ['星光卧室', 'garden', -4.332, -14.13, 0.284, -0.194, FLOOR + LOFT],
  ['木桥', 'garden', 18.4, -8.4, -1.57, -0.216],
  ['烟花摊', 'garden', 8.922, 7.794, -1.269, -0.33],
  ['小镇入口', 'town', 0, 11, 0, 0.119],
  ['许愿喷泉', 'town', 0, 2.939],
  ['钟楼大门', 'town', 0, TOWER.z + 8.156, 0, 0.294],
  ['钟楼楼梯', 'town', 3.969, TOWER.z + 3.985, 0, 0.26],
  ['敲钟', 'town', 0, TOWER.z + 3.263, 0, 0.228, TOWER.deck],
  ['观景台', 'town', 1.239, TOWER.z + 4.654, Math.PI, -0.278, TOWER.deck],
  ...shopData.map(
    ([x, z, a, , name]) =>
      [name, 'town', x + 1.413 * Math.sin(a), z + 1.413 * Math.cos(a), a, -0.119, 0.0695] as Marker
  ),
  ['古树全景', 'courage', 0.26, 11.984, 0.371, 0.043],
  ['园丁和花圃', 'courage', -4.331, 10.498, 0, -0.332],
  ['石桥', 'courage', 5.94, 1, -1.57, -0.151],
  ['苹果树', 'courage', 14.528, -2.726, 0, 0.071],
  ['勇气之花', 'courage', 1.025, -9.736],
  ['月铃坡', 'hill', 0, 11.44, 0, -0.129],
  ['月牙亭', 'hill', 0, -9.62, 0, 0.126],
  ...pieces.map((p) => ['收集 · ' + p.name, p.zone, p.x, p.z + 1.335, 0, -0.304] as Marker),
]
