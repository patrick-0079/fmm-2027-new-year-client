import { workshop } from './presentation/workshops.ts'
import type { ShopId } from './core/scene-events.ts'
import {
  type Part,
  WOOD,
  BEAM,
  SNOW,
  LEAF,
  LIGHT,
  SOFT,
  R,
  snow,
  pine,
  oak,
  cream,
  walnut,
  gold,
  heart,
  star,
  pink,
  violet,
} from './blocks.ts'
import { type Motion, traveler, route } from './district.ts'
import {
  lantern,
  planter,
  waylight,
  cafe,
  bench,
  blossoms,
  flower,
  parcel,
  festoon,
  pennants,
  bouquet,
} from './props.ts'
import { tint } from './lighting.ts'
import { origins, smooth } from './rules.ts'

import { TOWER, TOWN } from './rules.ts'
import { clockTower } from './tower.ts'
import { garland, paperLamp, festiveGate, cinnabar, lanternLine } from './festive.ts'
import { SHOP, shopData } from './surfaces.ts'
import { bookDistrict } from './bay-library.ts'
import { canalDistrict } from './bay-market.ts'
import { terminus } from './bay-station.ts'
import { theatre } from './bay-theatre.ts'
import { square } from './bay-square.ts'
import { bayGround } from './bay-ground.ts'
import { door, steam, pendant, nearbyMotion } from './bay-kit.ts'
import { drawDreamBook } from './dream-stage.ts'

