import {
  type Part,
  R,
  WOOD,
  BEAM,
  SOFT,
  LEAF,
  LIGHT,
  oak,
  cream,
  pink,
  violet,
  gold,
  star,
  heart,
  snow,
  SNOW,
} from './blocks.ts'
import { type Motion, deciduous, route } from './district.ts'
import { waylight, lantern, bench, blossoms, fence } from './props.ts'
import { smooth } from './rules.ts'
import { tint } from './lighting.ts'
import { fir } from './garden.ts'
import { hillPath } from './surfaces.ts'
import { year } from './festive.ts'
import { millHill } from './mill-hill.ts'

// Between the eaves and the two trees, the lights describe a shallow
// catenary. Each star faces down the path, with an extruded silhouette.
function starSwag(p: Part, x: number, z: number, side: number) {
  const pos = (i: number) => {
    const t = i / 14
    return [
      1.088 * side + (x - 1.088 * side) * t,
      4.477 - 0.372 * t - 2.754 * t * (1 - t),
      -8.063 + (z + 8.063) * t,
    ] as const
  }
  for (let i = 1; i <= 14; i++) {
    const [a, h, b] = pos(i - 1),
      [u, v, w] = pos(i)
    p.bar(a, h, b, u, v, w, 0.047, 0x784e68)
    if (i === 14) continue
    const r = p.at(u, v, w, -side * 0.368)
    const tint = i % 4 === 2 ? 0xffb4c8 : i % 4 === 0 ? 0xb4c6ff : 0xffdb7f
    if (i % 2 === 0) r.cube(0, 0, 0, 0.121, tint, LIGHT)
    else {
      const drop = i % 4 === 1 ? 0.309 : 0.185
      r.box(0, -drop / 2, 0, 0.042, drop, 0.04, gold)
      r.glyph(star, 0, -drop, 0, 0.051, 0.101, tint, LIGHT)
      r.glow(0, -drop, 0.025, 1.184, 0.261, 0xff995a, true)
      r.block(0, 0, 0.327, 0.103, 0.153 - drop, -0.152 - drop)
    }
  }
}
function ribbon(p: Part, s: number) {
  for (const i of [-1, 1]) {
    p.box(i * 0.229 * s, 0, 0, 0.322 * s, 0.31 * s, 0.193 * s, pink)
    p.box(i * 0.274 * s, 0, 0.107 * s, 0.173 * s, 0.127 * s, 0.059 * s, 0xdc598b)
    for (let j = 0; j < 4; j++)
      p.box(i * (0.116 + j * 0.071) * s, (-0.17 - j * 0.164) * s, 0, 0.138 * s, 0.19 * s, 0.128 * s, pink)
  }
  p.cube(0, 0, 0.07 * s, 0.224 * s, 0xff7196)
}

