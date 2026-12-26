import { type Part, BEAM, LIGHT, NEON, SOFT, WOOD, cream, oak, pine, star, walnut } from './blocks.ts'
import { honey, indigo, mint, ruby, sky, teal, violet } from './ridge-kit.ts'

// The pilot stays at the origin with the bow pointing towards local +Z.
// Keep the rear centre open for a third-person camera looking over the rail.
function helm(p: Part) {
  p.box(0, -0.113, -0.103, 1.036, 0.229, 0.872, ruby, SOFT)
  p.box(0, 0.223, -0.536, 1.036, 0.727, 0.179, ruby, SOFT)
  p.box(0, 0.498, -0.538, 1.074, 0.097, 0.198, cream)
  p.box(0, -0.358, 0, 0.768, 0.323, 0.735, indigo)
  for (const s of [-1, 1]) {
    p.box(s * 0.513, 0.057, -0.053, 0.096, 0.374, 0.968, walnut, WOOD)
    p.box(s * 0.512, 0.267, -0.056, 0.158, 0.108, 0.973, brass)
    p.box(s * 0.33, -0.114, 0.611, 0.087, 0.811, 0.094, teal)
    p.cube(0.329 * s, 0.299, 0.611, 0.188, honey, LIGHT)
  }
}

const brass = 0xe4a146
export function cutter(p: Part) {
  helm(p)
  for (let i = 0; i < 15; i++) {
    const u = i / 14,
      z = -2.542 + i * 0.37
    const half = 0.297 + 1.089 * Math.sin(Math.PI * u) ** 0.51
    const lift = 0.154 * Math.pow(2 * u - 1, 4)
    p.box(0, lift - 0.795, z, half * 2, 0.484, 0.396, i % 2 ? oak : pine, WOOD)
    p.box(0, lift - 1.244, z, half * 1.798, 0.514, 0.393, teal)
    p.box(0, lift - 1.567, z, half * 1.442, 0.343, 0.393, indigo)
    for (const s of [-1, 1]) {
      p.box(s * half, lift - 0.306, z, 0.159, 0.619, 0.398, ruby)
      p.box(s * half, lift + 0.054, z, 0.183, 0.117, 0.413, brass)
      p.box(s * half, lift - 0.621, z, 0.222, 0.061, 0.39, i % 4 ? honey : mint, LIGHT)
      if (i % 3 === 1) {
        p.box(s * half, lift + 0.284, z, 0.096, 0.563, 0.099, walnut)
        p.cube(s * half, lift + 0.602, z, 0.217, honey, NEON)
      }
      if (i < 10)
        p.box(s * (half + 0.43 + 0.16 * Math.cos(i)), -1.449, z - 1.24, 0.243, 0.118, 0.421, sky, SOFT)
    }
  }
  // The split butterfly sail leaves the centre clear for both views.
  for (const s of [-1, 1]) {
    const q = p.at(1.026 * s, 0, -1.128)
    q.box(0, 2.096, 0, 0.137, 5.286, 0.162, walnut, BEAM)
    q.box(0, 4.773, 0, 0.272, 0.201, 0.264, brass)
    q.glyph(star, 0, 5.137, 0, 0.09, 0.131, honey, LIGHT)
    for (let j = 0; j < 18; j++) {
      const u = j / 17
      const width = 0.218 + 0.913 * Math.sin((0.171 + 0.83 * u) * Math.PI)
      const y = 0.43 + 0.232 * j,
        z = 0.117 + 0.376 * Math.sin(Math.PI * u)
      q.box(
        s * width * 0.5,
        y,
        z,
        width,
        0.233,
        0.123,
        j > 14 ? ruby : j % 4 === 1 ? 0xf59a48 : 0xffcf78,
        SOFT
      )
      q.box(s * width, y, z, 0.072, 0.24, 0.184, j % 3 ? cream : honey, LIGHT)
      if (j % 4 === 1) q.box(s * width * 0.5, y - 0.095, z, width + 0.113, 0.068, 0.19, pine, WOOD)
    }
    q.glyph(star, s * 0.518, 2.35, 0.362, 0.119, 0.092, ruby)
  }
  p.box(0, 0.259, 2.264, 0.241, 1.116, 0.236, indigo)
  p.glyph(star, 0, 0.911, 2.311, 0.136, 0.163, honey, NEON)
}

