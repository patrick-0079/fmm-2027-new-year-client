import { type Part, LIGHT, SNOW, BEAM, WOOD, R, cream, gold, oak, snow, star } from './blocks.ts'
import { bayPaving, canalBridges, harbourBridges } from './bay-plan.ts'
import { type Motion, deciduous } from './district.ts'
import { board, brass, flight, lamp, pendant, railing, teal, woodBridge } from './bay-kit.ts'
import { tint } from './lighting.ts'
import { festoon, bench } from './props.ts'

// Divide the banks before tiling them. No hidden full-size slab beneath
// the water and the ground uses the engine's single-face geometry batches.
function tiles(p: Part, x0: number, z0: number, x1: number, z1: number) {
  const n = Math.ceil(z1 - z0),
    dz = (z1 - z0) / n
  for (let x = x0 + 0.5; x < x1; x++)
    for (let j = 0; j < n; j++) {
      const z = z0 + (j + 0.5) * dz
      const paved = bayPaving(x, z)
      const wood = z >= 114 || (z >= 91.5 && (Math.abs(x + 23.5) < 5 || Math.abs(x - 28.5) < 5))
      const shade = wood
        ? j % 2
          ? 0xc58656
          : 0xb4764e
        : paved
          ? z >= 92
            ? 0xf3d1ac
            : x > 31 && z >= 47
              ? 0xc29a8b
              : x < -18
                ? 0xd2b0a1
                : 0xe7bd92
          : 0xd3dff9
      p.box(x, -0.103, z, 1, 0.206, dz, tint(shade, 0.944 + p.rnd() * 0.106), wood ? WOOD : paved ? 0 : SNOW)
      if (!wood && !paved && p.rnd() < 0.132)
        p.box(x, 0.006, z, 0.12 + p.rnd() * 0.52, 0.047, 0.224, snow, SNOW)
      if (paved && !wood && j % 2 === 0)
        p.box(x - 0.48, 0.002, z, 0.021, 0.005, dz, 0.5 === Math.abs(x) ? 0xfce0bb : 0xcd9e80)
    }
}

