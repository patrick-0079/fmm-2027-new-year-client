import { type Part, SOFT, LEAF, LIGHT, NEON, BEAM, cream, gold, snow, star } from './blocks.ts'
import { bloomClearance, nearTrail } from './bloom-plan.ts'
import { starWhale, FLIPPER } from './whale.ts'
import { flower } from './props.ts'
import { hearth, tentOffset } from './camp.ts'
import { seeded, clamp, smooth } from './rules.ts'
import { type Brick, tint } from './lighting.ts'

// A small voxel palette stored once in the meadow pack. Models occupy
// individual eight-unit cells in the palette, never in the playable world.
export const palette = [0xfff3dc, 0x8cd2ff, 0xada0f1, 0xffa6c1, 0xffd580, 0x8be0ce, 0xde90eb]
export const JELLY = 7,
  LAMB = 10,
  FACE = 11,
  ROCK = 12,
  SHELL = 13
export const CAMP = 18
export const SIDE = 16
export const arrival = { x: 8, z: 12.5 }
export function meadowKit(p: Part) {
  starWhale(p)
  for (const [i, c] of palette.entries()) {
    const q = p.at(i * 8, 0, 0)
    const h = [0.608, 0.664, 0.874, 0.544, 0.477, 0.694, 0.794][i]
    q.box(0, h * 0.492, 0, 0.048, h, 0.046, 0x496f61, LEAF)
    for (const s of [-1, 1]) {
      q.box(
        0.06 * s,
        h * (s === 1 ? 0.403 : 0.553),
        0,
        0.149,
        0.08,
        0.081,
        s === 1 ? 0x67a07a : 0x769863,
        LEAF
      )
      q.cube(0.114 * s, h * (s === 1 ? 0.482 : 0.633), 0, 0.081, 0x7ab17b, LEAF)
    }
    if (i === 2 || i === 6) {
      for (let k = 0; k < 4; k++) {
        const w = 0.171 - 0.019 * k
        q.box(k % 2 ? 0.043 : -0.044, h - 0.218 + k * 0.114, 0, w, 0.137, w, tint(c, 0.768 + 0.114 * k), SOFT)
      }
    } else if (i === 3 || i === 5) {
      q.box(0, h, 0, 0.207, 0.14, 0.199, c, SOFT)
      for (const s of [-1, 1]) q.box(s * 0.101, h + 0.079, 0, 0.079, 0.16, 0.147, tint(c, 1.099), SOFT)
      q.cube(0, h + 0.089, 0, 0.087, 0xf9d499)
    } else flower(q, 0, h, 0, i === 4 ? 0.086 : 0.103, c, i === 4)
  }
  for (const [i, c] of [0x78bdeb, 0xb6a1f7, 0xf4a5c8].entries()) {
    const q = p.at((JELLY + i) * 8, 0, 0)
    q.box(0, 0.297, 0, 0.447, 0.113, 0.432, 0xd9fbff, NEON)
    q.box(0, 0.186, 0, 0.632, 0.172, 0.604, tint(c, 1.21), NEON)
    q.box(0, 0.021, 0, 0.822, 0.233, 0.713, c, NEON)
    q.box(0, -0.107, 0, 0.853, 0.077, 0.781, tint(c, 0.832), NEON)
    for (let k = -2; k <= 2; k++) {
      const len = k % 2 ? 0.53 : 0.353
      q.box(k * 0.148, -0.154 - len / 2, Math.sin(k * 5) * 0.172, 0.081, len, 0.094, tint(c, 1.114), NEON)
      q.cube(k * 0.148, -0.143 - len, Math.sin(k * 5) * 0.172, 0.064, 0xd7f8fa, LIGHT)
    }
    for (const s of [-1, 1]) {
      q.box(0.153 * s, 0.034, 0.363, 0.057, 0.09, 0.036, 0x424267)
      q.box(0.238 * s, -0.012, 0.36, 0.073, 0.031, 0.017, 0xffced1, NEON)
    }
    q.glyph(star, -0.24, 0.181, 0.32, 0.023, 0.036, cream, LIGHT)
  }
  const lamb = p.at(LAMB * 8, 0, 0)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      lamb.box(0.221 * i, 0.261, 0.319 * j, 0.149, 0.51, 0.149, 0x705764, BEAM)
      lamb.box(0.239 * i, 0.567, 0.352 * j, 0.348, 0.293, 0.364, 0xf1e5d6, SOFT)
    }
  lamb.box(0, 0.728, 0, 0.861, 0.597, 1.118, cream, SOFT)
  lamb.box(0, 1.007, 0, 0.726, 0.264, 0.913, snow, SOFT)
  lamb.box(0, 0.717, -0.613, 0.263, 0.269, 0.224, cream)
  const face = p.at(FACE * 8, 0, 0)
  face.box(0, 0, 0, 0.59, 0.576, 0.492, 0xaf827b)
  face.box(0, 0.276, 0, 0.647, 0.21, 0.531, cream)
  face.box(0, -0.091, 0.251, 0.361, 0.21, 0.162, 0xf7ccbc)
  for (const i of [-1, 1]) {
    face.box(i * 0.374, 0.104, 0, 0.197, 0.193, 0.133, 0x916566)
    face.cube(i * 0.148, 0.042, 0.245, 0.077, 0x3a2a3c)
    face.cube(i * 0.071, -0.073, 0.337, 0.043, 0x735368)
  }
  face.cube(0, -0.324, 0.04, 0.155, gold)
  // A scallop embedded in a wind-worn cairn. Only the pearl glows.
  const shrine = p.at(SHELL * 8, 0, 0)
  shrine.box(0, 0.113, 0, 1.233, 0.469, 0.962, 0x687792)
  shrine.box(0.046, 0.433, -0.03, 0.938, 0.289, 0.813, 0x8797a9)
  shrine.box(0.046, 0.607, -0.03, 0.939, 0.104, 0.808, snow, 6)
  for (const k of [-1, 1]) {
    shrine.box(k * 0.522, 0.207, 0.135, 0.342, 0.386, 0.596, 0x8591a0)
    shrine.box(k * 0.528, 0.408, 0.133, 0.337, 0.075, 0.577, snow, 6)
  }
  for (let j = -4; j <= 4; j++) {
    const n = Math.abs(j),
      h = 0.674 - n * n * 0.019
    const q = shrine.at(0.085 * j, 0.668, -0.079 + n * 0.03)
    q.box(0, h / 2, 0, 0.085, h, 0.133, j % 2 ? 0xe7a1bc : 0xffc7d5, SOFT)
    q.cube(0, h, 0, 0.085, cream)
    q.box(0, 0.034, 0.143, 0.085, 0.057, 0.359, 0xf9a4b3)
  }
  shrine.cube(0, 0.833, 0.158, 0.211, 0xa3faff, LIGHT)
  shrine.box(0, 0.833, 0.164, 0.154, 0.279, 0.171, 0xdafaff, LIGHT)
  const rock = p.at(ROCK * 8, 0, 0)
  rock.box(0, 0.138, 0, 0.645, 0.439, 0.645, 0x65778c)
  rock.box(0, 0.375, 0, 0.639, 0.127, 0.642, 0xd8e4f3)
  rock.box(0.357, 0.086, 0.212, 0.383, 0.215, 0.393, 0x8a97a6)
}

