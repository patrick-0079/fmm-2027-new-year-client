import type * as T from 'three'
import {
  type Part,
  type Build,
  WOOD,
  BEAM,
  SNOW,
  LEAF,
  SOFT,
  CHECK,
  GINGHAM,
  LIGHT,
  R,
  snow,
  oak,
  pine,
  walnut,
  gold,
  cream,
  pink,
  violet,
  heart,
  star,
} from './blocks.ts'
import { festoon, lantern, planter, blossoms, waylight, bouquet, flower, parcel, balloon } from './props.ts'
import { balustrade, paperLamp, luckyKnot, garland, stairs, year, cinnabar } from './festive.ts'
import { painting, library, readingNook, skyRug } from './home-decor.ts'
import { FLOOR, LOFT, THIRD, HOUSE_Z } from './rules.ts'
import { tint } from './lighting.ts'
import { Screen } from './cinema.ts'

function windowFrame(q: Part, w: number, h: number) {
  q.block(0, 0.055, w + 0.315, 0.302, h / 2 + 0.159, -h / 2 - 0.159)
  q.box(0, 0, 0, w + 0.31, h + 0.31, 0.19, pine, WOOD)
  q.box(0, 0, 0.112, w, h, 0.063, 0xffdf69, LIGHT)
  for (let j = 0; j < 24; j++) {
    q.box(
      (q.rnd() - 0.5) * (w - 0.16),
      (q.rnd() - 0.5) * (h - 0.14),
      0.154,
      0.094,
      0.112,
      0.018,
      q.rnd() > 0.4 ? 0xfff8b7 : gold,
      LIGHT
    )
  }
  q.box(0, 0, 0.209, 0.098, h, 0.102, walnut, BEAM)
  q.box(0, 0, 0.207, w, 0.107, 0.115, walnut, WOOD)
  q.box(0, -h * 0.5 - 0.143, 0.049, w + 0.53, 0.122, 0.466, oak, WOOD)
  q.glow(0, 0, 0.242, w * 2.9, 0.54)
  q.light(0, 0, 0.521, 3.56, 2.3)
}

function gable(p: Part, n: number, step: number, depth: number) {
  const wall = 0xffd29c
  for (let i = -n; i <= n; i++) {
    const h = (n - Math.abs(i)) * step * 0.934,
      z = -(depth * 0.5)
    const q = p.at(i * step, 0, 0)
    q.solid(0, h * 0.5 - 0.206, z, step, h + 0.488, depth, wall, BEAM)
    q.solid(0, h - 0.054, 0.01, step, step * 1.43, 0.32, walnut, BEAM)
    q.solid(0, h + 0.065, 0.187, step + 0.011, step * 1.15, 0.165, cream, BEAM)
    q.block(0, z + 0.118, step + 0.008, depth + 0.51, h + 0.54, h + 0.126)
    q.box(0, h + 0.273, z + 0.113, step + 0.005, 0.293, depth + 0.47, 0x7552a7, WOOD)
    q.box(0, h + 0.472, z + 0.118, step + 0.008, 0.136, depth + 0.51, snow, SNOW)
    if (Math.abs(i) % 2 === 0) q.box(0, h + 0.429, 0.392, step * 0.754, 0.192, 0.086, snow, SNOW)
  }
  p.box(0, 0.517 * (n * step - 0.36), 0.064, 0.14, n * step - 0.406, 0.106, oak, BEAM)
}

function roof(p: Part) {
  for (const side of [-1, 1]) {
    for (let j = 0; j < 17; j++) {
      const y = 3.762 + (16 - j) * 0.227,
        z = -6.476 + (j + 0.5) * 0.432 * side
      // Combine the overlapping row of tiles, leaving the roof hollow underneath.
      p.block(0, z + 0.024 * side, 16.79, 0.513, y + 0.236, y - 0.17)
      p.box(0, y, z, 16.72, 0.34, 0.451, 0x755198, WOOD)
      for (let i = 0; i < 27; i++) {
        const x = (i - 13) * 0.622
        const col = [0x8564c1, 0x9c72c6, 0x714aab, 0x9466bb][Math.floor(p.rnd() * 4)]
        p.box(x, y + 0.101, z + side * 0.06, 0.621, 0.27, 0.476, col)
        if (p.rnd() > 0.61 || j < 2 || j === 16) {
          p.solid(x, y + 0.277, z, 0.624, 0.111, 0.462, snow, SNOW)
        }
        if (j === 16) p.solid(x, y + 0.226, z + 0.219 * side, 0.59, 0.216 * p.rnd() + 0.1, 0.17, snow, SNOW)
      }
      for (const i of [-1, 1]) {
        // The west gable opens onto the switchback gallery under the ridge.
        if (i < 0 && j < 5) continue
        const q = p.at(7.727 * i, 0, z)
        q.solid(0, (y + 3.18) / 2, 0, 0.172, y - 3.17, 0.433, 0xe4ad80, BEAM)
        q.box(0.217 * i, y - 0.139, 0, 0.454, 0.245, 0.441, cream, WOOD)
      }
    }
    p.solid(0, 3.63, -6.476 + side * 7.297, 16.739, 0.269, 0.39, 0xe1996c, WOOD)
    p.solid(0, 3.389, -6.476 + side * 7.297, 16.739, 0.252, 0.324, pine, WOOD)
    for (let i = -11; i <= 11; i++)
      p.solid(i * 0.68, 3.23, -6.476 + side * 6.95, 0.164, 0.227, 0.854, walnut, WOOD)
  }
  gable(p.at(0, 3.767, 1.23), 8, 0.339, 3.17)
  windowFrame(p.at(0, 4.58, 1.34), 1.19, 1.325)
  for (const i of [-1, 1]) {
    const q = p.at(i * 4.032, 4.552, 0.014)
    q.solid(0, -0.442, -0.88, 1.88, 1.47, 1.858, 0xf7bc8d, BEAM)
    gable(q, 5, 0.222, 1.96)
    windowFrame(q.at(0, -0.073, 0.103), 0.874, 0.917)
  }
  const flue = p.at(-4.68, 5.873, -6.211)
  for (let j = 0; j < 7; j++) {
    flue.box(0, j * 0.267, 0, 1.01, 0.258, 0.914, j % 2 ? 0xa76556 : 0x884e51)
    flue.box(((j % 2) - 0.5) * 0.396, j * 0.267, 0.458, 0.029, 0.262, 0.012, 0x5b3b52)
  }
  flue.block(0, 0, 1.01, 0.914, 1.731, -0.129)
  flue.block(0, 0, 1.286, 1.247, 2.019, 1.66)
  flue.box(0, 1.779, 0, 1.238, 0.237, 1.173, 0x693d53)
  flue.box(0, 1.947, 0, 1.286, 0.143, 1.247, snow, SNOW)
}

