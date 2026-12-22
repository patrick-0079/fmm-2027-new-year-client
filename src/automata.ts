import { type Part, WOOD, LIGHT, SOFT, cream, gold, star, heart, snow } from './blocks.ts'
import type { Automaton } from './core/items.ts'
const ink = 0x3e2435,
  ruby = 0xad1834,
  red = 0xeb3139,
  orange = 0xff8034,
  yellow = 0xffc434,
  chocolate = 0x60362f
const tau = Math.PI * 2

// Poses and moving parts are separate, immutable instanced meshes. A held
// miniature is baked as one batch using the exact same unlit pose.
export function automaton(p: Part, id: Automaton, pose = -1) {
  if (id === 'milkfrog') frog(p, pose)
  else if (id === 'lion') lion(p, pose)
  else if (id === 'pawprint') paw(p, pose)
  else if (id === 'express') engine(p, pose)
  else wish(p)
}
export function pocketModel(p: Part, id: Automaton) {
  const size = id === 'express' ? 0.398 : id === 'wishlamp' ? 0.51 : 0.478
  const start = p.world.bricks.length
  automaton(p, id)
  if (id !== 'wishlamp') automaton(p, id, 0)
  for (let i = start; i < p.world.bricks.length; i++) {
    const q = p.world.bricks[i]
    q.x = p.x + (q.x - p.x) * size
    q.y = p.y + (q.y - p.y) * size
    q.z = p.z + (q.z - p.z) * size
    q.w *= size
    q.h *= size
    q.d *= size
  }
}
export const parts = { milkfrog: 4, lion: 2, express: 1, pawprint: 1, wishlamp: 0 }
function frog(p: Part, pose: number) {
  if (pose === -1) {
    p.box(0, 0.023, 0, 0.578, 0.046, 0.474, ruby, WOOD)
    p.box(0, 0.051, 0, 0.554, 0.022, 0.444, gold)
    for (const side of [-1, 1]) p.cube(side * 0.242, 0.032, 0.221, 0.048, cream)
    return
  }
  const laugh = pose === 1,
    slide = pose === 3,
    peek = pose === 2
  for (const side of [-1, 1]) {
    const q = p.at(0.149 * side, laugh && side === 1 ? 0.183 : 0.102, laugh && side === 1 ? 0.118 : 0.033)
    q.box(0, 0, 0, 0.174, 0.08, 0.229, 0xea9224)
    for (let j = -1; j <= 1; j++) q.box(0.05 * j, 0.017, 0.106, 0.045, 0.055, 0.066, yellow)
  }
  // Stepped cross sections give the pear-shaped body a flat cream belly
  // while preserving a round silhouette from the side and rear.
  const widths = [
    0.397, 0.525, 0.596, 0.659, 0.672, 0.645, 0.601, 0.548, 0.507, 0.478, 0.458, 0.415, 0.329, 0.205,
  ]
  const depths = [
    0.306, 0.46, 0.51, 0.565, 0.571, 0.564, 0.534, 0.495, 0.435, 0.415, 0.385, 0.342, 0.291, 0.173,
  ]
  for (let i = 0; i < widths.length; i++) {
    const w = widths[i],
      d = depths[i],
      h = 0.159 + i * 0.059
    const shade = i <= 2 ? 0xf5a537 : i > 10 ? 0xffd349 : yellow
    p.box(0, h, 0, w, 0.06, d * 0.541, shade, SOFT)
    p.box(0, h, 0, w * 0.852, 0.06, d * 0.838, shade, SOFT)
    p.box(0, h, 0, w * 0.557, 0.06, d, shade, SOFT)
    if (i > 0 && i < 9) {
      const u = Math.sin((Math.PI * i) / 10)
      p.box(0, h, d * 0.41, w * 0.81 * u, 0.06, 0.067, i < 3 ? 0xffc070 : 0xffdd96, SOFT)
      p.box(0, h, d * 0.485, w * 0.575 * u, 0.06, 0.024, i < 3 ? 0xffca79 : 0xffe3ac, SOFT)
    }
  }
  for (const sign of [-1, 1]) {
    const eye = p.at(sign * 0.131, 0.777, 0.196)
    eye.box(0, 0, 0, 0.174, 0.112, 0.094, 0x8e772e)
    eye.box(0, 0.004, 0.021, 0.136, 0.162, 0.103, 0xb6ad4b)
    eye.box(0, 0.006, 0.043, 0.172, 0.112, 0.083, 0xdad865)
    eye.box(0, 0.008, 0.049, 0.127, 0.148, 0.081, 0xe2db72)
    if (laugh) {
      for (let j = 0; j < 4; j++)
        for (const k of [-1, 1])
          eye.box(sign * (-0.037 + 0.026 * j), k * (0.005 + 0.011 * j), 0.096, 0.031, 0.022, 0.017, ink)
    } else {
      const x = peek ? 0.044 : 0.006 * Math.sign(-sign)
      eye.box(x, 0, 0.097, 0.045, peek ? 0.053 : 0.078, 0.021, 0x281e25)
      eye.cube(x - 0.008, 0.024, 0.112, 0.014, cream)
      if (peek) eye.box(0, 0.037, 0.11, 0.142, 0.029, 0.023, 0xc2b748)
    }
    if (laugh) p.box(0.187 * sign, 0.651, 0.169, 0.081, 0.036, 0.06, 0xff914f)
    // Elbows, fingers, tucked and outstretched poses.
    for (let i = 0; i < 6; i++) {
      const f = i / 5
      const x = slide
        ? 0.264
        : laugh
          ? 0.263 + 0.094 * Math.sin(f * 3.62)
          : 0.265 + 0.109 * Math.sin(f * 2.22)
      const y = slide ? 0.56 - 0.06 * f : 0.601 - f * (laugh ? 0.184 : 0.293)
      p.cube(
        x * sign,
        y,
        slide ? 0.079 + 0.346 * f : 0.024 + (laugh ? 0.234 : peek ? 0.177 : 0.068) * f,
        0.079,
        yellow,
        SOFT
      )
    }
    const hand = p.at(
      sign * (slide ? 0.261 : laugh ? 0.191 : 0.343),
      slide ? 0.495 : laugh ? 0.416 : 0.267,
      slide ? 0.449 : laugh ? 0.28 : peek ? 0.205 : 0.096
    )
    hand.cube(0, 0, 0, 0.078, chocolate)
    for (let j = -1; j <= 1; j++) {
      if (laugh || slide) hand.box(-0.041 * sign, j * 0.045, 0.021, 0.077, 0.024, 0.035, chocolate)
      else hand.box(j * 0.032, -0.034, 0.013, 0.022, 0.068 - 0.012 * Math.abs(j), 0.032, chocolate)
    }
  }
  if (!laugh && !slide) {
    p.box(0, 0.666, 0.216, 0.136, 0.014, 0.025, chocolate)
    for (const k of [-1, 1]) p.cube(k * 0.067, 0.675, 0.226, 0.019, chocolate)
  } else {
    for (let j = 0; j < 5; j++) {
      const width = [0.217, 0.244, 0.211, 0.161, 0.116][j] * (slide ? 0.55 : 1)
      const z = [0.221, 0.232, 0.252, 0.272, 0.289][j]
      p.box(0, 0.679 - j * 0.039, z, width, 0.043, 0.039, j === 0 ? 0x541632 : 0x982037)
      if (j > 1)
        p.box(0, 0.679 - j * 0.039, z + 0.026, width * 0.744, 0.041, 0.017, j === 2 ? 0xdb3d53 : 0xff6c84)
    }
  }
}
function engine(p: Part, pose: number) {
  if (pose === -1) {
    for (let i = 0; i < 32; i++) {
      const q = p.at(0, 0, 0, (i * tau) / 32)
      q.box(0, 0.027, 0.543, 0.058, 0.054, 0.328, 0x71413c, WOOD)
      for (const z of [0.439, 0.612]) q.box(0, 0.07, z, 0.128, 0.041, 0.053, gold)
      if (i % 2 === 0) q.cube(0, 0.061, 0.683, 0.044, 0xffdd81, LIGHT)
    }
    p.box(0, 0.055, 0, 0.506, 0.11, 0.507, ruby)
    for (let i = 0; i < 3; i++)
      p.box(
        0,
        0.11 + i * 0.072,
        0,
        0.456 - 0.109 * i,
        0.078,
        0.451 - 0.105 * i,
        i === 1 ? red : gold,
        WOOD,
        Math.PI / 4
      )
    p.glyph(star, 0, 0.374, 0, 0.059, 0.138, gold, LIGHT)
    return
  }
  const f = p.at(0, 0, 0.532)
  f.box(0, 0.212, 0, 0.576, 0.081, 0.256, ruby, WOOD)
  f.box(0.08, 0.316, 0, 0.323, 0.154, 0.199, red)
  for (const x of [-0.063, 0.063, 0.195]) f.box(x, 0.318, 0, 0.042, 0.176, 0.211, gold)
  f.box(-0.163, 0.383, 0, 0.209, 0.261, 0.223, red)
  f.box(-0.163, 0.506, 0, 0.251, 0.05, 0.278, 0x7c1b38)
  f.box(0.133, 0.438, 0, 0.078, 0.127, 0.083, ink)
  f.box(0.133, 0.512, 0, 0.128, 0.043, 0.124, gold)
  f.cube(0.246, 0.329, 0, 0.108, cream, LIGHT)
  for (const sign of [-1, 1]) {
    f.box(-0.164, 0.412, 0.115 * sign, 0.119, 0.097, 0.02, 0xffcb58, LIGHT)
    for (let i = -1; i < 2; i++) {
      f.cube(i * 0.189, 0.161, sign * 0.097, 0.126, ink)
      f.cube(i * 0.189, 0.161, sign * 0.157, 0.092, red)
      f.cube(i * 0.189, 0.161, sign * 0.193, 0.053, gold)
    }
  }
  for (let i = 1; i <= 3; i++) {
    const q = p.at(0, 0, 0, -0.751 * i).at(0, 0, 0.524)
    q.box(0, 0.2, 0, 0.283, 0.094, 0.239, red)
    q.box(0, 0.27, 0, 0.306, 0.061, 0.257, gold)
    for (const k of [-1, 1]) {
      q.box(k * 0.091, 0.145, 0, 0.087, 0.11, 0.242, ink)
      q.cube(k * 0.091, 0.146, 0.119, 0.078, gold)
    }
  }
}

