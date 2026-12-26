import { type Part, BEAM, LIGHT, NEON, R, SOFT, WOOD, LEAF, star, heart } from './blocks.ts'
import type { Motion } from './district.ts'
import { skyWheel, treeStairs, treetop } from './dream-layout.ts'
import {
  chain,
  cloud,
  gilt,
  ice,
  ink,
  lantern,
  page,
  raspberry,
  paperLantern,
  starGate,
  stitch,
  starBlock,
} from './dream-paper.ts'
import { dreamRides, ease, tau } from './dream-routes.ts'
import { animate, moveModel } from './dream-stage.ts'

const wood = 0xa86a54,
  bark = 0x704356,
  dawn = 0xffab9a,
  mint = 0x6bd8b3,
  violet = 0x9185df
const colours = [0x81ecba, 0x67c7ca, 0xa8ebbf, 0x8bbbd5, 0xffc36a]
const bulbs = [gilt, ice, dawn, 0xf0d0ff]

function canopy(m: Motion, p: Part) {
  const q = p.at(0, 0, treeStairs.z)
  for (let j = 0; j < 14; j++) {
    const w = 5.47 - j * 0.24
    const t = q.at(Math.sin(j * 0.556) * 0.387, j * 1.77, 0, j * 0.13)
    t.solid(0, 0.89, 0, w, 1.781, w, bark, BEAM)
    for (let i = 0; i < 4; i++) {
      const face = t.at(0, 0, 0, i * R)
      face.solid(0, 0.89, w * 0.54, w * 0.635, 1.793, w * 0.23, wood, BEAM)
      face.box(w * 0.106, 0.979, w * 0.659, w * 0.033, 1.224, 0.034, 0xcc9465, BEAM)
      if ((i + j) % 3 === 1) face.glyph(star, -w * 0.097, 0.673, w * 0.672, 0.132, 0.084, gilt, LIGHT)
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = (i * tau) / 9
    const r = q.at(0, 0, 0, a)
    for (let j = 0; j < 4; j++)
      r.solid(0, 0.924 - j * 0.223, 2.73 + j * 0.413, 1.6 - j * 0.181, 1.87 - j * 0.423, 0.862, bark, BEAM)
    r.light(0, 3.44, 4.24, 6.81, 1.95)
  }
  // Branches stay clear of the gondola on the eastern side of the tree.
  for (let n = 0; n < 3; n++) {
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9 + n * 0.55
      const len = (Math.sin(a) > 0.4 ? 7.61 : 12.89) - n * 1.971
      const branch = q.at(0, 14.81 + n * 3.845, 0, a)
      for (let j = 0; j < 9; j++) {
        const h = 1.369 - j * 0.066
        branch.solid(0, j * 0.271, (len * (j + 1)) / 9, h, h, len / 9 + 0.206, wood, BEAM)
      }
      const x = Math.sin(a) * len,
        z = Math.cos(a) * len
      const t = q.at(x, 17.584 + n * 3.845, z, a)
      for (let k = 0; k < 8; k++) {
        const w = 1.43 + p.rnd() * 1.66
        const colour = colours[(i + n + k) % 4]
        const chunk = t.at((p.rnd() - 0.5) * 3.34, p.rnd() * 1.54, (p.rnd() - 0.5) * 3.271)
        chunk.solid(0, 0, 0, w, w * 0.829, w, colour, LEAF)
        chunk.solid(0, w * 0.435, 0, w * 0.841, w * 0.225, w * 0.84, k % 2 ? 0xb3edda : 0x8ee4d6, LEAF)
        if (k === 2 || k === 6) chunk.glyph(star, 0, 0.007, w * 0.54, 0.128, 0.062, bulbs[(i + k) % 4], LIGHT)
      }
      if (!n && x < 5) {
        const fall = 2.63 + (i % 3) * 1.392
        t.solid(0, -fall * 0.5, 0, 0.056, fall, 0.056, gilt, BEAM)
        if (i % 3) paperLantern(t.at(0, -fall, 0), 1.16)
        else lantern(t.at(0, -fall, 0), 1.03, bulbs[i % 4])
        t.light(0, -fall - 0.569, 0, 6.68, 1.86)
      }
    }
  }
  animate(
    m,
    q.at(0, 28.31, 0),
    (t) => {
      for (const r of [0, R]) {
        const side = t.at(0, 0, 0, r)
        side.glyph(star, 0, 0, 0, 0.976, 0.417, 0xffb644, NEON)
        for (const s of [-1, 1]) side.glyph(star, 0, 0.089, s * 0.251, 0.731, 0.118, 0xfff6ac, LIGHT)
      }
    },
    (mesh, s, a) => {
      const size = a.star ? 0.91 + (s.slow ? 0 : 0.085 * Math.sin(s.t * 2.2)) : 0.174
      mesh.scale.setScalar(size)
      mesh.rotation.y = s.slow ? 0 : 0.358 * s.t
    }
  )
  q.glow(0, 28.33, 0, 8.2, 0.48, gilt)
  animate(
    m,
    q,
    (t) => {
      for (let i = 0; i < 53; i++) {
        const a = i * 2.417,
          h = i * 0.435 + 3.4,
          r = h < 14 ? 4.237 : 8.62
        t.glyph(
          star,
          r * Math.sin(a),
          h,
          r * Math.cos(a),
          i % 4 === 0 ? 0.173 : 0.084,
          0.063,
          bulbs[i % 4],
          LIGHT
        )
      }
    },
    (mesh, s, a) => {
      mesh.visible = a.star || a.breeze > 0
      mesh.rotation.y = s.slow ? 0 : s.t * 0.142
    }
  )
}

