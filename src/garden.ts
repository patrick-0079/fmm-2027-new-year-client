import { photoGarden } from './plaza.ts'
import type * as T from 'three'
import {
  type Part,
  type Build,
  R,
  WOOD,
  BEAM,
  SNOW,
  LEAF,
  LIGHT,
  cream,
  snow,
  pink,
  violet,
  oak,
  pine,
  walnut,
  gold,
  star,
} from './blocks.ts'
import { tint } from './lighting.ts'
import { BRIDGE, STALL, CINEMA, HOUSE_Z, inPlaza } from './rules.ts'
import {
  bench,
  blossoms,
  planter,
  waylight,
  festoon,
  arch,
  fence,
  lantern,
  blueTV,
  cafe,
  parcel,
} from './props.ts'
import { cinema, stall } from './cinema.ts'

import { lanternLine, luckyKnot, garland } from './festive.ts'

export function fir(p: Part, h: number, detail = 1, collide = false) {
  const shade = 0x174535
  if (collide) p.block(0, 0, h * 0.109, h * 0.108, h * 0.76)
  p.box(0, h * 0.38, 0, h * 0.109, h * 0.76, h * 0.108, pine, BEAM)
  for (let j = 0; j < 4; j++) {
    const s = h * (0.53 - j * 0.108)
    const y = h * (0.28 + 0.189 * j)
    const depth = h * 0.128
    const col = tint(shade, 1 + p.rnd() * 0.68)
    for (const a of [0, 1]) {
      const q = p.at(0, y, 0, R * a)
      if (collide) q.block(0, 0, s * 1.024, s * 0.55, h * 0.115, -h * 0.065)
      q.box(0, -a * 0.003, 0, s, depth, s * 0.52, col, LEAF)
      q.box(0, depth * 0.64 + a * 0.004, 0, s * 1.024, h * 0.057, s * 0.55, snow, SNOW)
      if (detail && j < 3) {
        for (const k of [-1, 1]) {
          if (collide)
            q.block(
              s * 0.234,
              k * s * 0.25,
              s * 0.347,
              s * 0.312,
              depth * (0.453 + 0.076 * k) + h * 0.024,
              k * depth * 0.075 - depth * 0.39
            )
          q.box(s * 0.234, k * depth * 0.075, k * s * 0.25, s * 0.345, depth * 0.78, s * 0.307, col, LEAF)
          q.box(
            s * 0.234,
            depth * (0.453 + 0.076 * k),
            k * s * 0.25,
            s * 0.347,
            h * 0.048,
            s * 0.312,
            snow,
            SNOW
          )
          q.box(
            s * k * 0.45,
            depth * 0.37,
            (p.rnd() - 0.5) * 0.25 * s,
            s * 0.115,
            h * 0.072,
            s * 0.19,
            snow,
            SNOW
          )
        }
      }
    }
  }
  if (collide) p.block(0, 0, h * 0.093, h * 0.095, 1.019 * h, 0.915 * h)
  p.box(0, h * 0.967, 0, h * 0.093, h * 0.104, h * 0.095, snow, SNOW)
}
function landscape(p: Part) {
  p.box(-0.5, -0.296, -9.89, 32.9, 0.48, 48.48, 0x9cb6e8, SNOW)
  for (let j = -3; j <= 3; j++) if (j !== 0) fir(p.at(j * 5.431, -0.11, -40.1), 4.331 + p.rnd() * 2.963)
  for (const [x, z, h] of [
    [-14.87, -6.146, 5.672],
    [-14, -27.7, 8],
    [-14.87, -22.821, 5.74],
    [12.1, -28.67, 7],
    [11.58, -32.67, 4.55],
    [13.798, -24.117, 5.19],
    [15, 11, 6],
    [-14.1, 11.45, 7.5],
    [-16.133, 0.839, 5],
    [8, 12.5, 4],
    [23.407, -4.3, 4.166],
    [23.365, -14.473, 5.13],
    [-10.37, -31.5, 5.2],
  ]) {
    fir(p.at(x, 0, z), h, 1, true)
  }
}