function entrance(p: Part) {
  p.box(0, -FLOOR / 2 - 0.023, -5.63, 15.59, FLOOR, 14.68, 0x967367)
  p.block(0, -5.63, 15.59, 14.68, 0, -FLOOR)
  for (let j = 0; j < 7; j++) {
    p.box(0, -FLOOR + (j + 0.93) * 0.08, 3.975 - j * 0.35, 4, 0.16 * (j + 1), 0.357, 0xe4b398)
    p.box(0, -FLOOR + (j + 1) * 0.16, 3.994 - j * 0.35, 4.023, 0.046, 0.369, cream)
  }
  for (let j = 0; j < 6; j++)
    p.box(0, -0.065, 0.153 + j * 0.292, 15.62, 0.13, 0.289, j % 2 ? 0xefbd93 : 0xfbcda9, WOOD)
  for (const side of [-1, 1]) {
    p.block(side * 4.89, 1.626, 5.83, 0.194, 0.85, -FLOOR)
    p.block(side * 7.693, -6.478, 0.307, 12.98, THIRD + 3.7, -FLOOR)
    p.block(side * 2.1, 2.954, 0.223, 2.58, 0.34, -FLOOR)
    p.block(side * 4.46, -0.051, 6.678, 0.346, LOFT)
    p.box(side * 4.464, LOFT / 2, -0.086, 6.683, LOFT, 0.317, 0xffdbb3, BEAM)
    p.box(side * 4.464, 0.433, 0.127, 6.664, 0.83, 0.153, 0xcb8862, WOOD)
    p.box(side * 4.464, 0.923, 0.153, 6.664, 0.117, 0.2, oak, WOOD)
    for (const x of [1.18, 2.504, 5.622, 7.55]) {
      p.solid(side * x, LOFT / 2, 0.134, 0.238, LOFT, 0.361, pine, BEAM)
      p.box(side * x, 3.172, 0.124, 0.42, 0.317, 0.46, walnut, WOOD)
    }
    const door = p.at(1.12 * side, 0, 0.192, side * -1.235)
    door.box(0.505 * side, 1.339, 0, 1.048, 2.687, 0.127, oak, BEAM)
    for (const y of [0.659, 1.97]) {
      door.box(0.505 * side, y, 0, 0.823, 1.08, 0.167, pine, WOOD)
      door.box(0.505 * side, y, 0, 0.63, 0.901, 0.188, 0xca7e43, BEAM)
    }
    door.box(0.874 * side, 1.233, 0, 0.143, 0.142, 0.35, gold)
    door.block(0.505 * side, 0, 1.024, 0.158, 2.692)
    const pane = p.at(side * 3.98, 1.94, 0.21)
    windowFrame(pane, 1.3, 1.34)
    planter(p.at(side * 3.98, 0.732, 0.5), 2.114, 1.06)
    for (const x of [1.861, 5.816]) {
      const q = p.at(x * side, 2.029, 0.62)
      q.box(0, 1.063, 0, 0.08, 0.73, 0.096, walnut, BEAM)
      lantern(q, 0.89)
    }
    const rail = p.at(side * 4.883, 0, 1.529)
    rail.box(0, 0.798, 0, 5.617, 0.156, 0.24, cream, WOOD)
    rail.box(0, 0.181, 0, 5.617, 0.146, 0.184, 0xffddb2, WOOD)
    for (let i = -8; i <= 8; i++) rail.box(i * 0.324, 0.474, 0, 0.128, 0.58, 0.127, 0xffdeb9, BEAM)
    for (const x of [2.062, 5.847, 7.578]) {
      const post = p.at(side * x, 0, 1.52)
      post.solid(0, 0.514, 0, 0.341, 1.043, 0.343, cream)
      post.box(0, 1.035, 0, 0.437, 0.158, 0.464, snow, SNOW)
      if (x > 4) lantern(post.at(0, 1.114, 0), 0.83)
    }
    const q = p.at(side * 3.946, -FLOOR, 2.339)
    q.box(0, 0.331, 0, 3.583, 0.663, 1.45, 0xb88774)
    blossoms(q.at(0, 0.628, 0), 3.48, 1.57)
    planter(q.at(0, 0, 1.059), 3.53, 1.153)
    q.block(0, 0.463, 3.596, 2.231, 1.368)
    waylight(p.at(side * 2.252, -FLOOR, 4.086), 0.873)
    luckyKnot(p.at(side * 6.56, 2.358, 0.218), 1.055)
    for (let j = 0; j < 7; j++) {
      const v = p.at(side * 5.98, j * 0.474, 0.382)
      blossoms(v, 0.596, 0.913)
    }
  }
  p.solid(0, 3.665, 0.027, 2.319, 1.951, 0.467, pine, WOOD)
  p.solid(0, 4.271, 0.84, 16.34, 0.351, 1.922, 0x86589a, WOOD)
  p.solid(0, 4.481, 0.87, 16.413, 0.126, 1.923, snow, SNOW)
  p.box(0, 3.62, 0.29, 2.39, 1.047, 0.144, 0x992f41, WOOD)
  for (const side of [-1, 1]) p.box(0, 3.62 + side * 0.476, 0.375, 2.442, 0.073, 0.052, gold)
  year(p.at(0, 3.64, 0.391), 0.087)
  garland(p.at(0, 4.207, 1.813), 15.78)
  for (const k of [-1, 1]) {
    paperLamp(p.at(k * 1.811, 3.47, 1.514), 1.063)
    paperLamp(p.at(k * 6.673, 3.48, 1.5), 1.115)
  }
  p.light(0, 1.883, -0.817, 4.97, 2.43)
  p.light(0, 1.165, 1.587, 3.5, 1.448)
  p.glow(0, 1.316, 0.02, 4.92, 0.296)
}