function spiral(m: Motion, p: Part) {
  const { z, radius, count, step } = treeStairs
  for (let i = 0; i < count; i++) {
    const a = (tau * (i + 0.5)) / count
    const s = p.at(Math.sin(a) * radius, (i + 1) * step, z + Math.cos(a) * radius, a)
    s.solid(0, -0.135, 0, 0.979, 0.27, 2.984, i % 2 ? 0xc67d59 : 0xd6885f, WOOD)
    s.box(0, 0.009, 0, 0.858, 0.022, 0.848, raspberry, SOFT)
    s.box(0.237, 0.025, 0, 0.258, 0.025, 0.09, gilt, LIGHT)
    s.solid(0, -0.117, -1.598, 0.823, 0.32, 0.349, bark, WOOD)
    if (i > 3 && i < 48 && (i < 23 || i > 28)) {
      s.solid(0, 0.051, 1.412, 1.026, 0.397, 0.228, bark, WOOD)
      if (i % 2 === 0) {
        s.solid(0, 0.578, 1.431, 0.171, 1.063, 0.165, wood, BEAM)
        s.glyph(star, 0, 1.183, 1.435, 0.079, 0.163, gilt, LIGHT)
        s.glow(0, 1.19, 1.435, 0.794, 0.19, gilt)
      }
    }
    if (i % 5 === 0) s.light(0, 1.663, -0.3, 5.526, 1.625)
  }
  // North landing branches off the spiral to the old pinwheel house.
  const west = p.at(0, treetop / 2, 0)
  west.solid(0, -0.163, -14.47, 2.96, 0.326, 6.08, wood, WOOD)
  west.solid(-7.54, -0.163, -16.08, 15.038, 0.326, 2.779, wood, WOOD)
  stitch(
    west,
    [
      [0, -11.83],
      [0, -16.05],
      [-16, -16],
      [-16.1, -12],
    ],
    ice
  )
  for (const s of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const a = west.at(-1.8 - j * 1.766, 0, -16.08 + 1.227 * s)
      a.solid(0, 0.421, 0, 0.106, 0.847, 0.136, bark, BEAM)
      a.box(0, 0.857, 0, 1.764, 0.079, 0.107, gilt, SOFT)
      if (j % 2 === 0) a.glyph(star, 0, 0.982, 0, 0.066, 0.093, page, LIGHT)
    }
  }
  for (let i = 0; i < 4; i++) west.light(-4.81 * i, 1.897, -16, 6.599, 1.861)
  cloud(west.at(-17.23, 0, -12.414), 10.54, 0xffd8b6, true)
  const top = p.at(0, treetop, 0)
  top.solid(10.71, -0.187, 3.417, 22.4, 0.374, 4.403, wood, WOOD)
  top.solid(17.621, -0.186, -0.474, 7.477, 0.372, 3.478, wood, WOOD)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 11; j++) {
      if ((s === 1 && j >= 3 && j <= 5) || (s === -1 && j >= 6)) continue
      const a = top.at(1 + j * 1.97, 0, 3.411 + s * 2)
      a.solid(0, 0.491, 0, 0.16, 0.982, 0.169, bark, BEAM)
      a.solid(0, 0.93, 0, 1.98, 0.101, 0.118, gilt, SOFT)
      a.glyph(star, 0, 1.077, 0, 0.074, 0.105, page, LIGHT)
    }
  }
  for (let i = 0; i < 5; i++) top.light(1.25 + 4.271 * i, 2.315, 3.13, 7.11, 2.04)
  stitch(top, [
    [0.94, 3.24],
    [8.15, 3.24],
    [13.74, 2.42],
    [17.5, 2.04],
    [17.5, -0.84],
  ])
  starGate(m, top.at(13.8, 0, 3.65), 0x9abcd9)
  for (let i = 0; i < 5; i++) {
    const lamp = top.at(2 + i * 4.193, -1.34, 5.13)
    lamp.box(0, 0.615, 0, 0.052, 1.37, 0.052, gilt)
    if (i % 2) paperLantern(lamp, 0.839)
    else lantern(lamp, 0.918, bulbs[i % 4])
  }
}

