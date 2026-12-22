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
import { type Motion, field, outskirts, deciduous, traveler, route } from './district.ts'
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
import { smooth } from './rules.ts'

import { TOWER, TOWN } from './rules.ts'
import { clockTower } from './tower.ts'
import { garland, paperLamp, festiveGate, cinnabar, lanternLine } from './festive.ts'
import { shopData, townPath } from './surfaces.ts'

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
    [0, -3.349, 0, 10, 3],
    [-4.309, -0.039, R, 6, 3],
    [4.309, 0.293, -R, 5, 2],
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
  const mat = p.at(0, 0, 1.933)
  mat.box(0, 0.092, 0, 5.469, 0.056, 2.382, accent, SOFT)
  for (const s of [-1, 1]) {
    mat.box(0, 0.128, s * 0.998, 5.293, 0.018, 0.075, cream)
    mat.box(s * 2.433, 0.128, 0, 0.081, 0.017, 2.22, cream)
    for (let k = -2; k <= 2; k++)
      mat.box(2.583 * s, 0.127, 0.431 * k, 0.146, 0.018, 0.149, gold, SOFT, Math.PI * 0.25)
    const stool = p.at(s * 3.384, 0, 2.76, -s * 0.324)
    stool.solid(0, 0.415, 0, 0.901, 0.796, 0.886, 0xbb7853, WOOD)
    if (id === 'florist') bouquet(stool.at(0, 0.813, 0), 1.771)
    else if (id === 'post') parcel(stool.at(0, 0.813, 0), 0.69, accent)
    else lantern(stool.at(0, 0.813, 0), 0.908)
    paperLamp(p.at(s * 2.397, 3.528, 0.691), 0.918)
    p.box(s * 2.397, 4.066, 0.691, 0.061, 0.451, 0.059, walnut)
  }
  p.light(0, 2.815, 1.425, 6.8, 2.283)
  p.light(-2.23, 2.579, -1.726, 4.926, 1.817)
  p.light(2.23, 2.544, -1.599, 4.926, 1.817)
  pennants(p.at(0, 4.063, -2.578), 8.256, 15)
}
function shop(m: Motion, p: Part, accent: number, title: string, id: string) {
  p.solid(0, -0.011, 0, 9.778, 0.161, 7.872, 0xb67851, WOOD)
  for (let j = 0; j < 18; j++)
    p.box(0, 0.064, (j - 8.5) * 0.431, 9.68, 0.036, 0.423, j % 2 ? 0xd59063 : 0xc48661, WOOD)
  p.solid(0, 2.208, -3.815, 9.698, 4.458, 0.245, cream, BEAM)
  for (const side of [-1, 1]) {
    const wall = p.at(side * 4.732, 0, 0, side * R)
    wall.solid(0, 2.193, 0, 7.806, 4.422, 0.269, 0xffd5ae, BEAM)
    for (const k of [-1, 0, 1]) {
      const pane = wall.at(k * 2.35, 2.14, 0.138)
      pane.block(0, 0.04, 1.51, 0.268, 1.124, -1.124)
      pane.box(0, 0, 0, 1.494, 2.224, 0.144, walnut)
      pane.box(0, 0, 0.094, 1.297, 2.017, 0.063, 0xffc773, LIGHT)
      pane.box(0, 0.219, 0.136, 1.352, 0.083, 0.066, pine)
      pane.box(0, 0, 0.136, 0.084, 2.14, 0.067, pine)
    }
    for (const k of [-1, 1]) wall.solid(k * 3.754, 2.271, 0.066, 0.396, 4.581, 0.361, pine, BEAM)
    const q = p.at(3.014 * side, 0, 3.724)
    q.solid(0, 0.537, 0, 3.409, 1.134, 0.282, 0xc37b5b, WOOD)
    q.solid(0, 3.778, 0, 3.422, 1.486, 0.256, cream, BEAM)
    q.solid(0, 2.044, -0.01, 3.4, 2.056, 0.127, 0xffce79, LIGHT)
    for (const k of [-2, -1, 0, 1, 2]) q.box(k * 0.612, 2.043, 0.023, 0.114, 2.155, 0.337, walnut, BEAM)
    q.box(0, 2.217, 0.04, 3.18, 0.135, 0.339, walnut, WOOD)
    q.box(0, 1.051, 0.103, 3.495, 0.197, 0.51, pine, WOOD)
    q.box(0, 3.134, 0.109, 3.498, 0.18, 0.411, pine, WOOD)
    q.glow(0, 1.987, 0.197, 3.573, 0.286)
    q.light(0, 1.931, 0.722, 4.233, 1.887)
    planter(q.at(0, 0, 0.618), 2.857, 1.049)
    for (const k of [-1, 1]) q.solid(1.644 * k, 2.192, 0.11, 0.27, 4.397, 0.407, pine, BEAM)
    paperLamp(q.at(-side * 1.461, 2.415, 0.624), 0.844)
    q.box(-side * 1.461, 2.973, 0.621, 0.067, 0.451, 0.067, walnut)
    lantern(q.at(side * 1.364, 0.616, 0.621), 0.776)
  }
  p.solid(0, 4.397, 0, 9.81, 0.277, 7.979, pine, WOOD)
  p.solid(0, 3.782, 3.732, 2.923, 1.235, 0.289, cream, BEAM)
  for (let i = -12; i <= 12; i++) {
    const y = 4.611 + (12 - Math.abs(i)) * 0.286
    p.solid(i * 0.407, (y + 4.403) / 2, 0, 0.408, y - 4.2, 7.76, cream, BEAM)
    p.solid(i * 0.407, y - 0.063, 3.963, 0.409, 0.459, 0.213, oak, WOOD)
    p.solid(i * 0.407, y + 0.094, 0, 0.417, 0.417, 8.466, tint(accent, 0.903 + p.rnd() * 0.151), WOOD)
    for (let j = 0; j < 8; j++)
      if (p.rnd() > 0.573 || j === 0 || j === 7 || i % 7 === 0)
        p.solid(i * 0.407, y + 0.352, j * 1.05 - 3.676, 0.42, 0.123, 1.069, snow, SNOW)
  }
  p.solid(-2.659, 6.8, -2.158, 1.021, 2.684, 1.081, 0xb56b53)
  p.solid(-2.659, 8.132, -2.158, 1.219, 0.318, 1.252, cream)
  for (const k of [-1, 1]) {
    p.solid(k * 1.874, 5.658, 3.943, 0.175, 2.42, 0.204, oak, BEAM)
    p.glyph(star, k * 1.878, 5.74, 4.089, 0.126, 0.105, gold, LIGHT)
  }
  const sign = p.at(0, 5.992, 3.951)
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
  for (let j = -9; j <= 9; j++) {
    const x = j * 0.468,
      c = j % 2 ? cream : accent
    for (let i = 0; i < 4; i++) p.box(x, 4.247 - i * 0.195, 3.963 + i * 0.357, 0.469, 0.211, 0.412, c, SOFT)
    p.box(x, 3.511, 5.219, 0.471, 0.379, 0.216, c, SOFT)
    p.box(x, 3.292, 5.219, 0.336, 0.13, 0.214, c, SOFT)
    if (j % 2 === 0) p.cube(x, 3.294, 5.32, 0.092, gold, LIGHT)
  }
  // A stepped fabric awning with a hanging valance. Keep its underside clear.
  for (let i = 0; i < 4; i++)
    p.block(0, 3.963 + i * 0.357, 8.896, 0.412, 4.3525 - i * 0.195, 4.1415 - i * 0.195)
  p.block(0, 5.219, 8.896, 0.216, 3.701, 3.227)
  p.solid(0, 4.584, 4.72, 3.823, 1.078, 0.212, oak, WOOD)
  p.box(0, 4.551, 4.847, 3.674, 0.964, 0.065, walnut)
  m.label(p.at(0, 4.558, 4.89), title, 3.394)
  garland(p.at(0, 5.113, 4.856), 4.124)
  showroom(p, id, accent)
  const counter = p.at(0, 0.071, -0.946)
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
    counter.box(0, 1.181, 0, 1.25, 0.073, 0.893, cream)
    for (let i = 0; i < 3; i++) {
      const s = 1.012 - i * 0.129
      counter.solid(0, 1.312 + i * 0.193, 0, s, 0.194, s * 0.729, i % 2 ? pink : cream, SOFT)
    }
    for (let i = -1; i <= 1; i++) counter.solid(i * 0.243, 1.935, 0, 0.061, 0.327, 0.071, pink)
    m.moving(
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
    m.moving(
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
    m.moving(
      counter.at(-0.183, 1.682, 0),
      (q) => q.glyph(star, 0, 0, 0, 0.115, 0.193, gold, LIGHT),
      (mesh, s) => {
        mesh.rotation.y = counter.angle + (s.slow ? 0 : s.t * 0.903)
      }
    )
  }
  if (id === 'books') {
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
    m.moving(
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

// Only a narrow strip remains between the shops' angled eaves and the
// tower windows. Keep every tier and bauble within the planting bed.
export function towerFirs(p: Part) {
  for (const side of [-1, 1]) {
    const tree = p.at(side * 7.02, 0, TOWER.z + 4.79)
    tree.solid(0, 0.638, 0, 0.347, 1.281, 0.347, pine, BEAM)
    tree.solid(0, 0.216, 0, 0.862, 0.432, 0.862, cinnabar, WOOD)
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
  outskirts(p, 'town')
  p.box(0, -0.197, (TOWN.front - TOWN.back) / 2, TOWN.width * 2, 0.321, TOWN.front + TOWN.back, 0xc8a58e)
  field(p, 0xe8bd96, townPath, undefined, true)
  fountain(m, p)
  clockTower(m, p.at(0, 0, TOWER.z))
  festiveGate(p.at(0, 0, 14.814, Math.PI), 7.494)
  for (const side of [-1, 1]) {
    for (const z of [-11.872, 4.715]) {
      const post = p.at(13.284 * side, 0, z)
      post.solid(0, 2.421, 0, 0.217, 4.842, 0.217, cinnabar, BEAM)
      post.box(0, 4.826, 0, 0.481, 0.14, 0.48, snow, SNOW)
      post.solid(0, 0.27, 0, 0.51, 0.613, 0.512, walnut)
    }
    lanternLine(p.at(13.284 * side, 4.698, -11.872, -R), 16.587, 7, 0.808, 0.648)
    for (let i = 0; i < 4; i++) {
      const x = (7.49 + i * 1.661) * side
      planter(p.at(x, 0, -13.746), 1.511, 0.977)
    }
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
    deciduous(p.at(side * 4.22, 0, 10.233), 4.725, 0xe296b8)
    deciduous(p.at(side * 20.644, 0, 14.513), 4.43, 0xf491b7)
    bench(p.at(side * 5.582, 0, 1.738, -side * 1.299), 'town' + side)
    cafe(p.at(side * 8.947, 0, 1.878), 'Town' + side + '_')
    waylight(p.at(side * 2.796, 0, 10.734), 0.942)
    for (let j = 0; j < 4; j++) planter(p.at(side * (6.962 + j * 1.659), 0, 16.138), 1.532, 0.961)
  }
  festoon(p.at(-3.217, 3.351, -4.448), 6.434, 9, 0.502, true)
  towerFirs(p)
  traveler(m, p.at(-5.676, 0, -2.812, 0.7), 'postman', '红笺', 0xec6883)
  route(m, p.at(21.21, 0, 12.527, -2.63), 'hill')
  route(m, p.at(-21.21, 0, 12.681, 2.76), 'courage')
}
