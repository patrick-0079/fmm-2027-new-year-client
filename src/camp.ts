import { fireflyJar } from './fair-models.ts'
import {
  type Part,
  WOOD,
  BEAM,
  SOFT,
  LIGHT,
  oak,
  cream,
  walnut,
  pine,
  pink,
  violet,
  snow,
  SNOW,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { lantern, bench, pennants, cushion, parcel } from './props.ts'
import { smooth } from './rules.ts'

export const hearth = { x: 4.166, z: 10.44 }
export function campBench(p: Part) {
  bench(p.at(2.388, 0, 0.461, -1.873), 'camp')
}
export function camp(m: Motion, p: Part) {
  fireflyJar(m, p.at(2.19, 0, -1.73, -0.51))
  const tent = p.at(-1.995, 0, -2.924, 0.558)
  for (const i of [-1, 1]) {
    for (let j = 0; j < 11; j++) {
      const q = tent.at(i * (1.878 - j * 0.171), j * 0.262 + 0.181, 0)
      q.block(0, 0, 0.248, 4.16, j > 6 || j === 0 ? 0.21 : 0.172, -0.172)
      q.box(0, 0, 0, 0.238, 0.344, 4.138, j === 0 || j === 10 ? 0xd57059 : 0xffc17f, SOFT)
      q.box(0, 0, -1.916, 0.245, 0.347, 0.269, oak, BEAM)
      q.box(0, 0, 1.926, 0.246, 0.342, 0.271, walnut, BEAM)
      q.box(i * 0.041, 0, 2.057, 0.24, 0.343, 0.054, cream)
      if (j > 6 || j === 0) q.box(0.067 * i, 0.176, 0, 0.268, 0.067, 4.129, snow, SNOW)
      if (j > 7) tent.box(0, j * 0.262 + 0.181, 1.967, (11 - j) * 0.357, 0.263, 0.153, 0xf29480)
    }
    const stake = tent.at(i * 1.429, 0, 2.128)
    stake.box(0, 1.423, 0, 0.085, 2.857, 0.087, walnut, BEAM)
    stake.box(0, 0.197, 0, 0.117, 0.398, 0.111, oak, BEAM)
    stake.cube(0, 2.91, 0, 0.141, cream)
    stake.block(0, 0, 0.116, 0.117, 2.938)
  }
  for (let k = 0; k < 10; k++)
    tent.solid(0, k * 0.262 + 0.181, -1.985, 3.77 - 0.34 * k, 0.268, 0.106, 0xd47751, SOFT)
  // Only the triangular lintel closes the front, not the whole tent.
  for (let j = 8; j < 11; j++)
    tent.block(0, 1.967, (11 - j) * 0.357, 0.153, j * 0.262 + 0.3125, j * 0.262 + 0.0495)
  tent.solid(0, 0.047, 0, 3.428, 0.095, 4.022, 0xb27292)
  for (const i of [-1, 1]) cushion(tent.at(i * 0.549, 0.091, -0.692), i > 0 ? pink : violet)
  tent.solid(0, 2.922, 0, 0.308, 0.247, 4.294, snow, SNOW)
  pennants(tent.at(0, 2.857, 2.093), 2.856, 7)
  tent.light(0, 1.075, -0.53, 3.254, 1.995)
  lantern(tent.at(-1.338, 0, 2.336), 0.916)
  parcel(tent.at(1.498, 0, 2.328), 0.694, violet)
  for (let i = 0; i < 11; i++) {
    const a = (i * Math.PI * 2) / 11
    p.at(0, 0, 0, a).block(0, 0.814, 0.416, 0.374, 0.3315, -0.0155, false)
    p.box(
      0.814 * Math.sin(a),
      0.158,
      0.814 * Math.cos(a),
      0.416,
      0.347,
      0.374,
      i % 2 ? 0x776159 : 0x887e76,
      0,
      a
    )
  }
  for (let i = 0; i < 3; i++)
    p.box(0, 0.293 + i * 0.088, 0, 1.242, 0.288, 0.271, pine, WOOD, (i * Math.PI) / 3)
  for (let i = 0; i < 6; i++) {
    const q = p.at(0.286 * Math.sin(i), 0.376, 0.283 * Math.cos(i))
    m.moving(
      q,
      (a) => {
        a.box(0, 0.192, 0, 0.388, 0.385, 0.394, 0xff7e3a, LIGHT)
        a.box(0.061, 0.481, 0, 0.253, 0.231, 0.278, 0xffad49, LIGHT)
        a.box(0.019, 0.668, 0, 0.13, 0.202, 0.139, 0xffdd7e, LIGHT)
      },
      (mesh, s) => {
        mesh.scale.y =
          (s.slow ? 0.968 : 1 + 0.313 * Math.sin(i * 1.428 + s.t * 9.523)) *
          (s.count('camp') % 2 ? 0.54 : 1.12)
      }
    )
  }
  m.moving(
    p,
    (q) => {
      for (let j = 0; j < 16; j++)
        q.cube(0.54 * Math.sin(j * 1.788), 0.112 * j, 0.54 * Math.cos(j * 2.784), 0.043, 0xffcd78, LIGHT)
    },
    (mesh, s) => {
      mesh.rotation.y = s.slow ? 0 : s.t * 1.227
      mesh.position.y = 0.512 + (s.slow ? 0 : s.t % 1.79)
      mesh.scale.setScalar(1 - smooth(1.12, 1.784, s.slow ? 0 : s.t % 1.79))
    }
  )
  p.glow(0, 0.851, 0, 5.54, 0.682, 0xff8834)
  p.light(0, 1.173, 0, 7.81, 3.763)
  // Logs and stones are solid. A flickering flame cannot act as a platform.
  for (let i = 0; i < 3; i++)
    p.at(0, 0, 0, (i * Math.PI) / 3).block(0, 0, 1.242, 0.271, 0.437 + i * 0.088, 0.149 + i * 0.088, false)
  p.action('camp', '拨一拨营火', 0, 0.757, 0, 2.547)
  campBench(p)
  lantern(p.at(-1.432, 0, 1.771), 0.68, 1.166)
}