function moonBower(m: Motion, p: Part) {
  for (let j = -9; j <= 9; j++) {
    const width = 2 * Math.sqrt(3.661 ** 2 - (j * 0.375) ** 2)
    p.box(0, 0.063, j * 0.375, width, 0.122, 0.376, 0xf8cba7)
    if (Math.abs(j) < 9)
      p.box(0, 0.187, j * 0.375, 2 * Math.sqrt(3.25 ** 2 - (j * 0.375) ** 2), 0.151, 0.376, cream, WOOD)
  }
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) * Math.PI) / 4
    const q = p.at(2.815 * Math.sin(a), 0.262, 2.815 * Math.cos(a), a)
    q.box(0, 2.078, 0, 0.259, 4.178, 0.251, cream, BEAM)
    q.box(0, 0.371, 0, 0.481, 0.742, 0.463, 0xe2b37b)
    for (const j of [0.742, 3.673, 4.163]) q.box(0, j, 0, 0.435, 0.157, 0.422, gold)
    q.block(0, 0, 0.434, 0.42, 4.372)
    ribbon(q.at(0, 2.932, 0.201), 1)
    q.solid(0, 4.28, 0, 2.495, 0.241, 0.473, oak, WOOD)
    blossoms(q.at(0, 4.362, 0), 2.473, 1.118, false)
    const ring = p.at(0, 4.307, 0, (k * Math.PI) / 4)
    for (let j = 0; j < 9; j++) {
      const stalk = ring.at((j - 4) * 0.274, 0, 3.086)
      const n = 2 + Math.round(2.352 * Math.abs(Math.sin(j * 1.251)))
      for (let i = 0; i < n; i++) {
        const w = 0.249 - i * 0.023
        stalk.box(0, -i * 0.177, 0, w, 0.197, w, i === 0 ? 0x529346 : i % 2 ? violet : 0xffafe1, LEAF)
      }
    }
    if (k !== 0 && k !== 4) {
      ring.box(0, -0.894, 2.706, 0.054, 1.791, 0.045, gold)
      lantern(ring.at(0, -1.582, 2.706), 0.795, 1.74)
    }
    for (let j = 0; j < 6; j++) {
      const w = (6 - j) * 0.363
      ring.block(0, 2.587 - j * 0.422, w, 0.728, j * 0.201 + 0.434, j * 0.201 + 0.1505)
      ring.box(0, j * 0.201 + 0.27, 2.587 - j * 0.422, w, 0.239, 0.724, 0x8b64ba, WOOD)
      ring.box(0, j * 0.201 + 0.407, 2.587 - j * 0.422, w, 0.054, 0.728, j % 2 ? 0xe7efff : 0xc596ec, SOFT)
    }
  }
  p.solid(0, 5.909, 0, 0.727, 0.24, 0.741, gold)
  const crescent = p.at(0, 5.232, 3.12)
  for (let j = -7; j <= 7; j++)
    for (let i = -7; i <= 7; i++) {
      if (i * i + j * j < 55 && (i - 3) ** 2 + (j - 2) ** 2 > 39)
        crescent.cube(i * 0.127, j * 0.127, 0, 0.133, 0xffdb77, LIGHT)
    }
  crescent.block(-0.535, 0, 0.71, 0.154, 0.89, -0.93)
  crescent.block(0.408, 0, 0.727, 0.158, 0.535, -0.189)
  crescent.glyph(star, 0.408, 0.173, 0, 0.106, 0.158, cream, LIGHT)
  crescent.glow(0, 0, 0.04, 3.907, 0.431, 0xffb051)
  const plaque = p.at(0, 3.906, 3.215)
  plaque.solid(0, 0, 0, 1.95, 0.665, 0.153, 0x6b3d72, WOOD)
  for (const i of [-1, 1]) {
    plaque.box(0, 0.318 * i, 0.068, 2.042, 0.062, 0.059, 0xe7ab73)
    plaque.box(0.958 * i, 0, 0.074, 0.054, 0.589, 0.065, gold)
  }
  year(plaque.at(0, 0, 0.105), 0.068, 0xffdfa3)
  p.light(0, 2.702, 0, 6.677, 2.781)
  p.block(0, -2.317, 1.053, 0.269, 1.811, 0.917)
  p.glyph(heart, 0, 1.364, -2.317, 0.148, 0.268, 0xff8fad, LIGHT)
  p.action('moon', '许下月光心愿', 0, 0.711, -0.216, 2.074)
  m.moving(
    p,
    (q) => {
      for (let j = 0; j < 16; j++) {
        const a = (j * Math.PI) / 8
        q.glyph(
          star,
          Math.sin(a) * 1.337,
          0.276 * j * 0.375,
          Math.cos(a) * 1.337,
          0.03,
          0.041,
          0xffdd8a,
          LIGHT
        )
      }
    },
    (mesh, s) => {
      const age = s.age('moon')
      mesh.visible = age < 4.35
      mesh.rotation.y = s.slow ? 0 : age * 1.36
      mesh.position.y = 0.421 + age * 0.676
      mesh.scale.setScalar(1 - smooth(3, 4.263, age))
    }
  )
}
// A walkable wooded bluff connects the west gates of the garden and town.
// The quiet flower world is elsewhere and can only be entered via the bell.
export function hill(m: Motion) {
  const p = m.b.root
  p.box(0, -0.197, 0, 24, 0.321, 34.6, 0x996c50)
  for (let i = -20; i < 20; i++)
    for (let j = -29; j < 29; j++) {
      const x = i * 0.6 + 0.3,
        z = j * 0.6 + 0.3
      const path = hillPath(x, z)
      p.box(
        x,
        -0.111,
        z,
        path ? 0.595 : 0.6,
        0.224,
        path ? 0.582 : 0.6,
        tint(path ? 0xc99a78 : 0xdde9ff, 0.93 + 0.09 * p.rnd()),
        path ? 0 : SNOW
      )
      if (!path && p.rnd() < 0.23) p.box(x, 0.02, z, 0.351, 0.082, 0.271, snow, SNOW)
    }
  for (const [x, z, angle, len] of [
    [-12, -17, 0, 24],
    [-12, -17, -R, 9],
    [-12, -4, -R, 3],
    [-12, 3, -R, 9],
    [-12, 16, -R, 1],
    [12, -17, -R, 20],
    [12, 7, -R, 10],
    [-12, 17, 0, 11],
    [3, 17, 0, 9],
  ])
    fence(p.at(x, 0, z, angle), len)
  moonBower(m, p.at(0, 0, -10.683))
  starSwag(p, -7.622, -3.721, -1)
  starSwag(p, 4.4, -2, 1)
  deciduous(p.at(-7.622, 0, -3.721), 5.841, 0xea98aa)
  bench(p.at(-7.411, 0, -2.17, 0.266), 'hillside')
  for (const x of [-9.01, -5.743]) waylight(p.at(x, 0, -1.98), 0.851)
  for (const x of [-9.016, -6.637]) blossoms(p.at(x, 0, 1.193), 1.962, 1.059)
  for (const [x, z] of [
    [-9, -11],
    [6.25, -10.374],
    [9.38, 1.08],
    [-6.93, 11.657],
    [6.8, 9.87],
  ]) {
    deciduous(p.at(x, 0, z), 4.85, 0xe9a9ba)
  }
  for (const [x, z] of [
    [-10, 10],
    [-8, 15],
    [7, -14],
    [10, -6],
    [9, 14],
    [-6, -14],
    [4, 13],
    [-10, 5],
    [4.4, -2],
  ]) {
    fir(p.at(x, 0, z), 4.882 + p.rnd() * 2, 1, true)
  }
  for (const i of [-1, 1]) {
    for (const z of [-6.715, -3.035, 2.131, 7.46, 13.736]) {
      const x = 2.195 * i
      waylight(p.at(x, 0, z), 0.84)
      blossoms(p.at(x, 0, z + 0.987, R), 1.064, 1.042)
    }
  }
  bench(p.at(5.727, 0, 2.477, -1.441), 'hill')
  route(m, p.at(9.75, 0, 7.698, -2.501), 'garden')
  route(m, p.at(-1.264, 0, 14.399, 1.067), 'town')
  millHill(m)
}