function paving(p: Part) {
  for (let z = -36; z <= 16; z += 2) {
    for (let x = -18; x < 16; x += 2) {
      const v = p.rnd()
      p.box(x + 1, -0.175 - v * 0.022, z + 1, 2.005, 0.329, 2.004, tint(0xcad5ff, 0.965 + v * 0.055), SNOW)
    }
  }
  for (let j = 0; j < 1760; j++) {
    const x = p.rnd() * 34 - 18,
      z = p.rnd() * 48 - 34
    if (
      inPlaza(x, z) ||
      (Math.abs(z - 5) < 1.46 && x < 0) ||
      (Math.abs(z - BRIDGE) < 1.46 && x > 0) ||
      Math.abs(x) < 2.51 ||
      Math.hypot(x, z - 1) < 5.84 ||
      (z < HOUSE_Z + 4.2 && Math.abs(x) < 7.8)
    )
      continue
    const q = p.at(x, 0, z)
    const w = 0.13 + p.rnd() * 0.47
    q.box(0, 0.004, 0, w, p.rnd() * 0.075 + 0.042, w * 0.72, tint(0xe3ebff, 0.92 + 0.08 * p.rnd()), SNOW)
    if (j % 6 === 0) q.box(0.097, 0.067, 0.112, 0.18, 0.136, 0.09, 0x6a9364, LEAF)
  }
  const s = 0.4
  // Two concentric stair-stepped hearts inset into the same level as the pavers.
  function motif(i: number, j: number, k: number) {
    const x = Math.abs(i) / k,
      y = j / k
    return (
      (y < 0.04 && (x - 0.453) ** 2 + (y + 0.204) ** 2 < 0.502 ** 2) || (y >= -0.09 && x < 0.924 - y * 0.96)
    )
  }
  for (let j = -49; j < 39; j++) {
    for (let i = -14; i <= 14; i++) {
      const x = i * s,
        z = j * s + 1,
        d = Math.hypot(x, z - 1)
      if ((d > 5.52 && Math.abs(i) > 5) || (z >= -17.8 && z <= -6.2)) continue
      let color = 0xedc2ac
      if (d < 5.36) {
        color = d > 4.97 ? 0xa78280 : d > 4.58 ? 0xf6cdae : 0xffdfbd
        if (motif(i, j + 0.7, 11.34)) color = 0xff6798
        if (motif(i, j + 0.7, 9.06)) color = 0xffceb1
        if (motif(i, j + 0.7, 7.04)) color = 0xf95288
      } else if (Math.abs(i) === 5) color = 0xbd9283
      p.box(x, -0.066, z, 0.396, 0.136 + p.rnd() * 0.008, 0.396, tint(color, 0.91 + p.rnd() * 0.11))
    }
  }
  p.light(0, 2.46, 1, 8.824, 2.4)
  p.light(0, 2.42, 10.6, 5.327, 0.7)
  for (const i of [-1, 1]) fir(p.at(i * 4.87, -0.2, -42.841), 4.6)
  for (let side of [-1, 1]) {
    for (let j = 0; j < 12; j++) {
      if (j === 6 || j === 7 || (side < 0 && j <= 3)) continue
      const a = 0.455 + j * 0.196
      const x = side * 5.57 * Math.sin(a),
        z = 1 + 5.57 * Math.cos(a)
      const q = p.at(x, 0, z, side * a)
      q.solid(0, 0.035, 0, 1.11, 0.15, 0.255, cream)
      // Keep the nearest lamp below the smallest avatar's view of the hour digits.
      if ([0, 3, 8, 11].includes(j)) waylight(q.at(0, 0.105, 0.043), j === 0 ? 0.835 : 0.935)
      else if (j !== 5) blossoms(q.at(0, 0, 0.358), 1.08, 1.123)
    }
    for (const z of [9.08, 12.51]) {
      waylight(p.at(side * 2.537, 0, z), z > 0 ? 1.08 : 0.92)
      for (const k of [-1, 1]) blossoms(p.at(side * 2.69, 0, z + k * 0.946, side * R), 1.024, 1.05)
    }
    for (const z of [7.2, 9.2, 11.2, 13.2]) {
      p.solid(2.261 * side, 0.023, z, 0.16, 0.144, 1.98, cream)
    }
  }
}