function water(p: Part, x0: number, z0: number, x1: number, z1: number) {
  const w = x1 - x0,
    d = z1 - z0
  p.box(x0 + w / 2, -0.67, z0 + d / 2, w, 0.55, d, 0x28789e)
  for (let i = 0; i < w * d * (z0 > 116 ? 0.136 : 0.56); i++) {
    const x = x0 + 0.4 + p.rnd() * (w - 0.8),
      z = z0 + 0.4 + p.rnd() * (d - 0.8)
    p.box(
      x,
      -0.393 + p.rnd() * 0.032,
      z,
      0.12 + (z0 > 116 ? 1.864 : 0.95) * p.rnd(),
      0.028,
      0.06 + 0.086 * p.rnd(),
      i % 7 ? 0x68bdd8 : 0x81dce4,
      i % 7 ? 0 : LIGHT
    )
  }
}
function edge(p: Part, x0: number, z0: number, x1: number, z1: number) {
  const w = Math.hypot(x1 - x0, z1 - z0)
  const q = p.at((x0 + x1) / 2, 0, (z0 + z1) / 2, Math.atan2(z0 - z1, x1 - x0))
  const park = x0 === 56 && x1 === 56
  if (park && z0 === 20) {
    // Butt into the 38 cm north sill instead of crossing its midpoint.
    q.box(0.095, -0.294, 0, w - 0.19, 0.765, 0.38, 0x7a6170)
    q.block(0, 0, w, 0.38, -0.294 + 0.765 / 2, -0.294 - 0.765 / 2)
  } else q.solid(0, -0.294, 0, w, 0.765, 0.38, 0x7a6170)
  q.box(0, 0.102, 0, w, 0.132, 0.41, cream)
  // The park already draws a taller railing on this eastern stone sill.
  // Keep the town's guard volume even before the park has loaded.
  if (park) q.block(0, 0, w, 0.174, 1.1, 0, false)
  else railing(q, w, teal, true, 1.1, x1 === 56 && z1 === 20 ? -0.162 : 0)
}
function fence(
  p: Part,
  x: number,
  z: number,
  start: number,
  end: number,
  cuts: [number, number][],
  alongZ = false
) {
  let a = start
  for (const [b, next] of [...cuts, [end, end]]) {
    if (b > a) {
      if (alongZ) edge(p, x, z + a, x, z + b)
      else edge(p, x + a, z, x + b, z)
    }
    a = next
  }
}
function canal(m: Motion, p: Part) {
  water(p, 26, 20, 31, 117)
  water(p, -56, 86.5, 26, 91.5)
  water(p, -26, 91.5, -21, 117)
  const cuts = canalBridges.map<[number, number]>((z) => [z - 2.3, z + 2.3])
  const lower: [number, number][] = [[105.7, 110.3]]
  fence(p, 26, 0, 20, 86.5, cuts, true)
  fence(p, 31, 0, 20, 117, [...cuts, ...lower], true)
  fence(p, 26, 0, 91.5, 117, lower, true)
  for (const z of [...canalBridges, 108]) woodBridge(p.at(28.5, 0.08, z, R), 5, 4.6)
  const fields = harbourBridges.map<[number, number]>((x) => [
    x - (x === 0 ? 3.8 : 2.3),
    x + (x === 0 ? 3.8 : 2.3),
  ])
  fence(p, 0, 86.5, -56, 26, [[-44, -41], ...fields])
  fence(p, 0, 91.5, -56, -26, [fields[0], [-35, -32]])
  fence(p, 0, 91.5, -21, 26, fields.slice(1))
  for (const x of [-21, -26]) fence(p, x, 0, 91.5, 117, [[101.7, 106.3]], true)
  woodBridge(p.at(-23.5, 0.08, 104, R), 5, 4.6)
  woodBridge(p.at(21, 0.08, 89), 5, 4.6)
  woodBridge(p.at(0, 0.08, 89), 5, 7.6)
  // A low footway winds beneath the 3 m arch. It can also be entered
  // from the dressing-room side, without jumping or crouching.
  const arch = p.at(-38, 0, 89)
  woodBridge(arch.at(0, 3, 0), 5, 4.6)
  for (const z of [-2.5, 2.5]) edge(arch, -2.3, z, 2.3, z)
  for (const side of [-1, 1]) {
    const q = arch.at(0, 0, side * 7.6, side < 0 ? Math.PI : 0)
    if (side < 0) flight(q, 15, 5.1, 4.6, 0.2, 1)
    for (let j = 0; j < (side < 0 ? 15 : 0); j++) {
      const r = q.at(-2.24, j * 0.2 + 0.2, -0.17 - 0.34 * j)
      r.solid(0, 0.475, 0, 0.14, 0.95, 0.12, teal, BEAM, false)
      r.box(0, 0.97, 0, 0.154, 0.097, 0.348, brass)
    }
    for (const k of [-1, 1]) q.solid(k * 2.119, 1.358, -4.934, 0.3, 2.719, 0.32, teal, BEAM)
    q.light(0, 1.8, -5.4, 4, 1.2)
    q.at(0, 0, -5.16).box(0, 2.673, 0, 4.58, 0.17, 0.22, brass)
    const path = arch.at(0, 0, 0, side > 0 ? Math.PI : 0)
    path.solid(-4.5, -0.134, -1.8, 3, 0.406, 1.4, oak, WOOD)
    edge(path, -6, -2.5, -6, 1.1)
    edge(path, -3, -2.5, -3, -1.1)
    edge(path, -3, -1.1, 6, -1.1)
    lamp(path.at(-5.26, 0.07, -0.53))
    bench(path.at(-4.28, 0.07, 0.62, Math.PI), 'Pier' + side)
  }
  // South landing leads straight into the upstairs theatre boxes.
  flight(p.at(-38, 3, 91.5, Math.PI), 5, 1.74, 4.6, 0.2092, 1)
  p.solid(-36.14, 3.912, 94.314, 8.316, 0.268, 2.338, teal, WOOD)
  railing(p.at(-33.859, 4.046, 93.227), 3.638)
  railing(p.at(-40.241, 4.046, 94.311, R), 2.276)
  railing(p.at(-32.07, 4.046, 94.311, R), 2.276)
  arch.solid(0, -0.134, 0, 12, 0.406, 2.2, oak, WOOD)
  for (let i = -17; i <= 17; i++)
    arch.box(i * 0.343, 0.055, 0, 0.335, 0.048, 2.2, i % 2 ? 0xac6045 : 0xc88553, WOOD)
  board(m, p.at(-42.5, 2.96, 86.46, Math.PI), '后台小径', 2.43)
  for (const x of [-43.87, -41.13]) p.solid(x, 1.559, 86.46, 0.123, 3.117, 0.151, teal, BEAM)
  for (const x of [-3.66, 3.66]) {
    lamp(p.at(x, 0.076, 86.5))
    lamp(p.at(x, 0.076, 91.5))
  }
}

