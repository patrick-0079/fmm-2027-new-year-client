import * as T from 'three'
import { fitFaces } from './fit-faces.ts'
import {
  Build,
  type Part,
  batch,
  BEAM,
  LEAF,
  LIGHT,
  SNOW,
  SOFT,
  WOOD,
  R,
  cream,
  gold,
  oak,
  snow,
  star,
} from './blocks.ts'
import type { Timeline } from './core/timeline.ts'
import { Motion } from './district.ts'
import { halos, type Uniforms } from './lighting.ts'
import { hearth } from './camp.ts'
import { bench, flower } from './props.ts'
import { meadowHeight } from './wild.ts'
import { smooth } from './rules.ts'
import { bloomActivities, bloomLocations, bloomRoutes } from './bloom-plan.ts'

const brass = 0xd38b46
const mint = 0x94f3e2,
  leaf = 0x529383,
  opal = 0xa89bfc,
  peach = 0xff90b2,
  butter = 0xffd37f,
  night = 0x465583,
  ice = 0x96daff
const petals = [peach, 0xffc0b0, 0xffd797, 0xffe8c0, 0xd5bfff, 0xc09ae5]
const sky = [0x95dafe, 0x64a4dd, 0xb2dcff, 0x77b6e4, 0x95c9e9]
function activate(p: Part, key: string, x: number, y: number, z: number, range = 2.28) {
  p.action(key, bloomActivities[key][0], x, y, z, range)
}
function ring(p: Part, r: number, y: number, n: number, tone: number) {
  for (let j = 0; j < n; j++)
    p.at(0, y, 0, (j * Math.PI * 2) / n).box(0, 0, r, (r * 6.17) / n, 0.056, 0.095, tone, LIGHT)
}
function bloomLamp(p: Part, color: number) {
  p.solid(0, 0.437, 0, 0.155, 0.874, 0.145, leaf, BEAM, false)
  for (const k of [-1, 1]) {
    p.box(k * 0.134, 0.487, 0, 0.306, 0.124, 0.144, leaf, LEAF, 0.273)
    p.box(k * 0.289, 0.582, 0, 0.176, 0.111, 0.116, leaf, LEAF, 0.273)
  }
  p.solid(0, 0.91, 0, 0.291, 0.274, 0.288, color, LIGHT, false)
  for (let j = 0; j < 5; j++)
    p.at(0, 0, 0, Math.PI * j * 0.4).box(0, 0.903, 0.206, 0.178, 0.221, 0.172, color, SOFT)
  p.glow(0, 1, 0, 0.91, 0.292, color)
}
function waymarks(p: Part, seed: number) {
  for (const [i, path] of bloomRoutes.entries()) {
    for (let j = 1; j < path.length; j++) {
      const [a, b] = path[j - 1],
        [x, z] = path[j]
      const dx = x - a,
        dz = z - b,
        len = Math.hypot(dx, dz)
      const spoke = p.at(a, 0, b, Math.atan2(dx, dz))
      const n = Math.ceil(len / 1.482)
      if (i === 1 && j === path.length - 1) continue // the bright staircase leads up from here
      for (let k = 0; k < n; k++) {
        const mark = spoke.at(0, 0, ((k + 0.5) * len) / n)
        const q = mark.at(0, meadowHeight(mark.x, mark.z, seed) + 0.027, 0)
        // Each small arrow points back along its own spoke to the tent.
        for (const side of [-1, 1])
          q.box(0.151 * side, 0, 0, 0.133, 0.041, 0.483, side > 0 ? butter : cream, LIGHT, 0.657 * side)
        if (j === 1 && k === 0) q.cube(0, 0.024, 0.241, 0.125, petals[i], LIGHT)
      }
    }
  }
}
function butterflies(m: Motion, p: Part) {
  for (const k of [-1, 1]) {
    const pivot = p.at(0, 2.51, 0)
    m.moving(
      pivot,
      (q) => {
        for (const wing of [-1, 1]) {
          q.box(wing * 0.187, 0.066, 0, 0.344, 0.127, 0.416, k > 0 ? gold : ice, LIGHT)
          q.box(wing * 0.359, 0.156, -0.068, 0.201, 0.145, 0.271, k > 0 ? butter : opal, LIGHT)
          q.box(wing * 0.142, 0, 0.231, 0.22, 0.086, 0.201, cream, LIGHT)
        }
        q.box(0, 0.016, 0, 0.088, 0.087, 0.603, night)
      },
      (o, s) => {
        const n = s.count('bloomPetal'),
          u = s.age('bloomPetal')
        const t = s.slow ? 0 : s.t * 1.647 + k * 1.283
        const chosen = n % 2 ? k === 1 : k === -1
        const away = !chosen ? 0 : s.slow ? (u < 7.28 ? 0.454 : 0) : Math.sin(smooth(0, 7.28, u) * Math.PI)
        o.position.set(
          pivot.x + Math.sin(t) * 1.156 + (n % 2 ? 3 : 9) * away,
          pivot.y + 0.239 * Math.cos(t * 1.51) + away * 2.1,
          pivot.z + Math.cos(t) * 1.156 - (n % 2 ? 9 : -2) * away
        )
        o.rotation.y = t
        o.rotation.z = s.slow ? 0 : 0.207 * Math.sin(t * 7)
        o.scale.y = s.slow ? 1 : 1 + 0.57 * Math.cos(t * 8.712)
      }
    )
  }
}
function trailingLights(p: Part, n: number, tone: number) {
  for (let i = 0; i < n; i++) {
    const q = p.at(0.079 * Math.sin(i * 1.112), -i * 0.244, 0)
    q.box(0, 0, 0, 0.091, 0.289, 0.087, leaf, LEAF)
    if (i % 2 === 0) q.box(i % 4 ? 0.087 : -0.087, -0.066, 0, 0.207, 0.105, 0.115, mint, LIGHT)
    if (i === n - 1) q.cube(0, -0.155, 0, 0.218, tone, LIGHT)
  }
}
function coronet(m: Motion, p: Part) {
  // The giant lily is both a shelter and a climbable flower bowl.
  for (let j = 0; j < 9; j++) {
    const w = 1.947 - 0.085 * j
    p.solid(0, 0.319 + j * 0.633, 0, w, 0.645, w, j % 2 ? leaf : 0x427f76, LEAF)
  }
  // Clumps grow inside the ring. Keep the continuous spiral walk clear;
  // the underside of the great leaves is high enough to shelter a player.
  for (let j = 0; j < 7; j++) {
    const q = p.at(0, 2.736 + 0.184 * (j % 3), 0, (j * Math.PI * 2) / 7)
    for (let i = 0; i < 5; i++) {
      const a = q.at(0, 0.224 * i, 0.972 + i * 0.574)
      const w = [0.637, 1.122, 1.481, 1.225, 0.776][i]
      a.solid(0, 0, 0, w, 0.296, 0.599, i % 2 ? leaf : 0x61ac92, LEAF)
      a.box(0, -0.158, 0, 0.089, 0.039, 0.608, mint, LIGHT)
      if (i === 4) flower(a, 0, 0.187, 0, 0.186, petals[j % 6], true)
    }
    for (let i = 0; i < 6; i++) {
      const b = p.at(0, 0, 0, (j * Math.PI * 2) / 7 + i * 0.143)
      const h = 0.413 + p.rnd() * 0.602
      const r = 1.611 + p.rnd() * 2.112
      b.box(0, h * 0.491, r, 0.092, h, 0.085, leaf, LEAF)
      b.box(0.123, h * 0.489, r, 0.234, 0.111, 0.177, 0x72bc95, LEAF)
      flower(b, 0, h, r, 0.122 + p.rnd() * 0.084, petals[(i + j) % 6])
      if (i % 2) b.cube(0, h, r + 0.142, 0.107, butter, LIGHT)
    }
  }
  for (let i = 0; i < 42; i++) {
    const v = p.at(0, 0.306 + i * 0.118, 0, i * 0.296)
    v.cube(0, 0, 1.419 - i * 0.008, 0.098, i % 3 ? mint : butter, LIGHT)
  }
  for (let j = 0; j < 12; j++) {
    if (j === 0 || j === 1 || j === 11) continue
    const q = p.at(0, 0, 0, (j * Math.PI) / 6)
    const color = petals[Math.floor(j / 2)]
    for (let i = 0; i < 6; i++) {
      const w = [0.74, 1.245, 1.727, 2.009, 1.834, 1.211][i]
      const y = 5.347 + i * 0.357 + (j % 2) * 0.328
      q.solid(0, y, 1.037 + i * 0.633, w, 0.414, 0.702, color, SOFT)
      q.box(0, y + 0.21, 1.037 + i * 0.633, w * 0.276, 0.036, 0.653, j % 2 ? peach : cream, LIGHT)
      if (i === 5) {
        q.box(0, y + 0.26, 4.251, 0.772, 0.142, 0.487, snow, SNOW)
        q.glow(0, y + 0.25, 4.15, 1.447, 0.254, color)
        trailingLights(q.at(0, y - 0.249, 4.256), 4 + (j % 4), color)
        q.box(0, y - 0.214, 4.19, 0.908, 0.081, 0.589, color, LIGHT)
      }
    }
    q.solid(0, 5.851, 1.438, 0.55, 1.43, 0.57, gold)
    q.cube(0, 6.621, 1.438, 0.362, 0xfff2a3, LIGHT)
  }
  // A walkable cup above the stem, approached via a full turn of leaves.
  p.solid(0, 5.744, 0, 2.611, 0.342, 2.611, 0xf19c4c)
  for (let i = 0; i < 30; i++) {
    const q = p.at(0, 0.1972 * (i + 1), 0, ((i - 29.5) * Math.PI) / 15)
    q.solid(0, -0.111, 5.348, 1.274, 0.222, 1.91, i % 2 ? 0x72bc95 : leaf, LEAF)
    q.box(0, 0.013, 5.348, 0.058, 0.033, 1.78, mint, LIGHT)
    q.box(0, -0.109, 6.312, 0.754, 0.046, 0.028, i % 3 ? mint : butter, LIGHT)
    if (i % 3 === 1) {
      q.cube(0, 0.076, 6.14, 0.173, butter, LIGHT)
      flower(q, 0, 0.202, 6.161, 0.096, petals[i % 6])
    }
  }
  p.solid(0, 5.79, 2.802, 1.649, 0.252, 3.415, leaf, LEAF)
  p.box(0, 5.931, 2.801, 0.213, 0.013, 3.403, mint, LIGHT)
  p.glyph(star, 0, 6.486, 0, 0.133, 0.126, gold, LIGHT)
  for (let i = 0; i < 6; i++)
    p.box(1.394 * Math.sin(i * 1.047), 0.543, 1.394 * Math.cos(i * 1.047), 0.739, 0.66, 0.444, leaf, LEAF)
  activate(p, 'bloomPetal', 0, 6.609, 0.213)
  butterflies(m, p.at(0, 5.413, 0))
  for (const k of [-1, 1]) bloomLamp(p.at(k * 1.37, 0, 6.619), peach)
}