function displayItem(q: Part, id: string, i: number, c: number) {
  const colors = [pink, 0x72b5bb, gold, violet, 0xda5e6a, 0x547897, cream]
  const a = colors[i % colors.length]
  switch (id) {
    case 'baker':
      q.block(0, 0, 0.455, 0.431, 0.371, 0)
      q.box(0, 0.151, 0, 0.455, 0.293, 0.431, 0xc07137)
      q.box(0, 0.313, 0, 0.405, 0.084, 0.388, 0xffc17f)
      for (const k of [-1, 1]) q.box(k * 0.091, 0.364, 0, 0.054, 0.029, 0.304, cream)
      break
    case 'post':
      parcel(q, 0.393 + (i % 3) * 0.072, a, cream)
      break
    case 'florist':
      q.block(0, 0, 0.455, 0.456, 0.381, 0)
      q.box(0, 0.153, 0, 0.389, 0.29, 0.405, a, SOFT)
      q.box(0, 0.336, 0, 0.463, 0.092, 0.455, cream)
      flower(q, 0, 0.529, 0, 0.131, colors[(i + 2) % 7])
      break
    case 'craft':
      q.block(0, 0, 0.466, 0.431, 0.154, 0)
      q.block(0, 0, 0.448, 0.118, 0.573, 0.151)
      q.box(0, 0.075, 0, 0.467, 0.154, 0.427, cream, WOOD)
      q.glyph(i % 2 ? star : heart, 0, 0.363, 0, 0.065, 0.119, a, LIGHT)
      break
    case 'books':
      q.block(0, 0, 0.489, 0.389, 0.536, 0)
      for (let k = -1; k <= 1; k++) {
        const h = 0.486 + Math.cos(i * 5 + k) * 0.101
        q.box(0.168 * k, h / 2, 0, 0.153, h, 0.379, colors[(i + k + 9) % 7], SOFT)
        q.box(0.168 * k, 0.135, 0.191, 0.151, 0.031, 0.035, gold)
      }
      break
    case 'radio':
      q.block(0, 0.044, 0.531, 0.22, 0.548, 0)
      q.box(0, 0.274, 0, 0.531, 0.551, 0.125, c, SOFT)
      q.box(0, 0.273, 0.079, 0.439, 0.445, 0.042, a, SOFT)
      q.box(0, 0.273, 0.109, 0.321, 0.201, 0.051, 0x342e48)
      q.box(0, 0.273, 0.11, 0.205, 0.341, 0.051, 0x342e48)
      q.cube(0, 0.271, 0.142, 0.098, cream)
      break
    case 'pyro':
      q.block(0, 0, 0.324, 0.32, 0.429, 0)
      q.block(0, 0, 0.409, 0.409, 0.63, 0.428)
      q.block(0, 0, 0.193, 0.193, 0.711, 0.614)
      q.box(0, 0.217, 0, 0.309, 0.427, 0.306, a, BEAM)
      for (let j = 0; j < 3; j++)
        q.box(0, 0.48 + 0.091 * j, 0, 0.429 - 0.119 * j, 0.101, 0.429 - 0.119 * j, 0xef535f)
      q.box(0, 0.124, 0, 0.337, 0.053, 0.34, gold)
      q.glyph(star, 0, 0.282, 0.166, 0.027, 0.042, cream)
      break
    case 'tailor':
      q.block(0, 0, 0.562, 0.478, 0.512, 0.019)
      for (let k = 0; k < 3; k++) {
        q.box(0, 0.095 + k * 0.171, 0, 0.563, 0.143, 0.465, colors[(i + k) % 7], SOFT)
        q.box(0.134, 0.098 + k * 0.171, 0.013, 0.084, 0.156, 0.473, cream, SOFT)
      }
  }
}
function showroom(p: Part, id: string, accent: number) {
  // Shelves, goods and the back panel leave the gaps above short stock open.
  for (const [x, z, a, cols, rows] of [
    [-3.71, -5.25, 0, 5, 3],
    [3.71, -5.25, 0, 5, 3],
    [-6.515, -1.881, R, 7, 3],
    [6.515, -1.881, -R, 7, 2],
  ]) {
    const shelf = p.at(x, 0, z, a),
      w = 0.693 * cols + 0.215
    shelf.solid(0, 1.547, -0.361, w, 3.095, 0.111, 0x98533d, BEAM)
    shelf.solid(0, 0.319, 0, w, 0.659, 0.786, pine, WOOD)
    for (const k of [-1, 1]) shelf.solid(k * (w / 2 - 0.044), 1.59, 0, 0.143, 3.179, 0.823, oak, BEAM)
    for (let i = 0; i <= rows; i++) {
      shelf.solid(0, 0.641 + i * 0.828, 0, w + 0.121, 0.109, 0.893, oak, WOOD)
      if (i === rows) continue
      for (let j = 0; j < cols; j++)
        displayItem(shelf.at((j - (cols - 1) / 2) * 0.693, 0.699 + i * 0.828, 0), id, j + 2 * i, accent)
    }
    garland(shelf.at(0, 0.679 + rows * 0.828, 0.474), w, false)
  }
  const mat = p.at(0, 0, 2.061)
  mat.box(0, 0.092, 0, 4.454, 0.056, 6.063, accent, SOFT)
  for (const s of [-1, 1]) {
    mat.box(0, 0.128, s * 2.773, 4.108, 0.018, 0.075, cream)
    mat.box(s * 1.883, 0.128, 0, 0.081, 0.017, 5.53, cream)
    for (let k = -6; k <= 6; k++)
      mat.box(2.053 * s, 0.127, 0.431 * k, 0.146, 0.018, 0.149, gold, SOFT, Math.PI * 0.25)
    const stool = p.at(s * 5.985, 0.076, 4.822, -s * 0.324)
    stool.solid(0, 0.415, 0, 0.901, 0.796, 0.886, 0xbb7853, WOOD)
    if (id === 'florist') bouquet(stool.at(0, 0.813, 0), 1.771)
    else if (id === 'post') parcel(stool.at(0, 0.813, 0), 0.69, accent)
    else lantern(stool.at(0, 0.813, 0), 0.908)
    paperLamp(p.at(s * 2.671, 3.944, 0), 1.081)
    p.box(s * 2.671, 4.632, 0, 0.061, 0.65, 0.059, walnut)
    p.light(s * 4.62, 2.721, 0.934, 6.711, 1.636)
    p.light(s * 3.965, 2.527, -4.179, 5.871, 1.422)
  }
  // Two warm pools lead from the shop threshold to the rear lane.
  pendant(p.at(0, 4.917, -3.983), 0.345, 0xffca77, 5.267)
  pendant(p.at(0, 4.917, 4.257), 0.345, 0xff9d61, 5.122)
  p.light(0, 2.815, 1.425, 6.8, 2.283)
  p.light(-2.23, 2.579, -1.726, 4.926, 1.817)
  p.light(2.23, 2.544, -1.599, 4.926, 1.817)
  pennants(p.at(0, 4.453, -4.328), 11.81, 19)
}
function shop(m: Motion, p: Part, accent: number, title: string, id: ShopId) {
  const w = SHOP.width,
    d = SHOP.depth,
    h = SHOP.height,
    front = d / 2 - 0.166
  p.solid(0, -0.011, 0, w, 0.161, d, 0xb67851, WOOD)
  for (let j = 0; j < 28; j++) {
    const z = ((j + 0.5) / 28 - 0.5) * d
    p.box(0, 0.064, z, w - 0.071, 0.036, d / 28 - 0.007, j % 2 ? 0xd59063 : 0xc48661, WOOD)
  }
  // The second entrance opens onto the garden, towpath or book lane.
  door(p.at(0, 0, -d / 2 + 0.124, Math.PI), w - 0.044, h, 3.29)
  p.light(0, 2.4, -6.27, 5.2, 1.4)
  for (const side of [-1, 1]) {
    const q = p.at(side * 4.87, 0, -6.063, Math.PI)
    q.solid(0, 2.02, 0, 2.35, 2.18, 0.18, walnut, WOOD)
    q.box(0, 2.02, 0.098, 2.12, 1.94, 0.071, 0xffbf75, LIGHT)
    q.light(0, 1.918, 0.715, 4.911, 1.274)
    q.light(0, 1.919, -1.223, 4.47, 1.01)
    for (const j of [-1, 1]) q.box(j * 0.46, 2.02, 0.174, 0.092, 2, 0.14, oak, BEAM)
    q.box(0, 2.21, 0.176, 2.17, 0.084, 0.135, oak, WOOD)
  }
  for (const side of [-1, 1]) {
    const wall = p.at(side * (w / 2 - 0.142), 0, 0, side * R)
    wall.solid(0, h / 2, 0, d - 0.064, h, 0.281, 0xffd5ae, BEAM)
    for (const k of [-2, -1, 0, 1, 2]) {
      const pane = wall.at(k * 2.239, 2.665, 0.154)
      pane.block(0, 0.067, 1.627, 0.304, 1.261, -1.261)
      pane.box(0, 0, 0, 1.614, 2.479, 0.144, walnut, WOOD)
      pane.box(0, 0, 0.094, 1.38, 2.254, 0.063, 0xffc773, LIGHT)
      pane.box(0, 0.219, 0.136, 1.408, 0.083, 0.066, pine)
      pane.box(0, 0, 0.136, 0.084, 2.282, 0.067, pine)
      pane.box(0, -1.173, 0.103, 1.739, 0.151, 0.248, oak, WOOD)
    }
    for (const y of [0.849, 4.503]) wall.solid(0, y, 0.124, d - 0.05, 0.179, 0.166, oak, WOOD)
    for (const k of [-1, 1]) wall.solid(k * (d / 2 - 0.182), h / 2, 0.046, 0.375, h + 0.055, 0.33, pine, BEAM)
    const span = w / 2 - SHOP.doorHalf
    const q = p.at((w / 2 - span / 2) * side, 0, front)
    q.solid(0, 0.511, 0, span, 1.073, 0.303, 0xc17a55, WOOD)
    q.solid(0, (h + 3.424) / 2, 0, span, h - 3.424, 0.305, cream, BEAM)
    for (const i of [-1, 1]) {
      const pane = q.at((i * span) / 4, 2.216, 0)
      pane.solid(0, 0, -0.028, span / 2, 2.421, 0.137, 0xffce88, LIGHT)
      for (const t of [-1, 1]) pane.box(t * 0.439, 0, 0.026, 0.096, 2.374, 0.297, walnut, BEAM)
      for (const y of [-0.672, 0.671]) pane.box(0, y, 0.032, span / 2, 0.11, 0.308, walnut, WOOD)
      pane.glow(0, 0, 0.233, 2.793, 0.188)
      pane.light(0, 0.055, 0.828, 4.111, 1.452)
      pane.light(0, 0.055, -1.042, 4.291, 1.384)
    }
    for (const y of [1.028, 3.427]) q.solid(0, y, 0.074, span, 0.161, 0.447, pine, WOOD)
    for (const k of [-1, 0, 1]) q.solid(k * (span / 2 - 0.051), h / 2, 0.051, 0.213, h, 0.331, pine, BEAM)
    for (const k of [-1, 1]) planter(q.at(k * 1.287, 0, 0.618), 2.496, 1.046)
    paperLamp(q.at(-side * 2.515, 2.613, 0.684), 0.936)
    q.box(-side * 2.515, 3.284, 0.684, 0.061, 0.683, 0.061, walnut)
    lantern(q.at(side * 2.66, 0, 0.654), 0.793)
    q.solid(0, 4.94, 0.106, span, 0.218, 0.359, pine, WOOD)
    // Each post also carries the diagonal end of an interior truss.
    for (const z of [-3.981, 0, 3.981]) {
      const truss = p.at(side * (w / 2 - 0.338), 0, z)
      truss.solid(0, h / 2, 0, 0.236, h, 0.278, pine, BEAM)
      for (let j = 0; j < 5; j++)
        truss.solid(-side * (j + 0.5) * 0.26, 4.152 + 0.163 * j, 0, 0.26, 0.353, 0.267, oak, BEAM)
      if (side > 0) p.solid(0, 4.999, z, w - 0.44, 0.276, 0.28, pine, WOOD)
    }
  }
  p.solid(0, h, 0, w + 0.044, 0.274, d + 0.08, pine, WOOD)
  p.solid(0, (h + 3.48) / 2, front, SHOP.doorHalf * 2, h - 3.48, 0.309, cream, BEAM)
  // The stepped gable and each irregular patch of snow share collision shapes.
  const step = 0.407,
    n = 18
  for (let i = -n; i <= n; i++) {
    const y = h + 0.215 + (n - Math.abs(i)) * 0.253
    const x = i * step
    p.solid(x, (y + h) / 2, 0, step + 0.001, y - h + 0.173, d - 0.051, cream, BEAM)
    p.solid(x, y - 0.063, d / 2 + 0.111, step + 0.002, 0.459, 0.252, oak, WOOD)
    p.solid(x, y + 0.094, 0, step + 0.01, 0.417, d + 0.711, tint(accent, 0.916 + p.rnd() * 0.119), WOOD)
    for (let j = 0; j < 11; j++) {
      if (p.rnd() > 0.611 || j === 0 || j === 10 || i % 8 === 0)
        p.solid(x, y + 0.352, (j - 5) * 1.154, 0.42, 0.123, 1.166, snow, SNOW)
    }
  }
  p.solid(-4.019, 8.546, -3.57, 1.135, 3.16, 1.212, 0xb56b53)
  p.solid(-4.019, 10.165, -3.57, 1.278, 0.321, 1.323, cream)
  p.solid(-4.019, 10.349, -3.57, 1.294, 0.105, 1.364, snow, SNOW)
  for (const k of [-1, 1]) {
    p.solid(k * 2.057, 6.84, 6.047, 0.19, 3.332, 0.221, oak, BEAM)
    p.glyph(star, k * 2.057, 6.847, 6.204, 0.122, 0.128, gold, LIGHT)
    const v = p.at(3.96 * k, 6.311, 6.032)
    v.solid(0, 0, 0, 1.585, 1.392, 0.219, walnut, WOOD)
    v.box(0, 0, 0.133, 1.338, 1.175, 0.106, 0xffcb82, LIGHT)
    v.box(0, 0, 0.217, 1.362, 0.093, 0.132, pine)
    v.box(0, 0, 0.217, 0.107, 1.221, 0.126, pine)
    v.glow(0, 0, 0.285, 2.793, 0.255)
  }
  p.solid(0, 8.493, 6.049, 4.124, 0.186, 0.214, oak, WOOD)
  const sign = p.at(0, 7.037, 6.052)
  sign.solid(0, 0, 0, 2.569, 1.934, 0.18, pine, WOOD)
  sign.solid(0, 0, 0.103, 2.339, 1.689, 0.128, accent, SOFT)
  if (id === 'pyro') {
    for (let k = -1; k <= 1; k++)
      displayItem(sign.at(k * 0.626, -0.437 + 0.25 * (1 - Math.abs(k)), 0.212), id, k + 1, accent)
  }
  if (id === 'tailor') {
    sign.solid(0, -0.084, 0.24, 0.992, 1.084, 0.139, cream)
    for (const k of [-1, 1]) sign.box(k * 0.659, 0.187, 0.24, 0.38, 0.586, 0.134, cream)
    sign.glyph(heart, 0, 0.046, 0.319, 0.067, 0.031, cinnabar)
  }
  if (id === 'florist') sign.block(0, 0.245, 1.069, 0.435, 0.533, -0.533)
  if (id === 'florist') flower(sign, 0, 0, 0.245, 0.352, pink)
  if (id === 'post') {
    sign.box(0, 0, 0.172, 1.462, 0.888, 0.142, cream)
    for (const i of [-1, 1]) sign.bar(0, -0.106, 0.27, i * 0.707, 0.407, 0.27, 0.071, accent)
    sign.glyph(heart, 0, -0.108, 0.346, 0.076, 0.076, accent)
  }
  if (id === 'baker') {
    for (let j = 0; j < 3; j++)
      sign.box(0, -0.323 + j * 0.229, 0.199, 1.387 - 0.11 * j, 0.229, 0.216, j === 1 ? pink : cream)
    for (let j = -1; j <= 1; j++) sign.cube(j * 0.378, 0.352, 0.19, 0.223, 0xde294b)
  }
  if (id === 'craft') sign.glyph(star, 0, 0.022, 0.227, 0.152, 0.241, gold, LIGHT)
  if (id === 'radio')
    sign.glyph(
      ['..#####.', '.####...', '####....', '###.....', '###.....', '####....', '.####..#', '..#####.'],
      0,
      0.041,
      0.239,
      0.136,
      0.18,
      0xffd880,
      LIGHT
    )
  if (id === 'books') {
    for (const side of [-1, 1]) {
      sign.box(side * 0.355, 0, 0.236, 0.666, 0.814, 0.124, cream)
      for (let j = -1; j <= 1; j++) sign.box(side * 0.355, j * 0.172, 0.303, 0.443, 0.045, 0.059, oak)
    }
  }
  sign.light(0, 0.314, 1, 3.897, 1.764)
  const awning = p.at(0, 0.414, d / 2 - 3.903)
  for (let j = -14; j <= 14; j++) {
    const x = j * 0.478,
      c = j % 2 ? cream : accent
    for (let i = 0; i < 4; i++)
      awning.box(x, 4.247 - i * 0.195, 3.963 + i * 0.357, 0.479, 0.211, 0.412, c, SOFT)
    awning.box(x, 3.511, 5.219, 0.48, 0.379, 0.216, c, SOFT)
    awning.box(x, 3.292, 5.219, 0.336, 0.13, 0.214, c, SOFT)
    if (j % 2 === 0) awning.cube(x, 3.294, 5.32, 0.092, gold, LIGHT)
  }
  for (let i = 0; i < 4; i++)
    awning.block(0, 3.963 + i * 0.357, 13.864, 0.412, 4.3525 - i * 0.195, 4.1415 - i * 0.195)
  awning.block(0, 5.219, 13.864, 0.216, 3.701, 3.227)
  const board = p.at(0, 5.247, d / 2 + 0.829)
  board.solid(0, 0, 0, 4.879, 1.278, 0.241, oak, WOOD)
  board.box(0, 0, 0.142, 4.62, 1.128, 0.087, walnut)
  m.label(board.at(0, 0.014, 0.201), title, 4.028)
  garland(board.at(0, 0.661, 0.073), 5.143)
  showroom(p, id, accent)
  workshop(m, p, id, accent)
  const counter = p.at(0, 0.071, SHOP.counterZ)
  counter.solid(0, 0.539, 0, 4.928, 1.068, 1.089, oak, WOOD)
  counter.solid(0, 1.128, 0, 5.033, 0.145, 1.182, cream, WOOD)
  counter.box(0, 0.539, 0.578, 4.616, 0.767, 0.078, accent, SOFT)
  for (const i of [-1, 1]) {
    counter.glyph(heart, i * 1.615, 0.536, 0.633, 0.062, 0.062, cream)
    lantern(counter.at(i * 2.161, 1.19, 0.045), 0.689)
  }
  if (id === 'tailor' || id === 'pyro')
    for (let i = -1; i <= 1; i++) displayItem(counter.at(i * 0.742, 1.201, 0), id, i + 2, accent)
  const actions: Record<string, string> = {
    pyro: '听店主介绍焰火',
    tailor: '试穿新年服装',
    baker: '吹灭蛋糕蜡烛',
    post: '写一张元旦贺卡',
    books: '翻开相册',
    radio: '收听新年电台',
    craft: '试戴星星发饰',
    florist: '挑选一束花',
  }
  counter.action(id, actions[id], 0, 1.28, 0.72, 1.938)
  if (id === 'baker') {
    steam(m, p.at(-4.019, 10.511, -3.57), 'oven')
    counter.box(0, 1.181, 0, 1.25, 0.073, 0.893, cream)
    for (let i = 0; i < 3; i++) {
      const s = 1.012 - i * 0.129
      counter.solid(0, 1.312 + i * 0.193, 0, s, 0.194, s * 0.729, i % 2 ? pink : cream, SOFT)
    }
    for (let i = -1; i <= 1; i++) counter.solid(i * 0.243, 1.935, 0, 0.061, 0.327, 0.071, pink)
    nearbyMotion(
      m,
      32,
      counter.at(0, 2.157, 0),
      (q) => {
        for (let i = -1; i <= 1; i++) q.box(i * 0.243, 0, 0, 0.086, 0.156, 0.085, 0xffdc77, LIGHT)
      },
      (mesh, s) => {
        mesh.visible = s.age('baker') > 4.5
        mesh.scale.y = s.slow ? 1 : 0.946 + 0.209 * Math.sin(s.t * 18.77)
      }
    )
  }
  if (id === 'post') {
    counter.solid(0, 1.541, 0, 1.256, 0.847, 0.948, 0xc53757, WOOD)
    counter.solid(0, 1.944, 0, 1.37, 0.168, 1.012, 0xff6177)
    counter.box(0, 1.771, 0.478, 0.84, 0.117, 0.051, 0x311b33)
    counter.glyph(heart, 0, 1.459, 0.484, 0.041, 0.036, cream)
    nearbyMotion(
      m,
      32,
      counter.at(0, 1.772, 0.79),
      (q) => {
        q.box(0, 0, 0, 0.72, 0.051, 0.465, cream)
        q.box(0, 0.031, 0, 0.072, 0.019, 0.474, pink)
        q.box(0, 0.046, 0, 0.131, 0.033, 0.14, 0xc72e4e)
      },
      (mesh, s) => {
        const age = s.age('post')
        mesh.visible = age < 1.36
        mesh.position.z = counter.z + counter.c * (1.214 - smooth(0, 1.31, age) * 1.16)
        mesh.position.x = counter.x + counter.s * (1.214 - smooth(0, 1.31, age) * 1.16)
      }
    )
  }
  if (id === 'florist') {
    for (const i of [-1, 0, 1]) bouquet(counter.at(i * 0.699, 1.14, 0), 0.958)
  }
  if (id === 'craft') {
    counter.block(-0.183, 0, 0.76, 0.46, 2.053, 1.292)
    parcel(counter.at(0.791, 1.134, 0.024), 0.557, violet)
    nearbyMotion(
      m,
      32,
      counter.at(-0.183, 1.682, 0),
      (q) => q.glyph(star, 0, 0, 0, 0.115, 0.193, gold, LIGHT),
      (mesh, s) => {
        mesh.rotation.y = counter.angle + (s.slow ? 0 : s.t * 0.903)
      }
    )
  }
  if (id === 'books') {
    const journal = p.at(-3.1, 0.089, 3.41, 0.37)
    drawDreamBook(m, journal)
    journal.action('bayBook', '捡起掉在地上的小书', 0, 0.247, 0, 1.58)
    for (let j = 0; j < 7; j++)
      counter.solid(
        j * 0.24 - 0.721,
        1.425,
        0,
        0.201,
        0.543 + 0.105 * Math.sin(j),
        0.434,
        j % 2 ? pink : violet
      )
  }
  if (id === 'radio') {
    counter.solid(0, 1.546, 0, 1.394, 0.825, 0.694, 0x6678bd)
    counter.box(-0.256, 1.542, 0.362, 0.734, 0.534, 0.043, 0x26365d)
    for (let j = 0; j < 5; j++)
      counter.box(-0.519 + j * 0.131, 1.55, 0.397, 0.067, 0.183 + p.rnd() * 0.284, 0.052, 0x85cafd, LIGHT)
    for (let i = 0; i < 2; i++) counter.cube(0.392, 1.432 + i * 0.274, 0.393, 0.176, cream)
    for (let j = 0; j < 4; j++)
      counter.block(0.049 + j * 0.098, 0, 0.142, 0.063, 2.081 + j * 0.117, 1.903 + j * 0.117, false)
    counter.bar(0, 1.932, 0, 0.393, 2.4, 0, 0.052, walnut)
  }
}