export function catalog(bricks: Brick[]) {
  const groups = Array.from({ length: CAMP + 1 }, () => [] as Brick[])
  for (const b of bricks) {
    const i = b.x > (CAMP - 1) * 8 ? CAMP : Math.round(b.x / 8)
    groups[i].push({ ...b, x: b.x - 8 * i })
  }
  if (groups.some((g, i) => (i <= FLIPPER || i === CAMP) && g.length < 2)) throw Error('花海模型包不完整')
  return groups
}

function hash(x: number, z: number, seed: number) {
  // Include the high words as well as local coordinates. Distant hills do
  // not repeat when crossing a 32-bit chunk boundary.
  const high =
    Math.imul(Math.floor(x / 4294967296), 179426549) ^ Math.imul(Math.floor(z / 4294967296), 692017)
  let h = Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495) ^ seed ^ high
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return (h ^ (h >>> 16)) >>> 0
}

function noise(x: number, z: number, seed: number) {
  const i = Math.floor(x),
    j = Math.floor(z)
  let a = x - i,
    b = z - j
  a = a * a * (3 - 2 * a)
  b = b * b * (3 - 2 * b)
  const n = (u: number, v: number) => hash(u, v, seed) / 4294967296
  return ((1 - a) * n(i, j) + a * n(i + 1, j)) * (1 - b) + ((1 - a) * n(i, j + 1) + a * n(i + 1, j + 1)) * b
}