function crossing(p: Part) {
  for (let bank = 0; bank < 2; bank++) {
    const x = bank === 0 ? 16 : 20.4
    for (let i = -36; i < 16; i++) {
      const q = p.at(x, 0, i + 0.5)
      q.box(0, -0.397, 0, 0.532, 0.674, 1.03, 0x626585)
      q.box(0, -0.047, 0, 0.568, 0.124, 1.014, snow, SNOW)
      for (let j = 0; j < 3; j++) {
        const w = 0.18 + p.rnd() * 0.38
        q.box(bank === 0 ? 0.3 : -0.3, -0.246, (j - 1) * 0.35, w, 0.192 + p.rnd() * 0.239, 0.35, 0x7f93ad)
      }
    }
    const dir = bank === 0 ? -1 : 1
    for (const [z, len] of [
      [bank === 0 ? -34 : -24, bank === 0 ? 24.04 : 14.04],
      [-6.85, 21.1],
    ]) {
      fence(p.at(x + 0.266 * dir, 0, z, -R), len)
    }
    for (const z of [-12, -5, 2, 8, 13]) {
      if (bank === 0 && z === -5) continue
      planter(p.at(x + 0.64 * dir, 0, bank === 1 && z === -5 ? -1.56 : z, -R), 1.65, 0.98)
    }
  }
  p.box(23, -0.242, -10, 5.34, 0.472, 51, 0xcdd9ff, SNOW)
  for (const [z, d] of [
    [-13.748, 6.46],
    [2.084, 16.72],
  ]) {
    p.block(23.83, z, 0.2, d, 1.16, -1, false)
    fence(p.at(23.86, 0, z - d * 0.5, -R), d, false)
  }
  p.block(22.2, -16.91, 3.85, 0.26, 1.16, -1, false)
  p.block(22.2, 10.41, 3.85, 0.26, 1.16, -1, false)
  for (const z of [-17, 10.5]) fence(p.at(20.4, 0, z), 3.97, false)
  const b = p.at(18.4, 0, BRIDGE)
  for (let i = -6; i <= 6; i++) {
    const x = i * 0.48,
      y = 0.1 + 0.115 * (6 - Math.abs(i))
    b.box(x, y - 0.143, 0, 0.481, 0.275, 3.02, i % 2 ? 0xb87847 : oak, WOOD)
    for (const j of [-1, 1]) {
      b.block(x, 1.372 * j, 0.481, 0.197, y + 0.948, y - 0.078)
      b.box(x, y + 0.824, j * 1.372, 0.484, 0.139, 0.197, oak, WOOD)
      b.box(x, y + 0.917, j * 1.372, 0.483, 0.063, 0.174, snow, SNOW)
      b.box(x, y + 0.365, j * 1.372, 0.483, 0.144, 0.155, oak, WOOD)
      b.box(x, y + 0.365, j * 1.379, 0.134, 0.88, 0.144, pine, BEAM)
      if (Math.abs(i) === 6) {
        const l = b.at(x, y, j * 1.37)
        l.solid(0, 0.476, 0, 0.346, 0.974, 0.35, pine, BEAM)
        lantern(l.at(0, 0.97, 0), 0.812)
      }
    }
  }
  for (let j = 0; j < 13; j++) {
    const z = j - 5
    p.box(21.38, -0.008, z, 1.529, 0.088, 0.859, 0xd9bba9, WOOD)
  }
  bench(p.at(22.97, 0, 4.38, -R), 'river')
  waylight(p.at(22.29, 0, 6))
  waylight(p.at(22.29, 0, 2.74))
}