function fountain(m: Motion, p: Part) {
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 10,
      q = p.at(Math.sin(a) * 2, 0, Math.cos(a) * 2, a)
    q.box(0, 0.224, 0, 0.649, 0.47, 0.343, 0xe8b998)
    q.box(0, 0.476, 0, 0.713, 0.15, 0.428, cream)
    q.block(0, 0, 0.73, 0.458, 0.558)
  }
  for (let i = -7; i <= 7; i++)
    p.box(0, 0.205, i * 0.247, Math.sqrt(4.029 - (i * 0.247) ** 2) * 2, 0.399, 0.248, 0x57c1e5)
  p.box(0, 0.857, 0, 0.72, 1.457, 0.718, 0xe4b891)
  p.box(0, 1.52, 0, 1.348, 0.147, 1.351, cream)
  p.glyph(heart, 0, 2.204, 0, 0.187, 0.46, 0xfb719a, LIGHT)
  p.glow(0, 2.285, 0.172, 3.051, 0.463, 0xff6696)
  p.light(0, 2.523, 0, 6.812, 1.69)
  p.block(0, 0, 0.72, 0.718, 1.587)
  p.block(0, 0, 1.348, 1.351, 1.5935, 1.4465)
  p.block(0, 0, 1.349, 0.473, 2.781, 1.56)
  for (let i = 0; i < 5; i++) p.at(0, 0, 0, (i * Math.PI) / 5).block(0, 0, 1.304, 3.833, 0.412)
  p.action('wish', '投一枚许愿币', 0, 0.621, 0.112, 3.199)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    p.at(0, 0, 0, a).box(0, 0.991, 0.637, 0.172, 1.124, 0.182, 0x63bcd9)
  }
  for (let j = 0; j < 5; j++) {
    nearbyMotion(
      m,
      42,
      p,
      (q) => {
        for (let i = 0; i < 8; i++) {
          const ring = q.at(0, 0, 0, (i * Math.PI) / 4)
          ring.cube(0, 0, 1, 0.101, 0x91e5ff, LIGHT)
        }
      },
      (mesh, s) => {
        const u = ((s.slow ? 0 : s.t * 1.215) + j * 0.2) % 1
        const r = 0.493 + u * 1.113
        mesh.scale.set(r, 1, r)
        mesh.position.y = 1.582 + u * 1.525 - u * u * 2.677
      }
    )
  }
  // Freeze the release position. The coin keeps its momentum even if the
  // player turns or runs away during the throw.
  const flight = 0.931,
    gravity = 9.81,
    rimHeight = 0.405
  let last = 0,
    startX = 0,
    startZ = 0,
    hitX = 0,
    hitZ = 0
  m.moving(
    p,
    (q) => {
      q.box(0, 0, 0, 0.189, 0.217, 0.047, gold, LIGHT)
      q.box(0, 0, 0, 0.231, 0.127, 0.046, gold, LIGHT)
      q.box(0, 0, 0, 0.101, 0.147, 0.049, 0xffea87, LIGHT)
      q.cube(0, 0, 0, 0.057, 0xf49c42)
    },
    (mesh, s) => {
      const age = s.age('wish')
      mesh.visible = age < flight
      if (!mesh.visible) return
      const count = s.count('wish')
      if (last !== count) {
        last = count
        startX = s.x
        startZ = s.z
        const a = Math.atan2(s.x, s.z) + Math.sin(count * 2.473) * 0.213
        hitX = Math.sin(a) * 1.223
        hitZ = Math.cos(a) * 1.223
      }
      const k = age / flight
      const height = 1.218 + (rimHeight - 1.218) * k + 0.5 * gravity * age * (flight - age)
      mesh.position.set(startX + (hitX - startX) * k, height, startZ + (hitZ - startZ) * k)
      mesh.rotation.x = s.slow ? 0 : age * 17
      mesh.rotation.y = Math.atan2(startX, startZ)
    }
  )
  for (const wave of [0, 1])
    m.moving(
      p,
      (q) => {
        for (let i = 0; i < 18; i++) {
          q.at(0, 0, 0, (i * Math.PI) / 9).box(0, 0, 1, 0.256, 0.024, 0.089, 0xc5f7ff, LIGHT)
        }
      },
      (mesh, s) => {
        const age = s.age('wish') - flight - wave * 0.232
        mesh.visible = age >= 0 && age < 1.213
        if (!mesh.visible) return
        const r = (0.075 + 0.467 * (1 - Math.exp(-age * 2.93))) * (1 - 0.164 * wave)
        mesh.position.set(hitX, rimHeight + 0.009, hitZ)
        mesh.scale.set(r, 1 - smooth(0.265, 1.213, age), r)
        mesh.position.y -= 0.022 * smooth(0.499, 1.131, age)
      }
    )
  m.moving(
    p,
    (q) => {
      for (let i = 0; i < 8; i++)
        q.at(0, 0, 0, (i * Math.PI) / 4).box(0, 0, 0.127, 0.039, 0.063, 0.039, 0x82e5f9, LIGHT)
    },
    (mesh, s) => {
      const age = s.age('wish') - flight
      mesh.visible = age > 0 && age < 0.529 && !s.slow
      if (mesh.visible) {
        mesh.position.set(hitX, rimHeight + age * (2.561 - 4.905 * age), hitZ)
        mesh.scale.set(0.385 + age * 4, 1, 0.385 + age * 4)
      }
    }
  )
}