export function meadowHeight(x: number, z: number, seed: number) {
  const u = Math.floor(x) + 0.5,
    v = Math.floor(z) + 0.5
  const h =
    (noise(u / 56, v / 56, seed) - 0.5) * 5.4 +
    (noise(u / 25, v / 25, seed ^ 3027) - 0.5) * 1.459 +
    (noise(u / 12, v / 12, seed ^ 128) - 0.5) * 0.202
  const d = Math.hypot(u - 4.1, v - 9.31)
  if (d < 7.5) return 0
  // Keep the infinite field and distant seeds unchanged. The five fixed
  // sites meet their terrain at height zero, with a long smooth shoulder.
  const blend = Math.min(smooth(7.5, 29, d), smooth(0, 28, bloomClearance(u, v)))
  return Math.round((h * blend) / 0.156) * 0.156 || 0
}

export type Specimen = {
  kind: number
  x: number
  y: number
  z: number
  rotation: number
  scale: number
  phase: number
}
export type Cell = { x: number; y: number; z: number; grasses: number; frost: number; color: number }
export type ChunkData = {
  cells: Cell[]
  flowers: Specimen[]
  guests: Specimen[]
  wreath?: Specimen
  seed: number
}

export function grow(cx: number, cz: number, seed: number): ChunkData {
  const key = hash(cx, cz, seed ^ 5921),
    rnd = seeded(key),
    plants = seeded(key ^ 2307)
  const cells: Cell[] = [],
    flowers: Specimen[] = [],
    guests: Specimen[] = []
  const x0 = cx * SIDE,
    z0 = cz * SIDE,
    first = cx === 0 && cz === 0
  const sample = (kind: number, x: number, z: number, scale: number): Specimen => ({
    kind,
    x,
    z,
    y: meadowHeight(x0 + x, z0 + z, seed),
    rotation: rnd() * Math.PI * 2,
    scale,
    phase: rnd() * 6.28,
  })
  // The first shell is always reachable from camp. Beyond it, rare
  // cairns are tied to the chunk seed and do not consume a saved list.
  const relic =
    cx === 0 && cz === -1 ? { x: 8.5, z: 8.5 } : !first && key % 53 === 0 ? { x: 5.5, z: 6.5 } : null
  const wreath =
    !relic && (first || rnd() < 0.22)
      ? sample(20, first ? 8.668 : rnd() * 10 + 3, first ? 3.79 : rnd() * 10 + 3, 1)
      : undefined
  if (first || rnd() < 0.384) {
    const count = first || rnd() < 0.817 ? 1 : 2
    for (let j = 0; j < count; j++)
      guests.push(
        sample(
          JELLY + Math.floor(rnd() * 3),
          first ? 5.011 + rnd() * 1.167 : rnd() * 13 + 1.5,
          first ? 1 + rnd() * 2.4 : rnd() * 13 + 1.5,
          0.712 + rnd() * 0.496
        )
      )
  }
  if (first || rnd() < 0.163) {
    const x = first ? 11.85 + rnd() * 1.75 : rnd() * 9 + 3,
      z = first ? 2.81 + rnd() * 1.76 : rnd() * 9 + 3
    const count = first || rnd() < 0.733 ? 1 : 2
    for (let i = 0; i < count; i++) {
      if (wreath && Math.hypot(wreath.x - x, wreath.z - z) < 2.13) continue
      guests.push(sample(LAMB, x + 1.718 * i, z + 1.078 * i, 0.818 + rnd() * 0.176))
    }
  }
  if (!first && rnd() < 0.42) guests.push(sample(ROCK, 1 + 14 * rnd(), 1 + 14 * rnd(), 0.48 + rnd() * 0.835))
  for (let i = 0; i < SIDE; i++)
    for (let j = 0; j < SIDE; j++) {
      const x = x0 + i,
        z = z0 + j,
        y = meadowHeight(x, z, seed)
      const grove = noise(x / 9, z / 9, seed ^ 256)
      const wild = noise(x / 6, z / 6, seed ^ 718)
      const shade = clamp(noise(x / 14, z / 14, seed ^ 411), 0, 0.999)
      const color = Math.floor(shade * palette.length)
      const frost = clamp(0.48 + (grove - 0.5) * 1.412 + (plants() - 0.5) * 0.29, 0, 1)
      const clearing = Math.min(
        Math.hypot(x + 0.5 - hearth.x, z + 0.5 - hearth.z) - 3.173,
        Math.hypot(x + 0.5 - (hearth.x + tentOffset.x), z + 0.5 - (hearth.z + tentOffset.z)) - 4.04,
        Math.hypot(x + 0.5 - (hearth.x - 3.7), z + 0.5 - (hearth.z + 1.7)) - 2.26
      )
      const cover =
        smooth(0, 2.456, clearing) *
        (relic ? smooth(1.346, 2.437, Math.hypot(i + 0.5 - relic.x, j + 0.5 - relic.z)) : 1)
      const grasses = Math.round((2 + 6 * (1 - frost) + plants() * 2) * cover)
      cells.push({ x: i, y, z: j, grasses, frost, color })
      const n = Math.floor((0.031 + Math.pow(wild, 2.85) * 4.68 * (1 - frost * 0.66)) * cover + plants())
      for (let k = 0; k < n; k++) {
        const fx = i + plants(),
          fz = j + plants()
        if (relic && Math.hypot(fx - relic.x, fz - relic.z) < 2.032) continue
        if (wreath && Math.hypot(fx - wreath.x, fz - wreath.z) < 1.641) continue
        const kind = plants() < 0.79 ? color : Math.floor(plants() * 7)
        flowers.push(sample(kind, fx, fz, 0.705 + plants() * 0.59))
      }
    }
  if (wreath)
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7
      flowers.push(sample(i % 7, wreath.x + Math.cos(a) * 1.129, wreath.z + Math.sin(a) * 1.129, 1.163))
    }
  if (relic) guests.push({ ...sample(SHELL, relic.x, relic.z, 1), rotation: 0 })
  // Filter only after consuming the original random stream, preserving
  // the exact flower and guest choices on the rest of the same tile.
  const margin = (g: Specimen) => bloomClearance(x0 + g.x, z0 + g.z)
  const clear = (u: number, v: number) => bloomClearance(x0 + u, z0 + v)
  const nearby = Math.abs(cx) <= 2 && Math.abs(cz) <= 2
  if (nearby)
    for (const cell of cells) {
      const d = clear(cell.x + 0.5, cell.z + 0.5)
      if (d < 0.54 || nearTrail(x0 + cell.x + 0.5, z0 + cell.z + 0.5, 0.772)) cell.grasses = 0
    }
  const safeWreath =
    wreath &&
    (first || !nearby || (margin(wreath) > 1.7 && !nearTrail(x0 + wreath.x, z0 + wreath.z, 2.03))) &&
    Math.hypot(wreath.x + x0 - 3.422, wreath.z + z0 - 9.34) > 5.51
  const wildCount = flowers.length - (wreath ? 14 : 0)
  return {
    cells,
    flowers: nearby
      ? flowers.filter((g, i) =>
          i >= wildCount ? safeWreath : margin(g) > 0.037 && !nearTrail(x0 + g.x, z0 + g.z, 0.652)
        )
      : flowers,
    guests: guests.filter(
      (g) =>
        (!nearby || (margin(g) > 1.37 && (first || !nearTrail(x0 + g.x, z0 + g.z, 1.61)))) &&
        Math.hypot(g.x + x0 - 3.422, g.z + z0 - 9.34) > 5.39 &&
        (!relic || g.kind === SHELL || Math.hypot(g.x - relic.x, g.z - relic.z) > 2.27)
    ),
    wreath: safeWreath ? wreath : undefined,
    seed: key,
  }
}