function tallWindow(p: Part, width: number, height: number, upper = false) {
  // Real apertures preserve the moon and fireworks on all three floors.
  for (const side of [-1, 1]) {
    const curtain = p.at(side * (width / 2 - 0.17), 0, 0.282)
    for (let j = 0; j < 16; j++) {
      const w = 0.52 + Math.abs(j - 6) * 0.079
      curtain.box(
        -side * w * 0.42,
        ((j - 7.5) * height) / 16,
        0,
        w,
        height / 16 + 0.005,
        0.158,
        upper ? 0x867bca : 0xe86c93,
        GINGHAM
      )
      curtain.box(
        -side * w * 0.778,
        ((j - 7.5) * height) / 16,
        0.055,
        0.132,
        height / 16 + 0.006,
        0.143,
        upper ? violet : pink,
        GINGHAM
      )
    }
    curtain.solid(-side * 0.19, -height * 0.091, 0.027, 0.816, 0.184, 0.316, 0xa04063, SOFT)
    curtain.glyph(heart, -side * 0.19, -height * 0.091, 0.209, 0.033, 0.047, gold, LIGHT)
    p.solid((side * width) / 2, 0, 0, 0.214, height, 0.388, pine, BEAM)
    p.box(0, (side * height) / 2, 0, width + 0.426, 0.182, 0.563, oak, WOOD)
    p.box(side * width * 0.245, 0, 0, 0.092, height, 0.107, pine, BEAM)
  }
  p.box(0, height * 0.249, 0, width, 0.093, 0.109, pine, WOOD)
  festoon(p.at(-width / 2, height * 0.51, 0.327), width, 11, 0.407, true)
  if (!upper)
    for (const k of [-1, 1]) planter(p.at(k * 2.22, -height / 2 + 0.078, 0.264), 1.282, 0.826, false)
}

function shell(p: Part) {
  // Oak parquet, a tall foyer, and an open void over the tea table.
  for (let j = 0; j < 36; j++)
    for (let i = -3; i <= 3; i++) {
      p.box(
        i * 2.219,
        -0.061,
        -0.18 - j * 0.36,
        2.211,
        0.122,
        0.355,
        tint(0xcb875d, 0.896 + 0.161 * p.rnd()),
        WOOD
      )
    }
  const height = THIRD + 3.67
  for (const side of [-1, 1]) {
    const wall = p.at(7.686 * side, 0, -6.478, -side * R)
    wall.box(0, height / 2, 0, 12.98, height, 0.254, cream, BEAM)
    wall.box(0, 0.53, 0.135, 12.978, 1.08, 0.122, 0xbd7750, BEAM)
    for (const y of [0.176, 1.081, 4.351, 5.576, 7.73, THIRD + 0.91, THIRD + 3.1])
      wall.box(0, y, 0.162, 13, 0.18, 0.186, oak, WOOD)
    for (let j = -2; j <= 2; j++) wall.solid(j * 3.114, height / 2, 0.195, 0.188, height, 0.211, pine, BEAM)
    for (const y of [2.35, 6.536, THIRD + 1.878])
      for (const z of [-2.07, -6.433, -10.704]) {
        windowFrame(p.at(7.823 * side, y, z, side * R), 1.748, 1.768)
      }
    // The stair wall has recessed panels so the railing stays clear.
    if (side < 0) for (const z of [-3.083, -7.945]) windowFrame(p.at(7.54 * side, 2.657, z, R), 1.517, 1.933)
    for (const level of [0, LOFT, THIRD]) {
      const rear = p.at(0, level, -12.813)
      const h = level === 0 ? LOFT : level === LOFT ? THIRD - LOFT : 3.84
      rear.box(side * 5.533, h / 2, 0, 4.535, h, 0.299, 0xffd7ae, BEAM)
      rear.box(side * 5.533, 0.558, 0.148, 4.535, 1.116, 0.167, oak, WOOD)
      for (const x of [3.442, 7.172]) rear.box(side * x, h / 2, 0.158, 0.247, h, 0.202, pine, BEAM)
      festoon(rear.at(side * 5.358 - 1.813, h - 0.58, 0.414), 3.626, 6, 0.524, true)
    }
    for (const level of [LOFT, THIRD]) {
      const front = p.at(side * 4.436, level, -0.063)
      const h = level === LOFT ? THIRD - LOFT : 3.637
      front.box(0, h / 2, 0, 6.676, h, 0.311, 0xffd8ac, BEAM)
      for (const x of [-3.2, 0, 3.2]) front.box(x, h / 2, 0.181, 0.198, h, 0.212, pine, BEAM)
      if (level === LOFT) {
        windowFrame(front.at(0.82 * side, 1.72, 0.175), 1.517, 1.862)
        planter(front.at(0.82 * side, 0.279, 0.469), 2.15, 0.827)
        luckyKnot(front.at(-1.944 * side, 1.736, 0.279), 0.916)
      } else {
        for (const x of [1.524, -1.524]) windowFrame(front.at(x, 1.745, 0.175), 1.416, 1.58)
        paperLamp(front.at(0, 1.722, 0.654), 0.982)
        front.solid(0, 2.78, 0.643, 0.054, 0.79, 0.054, walnut, BEAM)
      }
    }
    for (const z of [-1.323, -8.846]) {
      const q = p.at(side * 3.381, 0, z)
      if (side > 0) continue
      q.solid(0, 2.186, 0, 0.264, 4.403, 0.268, pine, BEAM)
      for (const y of [0.214, 4.057]) q.box(0, y, 0, 0.435, 0.43, 0.445, oak, WOOD)
    }
  }
  p.block(0, -0.067, 15.56, 0.324, height, LOFT)
  for (const level of [LOFT, THIRD]) {
    p.box(0, 1.966 + level, -0.1, 2.33, 3.962, 0.309, cream, BEAM)
    windowFrame(p.at(0, level + 1.857, 0.184), 1.847, 1.689)
    garland(p.at(0, level + 0.872, 0.51), 2.421)
  }
  // A snow-capped string course separates the gallery from the top floor.
  p.solid(0, THIRD - 0.32, 0.459, 16.064, 0.22, 1.119, 0x9263a3, WOOD)
  p.solid(0, THIRD - 0.162, 0.473, 16.076, 0.11, 1.14, snow, SNOW)
  festoon(p.at(-7.745, THIRD - 0.398, 1.08), 15.49, 24, 0.47, true)
  p.block(0, -12.815, 15.588, 0.341, THIRD + 3.93, -FLOOR)
  for (const level of [0, LOFT, THIRD]) {
    const h = level === 0 ? LOFT : level === LOFT ? THIRD - LOFT : 3.84
    const q = p.at(0, level, -12.795)
    q.box(0, 0.369, 0, 6.636, 0.778, 0.327, oak, WOOD)
    q.solid(0, 0.791, 0.054, 6.791, 0.147, 0.68, 0xd6936b, WOOD)
    q.box(0, h - 0.248, 0, 6.73, 0.503, 0.398, 0xb66845, WOOD)
    tallWindow(q.at(0, (h + 0.31) * 0.5, 0), 6.58, h - 1.326, level > 0)
  }
  for (const y of [4.4, THIRD - 0.224, THIRD + 3.284]) {
    p.solid(0, y, 0.136, 15.789, 0.268, 0.379, walnut, WOOD)
    p.solid(0, y, -12.955, 15.781, 0.297, 0.43, pine, WOOD)
    for (const s of [-1, 1]) p.box(s * 7.78, y, -6.43, 0.34, 0.322, 13.24, pine, WOOD)
  }
  // Exposed ceiling beams above the upper floor.
  for (let i = 0; i < 6; i++) {
    const q = p.at(0, THIRD + 3.326, -0.541 - 2.369 * i)
    q.solid(0, 0, 0, 15.377, 0.222, 0.255, pine, WOOD)
    if (i % 2 === 1) {
      festoon(q.at(-7.261, -0.135, 0.104), 14.522, 20, 0.664, true)
      // Stop the bed camera on the near side of the hanging pennants.
      q.block(0, 0.104, 14.522, 0.05, -0.11, -1.24, true, false)
    }
  }
  p.light(0, 3.781, -5.21, 8.231, 1.825)
  p.light(-4.354, 2.711, -9.167, 5.872, 1.386)
  p.light(4.218, 2.531, -6.961, 5.478, 1.655)
  p.light(-0.445, 3.226, -1.857, 5.018, 1.43)
  p.light(-4.764, 6.876, -4.789, 5.313, 2.344)
  p.light(0, 6.914, -11.434, 6.872, 1.987)
  p.light(5.993, 7.077, -10.825, 4.913, 1.643)
  p.light(0, LOFT + 2.44, -1.54, 6.3, 1.61)
  p.light(4.95, LOFT + 2.3, -4.38, 5.27, 1.58)
}