// Keep the two evergreens within the planting beds beside the tower doors.
export function towerFirs(p: Part) {
  for (const side of [-1, 1]) {
    const tree = p.at(side * 7.02, 0, TOWER.z + (side < 0 ? 7.06 : 4.79))
    tree.solid(0, 0.638, 0, 0.347, 1.281, 0.347, pine, BEAM)
    // Sink the plinth into the tiled snow. Keep its original step height.
    tree.box(0, 0.206, 0, 0.862, 0.452, 0.862, cinnabar, WOOD)
    tree.block(0, 0, 0.862, 0.862, 0.432, 0)
    tree.box(0, 0.371, 0, 0.908, 0.077, 0.908, gold)
    tree.solid(0, 0.464, 0, 0.929, 0.112, 0.929, snow, SNOW)
    for (let j = 0; j < 5; j++) {
      const y = 1.311 + 0.699 * j,
        w = 1.563 - 0.239 * j
      const shade = [0x1c5246, 0x235f4b, 0x286351, 0x347158, 0x387e69][j]
      for (const a of [0, R]) {
        const q = tree.at(0, y, 0, a)
        const dy = a === 0 ? 0 : 0.005
        q.block(0, 0, w + 0.048, w * 0.58, dy + 0.403, dy - 0.313)
        q.block(0, 0, w * 0.692, w * 0.442, dy + 0.598, dy + 0.397)
        q.box(0, dy, 0, w, 0.626, w * 0.546, shade, LEAF)
        q.box(0, dy + 0.318, 0, w + 0.039, 0.169, w * 0.58, snow, SNOW)
        q.box(0, dy + 0.496, 0, w * 0.692, 0.203, w * 0.442, tint(shade, 1.124), LEAF)
        for (const k of [-1, 1]) {
          q.box(k * w * 0.424, 0.197, -k * w * 0.199, 0.181, 0.163, 0.182, snow, SNOW)
          if (j < 4) {
            q.box(k * (w / 2 + 0.019), 0.069, 0, 0.026, 0.334, 0.025, gold)
            q.cube(
              k * (w / 2 + 0.019),
              -0.104,
              0,
              0.145,
              (a === 0) === (j % 2 === 0) ? 0xffbf53 : 0xf15d63,
              LIGHT
            )
          }
        }
      }
    }
    tree.box(0, 4.721, 0, 0.482, 0.175, 0.465, snow, SNOW)
    tree.glyph(star, 0, 5.043, 0, 0.087, 0.109, gold, LIGHT)
    tree.glow(0, 5.043, 0, 0.778, 0.133)
    tree.block(0, 0, 0.539, 0.454, 5.351, 4.64)
  }
}