function cloud(p: Part, r: number) {
  for (let j = -2; j <= 2; j++) {
    const h = (1.016 - 0.135 * Math.abs(j)) * r
    p.box(j * r * 0.641, 0, 0, r * 0.693, h, r * 1.56, 0xc1deff, LIGHT)
    p.box(j * r * 0.641, -h * 0.15, 0, r * 0.691, h * 0.613, r * 2.079, 0x8bc3e4, LIGHT)
    p.cube(j * r * 0.641, h * 0.497, 0, r * 0.483, 0xcce7ff, LIGHT)
  }
}
function island(m: Motion, p: Part) {
  // The underside is open. Bell-shaped roots and glints hang beneath it.
  const deck = p.at(0, 4.8, 0)
  for (let i = 0; i < 6; i++) {
    const w = 8.625 - 1.117 * i
    deck.solid(0, -0.204 - i * 0.407, 0, w, 0.412, w, i % 2 ? 0x766aa3 : 0x8b89b8)
  }
  for (let j = -5; j <= 5; j++) {
    const span = 9.243 - 0.152 * j * j
    const q = deck.at(0.808 * j, 0, 0)
    q.solid(0, -0.113, 0, 0.829, 0.231, span, j % 2 ? 0xacdcba : 0x8dc8b8, LEAF)
    for (const k of [-1, 1]) {
      if (Math.abs(j) <= 1 && k === 1) continue
      const edge = q.at(0, 0, k * (span / 2 - 0.265))
      flower(edge, 0, 0.24, 0, 0.204, petals[Math.abs(2 * j + k) % 6])
      edge.box(0, -0.199, 0, 0.128, 0.863, 0.126, leaf, LEAF)
      edge.cube(0, 0.237, 0.163, 0.133, cream, LIGHT)
      if (j % 2 === 0) trailingLights(q.at(0, -0.196, k * 4.377), 4 + Math.abs(j), opal)
    }
  }
  for (let j = 0; j < 24; j++) {
    const q = p.at(0.192 * Math.sin(j * 0.483), (j + 1) * 0.2, 12.598 - 0.338 * j)
    q.solid(0, -0.128, 0, 2.332, 0.256, 0.344, sky[j % sky.length])
    q.box(0, -0.016, 0.018, 2.231, 0.054, 0.341, j % 3 ? 0xe8f7ff : cream, SNOW)
    q.box(0, -0.079, 0.173, 1.388, 0.061, 0.024, mint, LIGHT)
    if (j % 4 === 0) q.glow(0, 0, 0.191, 0.951, 0.17, mint)
  }
  // A diamond kite takes off when its winding drum is released.
  const spool = deck.at(0, 0, -1.22)
  spool.solid(0, 0.434, 0, 0.374, 0.871, 0.416, oak, BEAM)
  spool.solid(0, 1.021, 0, 0.813, 0.417, 0.422, peach, WOOD)
  spool.cube(0, 1.236, 0, 0.257, gold, LIGHT)
  activate(spool, 'bloomKite', 0, 1.192, 0.324)
  const tether = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  m.moving(
    spool.at(0, 1.6, 0),
    (q) => {
      for (let i = 0; i < 10; i++)
        q.box(
          0,
          i * 0.242,
          0,
          (i <= 5 ? i + 1 : 11 - i) * 0.312,
          0.242,
          0.119,
          i === 5 ? 0xe43c50 : petals[Math.abs(5 - i)],
          LIGHT
        )
      q.glyph(star, 0, 1.164, 0.077, 0.136, 0.107, 0xf14d47, LIGHT)
      q.cube(0, 1.164, 0.171, 0.243, gold, LIGHT)
      for (let i = 0; i < 8; i++)
        q.box(0.145 * Math.sin(i * 0.9), -i * 0.197, 0, 0.259, 0.119, 0.092, i % 2 ? peach : gold, LIGHT)
    },
    (o, s) => {
      const t = s.slow ? 0 : s.t
      const age = s.age('bloomKite')
      const r = s.slow ? (age < 11.6 ? 0.611 : 0) : Math.sin(Math.PI * smooth(0, 11.6, age))
      o.position.set(
        spool.x + 1.115 * Math.sin(t * 0.791) + 12 * r,
        spool.y + 2.926 + 0.302 * Math.cos(t) + 6.125 * r,
        spool.z - 1.44 + 8.715 * r
      )
      tether.set(o.position.x - spool.x, o.position.y - spool.y - 1.282, o.position.z - spool.z)
      o.rotation.z = 0.317 * Math.sin(t)
      o.rotation.y = -0.297
    }
  )
  m.moving(
    spool.at(0, 1.282, 0),
    (q) => q.box(0, 0.5, 0, 0.032, 1, 0.032, cream, LIGHT),
    (o) => {
      o.scale.y = tether.length()
      o.quaternion.setFromUnitVectors(up, tether.normalize())
    }
  )
  bench(deck.at(-2.957, 0, 0.437, R), 'BloomCloud')
  for (const k of [-1, 1]) {
    const q = p.at(k * 5.342, 5.264, -0.286)
    m.moving(
      q,
      (a) => cloud(a, 1.006),
      (o, s) => {
        o.position.y = q.y + (s.slow ? 0 : Math.sin(s.t * 0.68 + k) * 0.357)
      }
    )
  }
  ring(p, 2.833, 0.019, 36, opal)
  ring(deck, 5.228, -0.317, 45, ice)
}