function floor(q: Part, left: number, right: number, back: number, front: number) {
  const w = right - left,
    d = front - back,
    mid = (left + right) / 2
  q.solid(mid, -0.206, (front + back) * 0.5, w, 0.412, d, 0xa66949, WOOD)
  const n = Math.ceil(d / 0.366)
  for (let j = 0; j < n; j++) {
    q.box(
      mid,
      0.001,
      back + (d * (j + 0.5)) / n,
      w,
      0.022,
      d / n - 0.005,
      j % 3 === 0 ? 0xd89364 : 0xe2a976,
      WOOD
    )
  }
  q.box(mid, -0.261, front, w, 0.31, 0.197, pine, WOOD)
}

function upperFloor(p: Part) {
  const q = p.at(0, LOFT, 0)
  floor(q, -7.704, 7.704, -12.949, -9.684)
  floor(q, -7.704, -3.219, -9.684, -0.02)
  floor(q, -3.219, 4.736, -2.223, -0.02)
  floor(q, 3.049, 4.74, -9.684, -2.223)
  balustrade(q.at(-3.246, 0, -5.926, R), 7.504, true)
  balustrade(q.at(-0.113, 0, -9.726), 6.216, true)
  balustrade(q.at(-0.113, 0, -2.176, Math.PI), 6.216)
  balustrade(q.at(3.084, 0, -5.926, -R), 7.436)
  balustrade(q.at(4.709, 0, -4.784, R), 9.192)
  for (const x of [-3.286, 3.886]) {
    paperLamp(q.at(x, -1.129, -9.491), 0.834)
    q.box(x, -0.641, -9.49, 0.049, 0.496, 0.05, walnut)
  }
  stairs(p.at(6.105, 0, -1.704), 21, 7.98, 2.646, -1)
  const start = p.at(4.843, 0, -1.801)
  start.solid(0, 0.627, 0, 0.236, 1.25, 0.241, pine, BEAM)
  lantern(start.at(0, 1.255, 0), 0.737)
  start.box(0, 1.013, 0.153, 0.71, 0.383, 0.091, cinnabar)
  start.glyph(['..#..', '.###.', '#####', '..#..', '..#..'], 0, 1.015, 0.217, 0.062, 0.058, cream, LIGHT)

  // The west flight returns towards the front of the house. Keep all of
  // the gallery landings free, including the turns at both stairheads.
  stairs(q.at(-6.105, 0, -9.9, Math.PI), 18, 7.2, 2.646, -1)
  painting(q.at(-5.27, 1.875, -12.39), 0)
  painting(q.at(5.27, 1.875, -12.39), 1)
  for (const i of [-1, 0, 1]) painting(q.at(i * 3.296, 1.766, -0.333, Math.PI), i + 2)
  painting(q.at(-7.317, 1.755, -1.823, R), 1, 0.88)
  painting(q.at(7.319, 1.944, -11.209, -R), 0, 0.89)
  // Two small prints follow the slope without encroaching on the steps.
  for (const t of [0.25, 0.69])
    painting(q.at(-7.32, 1.68 + 3.96 * t, -9.9 + t * 7.2, R), t < 0.5 ? 3 : 2, 0.72)
  // A tall hanging star mobile leaves a double-height sightline from the doorway.
  for (let i = -2; i <= 2; i++) {
    const h = 5.79 + 0.53 * Math.sin(i * 2.135)
    const a = p.at(i * 1.013, h, -5.269 - Math.cos(i * 1.846) * 0.636)
    a.box(0, (7.981 - h) / 2, 0, 0.035, 7.981 - h, 0.036, gold)
    a.glyph(star, 0, 0, 0, i === 0 ? 0.19 : 0.116, 0.179, 0xffdc89, LIGHT)
    const w = i === 0 ? 1.222 : 0.756
    a.block(0, 0, w, 0.179, w / 2, -w / 2)
    a.glow(0, 0.052, 0, 2.369, 0.218)
  }
}