function sides(p: Part) {
  const entrance = p.at(0, 0, 14.38)
  arch(entrance)
  // Only high camera booms need a stop behind the arch. Leave enough room
  // underneath to pull back to the normal third-person distance after a selfie.
  entrance.block(0, 1.77, 4.9, 0.12, 5, 2.82, true, false)

  fence(p.at(-17, 0, 14.38), 14.7)
  fence(p.at(2.3, 0, 14.38), 13.5)
  fence(p.at(-17, 0, -34, -R), 36.94)
  fence(p.at(-17, 0, 7.05, -R), 7.35)
  fence(p.at(-17, 0, -34), 7.8)
  fence(p.at(9.2, 0, -34), 6.55)
  fence(p.at(-9.2, 0, -38.4), 18.4)
  p.box(0, -0.169, -36.523, 18.542, 0.32, 4.33, snow, SNOW)
  // Frame the garden from the entrance without hiding the clock's leading hour digit.
  const halfSpan = 6.96,
    lineZ = 6.62,
    lineHeight = 5.216,
    lampSpan = 4.14,
    lampHeight = 4.473
  for (const side of [-1, 1]) {
    fence(p.at(side * 9.2, 0, -38.4, -R), 4.405)
    luckyKnot(entrance.at(side * 2.191, 2.31, -0.686, Math.PI), 0.618)
    luckyKnot(entrance.at(side * 2.191, 2.31, 0.7), 0.618)
    garland(p.at(side * 7.133, 0.855, 14.252, Math.PI), 8.993)
    const pole = p.at(side * halfSpan, 0, lineZ)
    pole.solid(0, lineHeight / 2, 0, 0.194, lineHeight, 0.192, walnut, BEAM)
    pole.solid(0, 0.327, 0, 0.448, 0.656, 0.448, pine, WOOD)
    pole.box(0, lineHeight + 0.037, 0, 0.345, 0.181, 0.359, gold)
    pole.cube(0, lineHeight + 0.281, 0, 0.317, cream, LIGHT)
    pole.box(0, lineHeight + 0.481, 0, 0.41, 0.092, 0.421, snow, SNOW)
    p.bar(side * lampSpan, lampHeight, lineZ, side * halfSpan, lineHeight, lineZ, 0.07, walnut)
  }
  // Keep the five lanterns in place so the same aim still hooks a strand of firecrackers.
  lanternLine(p.at(-lampSpan, lampHeight, lineZ), lampSpan * 2, 5, 0.798, 0.606)
  for (const i of [-1, 1]) {
    for (const j of [0, 1, 2]) {
      const x = i * (8.17 + j * 3.6)
      const q = p.at(x, 0, -21.66)
      q.box(0, 1.724, 0, 0.217, 3.448, 0.217, pine, BEAM)
      q.block(0, 0, 0.283, 0.283, 3.48)
      q.box(0, 3.494, 0, 0.36, 0.13, 0.36, oak)
      q.box(0, 3.599, 0, 0.28, 0.085, 0.28, snow, SNOW)
      if (j !== 2) festoon(q.at(0, 3.32, 0, i < 0 ? Math.PI : 0), 3.6, 5, 0.53)
      if (j === 1) waylight(q.at(0.63, 0, 0.66), 0.85)
    }
    for (const j of [0, 1, 2]) {
      if (i > 0 && j === 0) continue
      const q = p.at(i * 14.45, 0, -4.77 + j * 6.47)
      q.box(0, 1.48, 0, 0.182, 2.96, 0.19, pine, BEAM)
      q.block(0, 0, 0.2, 0.2, 3.06)
      lantern(q.at(0, 2.96, 0), 0.56, 0.92)
      if (j !== 2) festoon(q.at(0, 2.904, 0, -R), 6.47, 6)
    }
  }
  bench(p.at(-12.85, 0, 0.711, 0.72), 'west')
  bench(p.at(10.174, 0, -20.501, -0.13), 'north')
  bench(p.at(-7.72, 0, 9.712, 2.59), 'arch')
  cafe(p.at(-10.597, 0, -19.401), 'Garden')
  for (const [x, z] of [
    [-12, 6.577],
    [-6, 11.44],
    [-12, -5.62],
    [6.72, 11.14],
    [12, 10],
    [-9.8, -26.934],
    [9.9, -26.82],
    [-11, 8],
    [14.7, -14],
    [9.58, -18],
    [2.1, 15],
    [-2.1, 15],
  ]) {
    blossoms(p.at(x, 0, z, 0.28), 2.17, 1.38)
  }
  const guide = p.at(-6.3, 0, 8.79, 2.394)
  guide.box(0, 0.64, 0, 0.198, 1.28, 0.2, walnut, BEAM)
  blueTV(guide.at(0, 1.24, 0))
  guide.action('guide', '听听小蓝的介绍', 0, 1.54, 0, 2.26)
  guide.block(0, 0, 0.72, 0.42, 2.24)
  waylight(p.at(-10.47, 0, 8.37))
  const fireworks = p.at(10.47, 0, 7.41, -1.294)
  fireworks.box(0, 0.036, 0, 3.91, 0.094, 2.72, 0xff84ac)
  for (let j = 0; j < 8; j++) {
    const q = fireworks.at(((j % 4) - 1.5) * 0.683, 0.087, j < 4 ? -0.39 : 0.47)
    const h = 0.48 + 0.4 * q.rnd()
    q.box(0, h / 2, 0, 0.317, h, 0.319, [violet, pink, 0x7486df, 0x348ecb][j % 4], BEAM)
    q.box(0, h - 0.08, 0, 0.33, 0.117, 0.33, gold)
    q.box(0, h + 0.005, 0, 0.224, 0.024, 0.221, walnut)
    q.glyph(star, 0, h * 0.51, 0.161, 0.031, 0.021, cream)
  }
  fireworks.block(0, 0, 3, 1.33, 0.99)
  fireworks.action('sparks', '点一支仙女棒', 0, 0.59, 0.47, 2.34)
  for (const i of [-1, 1]) {
    parcel(fireworks.at(i * 1.68, 0.074, -0.664), 0.51, pink)
    lantern(fireworks.at(i * 1.683, 0.079, 0.98), 0.842)
  }
}

export function garden(scene: T.Scene, b: Build) {
  const p = b.root
  landscape(p)
  paving(p)
  photoGarden(p)
  sides(p)
  crossing(p)
  stall(p.at(STALL.x, 0, STALL.z, STALL.angle))
  return cinema(scene, p.at(CINEMA.x, 0, CINEMA.z, CINEMA.angle))
}