function treeWheel(m: Motion, p: Part) {
  const { x, y, z, radius } = skyWheel
  const axis = p.at(x, y, z - 1.896)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      axis.solid(
        s * (0.679 + 0.392 * i),
        -0.94 - i * 1.358,
        -0.91,
        0.68,
        1.536,
        0.689,
        i % 2 ? ink : violet,
        BEAM
      )
    }
    axis.solid(4.97 * s, -16.839, -0.91, 2.81, 1.122, 2.49, ink, WOOD)
    axis.light(3.1 * s, -4.676, 0.728, 8.617, 1.852)
  }
  axis.solid(0, 0, 0, 1.173, 1.191, 3.15, ink, BEAM)
  starBlock(axis.at(0, 0, 1.64), 0.387, 0.207)
  axis.light(0, 0, 2, 9.89, 2.76)
  const travel = (u: number) => tau * ease(u)
  animate(
    m,
    axis,
    (q) => {
      for (let i = 0; i < 64; i++) {
        const a = (tau * i) / 64,
          x = radius * Math.sin(a),
          y = -radius * Math.cos(a)
        q.box(x, y, 0, 0.858, 0.852, 0.401, i % 2 ? 0xf778af : violet, SOFT)
        q.box(x, y, 0.242, 0.431, 0.428, 0.119, bulbs[(i >> 1) % 4], LIGHT)
        if (i % 8 === 0) {
          q.bar(0, 0, 0, x, y, 0, 0.189, 0xffe4bb, SOFT)
          q.bar(
            x,
            y,
            0,
            radius * Math.sin(a + tau / 8),
            -radius * Math.cos(a + tau / 8),
            0,
            0.144,
            0xffcedb,
            SOFT
          )
        }
      }
    },
    (mesh, _s, a) => {
      mesh.rotation.z = a.ride === 'dreamWheel' ? travel(a.phase) : 0
    }
  )
  for (let i = 0; i < 8; i++) {
    animate(
      m,
      axis,
      (q) => {
        q.box(0, -0.038, 0, 2.048, 0.256, 1.788, bindings(i), SOFT)
        q.box(0, 0.117, 0, 1.731, 0.067, 1.509, page, SOFT)
        q.box(0, 0.478, -0.823, 2.019, 0.78, 0.112, bindings(i), SOFT)
        for (const s of [-1, 1]) {
          q.box(0.929 * s, 0.428, 0, 0.131, 0.688, 1.624, bindings(i), SOFT)
          q.box(0.929 * s, 0.79, 0, 0.145, 0.078, 1.641, gilt, LIGHT)
        }
        q.glyph(star, 0, -0.144, 0.906, 0.125, 0.11, gilt, LIGHT)
        q.box(0, 0.025, -1.314, 0.243, 0.238, 1.352, ink, BEAM)
      },
      (mesh, _s, a) => {
        const angle = (tau * i) / 8 + (a.ride === 'dreamWheel' ? travel(a.phase) : 0)
        mesh.position.set(axis.x + radius * Math.sin(angle), y - radius * Math.cos(angle), axis.z + 1.896)
      }
    )
  }
  animate(
    m,
    axis,
    (q) => {
      q.glyph(star, 0, 0, 0, 0.314, 0.434, gilt, LIGHT)
      q.glyph(star, 0, 0, 0.25, 0.218, 0.066, page, LIGHT)
    },
    (mesh, s, a) => {
      mesh.visible = !a.star
      const u = a.ride === 'dreamWheel' ? a.phase : 0
      const rider = dreamRides.dreamWheel.at(u)
      mesh.position.x = axis.x + rider.x - x
      mesh.position.y = rider.y + 2.986 + 0.121 * (s.slow ? 0 : Math.sin(2.37 * s.t))
      mesh.position.z = axis.z + 1.553
    }
  )
}
function bindings(i: number) {
  return [raspberry, violet, 0x32aba4, 0xf18c50][i % 4]
}