function bedroom(q: Part) {
  // The only opening hugs the west wall. The entire centre is load-bearing.
  floor(q, -4.78, 7.704, -12.949, -0.02)
  floor(q, -7.704, -4.78, -12.949, -8.7)
  floor(q, -7.704, -4.78, -2.7, -0.02)
  balustrade(q.at(-4.764, 0, -5.712, -R), 6.028, true)
  balustrade(q.at(-6.08, 0, -8.731), 2.652)
  bed(q.at(4.51, 0, -10.011))
  const night = q.at(2.531, 0, -11.61)
  drawers(night, 1, 0.839, 1.015, 1)
  lamp(night.at(0, 0.856, 0), 0.828)
  windowFrame(q.at(7.52, 1.919, -9.822, -R), 1.828, 1.555)
  windowFrame(q.at(7.52, 1.919, -3.776, -R), 1.828, 1.555)
  const cabinet = q.at(4.964, 0, -0.974, Math.PI)
  cabinet.solid(0, 1.309, 0, 3.261, 2.618, 1.132, pine, WOOD)
  for (let k = -1; k <= 1; k++) {
    const c = cabinet.at(1.026 * k, 1.309, 0.604)
    c.block(0, 0.045, 0.979, 0.199, 1.17, -1.17)
    c.box(0, 0, 0, 0.961, 2.334, 0.091, 0xcc8057, BEAM)
    c.box(0, 0, 0.058, 0.753, 2.05, 0.058, k ? 0x864556 : 0x8e689d, SOFT)
    c.box(0.211, 0, 0.12, 0.102, 0.27, 0.093, gold)
    c.glyph(k ? heart : star, 0, 0.563, 0.128, 0.065, 0.065, k ? pink : cream, LIGHT)
  }
  garland(cabinet.at(0, 2.544, 0.634), 3.293, false)
  cabinet.action('wardrobe', '打开三楼衣橱', 0, 1.455, 0.793, 2.175)
  const chest = q.at(0.227, 0, -0.943, Math.PI)
  drawers(chest, 2.976, 0.893, 0.846, 3)
  bouquet(chest.at(-0.964, 0.902, 0), 0.846)
  lamp(chest.at(1.014, 0.902, 0), 0.861)
  chest.solid(0, 1.17, 0, 0.851, 0.592, 0.074, pine, WOOD)
  chest.box(0, 1.172, 0.06, 0.717, 0.474, 0.075, cinnabar)
  year(chest.at(0, 1.173, 0.112), 0.025)
  chest.action('memory', '翻看阁楼里的日历', 0, 1.124, 0.582, 1.874)

  desk(q.at(0, 0, -11.693), true)
  library(q.at(-3.395, 0, -11.981))
  readingNook(q.at(6.58, 0, -5.249, -R))
  skyRug(q.at(0.057, 0, -5.953))
  painting(q.at(4.59, 2.457, -12.378), 2, 0.786)
  painting(q.at(-3.61, 1.825, -0.366, Math.PI), 0)
  for (const x of [-3.385, 2.534]) {
    q.light(x, 2.606, -6.519, 6.919, 1.952)
    q.light(x, 2.178, -1.808, 5.302, 1.36)
  }
  q.light(-4.6, 2.063, -10.559, 5.443, 1.834)
  q.light(5.3, 2.135, -9.446, 5.295, 1.29)
}

