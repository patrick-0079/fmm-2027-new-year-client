import { fireflyJar } from './fair-models.ts'
import { type Part, WOOD, BEAM, SOFT, LIGHT, oak, cream, walnut, pine, violet, snow, SNOW } from './blocks.ts'
import type { Motion } from './district.ts'
import { lantern, bench, pennants, parcel } from './props.ts'
import { smooth } from './rules.ts'

export const hearth = { x: 4.166, z: 10.44 }
export const tentOffset = { x: -2.845, z: -4.896, angle: 0.558 }
function canopy(p: Part) {
  return p.at(tentOffset.x, 0, tentOffset.z, tentOffset.angle)
}
function sunbed(p: Part, id: string, accent: number) {
  // Woven canvas, fluted headrest and a folding beech frame.
  for (const side of [-1, 1]) {
    const a = p.at(0.598 * side, 0, 0)
    for (const end of [-1, 1]) {
      a.box(0, 0.205, 0.91 * end, 0.105, 0.392, 0.135, walnut, BEAM)
      a.box(0, 0.061, 0.91 * end, 0.127, 0.101, 0.237, oak, WOOD)
    }
    a.box(0, 0.39, 0, 0.11, 0.143, 2.73, oak, WOOD)
    a.cube(0, 0.493, 1.32, 0.123, cream)
  }
  p.box(0, 0.43, 0, 1.132, 0.212, 2.695, cream, SOFT)
  for (let i = -3; i <= 3; i++) p.box(i * 0.16, 0.548, 0, 0.161, 0.041, 2.68, i % 2 ? cream : accent, SOFT)
  for (let j = 0; j < 4; j++) {
    p.box(0, 0.558 + j * 0.044, -0.58 - j * 0.196, 1.115, 0.104, 0.21, j % 2 ? accent : cream, SOFT)
  }
  p.box(0, 0.775, -1.076, 0.844, 0.175, 0.365, 0xffe4c3, SOFT)
  p.block(0, 0, 1.304, 2.73, 0.57)
  p.block(0, -0.96, 1.119, 0.688, 0.86, 0.56)
  p.action(id, '在躺椅上休息', 0, 0.57, 0.035, 2.108)
}
export function campFurniture(p: Part) {
  bench(p.at(2.388, 0, 0.461, -1.873), 'camp')
  const tent = canopy(p)
  tent.solid(0, 0.063, 0, 5.476, 0.126, 4.685, 0x8a5278, SOFT)
  for (const i of [-1, 0, 1]) {
    const q = tent.at(i * 1.28, 0, -0.45)
    const c = [0x539aa9, 0xd56879, 0x9676b9][i + 1]
    q.box(0, 0.153, 0, 1.175, 0.129, 2.978, cream, SOFT)
    q.box(0, 0.216, 0.214, 1.18, 0.122, 2.482, c, SOFT)
    q.box(0, 0.279, -0.876, 1.18, 0.047, 0.184, cream, SOFT)
    for (let k = -1; k <= 1; k++) q.box(k * 0.382, 0.286, 1.095, 0.12, 0.028, 0.116, 0xffd08a)
    q.box(0, 0.269, -1.096, 0.932, 0.167, 0.446, 0xffdfbd, SOFT)
    q.block(0, 0, 1.18, 2.98, 0.277, 0.095)
  }
  tent.action('benchTent', '躺进睡袋', 0, 0.277, -0.332, 3.32)
  // Face the field and leave the walking lane beside the campfire clear.
  sunbed(p.at(-4.65, 0, 1.45, 0.332), 'benchLoungerMint', 0x61bdb3)
  sunbed(p.at(-2.935, 0, 1.11, 0.332), 'benchLoungerPeach', 0xf48789)
}

export function camp(m: Motion, p: Part) {
  fireflyJar(m, p.at(2.19, 0, -1.73, -0.51))
  const tent = canopy(p)
  for (const i of [-1, 1]) {
    for (let j = 0; j < 15; j++) {
      const q = tent.at(i * (2.94 - j * 0.202), 0.17 + j * 0.27, 0)
      q.box(0, 0, 0, 0.276, 0.337, 4.832, j === 0 || j === 14 ? 0xd76d57 : 0xffbc79, SOFT)
      q.block(0, 0, 0.276, 4.832, 0.169, -0.169)
      for (const end of [-1, 1]) q.box(0, 0, 2.307 * end, 0.293, 0.35, 0.243, walnut, BEAM)
      q.box(0.058 * i, 0.014, 2.443, 0.276, 0.329, 0.048, cream)
      if (j > 9 || j === 0) q.box(0.06 * i, 0.171, 0, 0.304, 0.064, 4.866, snow, SNOW)
      if (j % 2 === 1) q.cube(0.084 * i, 0.031, 2.49, 0.096, j % 4 === 1 ? 0xffbc61 : 0xff9880, LIGHT)
    }
    const post = tent.at(i * 1.927, 0, 2.474)
    post.solid(0, 1.335, 0, 0.11, 2.67, 0.11, walnut, BEAM)
    post.box(0, 2.58, 0, 0.19, 0.171, 0.19, cream)
    lantern(post.at(0, 2.658, 0), 0.55)
  }
  for (let j = 0; j < 15; j++) {
    const width = 5.89 - 0.404 * j
    tent.solid(0, j * 0.27 + 0.17, -2.349, width, 0.272, 0.113, 0xdd826a, SOFT)
    if (j >= 10) tent.solid(0, j * 0.27 + 0.17, 2.334, width, 0.275, 0.145, 0xf59677, SOFT)
  }
  tent.solid(0, 4.073, 0, 0.365, 0.253, 4.995, snow, SNOW)
  pennants(tent.at(0, 2.733, 2.515), 3.855, 9)
  tent.light(0, 1.45, -0.55, 4.533, 2.332)
  tent.glow(0, 2.612, -0.51, 2.063, 0.24, 0xffb965)
  lantern(tent.at(-2.338, 0, 2.58), 0.985)
  parcel(tent.at(2.338, 0, 2.58), 0.744, violet)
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
  campFurniture(p)
  lantern(p.at(-1.432, 0, 1.771), 0.68, 1.166)
}