function paw(p: Part, pose: number) {
  if (pose === -1) {
    p.box(0, 0.068, 0, 0.701, 0.136, 0.502, 0x8f497e, WOOD)
    p.box(0, 0.146, 0, 0.731, 0.072, 0.529, 0xf689aa)
    for (let j = -1; j <= 1; j++) p.cube(j * 0.17, 0.118, 0.26, 0.089, cream)
    return
  }
  p.box(0, 0.357, 0, 0.487, 0.309, 0.247, cream)
  p.box(0, 0.41, 0, 0.614, 0.223, 0.216, cream)
  p.box(0, 0.534, 0, 0.461, 0.119, 0.216, cream)
  p.box(0, 0.347, 0.131, 0.32, 0.157, 0.051, 0xfc6996)
  p.box(0, 0.434, 0.129, 0.202, 0.115, 0.051, 0xfc6996)
  for (const side of [-1, 1])
    for (let j = 0; j < 2; j++) {
      const q = p.at(side * (0.094 + j * 0.164), 0.631 - 0.103 * j, 0)
      q.box(0, 0, 0, 0.163, 0.197, 0.218, cream)
      q.cube(0, 0, 0.06, 0.157, cream)
      q.box(0, 0, 0.145, 0.095, 0.119, 0.036, 0xff79a7)
    }
}
function lion(p: Part, pose: number) {
  if (pose === -1) {
    for (const k of [-1, 1]) {
      p.box(0.178 * k, 0.108, 0, 0.237, 0.219, 0.442, ruby)
      p.box(0.178 * k, 0.078, 0.136, 0.239, 0.148, 0.262, red)
      for (let j = 0; j < 3; j++) p.cube(k * (0.101 + j * 0.08), 0.061, 0.24, 0.066, gold)
    }
    p.box(0, 0.304, -0.093, 0.522, 0.311, 0.39, red)
    p.box(0, 0.299, 0, 0.598, 0.086, 0.43, cream)
    p.box(0, 0.216, 0.166, 0.457, 0.098, 0.372, red)
    p.box(0, 0.278, 0.214, 0.489, 0.058, 0.262, gold)
    return
  }
  const q = p.at(0, 0.579, 0)
  q.box(0, 0, 0, 0.673, 0.435, 0.566, red)
  q.box(0, 0.073, -0.041, 0.761, 0.268, 0.442, ruby)
  q.box(0, 0.196, -0.02, 0.562, 0.156, 0.434, red)
  q.box(0, -0.185, 0.209, 0.613, 0.166, 0.217, cream)
  q.box(0, -0.212, 0.272, 0.472, 0.136, 0.152, ink)
  for (let i = -2; i <= 2; i++) q.cube(0.084 * i, -0.188, 0.343, 0.081, snow)
  q.box(0, -0.115, 0.317, 0.296, 0.13, 0.161, red)
  q.cube(0, 0.229, 0.213, 0.167, gold)
  q.cube(0, 0.236, 0.286, 0.095, red)
  q.box(0, 0.302, 0.062, 0.091, 0.175, 0.101, gold)
  q.cube(0, 0.345, 0.062, 0.108, coralRed)
  for (const k of [-1, 1]) {
    q.box(k * 0.36, 0.153, -0.12, 0.114, 0.226, 0.149, gold)
    q.cube(k * 0.363, 0.156, -0.036, 0.109, red)
    q.cube(k * 0.078, -0.119, 0.394, 0.071, ruby)
    for (let i = 0; i < 10; i++) {
      const angle = (i * tau) / 10
      const f = q.at(k * 0.188 + 0.147 * Math.cos(angle), 0.042 + 0.144 * Math.sin(angle), 0.243)
      f.cube(0, 0, 0, 0.099, i % 3 ? cream : gold)
    }
    const eye = q.at(k * 0.188, 0.042, 0.288)
    eye.box(0, 0, 0, 0.23, 0.196, 0.109, gold)
    eye.box(0, 0, 0.027, 0.197, 0.233, 0.112, gold)
    eye.cube(0, 0, 0.073, 0.17, cream)
    if (pose === 0) {
      eye.box(-k * 0.016, 0, 0.142, 0.11, 0.119, 0.061, ink)
      eye.cube(-k * 0.041, 0.023, 0.174, 0.042, cream, LIGHT)
    } else
      for (let j = -1; j <= 1; j++)
        eye.box(j * 0.044, 0.027 - 0.028 * Math.abs(j), 0.167, 0.055, 0.037, 0.027, ink)
    for (let j = 0; j < 4; j++) {
      q.cube(k * (0.089 + 0.079 * j), 0.195 + j * 0.024, 0.293 - j * 0.052, 0.109, cream)
      q.box(k * (0.326 - 0.058 * j), -0.236, 0.239, 0.053, 0.136, 0.064, orange)
    }
  }
}
const coralRed = 0xff4a4b

function wish(p: Part) {
  for (let j = 0; j < 9; j++) {
    const w = [0.376, 0.433, 0.496, 0.542, 0.598, 0.628, 0.627, 0.574, 0.47][j]
    p.box(
      0,
      0.126 + 0.088 * j,
      0,
      w,
      0.091,
      w,
      j === 0 || j === 8 ? ruby : j < 3 ? 0xff9842 : red,
      j > 0 && j < 4 ? LIGHT : SOFT
    )
  }
  for (let j = 0; j < 4; j++) {
    const f = p.at(0, 0.529, 0, j * Math.PI * 0.5)
    f.glyph(heart, 0, 0.012, 0.316, 0.052, 0.024, 0xffd680, LIGHT)
    f.box(0, -0.444, 0, 0.052, 0.023, 0.44, gold)
  }
  p.cube(0, 0.052, 0, 0.092, gold, LIGHT)
}