function parlour(p: Part) {
  const hearth = p.at(4.322, 0, -11.777)
  hearth.solid(0, 1.313, -0.156, 2.714, 2.626, 0.859, 0x85444b)
  for (const k of [-1, 1])
    for (let j = 0; j < 6; j++)
      hearth.solid(k * 1.113, 0.228 + j * 0.421, 0.294, 0.53, 0.408, 0.635, j % 2 ? 0xb45c51 : 0x9b4843)
  hearth.solid(0, 0.145, 0.585, 2.942, 0.289, 0.847, 0x93505a)
  hearth.box(0, 1.117, 0.321, 1.701, 1.796, 0.106, 0x3a2335)
  hearth.solid(0, 2.084, 0.326, 1.728, 0.475, 0.544, 0xa86657)
  hearth.solid(0, 2.597, 0.192, 3.113, 0.186, 1.306, oak, WOOD)
  hearth.glyph(heart, 0, 2.087, 0.632, 0.058, 0.107, 0xffb458, LIGHT)
  for (const k of [-1, 1]) lantern(hearth.at(k * 1.125, 2.683, 0.216), 0.74)
  for (let i = -2; i <= 2; i++) {
    const h = 0.742 + Math.cos(i * 2.422) * 0.242
    hearth.box(0.26 * i, 0.552 + h / 2, 0.53, 0.257, h, 0.216, 0xff6e31, LIGHT)
    hearth.box(0.26 * i, 0.452 + h * 0.331, 0.624, 0.241, h * 0.762, 0.197, 0xffc246, LIGHT)
    hearth.box(0.283 * i, 0.464, 0.808, 0.247, 0.277, 0.53, pine, WOOD)
  }
  hearth.block(0, 0.761, 1.711, 0.47, 1.531, 0)
  hearth.glow(0, 0.973, 0.684, 3.833, 0.446)
  hearth.light(0, 1.144, 1.232, 5.273, 2.724)
  garland(hearth.at(0, 2.504, 0.866), 3.13, false)
  luckyKnot(hearth.at(0, 3.571, -0.219), 0.635)
  const couch = p.at(3.464, 0, -6.971, -R)
  couch.solid(0, 0.353, 0, 3.437, 0.71, 1.345, 0xb84e6c, SOFT)
  couch.solid(0, 0.943, -0.568, 3.379, 0.862, 0.349, 0xc55775, SOFT)
  for (let i = -1; i <= 1; i++) {
    couch.solid(i, 0.719, 0.099, 0.961, 0.181, 0.954, 0xf3989f, SOFT)
    couch.solid(i, 1.135, -0.316, 0.875, 0.617, 0.248, i === 0 ? cream : pink, GINGHAM)
    couch.glyph(heart, i, 1.144, -0.172, 0.061, 0.062, i ? cream : cinnabar)
  }
  for (const k of [-1, 1]) couch.solid(1.67 * k, 0.683, 0.038, 0.313, 0.678, 1.278, 0x973f57, SOFT)
  couch.action('benchSofa', '坐进软沙发', 0, 0.798, 0.27, 1.923)
  const tree = p.at(-5.059, 0, -2.652)
  tree.solid(0, 0.342, 0, 0.641, 0.685, 0.644, walnut, BEAM)
  for (let j = 0; j < 6; j++) {
    const w = 1.836 - j * 0.281,
      y = 0.791 + 0.457 * j
    tree.box(0, y, 0, w, 0.493, w * 0.758, j % 2 ? 0x428467 : 0x396b55, LEAF)
    tree.box(0, y + 0.031, 0, w * 0.762, 0.485, w, 0x3b775f, LEAF)
    tree.block(0, 0, w * 0.901, w * 0.901, y + 0.265, y - 0.248)
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      tree.cube(
        Math.sin(a) * w * 0.473,
        y + 0.147 * Math.cos(a),
        Math.cos(a) * w * 0.471,
        0.144,
        [0xff6365, gold, 0xffdb93, pink][(j + k) % 4],
        LIGHT
      )
    }
  }
  tree.glyph(star, 0, 3.624, 0, 0.107, 0.215, gold, LIGHT)
  tree.glow(0, 3.648, 0.21, 2.568, 0.392)
  tree.light(0, 1.657, 0.527, 3.357, 1.681)
}
export function cottage(scene: T.Scene, b: Build) {
  const p = b.root.at(0, FLOOR, HOUSE_Z)
  entrance(p)
  shell(p)
  roof(p.at(0, THIRD, 0))
  bedroom(p.at(0, THIRD, 0))
  upperFloor(p)
  parlour(p)
  return furniture(scene, p)
}

function drawers(p: Part, w: number, h: number, d: number, n = 2) {
  p.box(0, h * 0.505, 0, w * 0.948, h * 0.892, d * 0.921, pine, BEAM)
  p.box(0, h - 0.049, 0, w, 0.101, d, 0xd79a6a, WOOD)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) p.box(i * w * 0.42, 0.125, j * d * 0.388, 0.121, 0.25, 0.112, walnut, BEAM)
  for (let j = 0; j < n; j++) {
    const x = ((j + 0.5) / n - 0.5) * w * 0.912
    p.box(x, h * 0.554, d * 0.473, (w * 0.884) / n, h * 0.582, 0.091, oak, WOOD)
    p.glyph(heart, x, h * 0.578, d * 0.541, 0.027, 0.074, pink)
  }
  p.block(0, 0, w, d, h)
}
function lamp(p: Part, s: number) {
  p.block(0, 0, 0.547 * s, 0.56 * s, 1.024 * s, 0)
  p.box(0, 0.058 * s, 0, 0.42 * s, 0.109 * s, 0.42 * s, oak)
  p.box(0, 0.324 * s, 0, 0.083 * s, 0.53 * s, 0.083 * s, gold)
  for (let j = 0; j < 4; j++) {
    const w = (0.66 - 0.077 * j) * s
    p.box(0, (0.542 + j * 0.127) * s, 0, w, 0.131 * s, w, j === 0 ? gold : 0xffe587, LIGHT)
  }
  p.light(0, 0.717 * s, 0, 3.15, 1.793)
  p.glow(0, 0.734 * s, 0, 1.95 * s, 0.581)
}

function television(scene: T.Scene, p: Part) {
  drawers(p, 2.293, 0.884, 1.193)
  const crt = p.at(-0.253, 1.039, 0)
  for (const i of [-1, 1]) {
    crt.box(i * 0.542, -0.04, 0, 0.162, 0.232, 0.493, walnut)
    crt.bar(i * 0.08, 1.053, 0, i * 0.353, 1.49, 0, 0.049, 0x403350)
    crt.cube(i * 0.353, 1.499, 0, 0.104, 0x9086a1)
  }
  crt.box(0, 0.548, -0.188, 1.362, 0.958, 0.828, 0xcb527d, BEAM)
  crt.box(0, 0.553, 0.215, 1.582, 1.163, 0.49, 0xf96289, SOFT)
  crt.box(0, 0.549, 0.458, 1.513, 1.061, 0.088, 0xff91aa, SOFT)
  crt.box(-0.091, 0.559, 0.51, 1.156, 0.923, 0.074, 0x503455, SOFT)
  for (let j = 0; j < 5; j++) crt.cube(0.614, 0.198 + j * 0.183, 0.542, 0.09, j === 1 ? pink : 0x593864)
  crt.block(0, 0, 1.584, 1.04, 1.355, -0.15)
  crt.glow(-0.123, 0.557, 0.561, 1.974, 0.285, 0x755bff)
  crt.action('tv', '看看粉色电视', 0, 0.52, 0.607, 1.89)
  bouquet(p.at(0.861, 0.89, 0.24), 0.768)
  return typeof document === 'undefined'
    ? null
    : new Screen(scene, crt.at(-0.091, 0.559, 0.552), 1.072, 0.824, true)
}