export function town(m: Motion) {
  const p = m.b.root
  // Existing interactions use local town axes. The new streets and
  // districts are laid out directly against the shared world plan.
  const bay = p.at(0, 0, origins.town.z, Math.PI)
  bayGround(m, bay)
  square(m, bay)
  theatre(m, bay)
  terminus(m, bay)
  canalDistrict(m, bay)
  bookDistrict(m, bay)
  fountain(m, p)
  clockTower(m, p.at(0, 0, TOWER.z))
  festiveGate(p.at(0, 0, TOWN.front - 2.234, Math.PI), 7.494)
  for (const [start, z, len] of [
    [-11.2, 41.6, 7.4],
    [-25.3, 76.1, 10.3],
    [14.6, 56.4, 8.72],
  ]) {
    const row = bay.at(start, 0, z)
    for (const x of [0, len]) {
      row.solid(x, 2.295, 0, 0.218, 4.59, 0.215, cinnabar, BEAM)
      row.box(x, 4.62, 0, 0.364, 0.16, 0.356, snow, SNOW)
    }
    lanternLine(row.at(0, 4.49, 0), len, 5, 0.69, 0.44)
  }
  for (const [x, z, a, c, name, id] of shopData) shop(m, p.at(x, 0, z, a), c, name, id)
  for (const side of [-1, 1]) {
    for (const j of [-1, 1]) {
      const q = p.at(side * 3.219, 0, j * 4.476)
      q.box(0, 1.655, 0, 0.13, 3.321, 0.133, walnut, BEAM)
      q.box(0, 0.351, 0, 0.294, 0.716, 0.289, pine, BEAM)
      q.block(0, 0, 0.294, 0.289, 0.709)
      q.block(0, 0, 0.13, 0.133, 3.321, 0.709)
      lantern(q.at(0, 3.327, 0), 0.861)
      q.solid(0, 2.899, 0, 1.347, 0.084, 0.089, gold)
      for (const i of [-1, 1]) {
        const flag = q.at(i * 0.449, 2.383, 0)
        flag.box(0, 0, 0, 0.473, 1.073, 0.053, 0xe64f7c)
        const digits = [
          ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
          ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
          ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
          ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
        ]
        const index = (side > 0 ? 2 : 0) + (i > 0 ? 1 : 0)
        flag.glyph(digits[index], 0, 0.063, 0.037, 0.074, 0.036, cream, LIGHT)
        flag.at(0, 0, 0, Math.PI).glyph(digits[3 - index], 0, 0.063, 0.037, 0.074, 0.036, cream, LIGHT)
        flag.box(0, -0.379, 0, 0.476, 0.035, 0.067, gold)
        flag.glyph(heart, 0, -0.401, 0, 0.023, 0.089, cream)
      }
      blossoms(q, 1.27, 0.936)
    }
    bench(p.at(side * 5.582, 0, 1.738, -side * 1.299), 'town' + side)
    waylight(p.at(side * 2.794, 0, 17.224), 0.942)
  }
  cafe(bay.at(-8.947, 0, 44.522, 0.132), 'Town1_')
  cafe(bay.at(7.87, 0, 47, -0.206), 'Town-1_')
  for (let j = 0; j < 4; j++) planter(bay.at(5.42 + j * 1.66, 0, 20.76), 1.53, 0.961)
  festoon(p.at(-3.217, 3.351, -4.448), 6.434, 9, 0.502, true)
  towerFirs(p)
  traveler(m, p.at(-5.676, 0, -2.812, 0.7), 'postman', '红笺', 0xec6883)
  route(m, p.at(30.92, 0, 24.33, -2.63), 'hill')
  route(m, p.at(-37.25, 0, 24.33, 2.76), 'courage')
}
