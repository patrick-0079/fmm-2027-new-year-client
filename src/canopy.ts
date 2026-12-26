import {
  type Part,
  R,
  WOOD,
  BEAM,
  LEAF,
  STAR,
  LIGHT,
  SOFT,
  SNOW,
  gold,
  cream,
  snow,
  oak,
  pine,
  walnut,
  star,
  pink,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { garland, luckyKnot, paperLamp } from './festive.ts'
import { flower, lantern, parcel } from './props.ts'
import { balustrade, planks, stairway } from './timber.ts'
import { treeTop } from './valley-plan.ts'

const ink = 0x5e3952
const lake = 0x2a7276
const blush = 0xbf5464

function foliage(p: Part, h: number, shade: number, reach: number) {
  for (let i = 0; i < 14; i++) {
    const a = i * 2.398
    const x = Math.cos(a) * (i === 0 ? 0 : reach * (0.42 + 0.58 * p.rnd()))
    const z = Math.sin(a) * (i === 0 ? 0 : reach * (0.46 + 0.54 * p.rnd()))
    const y = h + 0.7 * Math.cos(i * 0.964) - Math.hypot(x, z) * 0.344
    const w = 2 + p.rnd() * 2.7
    const r = p.at(x, y, z, a)
    r.solid(0, 0, 0, w, 1.471, w * 0.687, i % 3 ? shade : 0x497776, LEAF)
    r.solid(0, 0.867, 0, w * 0.876, 0.534, w * 0.647, shade, LEAF)
    r.solid(0, 1.154, 0, w * 0.806, 0.134, w * 0.544, snow, SNOW)
    if (i % 3 === 1) {
      r.box(0, -1.089, 0, 0.038, 0.836, 0.034, oak)
      r.glyph(star, 0, -1.657, 0, 0.135, 0.127, gold, STAR)
    }
  }
}

function nest(m: Motion, b: Part, s: number) {
  const post = s < 0,
    paint = post ? blush : lake
  const p = b.at(0, treeTop, 0)
  planks(p, 10.44, 10.666, 0xb4754e, 0.41)
  stairway(b.at(0, 0, 18.93), 34, treeTop, 13.6, 2.86)
  // The last riser meets the outer edge of the porch.
  for (const d of [-1, 1]) {
    b.solid(1.55 * d, 1.362, 19.07, 0.178, 2.725, 0.181, walnut, BEAM)
    b.solid(1.55 * d, 2.78, 19.07, 0.411, 0.144, 0.413, gold, WOOD)
    paperLamp(b.at(1.55 * d, 2.257, 19.19), 0.72)
    for (const z of [-4.33, 4.329]) {
      b.solid(d * 4.487, 3.26, z, 0.447, 6.521, 0.459, pine, BEAM)
      b.solid(d * 4.487, 0.654, z, 0.708, 1.308, 0.734, 0x876874)
      const r = b.at(d * 4.487, 6.382, z)
      r.bar(0, -2.148, 0, -d * 1.96, 0, 0, 0.222, pine, BEAM)
      r.bar(0, -2.148, 0, 0, 0, z > 0 ? -2 : 2, 0.19, oak, BEAM)
    }
    balustrade(p.at(d * 3.327, 0, 5.151), 3.456, paint)
    for (const z of [-3.41, 3.41]) balustrade(p.at(d * 5.074, 0, z, R), 3.49, paint)
    if (d === s) balustrade(p.at(d * 5.074, 0, 0, R), 3.48, paint)
  }
  balustrade(p.at(0, 0, -5.185), 10.21, paint)
  b.solid(0, 3.21, -2.351, 2.104, 6.433, 2.143, walnut, BEAM)
  for (let j = 0; j < 4; j++) {
    const q = b.at(0, 0, -2.351, R * j)
    q.solid(0, 0.452, 1.066, 0.861, 0.903, 1.152, pine, BEAM)
    q.solid(0, 1.34, 0.924, 0.581, 1.204, 0.597, pine, BEAM)
    paperLamp(q.at(0, 4.764, 1.32), 0.91)
  }
  // Open bays face the bridge and stairs, a band of coloured transoms links
  // the windows to the curved, snow-capped pagoda roofs.
  for (let i = 0; i < 4; i++) {
    const wall = p.at(0, 0, 0, i * R).at(0, 0, 3.635)
    const door = i === 0 || i === (post ? 1 : 3)
    for (const d of [-1, 1]) {
      wall.solid(d * 3.56, 1.628, 0, 0.217, 3.256, 0.236, ink, BEAM)
      wall.solid(d * 1.343, 1.628, 0, 0.183, 3.256, 0.201, ink, BEAM)
      wall.solid(d * 2.431, 0.496, 0, 2.2, 0.992, 0.202, paint, WOOD)
      wall.solid(d * 2.431, 1.038, 0, 2.284, 0.124, 0.395, oak, WOOD)
      for (const offset of [-0.44, 0.44])
        wall.box(2.43 * d + offset, 1.887, 0, 0.056, 1.592, 0.073, cream, BEAM)
      wall.solid(d * 2.431, 1.98, 0, 2.129, 0.063, 0.091, oak)
      lantern(wall.at(d * 2.36, 1.108, 0.008), 0.722, 2.483)
      if (i === 0) luckyKnot(wall.at(d * 1.347, 1.884, 0.207), 0.574)
    }
    if (!door) {
      wall.solid(0, 1.45, 0, 2.69, 2.907, 0.197, paint, WOOD)
      for (let j = -2; j <= 2; j++) wall.box(j * 0.503, 1.268, -0.111, 0.061, 2.525, 0.062, oak, WOOD)
    }
    wall.solid(0, 2.948, 0, 7.263, 0.621, 0.278, paint, WOOD)
    wall.solid(0, 3.317, 0, 7.733, 0.186, 0.536, ink, WOOD)
    if (door)
      m.label(
        wall.at(0, 2.949, 0.152),
        post ? '树冠邮局' : '萤火树屋',
        2.433,
        '#fff3c8',
        post ? '#7e2941' : '#194c50'
      )
    garland(wall.at(0, 3.27, 0.325), 7.537)
  }
  for (let i = 0; i < 6; i++) {
    const size = 8.863 - i * 1.127
    const q = p.at(0, 3.418 + i * 0.253, 0)
    q.solid(0, 0, 0, size, 0.223, size, i % 2 ? lake : 0x3b646c, WOOD)
    q.solid(0, 0.128, 0, size - 0.161, 0.101, size - 0.161, snow, SNOW)
  }
  for (const d of [-1, 1])
    for (const z of [-3.966, 3.966]) {
      paperLamp(p.at(d * 3.94, 2.878, z), 0.837)
      p.light(d * 3.26, 2.218, z * 0.829, 5.626, 1.377)
    }
  const tree = p.at(0, 0, -2.351)
  tree.solid(0, 1.718, 0, 1.64, 3.435, 1.753, walnut, BEAM)
  tree.solid(0, 5.541, 0, 1.761, 3.843, 1.855, pine, BEAM)
  foliage(tree, 8.686, post ? 0x497756 : 0x317465, 4.627)
  p.light(0, 2.711, 0, 5.928, 2.193)
  p.light(0, -3.436, 0, 6.418, 2.385)
  p.solid(0, 0.923, -1.371, 2.745, 0.196, 1.076, oak, WOOD)
  for (const j of [-1, 1]) p.solid(0.98 * j, 0.411, -1.399, 0.193, 0.822, 0.942, ink, BEAM)
  if (post) {
    const d = p.at(0, 1.053, -1.258)
    d.solid(0, 0.391, 0, 1.038, 0.764, 0.679, 0xc43546)
    d.box(0, 0.456, 0.342, 0.677, 0.104, 0.053, ink)
    d.box(0, 0.81, 0, 1.203, 0.132, 0.734, cream)
    for (let i = 0; i < 3; i++) d.box(0.687, 0.059 + i * 0.053, 0.066, 0.244, 0.048, 0.39, cream)
    d.action('gorgeBird', '寄出一只纸燕子', 0, 0.407, 0.269, 2.423)
    for (let i = 0; i < 4; i++)
      parcel(p.at(-2.867, 0, -2.7 + i * 0.867), 0.533 + 0.28 * p.rnd(), i % 2 ? pink : gold)
    m.moving(
      d,
      (r) => {
        r.box(0, 0, 0, 0.299, 0.159, 0.795, snow, SOFT)
        r.cube(0, 0.017, 0.416, 0.176, gold)
        for (const s of [-1, 1]) {
          r.box(0.349 * s, 0.055, 0, 0.484, 0.089, 0.519, cream, LIGHT)
          r.box(0.679 * s, 0.157, -0.167, 0.294, 0.093, 0.367, cream, LIGHT)
          r.box(0.177 * s, 0.026, -0.518, 0.167, 0.096, 0.396, blush)
        }
      },
      (o, t) => {
        const a = t.age('gorgeBird')
        o.visible = a < 8
        if (o.visible) {
          const u = Math.min(1, a / 8)
          o.position.set(
            b.x + u * 20,
            d.y + 1.023 + 0.383 * Math.sin(a * 2.44),
            b.z - 1.22 + 1.18 * Math.sin(Math.PI * u)
          )
          o.rotation.y = R
          o.rotation.z = t.slow ? 0 : 0.211 * Math.sin(a * 4.443)
        }
      }
    )
  } else {
    const jar = p.at(0, 1.037, -1.3)
    jar.solid(0, 0.299, 0, 0.52, 0.594, 0.52, 0x7adaa8, LIGHT)
    for (const y of [0.029, 0.619]) jar.box(0, y, 0, 0.586, 0.084, 0.565, ink, WOOD)
    jar.action('gorgeLantern', '打开萤火罐', 0, 0.323, 0.216, 2.41)
    m.moving(
      jar,
      (r) => {
        for (let i = 0; i < 83; i++) {
          const q = r.at(0, 0, 0, i * 2.414)
          const y = r.rnd() * 2.104 - 1.259
          q.cube(0, y, 1.17 + r.rnd() * 3.467, 0.041 + 0.05 * r.rnd(), i % 3 ? 0xd1ff87 : amber, STAR)
        }
      },
      (o, s) => {
        const open = !!(s.count('gorgeLantern') % 2)
        const a = s.slow ? 1 : Math.min(1, s.age('gorgeLantern') * 0.7)
        const k = open ? a : 1 - a
        o.visible = k > 0
        o.scale.set(k, k, k)
        o.rotation.y = s.slow ? 0 : s.t * 0.267
        o.position.y = jar.y + 0.612 + (s.slow ? 0 : 0.16 * Math.sin(s.t))
      }
    )
    for (const x of [-2.41, 2.41])
      for (let i = 0; i < 3; i++) flower(p, x, 1.113 + i * 0.343, 3.535, 0.142, pink)
  }
}
const amber = 0xfedd68

function suspension(p: Part) {
  const span = 10.34,
    n = 28
  for (let j = 0; j < n; j++) {
    const x = (j + 0.5) / n
    const k = 4 * x * (1 - x)
    const q = p.at((x - 0.5) * span, -0.835 * k, 0)
    q.solid(0, -0.119, 0, span / n - 0.014, 0.238, 3.36, j % 2 ? 0xbb7748 : 0xd5a173, WOOD)
    for (const s of [-1, 1]) {
      const r = q.at(0, 0, s * 1.55)
      r.solid(0, 1.031, 0, span / n, 0.163, 0.114, ink, WOOD, false)
      r.solid(0, 0.637, 0, span / n, 0.144, 0.094, oak, WOOD, false)
      if (j % 3 === 0) {
        r.solid(0, 0.497, 0, 0.086, 1.061, 0.087, walnut, BEAM)
        r.box(0, 1.179, 0, 0.103, 0.151, 0.107, gold, LIGHT)
      }
      const h = 4.39 - k * 2.602
      r.box(0, h * 0.5, 0, 0.038, h, 0.045, pine)
      r.box(0, h, 0, span / n, 0.273, 0.143, ink)
      if (j % 6 === 2) paperLamp(r.at(0, h - 0.385, 0), 0.537)
    }
  }
  for (const s of [-1, 1])
    for (const x of [-5.12, 5.12]) p.solid(x, 2.257, s * 1.55, 0.184, 4.514, 0.194, pine, BEAM)
}

export function canopy(m: Motion, p: Part) {
  nest(m, p.at(76, 0, -9), -1)
  nest(m, p.at(96, 0, -9), 1)
  suspension(p.at(86, treeTop, -9))
}