export function airship(p: Part) {
  helm(p)
  for (let i = 0; i < 11; i++) {
    const u = i / 10
    const half = 0.467 + 0.996 * Math.sqrt(1 - (2 * u - 1) ** 2)
    const z = (i - 5) * 0.48
    p.box(0, -0.687, z, half * 2, 0.349, 0.516, i % 2 ? oak : pine, WOOD)
    p.box(0, -0.963, z, half * 1.91, 0.293, 0.513, indigo)
    p.box(0, -1.141, z, half * 1.67, 0.095, 0.529, brass)
    for (const s of [-1, 1]) {
      p.box(half * s, -0.177, z, 0.179, 0.788, 0.516, teal)
      p.box(half * s, 0.261, z, 0.215, 0.113, 0.528, brass)
      p.cube((half + 0.095) * s, -0.284, z, 0.166, i % 2 ? honey : mint, LIGHT)
    }
  }
  for (const s of [-1, 1])
    for (const d of [-1, 1]) {
      p.box(s * 1.276, 1.951, d * 1.421, 0.134, 3.671, 0.152, walnut, BEAM)
      p.box(s * 1.281, 0.534, d * 1.418, 0.238, 0.348, 0.248, honey, LIGHT)
      p.box(s * 1.281, 2.842, d * 1.418, 0.191, 0.134, 0.183, brass)
    }
  // A quilted whale envelope over a brass basket. Rounded cross-sections
  // taper aft into a two-lobed fluke. Windows follow the belly seam.
  for (let i = 0; i < 21; i++) {
    const u = i / 20,
      z = (10 - i) * 0.537
    const r = 0.493 + 1.721 * Math.sqrt(Math.max(0, 1 - (u * 1.784 - 0.784) ** 2))
    const h = 0.816 * r
    const color = i % 5 === 1 ? 0x61b6c2 : i < 15 ? 0x377e9c : teal
    const q = p.at(0, 4.914 + Math.pow(u, 4) * 0.553, z)
    q.box(0, 0, 0, r * 2, h * 1.101, 0.566, color, SOFT)
    q.box(0, 0.331 * h, 0, r * 1.768, h * 0.928, 0.561, color, SOFT)
    q.box(0, 0.78 * h, 0, r * 1.261, h * 0.458, 0.567, color, SOFT)
    q.box(0, -0.611 * h, 0, r * 1.794, h * 0.399, 0.563, cream, SOFT)
    q.box(0, -0.884 * h, 0, r * 1.439, h * 0.258, 0.558, cream, SOFT)
    for (const s of [-1, 1]) {
      q.box(s * r * 0.879, -0.596 * h, 0, 0.122, 0.162, 0.558, brass)
      q.cube(s * r, -0.241 * h, 0.009, 0.15, i % 2 ? honey : mint, NEON)
      if (i === 4) {
        q.box(s * r, 0.089, 0, 0.231, 0.539, 0.611, indigo)
        q.cube(s * (r + 0.122), 0.182, 0.119, 0.194, cream, LIGHT)
      }
      if (i >= 8 && i <= 12) {
        const z = i - 8
        q.box((r + 0.284 + 0.197 * z) * s, -0.782 - 0.149 * z, 0, 0.941, 0.321, 0.594, color)
        q.box((r + 0.671 + 0.209 * z) * s, -0.762 - 0.149 * z, 0, 0.231, 0.349, 0.611, honey, LIGHT)
      }
    }
  }
  for (const s of [-1, 1])
    for (let j = 0; j < 7; j++) {
      p.box(
        (0.219 + 0.334 * j) * s,
        5.472 + 0.136 * j,
        -5.451 - 0.208 * j,
        0.481,
        0.325,
        1.437 - j * 0.096,
        teal
      )
      p.cube((0.219 + 0.334 * j) * s, 5.474 + 0.136 * j, -6.116 - 0.156 * j, 0.226, honey, LIGHT)
    }
  p.glyph(star, 0, 5.309, 5.696, 0.186, 0.128, cream, LIGHT)
  p.glyph(star, 0, -0.316, 2.714, 0.095, 0.093, honey, NEON)
}

export function glider(p: Part) {
  helm(p)
  p.box(0, -0.421, 0, 1.204, 0.347, 2.146, teal, SOFT)
  for (let j = 0; j < 6; j++) {
    const w = 1.156 - 0.181 * j
    p.box(0, -0.249 + j * 0.039, 1.14 + j * 0.169, w, 0.318, 0.184, j === 0 ? brass : 0x47abcd)
    p.box(0, -0.38 + j * 0.039, 1.14 + j * 0.169, w * 0.83, 0.131, 0.184, cream)
    p.box(0, -0.39 + j * 0.032, -1.17 - j * 0.157, w, 0.133, 0.167, teal)
  }
  for (const s of [-1, 1]) {
    p.cube(s * 0.51, -0.172, 1.259, 0.146, indigo)
    p.cube(s * 0.575, -0.119, 1.289, 0.051, honey, LIGHT)
    for (let i = 0; i < 17; i++) {
      const u = i / 16,
        x = (0.586 + i * 0.173) * s
      const z = 0.041 - Math.pow(u, 1.267) * 1.019
      const y = -0.21 + 0.53 * u ** 2
      const span = 1.721 - u * 1.369
      p.box(x, y, z, 0.196, 0.143, span, u > 0.78 ? ruby : i % 3 ? 0x3e91b6 : violet, SOFT)
      p.box(x, y, z + span * 0.51, 0.212, 0.113, 0.113, i % 4 ? mint : honey, LIGHT)
      p.box(x, y, z - span * 0.51, 0.203, 0.096, 0.108, brass)
      if (i % 4 === 3) p.box(x, y - 0.028, z, 0.041, 0.194, span + 0.109, indigo)
    }
    for (let i = 0; i < 6; i++)
      p.box(
        (0.124 + i * 0.149) * s,
        -0.173 + 0.059 * i,
        -1.89 - 0.102 * i,
        0.174,
        0.136,
        0.469,
        i % 4 ? teal : mint
      )
  }
  p.glyph(star, 0, -0.216, -1.118, 0.083, 0.139, honey, NEON)
}