function bed(p: Part) {
  p.box(0, 0.397, 0, 2.425, 0.399, 4.426, 0xfad4ab, WOOD)
  p.box(0, 0.683, 0, 2.32, 0.252, 4.38, cream, SOFT)
  p.box(0, 0.814, 0.561, 2.399, 0.207, 3.182, 0x9861da, CHECK)
  p.box(0, 0.93, -0.937, 2.436, 0.133, 0.297, cream)
  for (let j = -6; j <= 6; j++) {
    const h = 1.739 - 0.078 * Math.abs(j)
    p.box(j * 0.179, h / 2, -2.163, 0.178, h, 0.156, 0xffd8ab, BEAM)
    p.box(j * 0.179, h, -2.163, 0.18, 0.095, 0.2, cream)
  }
  for (const i of [-1, 1]) {
    p.box(i * 1.194, 0.671, 0.632, 0.077, 0.432, 3.063, 0xa365da, CHECK)
    p.box(i * 1.195, 0.466, 0.632, 0.102, 0.081, 3.074, cream)
    p.box(i * 0.516, 1.089, -1.773, 1.003, 0.673, 0.476, i === 1 ? violet : cream, SOFT)
    for (const j of [-1, 1]) {
      const h = j > 0 ? 1.073 : 1.625
      p.box(i * 1.173, h / 2, j * 2.138, 0.15, h, 0.16, cream, BEAM)
      p.cube(i * 1.173, h, j * 2.138, 0.222, 0xffdaac)
    }
  }
  p.box(0, 0.668, 2.191, 2.247, 0.435, 0.147, 0xffd9b4, WOOD)
  p.glyph(heart, -0.388, 1.123, -1.439, 0.113, 0.352, 0x67bdef)
  for (const i of [-1, 1])
    p.glyph(['.#.', '###', '.#.'], -0.388 + i * 0.147, 1.172, -1.252, 0.037, 0.041, cream)
  const bunny = p.at(0.46, 0.812, -1.312)
  bunny.block(0, 0, 0.432, 0.323, 0.793, 0.187)
  p.block(-0.388, -1.439, 0.791, 0.363, 1.419, 0.818)
  bunny.box(0, 0.152, 0, 0.342, 0.307, 0.239, cream, SOFT)
  bunny.box(0, 0.413, 0, 0.421, 0.309, 0.3, cream, SOFT)
  bunny.cube(0, 0.361, 0.161, 0.052, pink)
  for (const i of [-1, 1]) {
    bunny.cube(i * 0.091, 0.427, 0.162, 0.047, 0x53354a)
    bunny.box(i * 0.114, 0.653, 0, 0.11, 0.243, 0.112, cream)
    bunny.box(i * 0.114, 0.655, 0.058, 0.054, 0.166, 0.015, pink)
    bunny.cube(i * 0.137, 0.067, 0.159, 0.128, cream)
  }
  p.block(0, 0, 2.412, 4.43, 1.045)
  p.block(0, -1.946, 2.409, 0.596, 1.762, 0.87)
  p.action('bunny', '抱抱小兔子', 0.46, 1.16, -1.309, 2.293)
  p.action('bed', '躺在床上', 0, 0.918, 0.396, 2.46)
}

function rug(p: Part) {
  for (let i = -18; i <= 18; i++) {
    const z = i * 0.149
    const w = 2 * Math.round(Math.sqrt(18.8 ** 2 - i * i) * 1.247) * 0.149
    p.box(0, 0.025, z, w, 0.052, 0.149, violet)
    if (w > 1 && Math.abs(i) < 18) p.box(0, 0.044, z, w - 0.318, 0.05, 0.149, cream, SOFT)
  }
  for (let j = 0; j < 88; j++) {
    const a = (j / 88) * Math.PI * 2,
      x = 2.819 * Math.sin(a),
      z = 2.185 * Math.cos(a)
    if (j % 4 === 0) flower(p, x, 0.097, z, 0.102, j % 8 ? pink : violet, true)
    else p.box(x, 0.076, z, 0.219, 0.019, 0.071, 0x92a453, LEAF, a)
  }
  for (const i of [-1, 1]) {
    for (const k of [-1, 1]) {
      p.box(k * 0.263, 0.119, i * 2.177, 0.368, 0.044, 0.243, 0xae64ca, SOFT)
      p.box(k * 0.283, 0.141, i * 2.177, 0.194, 0.036, 0.077, violet, SOFT)
      p.box(k * 0.175, 0.128, i * 2.382, 0.147, 0.051, 0.317, 0xaa69cf, SOFT, k * i * 0.51)
    }
    p.box(0, 0.125, i * 2.178, 0.208, 0.084, 0.207, violet)
  }
}
function tea(p: Part) {
  rug(p)
  const q = p.at(0.392, 0, 0)
  for (let j = -4; j <= 4; j++) {
    const w = 2.39 - 0.13 * Math.max(0, Math.abs(j) - 1) ** 1.362
    q.box(0, 0.482, j * 0.204, w, 0.194, 0.204, j % 2 ? oak : 0xbf7a42, WOOD)
    q.box(0, 0.587, j * 0.101, 0.987 - 0.019 * j * j, 0.028, 0.102, cream)
  }
  for (const i of [-1, 1]) {
    for (const k of [-1, 1]) q.box(i * 0.747, 0.238, k * 0.451, 0.194, 0.421, 0.18, pine, BEAM)
    const m = q.at(i * 0.791, 0.582, 0.112, i * 0.15)
    const c = i === 1 ? pink : violet
    m.block(0, 0, 0.336, 0.313, 0.315, 0)
    m.box(0, 0.155, 0, 0.294, 0.311, 0.294, c, SOFT)
    m.glyph(heart, 0, 0.162, 0.151, 0.023, 0.028, cream)
    m.box(0, 0.312, 0, 0.234, 0.02, 0.232, walnut)
    m.box(i * 0.204, 0.155, 0, 0.14, 0.198, 0.068, c)
    m.box(i * 0.209, 0.155, 0, 0.073, 0.106, 0.076, cream)
  }
  for (let j = 0; j < 4; j++) {
    const c = j % 2 ? cream : 0xe19857
    q.box(0, 0.661 + 0.081 * j, 0.162, 0.713, 0.084, 0.487, c)
    q.box(0, 0.662 + 0.081 * j, 0.162, 0.478, 0.084, 0.713, c)
    q.box(0, 0.663 + 0.081 * j, 0.162, 0.607, 0.084, 0.604, c)
  }
  for (let j = 0; j < 6; j++) {
    const a = (j * Math.PI) / 3
    q.cube(Math.cos(a) * 0.216, 0.993, 0.161 + Math.sin(a) * 0.218, 0.123, 0xff395e)
    q.cube(Math.cos(a) * 0.216, 1.069, 0.16 + Math.sin(a) * 0.218, 0.063, 0x65974c)
  }
  bouquet(q.at(0.091, 0.582, -0.524), 1.043)
  q.block(0, 0, 2.31, 1.667, 0.599)
  q.block(0, 0.158, 0.722, 0.732, 1.074, 0.57)
  q.action('cake', '尝一口草莓蛋糕', 0, 0.914, 0.264, 1.884)
  p.action('fox', '摸摸小狐狸', -1.204, 0.29, 0.471, 1.58)
  p.block(-1.204, 0.471, 0.713, 0.535, 0.425, 0.022, false)
}