function lake(m: Motion, p: Part) {
  // A frozen lake, not a water hazard. Its faceted edge and dock are
  // short steps, and the illuminated diagram can be crossed on foot.
  for (let j = -16; j <= 16; j++) {
    const w = Math.sqrt(8.12 ** 2 - (j * 0.483) ** 2) * 2
    p.solid(0, 0.031, j * 0.483, w, 0.104, 0.485, sky[Math.abs(j) % 5])
    p.box(0, 0.084, j * 0.483, w - 0.239, 0.011, 0.471, j % 2 ? 0x3265a0 : 0x366da3)
    for (let i = 0; i < 3; i++) {
      const x = (p.rnd() - 0.5) * (w - 0.702)
      p.cube(x, 0.105, j * 0.483, 0.026 + p.rnd() * 0.086, i % 3 ? cream : mint, LIGHT)
    }
  }
  const dock = p.at(-6, 0, 0, -R)
  dock.solid(0, 0.063, 0, 3.777, 0.216, 5.661, oak, WOOD)
  for (let j = -7; j <= 7; j++)
    dock.box(0, 0.159, j * 0.377, 3.66, 0.031, 0.356, j % 2 ? 0xdab187 : 0xc99466, WOOD)
  for (const side of [-1, 1]) bloomLamp(dock.at(side * 1.67, 0.171, -2.486), ice)
  bench(p.at(-6.423, 0.173, -1.182, 0.277), 'BloomLake')
  const stone = p.at(-3.821, 0.169, 1.131)
  stone.solid(0, 0.325, 0, 0.788, 0.643, 0.784, night)
  stone.solid(0, 0.724, 0, 0.862, 0.167, 0.856, snow, SNOW)
  stone.glyph(star, 0, 1.127, 0, 0.106, 0.122, gold, LIGHT)
  activate(stone, 'bloomPond', 0, 1.097, 0.075)
  const figures = [
    [
      [-2, 0],
      [0, -2],
      [3, 0],
      [5, -2],
      [5, 2],
      [3, 0],
      [0, 2],
      [-2, 0],
    ],
    [
      [-2, 1],
      [4, 1],
      [3, 2],
      [-1, 2],
      [-2, 1],
      [1, 1],
      [1, -3],
      [3, 0.5],
      [1, 0.5],
    ],
  ]
  for (const [i, points] of figures.entries()) {
    m.moving(
      p.at(0, 0.144, 0),
      (q) => {
        for (let j = 1; j < points.length; j++) {
          const [x0, z0] = points[j - 1],
            [x, z] = points[j]
          const v = q.at((x + x0) / 2, 0, (z + z0) / 2, Math.atan2(z0 - z, x - x0))
          v.box(0, 0, 0, Math.hypot(x - x0, z - z0), 0.077, 0.066, i ? butter : mint, LIGHT)
          q.cube(x, 0, z, 0.228, cream, LIGHT)
        }
      },
      (o, s) => {
        const n = s.count('bloomPond')
        o.visible = n % 2 !== i
        const u = smooth(0, 1.813, s.age('bloomPond'))
        o.position.y = 0.146 + (s.slow ? 0 : Math.sin(Math.PI * u) * 0.425)
        const swim = s.slow ? 0 : Math.sin(Math.PI * smooth(0, 8.3, s.age('bloomPond')))
        o.position.z = p.z + swim * (i ? 0.816 : 2.337)
        o.position.x = p.x - (i ? 1.2 * swim : 0)
        o.rotation.y = i ? 0 : R
        o.scale.setScalar(n && !s.slow ? 0.059 + 0.941 * u : 1)
      }
    )
  }
  for (let j = 0; j < 5; j++) {
    const q = p.at(0, 0, 0, j * 1.397)
    bloomLamp(q.at(0, 0, 7.868), opal)
    q.solid(0, 0.617, 7.233, 0.532, 1.291, 0.613, 0x95b8e6)
    q.solid(0.374, 1.091, 7.369, 0.346, 2.213, 0.367, 0x7ac5df)
    q.glyph(star, 0.374, 2.293, 7.369, 0.103, 0.119, mint, LIGHT)
  }
}

