import * as T from 'three'
import { type Part, WOOD, LIGHT, R, cream, gold, walnut, oak, star } from './blocks.ts'
import type { Motion } from './district.ts'
import { bench, lantern } from './props.ts'
import {
  board,
  clockwork,
  column,
  door,
  flight,
  interact,
  midnight,
  pane,
  pendant,
  railing,
  teal,
  brass,
  cherry,
  nearbyMotion,
} from './bay-kit.ts'
import { smooth } from './rules.ts'

function canopy(m: Motion, p: Part) {
  // One translucent mesh for the complete curved canopy, with solid
  // stepped ribs at each side. Avoid one transparent draw per skylight.
  const glass: number[] = []
  const point = (x: number, y: number, z: number) => {
    const v = p.at(x, y, z)
    glass.push(v.x, v.y, v.z)
  }
  const arc = (z: number) => Math.sqrt(1 - (z / 7.46) ** 2) * 5.15 + 6.391
  for (let j = -11; j < 11; j++) {
    const z = j * 0.63,
      h = arc(z),
      e = z + 0.63,
      k = arc(e)
    point(-8.68, h, z)
    point(8.68, h, z)
    point(-8.68, k, e)
    point(8.68, h, z)
    point(8.68, k, e)
    point(-8.68, k, e)
    p.block(0, z + 0.315, 17.36, 0.632, Math.max(h, k) + 0.067, Math.min(h, k) - 0.127)
    for (const x of [-8.52, -4.34, 0, 4.34, 8.52]) {
      p.box(x, (h + k) / 2, z + 0.315, 0.189, Math.abs(h - k) + 0.224, 0.636, teal, WOOD)
      if (j % 3 === 0) p.cube(x, (h + k) / 2 - 0.19, z + 0.315, 0.165, 0xffdf8c, LIGHT)
      if (Math.abs(x) > 8) p.solid(x, (h + 7.81) / 2, z + 0.315, 0.26, h - 7.81, 0.64, 0x437985)
    }
    if (j % 3 === 0) p.box(0, h, z, 17.36, 0.147, 0.17, brass, WOOD)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(glass, 3))
  const glassRoof = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: 0x72c9eb,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: T.DoubleSide,
    })
  )
  glassRoof.material.forceSinglePass = true
  m.scene.add(glassRoof)
}
function whale(m: Motion, p: Part) {
  for (const x of [-1.03, 1.03]) {
    p.box(x, 2.493, 0, 0.051, 4.679, 0.052, brass)
    p.cube(x, 4.849, 0, 0.261, teal)
  }
  nearbyMotion(
    m,
    44,
    p,
    (q) => {
      for (let j = -7; j <= 7; j++) {
        const u = (j + 2) / 9,
          r = 1.061 * Math.sqrt(1 - u * u) + 0.063
        q.box(j * 0.319, 0, 0, 0.323, r * 1.371, r * 1.669, j % 4 ? 0x4dacc1 : 0x317d92)
        q.box(j * 0.319, -r * 0.535, 0, 0.324, r * 0.448, r * 1.433, cream)
        if (j % 3 === 0) q.box(j * 0.319, 0.017, 0, 0.041, r * 1.382, r * 1.717, brass)
      }
      for (const k of [-1, 1]) {
        q.cube(-1.661, 0.037, k * 0.841, 0.201, midnight)
        q.cube(-1.709, 0.084, k * 0.935, 0.065, 0xffffeb, LIGHT)
        for (let i = 0; i < 4; i++)
          q.box(
            0.127 + i * 0.139,
            -0.177 - i * 0.093,
            k * (0.764 + i * 0.224),
            0.782 - 0.11 * i,
            0.131,
            0.361,
            teal
          )
        const pin = q.at(0.37, 0.114, k * 0.938, k < 0 ? Math.PI : 0)
        clockwork(pin, 0.43)
      }
      q.box(-0.741, 0.781, 0, 0.513, 0.236, 0.424, brass)
      q.glyph(star, -0.741, 1.108, 0, 0.104, 0.091, gold, LIGHT)
    },
    (o, s) => {
      const t = s.slow ? 0 : s.t * 1.276
      const u = s.slow ? 0 : Math.sin(Math.PI * smooth(0, 4.81, s.age('bayWhale')))
      o.position.y = p.y + 0.118 * Math.sin(t) + u * 0.65
      o.rotation.z = 0.036 * Math.cos(t) - u * 0.106
    }
  )
  nearbyMotion(
    m,
    44,
    p.at(2.126, 0, 0),
    (q) => {
      for (const k of [-1, 1])
        for (let j = 0; j < 5; j++)
          q.box(0.134 * j, 0.139 * j, k * (0.135 + j * 0.156), 0.53, 0.17, 0.243, 0x4dacc1)
    },
    (o, s) => {
      const t = s.slow ? 0 : s.t * 1.276
      const u = s.slow ? 0 : Math.sin(Math.PI * smooth(0, 4.81, s.age('bayWhale')))
      o.position.y = p.y + 0.118 * Math.sin(t) + 0.076 * Math.cos(t) + u * 0.425
      o.rotation.z = 0.175 * Math.sin(t * 1.7) + u * Math.sin(5.8 * t) * 0.281
    }
  )
  nearbyMotion(
    m,
    44,
    p.at(-0.741, 0.882, 0),
    (q) => {
      for (let j = 0; j < 12; j++)
        q.cube(
          Math.sin(j) * 0.729,
          0.775 + Math.sin(j * 3) * 0.261,
          Math.cos(j) * 0.676,
          0.084,
          j % 2 ? gold : 0x82ecff,
          LIGHT
        )
    },
    (o, s) => {
      const age = s.age('bayWhale')
      o.visible = age < 4.82 && !s.slow
      if (o.visible) {
        const u = (age % 1.605) / 1.605
        o.scale.setScalar(0.086 + 1.24 * u)
        o.position.y = p.y + 1 + 1.537 * Math.sin(u * Math.PI)
      }
    }
  )
  p.light(0, -1.123, 0, 6.231, 2.253)
  p.glow(-0.741, 1.11, 0, 1.57, 0.246)
}
function booth(m: Motion, p: Part) {
  p.solid(0, 0.611, 0, 3.97, 1.216, 1.183, teal)
  p.solid(0, 1.246, 0, 4.137, 0.162, 1.281, brass)
  for (const k of [-1, 1]) {
    column(p.at(k * 1.793, 0, -0.441), 3.7, teal, 0.143)
    lantern(p.at(k * 1.529, 1.336, 0.226), 0.562)
  }
  board(m, p.at(0, 3.151, -0.446), '纪念车票', 3.345, teal)
  p.solid(0, 1.673, -0.052, 1.17, 0.689, 0.725, cherry)
  p.box(0, 1.62, 0.324, 0.91, 0.119, 0.041, midnight)
  interact(p, 'bayTicket', 0, 1.56, 0.424)
  const ticket = p.at(0, 1.62, 0.324)
  nearbyMotion(
    m,
    33,
    ticket,
    (q) => {
      q.box(0, 0, 0.393, 0.801, 0.07, 0.789, cream)
      for (let i = -2; i <= 2; i++) q.box(i * 0.132, 0.044, 0.682, 0.063, 0.019, 0.167, teal)
      q.box(0, 0.048, 0.237, 0.692, 0.021, 0.094, cherry)
    },
    (o, s) => {
      o.visible = s.age('bayTicket') < 5
      o.scale.z = s.slow ? 1 : 0.023 + smooth(0, 1.032, s.age('bayTicket'))
    }
  )
}
function lockers(m: Motion, p: Part) {
  for (let j = -1; j <= 1; j++)
    for (let k = 0; k < 3; k++) {
      const cell = p.at(j * 0.952, k * 0.864, 0)
      cell.solid(0, 0.433, 0, 0.94, 0.858, 0.75, midnight)
      if (j === 0 && k === 1) {
        nearbyMotion(
          m,
          33,
          cell.at(-0.457, 0.43, 0.397),
          (q) => {
            q.box(0.45, 0, 0, 0.894, 0.79, 0.093, teal)
            q.cube(0.737, 0, 0.073, 0.113, gold, LIGHT)
          },
          (o, s) => {
            const u = s.slow ? 1 : smooth(0, 0.482, s.age('bayCase'))
            o.rotation.y = p.angle - (s.count('bayCase') % 2 ? u : 1 - u) * 1.544
          }
        )
        cell.box(0, 0.363, 0.384, 0.47, 0.283, 0.233, 0x5fc3dd)
        cell.box(-0.241, 0.454, 0.384, 0.17, 0.174, 0.2, 0x4ea1b8)
        cell.cube(0.163, 0.387, 0.506, 0.051, midnight)
      } else {
        cell.box(0, 0.43, 0.397, 0.887, 0.788, 0.081, j === k ? brass : teal)
        cell.cube(0.286, 0.43, 0.46, 0.094, gold)
      }
    }
  board(m, p.at(0, 3.066, 0.452), '寄存行李', 2.866)
  interact(p, 'bayCase', 0, 1.279, 0.727)
}
export function terminus(m: Motion, world: Part) {
  const p = world.at(16.5, 0, 77)
  p.solid(0, -0.061, 0, 17, 0.234, 13.2, 0xa77459, WOOD)
  for (const side of [-1, 1]) {
    const front = p.at(0, 0, side * 6.481, side < 0 ? Math.PI : 0)
    door(front, 17, 8.235, 4.31, 0xede0b9, 4.294)
    for (const i of [-1, 1]) {
      column(front.at(i * 8.174, 0, 0.131), 8.281, teal, 0.492)
      column(front.at(i * 2.531, 0, 0.265), 8.231, teal, 0.371)
      for (const j of [3.843, 5.329, 6.832]) {
        pane(front.at(j * i, 2.395, 0.157), 1.35, 2.66)
        pane(front.at(j * i, 6.311, 0.149), 1.35, 2.228, 0x98d0cd)
      }
    }
    front.solid(0, 8.16, 0.155, 17.58, 0.375, 0.648, teal, WOOD)
    front.box(0, 7.87, 0.334, 17.676, 0.097, 0.252, gold)
    board(m, front.at(0, 5.089, 0.362), '钟楼总站', 4.586, teal)
    front.glyph(star, 0, 6.924, 0.35, 0.215, 0.304, gold, LIGHT)
    front.glow(0, 6.914, 0.546, 2.52, 0.416)
    front.light(0, 5.91, 1.141, 7.21, 2.341)
    front.light(0, 3.064, -2.215, 6.39, 2.2)
    const sidewall = p.at(side * 8.414, 0, 0, side * R)
    if (side < 0) door(sidewall, 13.118, 8.236, 3.43, 0xead3aa, 3.435)
    else sidewall.solid(0, 4.118, 0, 13.138, 8.236, 0.229, 0xead3aa)
    for (const k of [-1, 1]) {
      pane(sidewall.at(4.019 * k, 2.287, 0.181), 2.476, 2.526)
      pane(sidewall.at(4.019 * k, 6.343, 0.181), 2.517, 2.426)
    }
  }
  for (const side of [-1, 1]) {
    for (const i of [-1, 0, 1]) {
      // A rhythm of lights identifies the footbridge from the entrances.
      const x = 5.824 * i
      p.light(x, 6.132, side * 4.823, 5.04, 1.517)
      const top = p.at(x, 7.992, side * 5.523)
      pendant(top, 0.434, i ? 0xff934e : 0xffc858, 5.92)
      top.box(0, 0.214, 0, 0.198, 0.488, 0.204, brass)
    }
    p.light(4.79 * side, 2.212, -4.443, 5.354, 1.27)
  }
  canopy(m, p)
  whale(m, p.at(0, 6.287, 0.414))
  for (const side of [-1, 1])
    m.moving(
      p.at(0, 8.619, 0),
      (q) => {
        for (let i = -24; i <= 24; i++) {
          const a = (i / 24) * Math.PI
          const height = 0.73 + 0.412 * Math.sin(a * 3)
          q.box(
            i * 0.326,
            0.633 * Math.cos(a),
            side * (3.316 + 0.667 * Math.sin(a * 2)),
            0.168,
            height,
            0.141,
            [0x63e7d3, 0x82d1ff, 0xd093ff][Math.floor((i + 24) / 6) % 3],
            LIGHT
          )
        }
      },
      (o, s) => {
        const age = s.illumination
        o.visible = age >= 12 && age < 35
        if (!o.visible) return
        const u = smooth(12, 13, age) * (1 - smooth(33.55, 35, age))
        o.scale.y = 0.017 + u
        o.position.y = 8.619 + (s.slow ? 0 : 0.41 * Math.sin(age * 2.34 + side))
      }
    )
  // Real embedded rails cross the hall, with elevated café access.
  for (let j = -14; j <= 14; j++) p.box(0, 0.063, j * 0.445, 2.562, 0.038, 0.148, walnut, WOOD)
  for (const side of [-1, 1]) p.solid(0.832 * side, 0.095, 0, 0.119, 0.098, 13.193, brass)
  flight(p.at(6.781, 0.056, 2.827), 22, 7.24, 2.481, 0.2, -1)
  p.solid(0, 4.293, -5.383, 16.668, 0.326, 2.206, teal, WOOD)
  p.solid(-5.912, 4.293, 0.182, 4.989, 0.326, 8.973, oak, WOOD)
  railing(p.at(0.881, 4.456, -4.357), 8.56)
  railing(p.at(-3.501, 4.456, 0.184, R), 8.989)
  railing(p.at(-5.99, 4.456, 4.599), 4.741)
  const table = p.at(-5.889, 4.456, 0.279)
  table.solid(0, 0.574, 0, 2.696, 1.148, 1.24, oak, WOOD)
  table.box(0, 1.167, 0, 2.77, 0.077, 1.261, cream)
  lantern(table.at(0, 1.211, 0), 0.66)
  for (const side of [-1, 1]) {
    bench(table.at(0, 0, 1.727 * side, side > 0 ? Math.PI : 0), 'Rail' + side)
    table.solid(0.833 * side, 1.323, 0, 0.329, 0.268, 0.315, cherry)
    table.box(0.833 * side, 1.467, 0, 0.276, 0.039, 0.268, walnut)
  }
  for (let i = -11; i <= 11; i++) {
    const x = 0.382 * i + 0.884
    p.box(x, 4.771, -4.261, 0.256, 0.163, 0.076, i % 3 ? 0xffc560 : 0xff4a4e, LIGHT)
  }
  table.light(0, 2.51, 0, 6.8, 2.18)
  board(m, p.at(-5.937, 3.83, 4.71), '二楼餐厅', 3.06)
  booth(m, p.at(-5.127, 0.056, -3.954))
  lockers(m, p.at(-5.672, 0.056, 5.511, Math.PI))
  for (const k of [-1, 1]) p.light(k * 5.67, 2.633, 0, 7.347, 2.346)
  const lever = p.at(3.341, 0.056, -1.493)
  lever.solid(0, 0.616, 0, 1.219, 1.232, 1.054, teal)
  lever.solid(0, 1.253, 0, 1.315, 0.12, 1.149, brass)
  lever.glyph(star, 0, 1.593, 0, 0.106, 0.202, gold, LIGHT)
  interact(lever, 'bayWhale', 0, 1.4, 0.425)
  const mine = p.at(5.5, 0, 5, Math.PI)
  column(mine.at(-1.587, 0, 0), 3.771, midnight)
  column(mine.at(1.587, 0, 0), 3.771, midnight)
  board(m, mine.at(0, 3.279, 0.281), '矿道专线', 3.253)
  for (let i = 0; i < 4; i++)
    mine.solid(0, 1.341, -0.049 * i, 2.818 - 0.317 * i, 2.791 - 0.336 * i, 0.098, i % 2 ? teal : midnight)
  mine.glyph(star, 0, 1.521, 0.121, 0.199, 0.117, gold, LIGHT)
  mine.action('bayMine', '搭车前往矿道', 0, 1.312, 0.12, 2.413)
  mine.light(0, 2.334, 0.891, 4.821, 1.482)
}