function leaves(m: Motion, p: Part) {
  animate(
    m,
    p,
    (q) => {
      q.box(0, -0.058, 0, 1.674, 0.126, 1.101, mint, LEAF)
      q.box(0.664, 1.695, 0, 0.106, 3.437, 0.113, 0x8cedbe, SOFT)
      for (let i = 0; i < 17; i++) {
        const a = (tau * i) / 17,
          x = 1.81 * Math.sin(a),
          z = 1.81 * Math.cos(a)
        const h = 3.855 + 0.44 * Math.sin(a * 2)
        q.bar(0.664, 3.21, 0, x, h, z, 0.053, page, LIGHT)
        for (let j = 0; j < 4; j++) {
          q.cube(
            x + 0.192 * Math.sin(j * R),
            h + 0.091 * (j % 2),
            z + 0.192 * Math.cos(j * R),
            0.287,
            j % 2 ? ice : page,
            LIGHT
          )
        }
      }
      q.glyph(star, 0.664, 3.296, 0.117, 0.102, 0.147, gilt, LIGHT)
    },
    (mesh, s, a) => {
      const pose = dreamRides.dreamSeed.at(a.ride === 'dreamSeed' ? a.phase : 0)
      moveModel(mesh, 2, pose)
      mesh.rotation.z = s.slow ? 0 : 0.061 * Math.sin(s.t * 1.73)
    }
  )
  animate(
    m,
    p,
    (q) => {
      for (let i = -6; i <= 6; i++) {
        const w = 2.19 - 0.047 * i * i
        q.box(0, 0.005 + 0.002 * i * i, 0.273 * i, w, 0.133, 0.277, i % 2 ? 0x82dcac : 0x69ce91, LEAF)
        q.box(0, 0.085 + 0.002 * i * i, 0.273 * i, 0.102, 0.057, 0.28, page, LIGHT)
        for (const s of [-1, 1])
          q.box(
            w * 0.234 * s,
            0.081 + 0.002 * i * i,
            0.273 * i,
            w * 0.434,
            0.056,
            0.037,
            0xc4eea3,
            LEAF,
            0.37 * s
          )
      }
      q.box(0, 0.147, -1.935, 0.169, 0.154, 0.857, wood)
    },
    (mesh, s, a) => {
      const u = a.ride === 'dreamLeaf' ? a.phase : 0
      moveModel(mesh, 2, dreamRides.dreamLeaf.at(u))
      mesh.position.y -= 0.14
      mesh.rotation.order = 'YXZ'
      mesh.rotation.z = s.slow ? 0 : 0.099 * Math.sin(s.t * 1.829)
      mesh.rotation.x = s.slow ? 0 : Math.sin(u * Math.PI) * 0.19
    }
  )
  animate(
    m,
    p.at(0, 8, 0),
    (q) => {
      for (let i = 0; i < 42; i++) {
        const a = i * 2.47,
          r = 5.8 + (i % 11)
        const x = r * Math.cos(a),
          z = r * Math.sin(a),
          y = 5.72 * Math.sin(a * 0.18)
        q.box(x, y, z, 0.083, 0.42, 0.082, mint, SOFT)
        q.box(x, y + 0.21, z, 0.531, 0.141, 0.102, ice, NEON)
        q.box(x, y + 0.21, z, 0.102, 0.141, 0.511, ice, NEON)
      }
    },
    (mesh, s, a) => {
      mesh.visible = a.breeze > 0
      mesh.rotation.y = s.slow ? 0 : a.breeze * 0.34
      mesh.position.y = s.slow ? 8 : 24 - a.breeze * 1.28
    }
  )
}

function hut(q: Part, c: number) {
  q.solid(0, 1.656, 0, 5.47, 3.31, 4.02, page, SOFT)
  for (const s of [-1, 1]) {
    q.solid(s * 2.6, 1.656, 2.017, 0.244, 3.31, 0.299, bark, BEAM)
    q.solid(s * 1.618, 1.76, 2.064, 1.124, 1.334, 0.188, wood, WOOD)
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        q.box(s * 1.618 + j * 0.241, 1.76 + i * 0.284, 2.181, 0.372, 0.445, 0.067, gilt, LIGHT)
  }
  q.solid(0, 1.195, 2.047, 1.36, 2.37, 0.257, c, WOOD)
  q.glyph(heart, 0, 1.88, 2.22, 0.079, 0.063, page, NEON)
  q.cube(0.473, 1.005, 2.279, 0.188, gilt)
  for (let i = 0; i < 7; i++) {
    q.solid(0, 3.434 + i * 0.339, 0, 6.4 - i * 0.904, 0.352, 4.64, c, SOFT)
    q.box(0, 3.531 + i * 0.339, 2.334, 6.28 - i * 0.904, 0.085, 0.07, gilt, SOFT)
  }
  q.light(0, 2.233, 3.466, 5.15, 1.47)
}