// The shades and tassels use the meadow's emissive palette. They are
// included in the existing static mesh even in the smallest terrain ring.
function silk(p: Part, h: number, tone: number) {
  p.box(0, -h / 2, 0, 0.041, h, 0.042, brass)
  const q = p.at(0, -h - 0.279, 0)
  q.solid(0, 0, 0, 0.554, 0.386, 0.554, tone, LIGHT, false)
  for (const k of [-1, 1]) {
    q.box(0, k * 0.218, 0, 0.386, 0.092, 0.386, butter, LIGHT)
    q.box(0, k * 0.276, 0, 0.279, 0.045, 0.279, night)
    q.box(0.152 * k, 0, 0, 0.032, 0.389, 0.555, 0xb33951)
  }
  q.box(0, -0.444, 0, 0.105, 0.286, 0.109, 0xf15765, LIGHT)
  q.cube(0, -0.393, 0, 0.137, butter, LIGHT)
  q.glow(0, 0, 0, 1.31, 0.357, tone)
}
function ruin(m: Motion, p: Part) {
  // A sequence of pointed arches, open on both sides. The partial south
  // wall hides a sheltered seat and the last section of the glowing vine.
  const stone = [0x8296aa, 0x8491a4, 0x99a9bb, 0x9caabb]
  for (let i = 0; i < 3; i++) {
    const arch = p.at(0, 0, (i - 1) * 3.896)
    for (const side of [-1, 1]) {
      const col = arch.at(side * 2.855, 0, 0)
      for (let j = 0; j < 11; j++) {
        const top = j > 6,
          offset = Math.max(0, j - 6) * 0.559
        const w = j === 0 || j === 6 ? 1.676 : 1.104
        col.solid(-side * offset, j * 0.554 + 0.277, 0, w, 0.554, top ? 0.915 : 1.14, stone[(j + i) % 4])
        if (j === 6 || j === 10)
          col.box(-side * offset, j * 0.554 + 0.565, 0, w + 0.078, 0.096, 1.146, snow, SNOW)
        const a = i + j * 0.802
        const vine = col.at(Math.cos(a) * 0.39 - side * offset, 0.283 + j * 0.554, -0.673)
        vine.box(0, 0, 0, 0.122, 0.733, 0.115, leaf, LEAF)
        vine.box(0.203 * side, 0.059, 0, 0.342, 0.221, 0.122, leaf, LEAF, 0.123)
        if (j % 3 === 0) flower(vine, -0.161 * side, 0.156, -0.063, 0.143, peach)
      }
      col.solid(-side * 1.51, 6.307, 0, 2.897, 0.423, 1.156, stone[i])
      silk(col.at(-side * 0.866, 4.232, 0), 0.289, i === 1 ? opal : peach)
      col.box(-side * 1.51, 6.56, 0, 2.97, 0.142, 1.231, snow, SNOW)
      if (i < 2) col.solid(0, 3.747, 1.957, 0.646, 0.422, 3.205, stone[i])
      else if (side > 0) {
        col.solid(1.49, 0.898, 0, 2.134, 1.798, 1.1, stone[i])
        col.box(1.49, 1.795, 0, 2.267, 0.113, 1.251, snow, SNOW)
      }
    }
    arch.glyph(star, 0, 5.755, -0.53, 0.123, 0.135, butter, LIGHT)
    arch.glow(0, 5.755, -0.641, 1.22, 0.28, butter)
    m.moving(
      arch,
      (q) => {
        for (let j = 0; j < 23; j++) {
          const a = (j * Math.PI) / 22
          q.cube(Math.cos(a) * 2.065, 2.323 + Math.sin(a) * 2.855, -0.711, 0.182, j % 2 ? opal : mint, LIGHT)
        }
      },
      (o, s) => {
        const age = s.age('bloomVine') - i * 0.666
        o.visible = age >= 0 && age < 17
        o.scale.y = s.slow ? 1 : 0.049 + 0.951 * smooth(0, 1.079, age)
      }
    )
  }
  for (let j = -4; j <= 4; j++) p.box(0, 0.006, j, 2.918, 0.117, 0.94, j % 2 ? 0x739987 : 0x8aaba3)
  const ivy = p.at(-1.66, 0, -3.982, Math.PI)
  ivy.solid(0, 0.466, 0, 0.758, 0.933, 0.831, 0x86a8a9)
  ivy.solid(0, 0.932, 0, 0.882, 0.188, 0.976, cream)
  ivy.glyph(star, 0, 1.388, 0, 0.115, 0.105, opal, LIGHT)
  ivy.glow(0, 1.36, 0, 1.168, 0.378, opal)
  activate(ivy, 'bloomVine', 0, 1.243, 0.298)
  bench(p.at(3.99, 0, 2.765, Math.PI), 'BloomIvy')
}
function stairs(p: Part, n: number, len: number, side: number) {
  const run = len / n
  for (let i = 0; i < n; i++) {
    const step = p.at(0, (i + 1) * 0.2, -(i + 0.5) * run)
    step.solid(0, -0.121, 0, 2.036, 0.242, run + 0.002, i % 2 ? 0xc08350 : 0xb17246, WOOD)
    step.box(0, -0.086, run / 2, 0.844, 0.083, 0.037, i % 2 ? butter : cream, LIGHT)
    step.solid(side * 0.946, 0.497, 0, 0.124, 0.994, 0.117, leaf, BEAM, false)
    step.box(side * 0.946, 0.948, 0, 0.153, 0.132, run + 0.014, oak, WOOD)
  }
}
function fence(p: Part, w: number) {
  p.block(0, 0, w, 0.144, 0.93, 0, false)
  for (const h of [0.179, 0.873]) p.box(0, h, 0, w, 0.123, 0.143, oak, WOOD)
  const n = Math.ceil(w)
  for (let j = 0; j <= n; j++) {
    const x = (j / n - 0.5) * w
    p.box(x, 0.432, 0, 0.112, 0.876, 0.112, leaf, BEAM)
    p.cube(x, 0.959, 0, 0.117, butter, LIGHT)
  }
}
function tower(m: Motion, p: Part) {
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const pillar = p.at(i * 3.31, 0, j * 3.486)
      pillar.solid(0, 4.411, 0, 0.427, 8.822, 0.417, leaf, BEAM)
      for (const y of [0.448, 2.533, 4.883, 7.241, 8.782]) pillar.solid(0, y, 0, 0.548, 0.271, 0.547, brass)
      pillar.cube(0, 9.072, 0, 0.36, butter, LIGHT)
      for (const h of [2.25, 4.557, 6.952]) {
        pillar.box(0, h, 0, 0.449, 0.289, 0.441, 0xca404f, SOFT)
        pillar.box(0, h - 0.096, 0, 0.459, 0.041, 0.447, butter, LIGHT)
      }
      silk(pillar.at(-i * 0.81, 11.26, j * 0.15), 0.411, 0xff7d47)
      for (let k = 0; k < 8; k++)
        pillar.box(
          0.298 * Math.cos(k),
          0.81 + k * 0.341,
          0.298 * Math.sin(k),
          0.253,
          0.378,
          0.253,
          leaf,
          LEAF
        )
    }
  stairs(p.at(0, 0, -8.81, Math.PI), 14, 5.18, 1)
  p.solid(0, 2.651, -2.376, 6.857, 0.298, 2.55, oak, WOOD)
  stairs(p.at(1.96, 2.8, -1.11, Math.PI), 12, 3.43, -1)
  p.solid(0, 5.058, 3.13, 6.856, 0.284, 1.622, oak, WOOD)
  stairs(p.at(-1.96, 5.2, 2.32), 13, 3.937, -1)
  const deck = p.at(0, 7.8, 0)
  deck.solid(0, -0.161, -2.787, 6.91, 0.322, 2.351, oak, WOOD)
  deck.solid(1.294, -0.16, 0.794, 4.302, 0.32, 4.84, oak, WOOD)
  for (const side of [-1, 1]) {
    fence(deck.at(side * 3.257, 0, -2.712, R), 2.21)
    fence(deck.at(-1.166 * side, 0, -3.883), 2.324)
  }
  for (const side of [-1, 1]) {
    for (let i = -6; i <= 6; i++) {
      const y = 6.759 + i * i * 0.017
      p.box(i * 0.517, y, side * 3.935, 0.524, 0.083, 0.069, brass)
      p.box(i * 0.517, y - 0.129, side * 3.935, 0.253, 0.25, 0.171, i % 2 ? peach : butter, LIGHT)
    }
  }
  fence(deck.at(3.33, 0, 0.794, R), 4.827)
  fence(deck.at(1.29, 0, 3.09), 4.36)
  for (let j = 0; j < 6; j++) {
    const w = 8 - j * 1.146
    deck.solid(0, 3.666 + j * 0.422, 0, w, 0.422, w, j % 2 ? 0x54898b : 0x457d8b, WOOD)
    deck.box(0, 3.915 + j * 0.422, 0, w + 0.056, 0.089, w + 0.056, snow, SNOW)
  }
  for (const i of [-1, 1])
    for (const j of [-1, 1]) deck.solid(3.17 * i, 2.014, 3.024 * j, 0.174, 3.154, 0.174, oak, BEAM)
  const lamp = deck.at(1.294, 0, 0.421)
  lamp.solid(0, 0.564, 0, 0.825, 1.128, 0.782, leaf)
  lamp.solid(0, 1.157, 0, 1.144, 0.212, 1.114, brass)
  lamp.solid(0, 1.748, 0, 0.74, 0.945, 0.772, butter, LIGHT)
  lamp.solid(0, 2.262, 0, 1.146, 0.174, 1.075, leaf, WOOD)
  lamp.glow(0, 1.847, 0, 2.441, 0.392, butter)
  activate(lamp, 'bloomBeacon', 0, 1.562, 0)
  m.moving(
    deck.at(0, 6.81, 0),
    (q) => {
      for (let i = 0; i < 2; i++) q.at(0, 0, 0, i * R).glyph(star, 0, 0, 0, 0.387, 0.337, butter, LIGHT)
      ring(q, 2.7, -0.675, 36, mint)
    },
    (o, s) => {
      const n = Math.min(s.age('bloomVine') - 1.928, s.age('bloomBeacon'))
      const r = n >= 0 && n < 13 ? 1 : 0.442
      o.scale.setScalar(r)
      o.rotation.y = s.slow ? 0 : s.t * 0.25
    }
  )
}
function guide(m: Motion, p: Part) {
  const camp = p.at(hearth.x, 0, hearth.z)
  m.moving(
    camp.at(0, 8.192, 0),
    (q) => {
      for (const angle of [0, R]) q.at(0, 0, 0, angle).glyph(star, 0, 0, 0, 0.427, 0.215, butter, LIGHT)
      ring(q, 2.18, -1.489, 33, cream)
      for (let i = 0; i < 11; i++) q.cube(0, -1.7 - i * 0.438, 0, 0.183, mint, LIGHT)
    },
    (o, s) => {
      const t = s.age('bloomBeacon')
      o.visible = t < 43
      o.rotation.y = s.slow ? 0 : s.t * 0.431
      o.position.y = 8.172 + (s.slow ? 0 : 0.516 * Math.cos(t * 3))
    }
  )
}