function desk(p: Part, study = false) {
  p.box(0, 0.94, 0, 2.88, 0.132, 1.081, 0xd08b57, WOOD)
  for (const i of [-1, 1]) drawers(p.at(i * 1.028, 0, 0), 0.728, 0.9, 0.961, 1)
  lamp(p.at(-0.991, 1.008, -0.147), 0.93)
  bouquet(p.at(1.02, 1.008, -0.177), 0.878)
  for (let j = -1; j <= 1; j++) {
    const l = p.at(j * 0.51, 1.026, j % 2 ? 0.185 : -0.21, j * 0.22 + 0.14)
    l.box(0, 0, 0, 0.418, 0.036, 0.315, cream)
    l.box(0, 0.019, 0, 0.401, 0.014, 0.035, pink)
    l.box(0, 0.029, 0, 0.069, 0.027, 0.073, 0xf32b58)
  }
  p.block(0, 0, 2.87, 1.05, 1.071)
  const chair = p.at(0.163, 0, 1.003)
  chair.box(0, 0.559, 0, 0.777, 0.109, 0.722, oak, WOOD)
  chair.box(0, 0.68, 0, 0.755, 0.143, 0.733, violet, GINGHAM)
  chair.box(0, 1.157, 0.29, 0.784, 0.35, 0.132, oak, WOOD)
  for (const i of [-1, 1]) {
    chair.box(0.313 * i, 0.587, 0.302, 0.092, 1.174, 0.12, pine)
    chair.box(0.313 * i, 0.275, -0.304, 0.092, 0.55, 0.12, pine)
  }
  chair.block(0, 0, 0.78, 0.711, 0.755)
  chair.block(0, 0.29, 0.793, 0.139, 1.336, 0.75)
  chair
    .at(0, 0, 0, Math.PI)
    .action(study ? 'benchStudy' : 'benchDesk', study ? '坐在月窗前' : '坐到书桌前', 0, 0.763, 0.033, 1.245)
  p.action(study ? 'diary' : 'letter', study ? '翻开星空手记' : '读桌上的信', 0, 1.12, 0.489, 2.087)
}

function furniture(scene: T.Scene, p: Part) {
  const tv = television(scene, p.at(-5.283, 0, -11.973))
  desk(p.at(-6.889, 0, -5.424, R))
  tea(p.at(0, 0, -4.964))
  for (const [x, z, s] of [
    [3.2, -1.086, 0.656],
    [4, -1.136, 0.91],
    [2.84, -1.96, 0.628],
    [4.11, -2.082, 0.425],
    [3.578, -1.913, 0.48],
  ]) {
    const q = p.at(x, 0, z - 1.816)
    parcel(q, s, s > 0.8 ? cream : s > 0.6 ? violet : 0xff76ab, s > 0.8 ? pink : cream)
    q.block(0, 0, s, s, s * 1.16)
  }
  p.action('gift', '拆一份新年礼物', 3.59, 0.55, -3.455, 2.082)
  bouquet(p.at(2.852, 0, -4.534), 1.33)
  for (let i = 0; i < 3; i++)
    balloon(
      p.at(-4.97 + i * 0.61, 1.97 - i * 0.281, -1.075),
      [pink, violet, cream][i],
      1.03,
      1.529 - i * 0.281
    )
  p.block(-4.309, -1.087, 1.994, 0.732, 2.364)
  festiveDoor(p)
  return tv
}
function festiveDoor(p: Part) {
  for (let s of [-1, 1]) {
    const q = p.at(s * 4.436, 0, -0.366, Math.PI)
    q.solid(0, 1.88, 0, 0.205, 3.76, 0.181, pine, BEAM)
    festoon(q.at(-2.08, 3.27, 0.261), 4.16, 7, 0.47, true)
    q.solid(s * 3.21, 1.597, 0, 0.21, 3.223, 0.285, oak, BEAM)
    q.solid(0, 0.442, 0, 6.529, 0.792, 0.114, oak, WOOD)
  }
}