function village(m: Motion, p: Part) {
  hut(p.at(-18.31, 0, 8.212, 0.19), raspberry)
  const box = p.at(-17.5, 0, 12.1)
  box.solid(0, 0.636, 0, 0.166, 1.271, 0.154, bark, BEAM)
  box.solid(0, 1.257, 0, 1.134, 0.847, 0.92, 0x279a9b, WOOD)
  box.box(0, 1.43, 0.475, 0.712, 0.098, 0.056, ink)
  box.glyph(heart, 0, 1.113, 0.478, 0.05, 0.044, dawn, LIGHT)
  const mill = p.at(-19.083, treetop / 2, -13.42, 0.18)
  for (let i = 0; i < 5; i++) {
    const w = 3.12 - i * 0.27
    mill.solid(0, 0.556 + 1.105 * i, 0, w, 1.12, w, i % 2 ? dawn : page, SOFT)
  }
  mill.solid(0, 5.91, 0, 2.814, 0.802, 2.829, raspberry, SOFT)
  mill.solid(0, 6.528, 0, 1.693, 0.57, 1.609, raspberry, SOFT)
  mill.solid(0, 0.962, 1.52, 0.89, 1.924, 0.26, wood, BEAM)
  mill.light(0, 2.84, 2.288, 5.151, 1.432)
  animate(
    m,
    mill.at(0, 4.086, 1.868),
    (q) => {
      q.cube(0, 0, 0, 0.561, gilt, LIGHT)
      for (const s of [-1, 1]) {
        q.box(0, 1.814 * s, 0, 0.156, 3.447, 0.146, bark, BEAM)
        q.box(1.814 * s, 0, 0, 3.447, 0.156, 0.146, bark, BEAM)
        for (let i = 0; i < 7; i++) {
          const w = 0.102 + i * 0.105
          q.box(w * 0.52 * s, s * (0.857 + i * 0.389), 0, w, 0.405, 0.099, ice, SOFT)
          q.box(-s * (0.857 + i * 0.389), w * 0.52 * s, 0, 0.405, w, 0.099, page, SOFT)
        }
      }
    },
    (mesh, s, a) => {
      if (!s.slow) mesh.rotation.z += s.dt * (0.379 + Math.min(1, a.breeze) * 1.58)
    }
  )
  for (const [x, y, z, angle, i] of [
    [-21, 13.58, -3, 0.8, 2],
    [-13.88, 15.4, 15.4, 2.45, 1],
    [15.53, 17.8, 14.324, -2.23, 3],
  ]) {
    const q = p.at(x, y, z, angle)
    cloud(q, 9.5, 0xe6e9ff, true)
    hut(q, bindings(i))
  }
  chain(p.at(-22.4, 16, 1.78), [10.22, 3, 10.634], 4.171, bulbs)
  chain(p.at(9.75, 19, 13.858), [8.23, 2.33, -5.11], 3.477, bulbs)
}

export function starTree(m: Motion, p: Part) {
  canopy(m, p)
  spiral(m, p)
  treeWheel(m, p)
  leaves(m, p)
  village(m, p)
  for (const [x, y, z] of [
    [-24, 5.5, 21],
    [-10, 4.5, -22],
    [22, 3.88, -16],
    [24, 11, -19],
    [4, 9, -22],
    [-24, 18, -18],
    [13, 6, 21],
  ]) {
    cloud(p.at(x, y, z), 6.39, 0xdeeaff, true)
  }
  stitch(p, [
    [0, 16.89],
    [0, 4.41],
    [0.81, 3.21],
  ])
  stitch(
    p,
    [
      [1.18, 16.412],
      [5, 14.2],
      [8.17, 13.7],
    ],
    mint
  )
  stitch(
    p,
    [
      [-2.1, 14.116],
      [-9.95, 13.43],
      [-16.49, 12.6],
    ],
    dawn
  )
  for (const [x, z] of [
    [8, 14],
    [-18, 11],
    [0, 16],
    [-13, -6],
    [17, -8],
    [17, 6],
    [-2, -17],
  ]) {
    p.light(x, 3.557, z, 10.83, 1.87)
  }
}