// Use the same world transforms to build the action catalog and the scene.
// Scenery along the paths depends on the seed, landmark furniture does not.
export function* bloomPlots(render?: { time: Timeline; seed: number }) {
  const draw = [coronet, island, lake, ruin, tower, guide]
  const centers = [...bloomLocations, ['营地', 0, 0] as const]
  for (const [i, [, x, z]] of centers.entries()) {
    const model = new Build()
    model.skipGeometry = !render
    const motion = new Motion(model, new T.Scene(), render?.time)
    draw[i](motion, model.root.at(x, 0, z))
    if (render && draw[i] === guide) waymarks(model.root, render.seed)
    yield { x, z, motion }
  }
}

// One static batch and a small set of transforms per landmark. The meadow
// never attaches these to reusable terrain tiles, so moving the origin or
// toggling quality cannot duplicate them or invalidate the interaction key.
export class BloomGardens {
  readonly group = new T.Group()
  private stops: { x: number; z: number; motion: Motion }[] = []
  constructor(u: Uniforms, field: T.Material, time: Timeline, seed: number) {
    for (const stop of bloomPlots({ time, seed })) {
      const { motion } = stop
      const { b: model, scene } = motion
      fitFaces(model.bricks)
      scene.add(batch(model.bricks, field))
      if (model.flares.length) scene.add(halos(model.flares, u))
      model.bricks.length = 0
      motion.init(u)
      this.group.add(scene)
      this.stops.push(stop)
    }
  }
  get actions() {
    return this.stops.flatMap(({ motion }) => motion.b.actions)
  }
  link(build: Build, ox: number, oz: number, cx: number, cz: number) {
    this.group.position.set(-ox, 0, -oz)
    for (const { x, z, motion } of this.stops) {
      // The nearest chunk boundary can be 8 m from the player's position.
      if (Math.abs(cx - x) > 23 || Math.abs(cz - z) > 23) continue
      for (const a of motion.b.actions) build.actions.push({ ...a, x: a.x - ox, z: a.z - oz })
      for (const b of motion.b.blocks) build.blocks.push({ ...b, x: b.x - ox, z: b.z - oz })
    }
  }
  update(
    x: number,
    z: number,
    t: number,
    dt: number,
    hour: number,
    day: number,
    slow: boolean,
    reach: number
  ) {
    for (const stop of this.stops) {
      const d = Math.hypot(x - stop.x, z - stop.z)
      const m = stop.motion
      m.scene.visible = d < reach + (stop.x === 0 ? 44 : 14)
      if (m.scene.visible) m.update(t, dt, x, z, hour, day, slow)
    }
  }
}