// Main junctions carry paired lanterns and ribbons. Shorter amber lights
// pick out the market bridges. The southern view stays clear of overhead wires.
function standards(p: Part) {
  for (const [x, z, angle] of [
    [3.87, 32.34, 0.34],
    [-17, 63.8, 1.26],
    [12.34, 65.4, -0.53],
    [-5.87, 84.11, -0.7],
    [36.8, 45.34, -R],
  ]) {
    const q = p.at(x, 0, z, angle)
    q.solid(0, 2.069, 0, 0.178, 4.138, 0.175, teal, BEAM)
    q.solid(0, 0.356, 0, 0.342, 0.716, 0.355, brass)
    q.solid(0, 3.923, 0, 2.201, 0.138, 0.193, teal, WOOD)
    q.box(0, 4.037, 0, 2.261, 0.101, 0.225, snow, SNOW)
    q.glyph(star, 0, 4.443, 0, 0.11, 0.164, gold, LIGHT)
    for (const k of [-1, 1]) {
      pendant(q.at(k * 0.847, 3.87, 0), 0.24, k > 0 ? 0xff5749 : 0xffae52, 4.58)
      q.box(0, 2.616, k * 0.121, 0.274, 1.622, 0.065, 0xc83347)
      q.box(0, 1.923, k * 0.123, 0.285, 0.096, 0.068, 0xffc878, LIGHT)
    }
    q.light(0, 1.625, 0, 4.87, 1.17)
  }
  for (const z of canalBridges) {
    for (const side of [-1, 1]) {
      const rail = p.at(28.5, 0.08, z + 2.238 * side)
      for (let j = -4; j <= 4; j++) {
        const h = 0.751 + 0.215 * Math.cos((j * Math.PI) / 2)
        rail.box(j * 0.541, h, 0.121 * side, 0.181, 0.172, 0.196, j % 3 === 1 ? 0xff5251 : 0xffcd7b, LIGHT)
      }
      rail.light(0, 0.832, 0, 3.809, 1.135)
    }
  }
}

export function bayGround(m: Motion, p: Part) {
  tiles(p, -56, 20, 26, 86.5)
  tiles(p, 31, 20, 56, 117)
  tiles(p, -56, 91.5, -26, 117)
  tiles(p, -21, 91.5, 26, 117)
  canal(m, p)
  fence(p, 0, 20, -56, 56, [
    [-36.16, -31.84],
    [-2.12, 2.12],
    [31.84, 36.16],
  ])
  fence(
    p,
    56,
    0,
    20,
    117,
    [
      [39, 45],
      [83, 89],
      [105, 111],
    ],
    true
  )
  edge(p, -56, 20, -56, 117)
  fence(p, 0, 117, -56, 56, [
    [-20.25, -15.75],
    [20, 26],
  ])
  standards(p)
  for (const [x, z] of [
    [-6, 30],
    [-12, 35],
    [-13.3, 40],
    [-15, 55],
    [-19, 67],
    [-30, 68],
    [-31, 78],
    [-11, 80],
    [6.6, 31],
    [8.4, 40],
    [19.8, 58],
    [22, 66],
    [32, 23],
    [32.1, 44],
    [38.2, 58],
    [33, 70],
    [37, 79],
    [52, 83],
    [31.75, 99],
    [34, 112],
    [55, 115],
    [-29, 97],
    [-29, 110],
    [-52, 115],
    [-49, 84],
  ])
    lamp(p.at(x, 0, z))
  for (const [x, z] of [
    [-13, 44],
    [-30, 65],
    [-24, 76],
    [-21, 79],
    [-28, 84],
    [-52, 83],
    [-53, 59],
    [-54, 48],
    [8, 26],
    [8, 35],
    [17, 57],
    [20, 63],
    [53, 37],
    [54, 66],
    [53, 81],
    [50, 111],
    [40, 113],
    [-54, 95],
    [-54, 110],
    [-28, 94],
    [-28, 114],
  ]) {
    deciduous(p.at(x, 0, z), 4.25 + p.rnd() * 1.59, p.rnd() < 0.6 ? 0xed96a3 : 0xeaae70, false)
  }
  festoon(p.at(-12, 2.95, 35), 5.86, 9, 0.442, true)
  lamp(p.at(-6.14, 0, 35))
}
