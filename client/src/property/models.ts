import * as T from 'three'
import { Build, LIGHT, star, heart, type Part } from '../../../src/blocks.ts'
import { Motion } from '../../../src/district.ts'
import { clockTower } from '../../../src/tower.ts'
import { waylight, shadeTent, parcel, flower, lantern } from '../../../src/props.ts'
import { Blocks, randomSource, snowman } from '../snow/rink.ts'
import { type Board, type Region, palette } from './protocol.ts'
import { coord } from './tiles.ts'
const white = 0xfaf6ff,
  night = 0x3c3356,
  chocolate = 0x70394d,
  pink = 0xf46078,
  gold = 0xf6aa47,
  cream = 0xffe8b4,
  glow = 0xffef9e
export const colors = palette.map((c) => parseInt(c.slice(1), 16))

function stamp(b: Blocks, x: number, y: number, z: number, scale: number, fn: (q: Part, w: Build) => void) {
  const w = new Build()
  fn(w.root, w)
  for (const t of w.bricks)
    b.box(
      x + t.x * scale,
      y + t.y * scale,
      z + t.z * scale,
      t.w * scale,
      t.h * scale,
      t.d * scale,
      t.color,
      t.kind === LIGHT ? 1.46 : 1,
      t.angle
    )
}
function landmark(b: Blocks, scene: T.Scene, x: number, y: number, z: number, s: number) {
  stamp(b, x, y, z, s, (p, world) => {
    const motion = new Motion(world, scene)
    motion.label = () => {}
    // Bake the midnight pose of the clock hands and ornaments into the
    // existing instance batch. The separate sign tracks match time.
    motion.moving = (part, draw) => draw(part)
    clockTower(motion, p)
  })
}
function pixels(b: Blocks, lines: string[], x: number, y: number, z: number, s: number, color: number) {
  lines.forEach((row, i) =>
    [...row].forEach((v, j) => {
      if (v === '#')
        b.box(
          x + (j - (row.length - 1) / 2) * s,
          y + ((lines.length - 1) / 2 - i) * s,
          z,
          s * 1.02,
          s * 1.02,
          s,
          color,
          1.14
        )
    })
  )
}
function fir(b: Blocks, x: number, z: number, s: number, snow: boolean, random: () => number, y = 0) {
  const bark = 0x754459
  b.box(x, y + 0.48 * s, z, 0.31 * s, 0.96 * s, 0.31 * s, bark)
  const tint = random() > 0.5 ? 0x28626a : 0x335377
  for (let j = 0; j < 4; j++) {
    const k = s * (1.52 - j * 0.33),
      h = y + s * (0.87 + j * 0.42),
      col = snow ? tint : [0x529475, 0x59a98a, 0x79bf89, 0x9ed783][j]
    b.box(x, h, z, k, 0.48 * s, k, col)
    if (snow) b.box(x, h + 0.225 * s, z, k * 1.012, 0.133 * s, k * 1.012, white)
    if (j < 3 && random() > 0.58)
      b.box(
        x + (random() - 0.5) * k,
        h,
        z + k * 0.52,
        0.15 * s,
        0.16 * s,
        0.13 * s,
        random() > 0.5 ? gold : pink,
        1.42
      )
  }
}
function store(b: Blocks, x: number, z: number, scale: number, level: number, color: number, y = 0) {
  const q = (u: number, h: number, v: number, w: number, r: number, d: number, c: number, f = 1) =>
    b.box(x + u * scale, y + h * scale, z + v * scale, w * scale, r * scale, d * scale, c, f)
  const stories = level === 1 ? 1 : 2
  q(0, 0.07, 0, 1.5, 0.14, 1.19, chocolate)
  for (let j = 0; j < stories; j++) {
    const lift = j * 0.88
    q(0, lift + 0.54, 0, 1.34, 0.88, 1.09, j ? 0xffdcba : 0xffe5b5)
    q(0, lift + 0.967, 0, 1.49, 0.125, 1.22, chocolate)
    for (const side of [-1, 1]) {
      q(side * 0.63, lift + 0.54, 0.562, 0.082, 0.86, 0.09, 0x9c4950)
      q(side * 0.384, lift + 0.55, 0.553, 0.315, 0.409, 0.079, night)
      q(side * 0.384, lift + 0.55, 0.611, 0.245, 0.342, 0.041, glow, 1.28)
      q(side * 0.384, lift + 0.55, 0.64, 0.04, 0.35, 0.03, 0xae6457)
      q(side * 0.68, lift + 0.58, 0, 0.064, 0.34, 0.52, chocolate)
      q(side * 0.728, lift + 0.58, 0, 0.042, 0.276, 0.42, glow, 1.25)
      if (j === 1) q(side * 0.38, lift + 0.32, 0.621, 0.42, 0.087, 0.21, color)
    }
    if (j) q(0, lift + 0.55, 0.57, 0.245, 0.32, 0.12, glow, 1.12)
  }
  q(0, 0.45, 0.592, 0.329, 0.653, 0.106, chocolate)
  q(0, 0.421, 0.655, 0.239, 0.583, 0.047, 0x4286a0)
  q(0.067, 0.45, 0.71, 0.055, 0.04, 0.04, gold)
  q(0, 0.105, 0.668, 0.519, 0.109, 0.244, 0xecad75)
  const top = stories * 0.88 + 0.097
  if (level > 1) {
    for (let j = 0; j < 7; j++) q((j - 3) * 0.22, 0.96, 0.75, 0.22, 0.179, 0.426, j % 2 ? white : color)
  }
  if (level === 3) {
    for (let j = 0; j < 4; j++)
      q(0, top + 0.083 + j * 0.142, 0, 1.68 - j * 0.32, 0.15, 1.51 - j * 0.29, j % 2 ? color : 0x663d72)
    q(0, top + 0.72, 0, 0.346, 0.32, 0.346, gold)
    q(0, top + 1.03, 0, 0.106, 0.59, 0.106, cream)
    for (const s of [-1, 1]) {
      q(s * 0.594, top + 0.25, 0.39, 0.385, 0.72, 0.453, 0xffda85)
      q(s * 0.594, top + 0.662, 0.39, 0.436, 0.239, 0.516, color)
      q(s * 0.594, top + 0.895, 0.39, 0.21, 0.255, 0.276, gold)
    }
    pixels(b, star, x, y + (top + 1.33) * scale, z, 0.069 * scale, glow)
  } else {
    for (let j = 0; j < 5; j++) {
      q(0, top + 0.112 + j * 0.125, 0, 1.65 - 0.289 * j, 0.162, 1.384 - j * 0.014, color, j % 2 ? 0.82 : 1)
      if (level === 1) q(0, top + 0.187 + j * 0.125, 0, 1.664 - 0.289 * j, 0.042, 1.392 - j * 0.014, white)
    }
    q(0.45, top + 0.57, -0.235, 0.253, 0.56, 0.266, chocolate)
    q(0.45, top + 0.87, -0.235, 0.318, 0.087, 0.316, white)
    pixels(
      b,
      level === 1 ? heart : star,
      x,
      y + (top + 0.237) * scale,
      z + 0.714 * scale,
      0.049 * scale,
      glow
    )
  }
}
export function parcelModel(level: number, owner: number, lien: boolean) {
  const b = new Blocks(),
    color = lien ? 0x697089 : colors[owner]
  b.box(0, 0.016, 0, 1.99, 0.032, 1.99, 0x272346)
  b.box(0, 0.022, 0, 1.84, 0.046, 1.84, color)
  b.box(0, 0.052, 0, 1.44, 0.02, 1.44, lien ? 0x9da1b8 : 0xffedc5)
  if (level) store(b, -0.12, -0.09, 0.84, level, color, 0.061)
  else {
    b.box(-0.21, 0.078, 0, 0.87, 0.041, 1.23, 0x8cca89)
    pixels(b, star, -0.24, 0.333, 0, 0.083, color)
  }
  b.box(0.58, 0.735, 0.46, 0.076, 1.385, 0.074, chocolate)
  b.box(0.58, 1.46, 0.46, 0.153, 0.166, 0.16, glow, 1.4)
  b.box(0.359, 1.236, 0.47, 0.502, 0.353, 0.094, color)
  b.box(0.35, 1.241, 0.53, 0.15, 0.135, 0.032, white)
  if (lien) {
    b.box(0, 0.394, 0.756, 1.46, 0.37, 0.103, night)
    b.box(0, 0.397, 0.825, 0.91, 0.114, 0.064, cream)
  }
  return b.build()
}
export function trapModel(storm: boolean) {
  const b = new Blocks()
  if (storm) {
    b.box(0, 0.277, 0, 0.575, 0.55, 0.57, 0xb5e5fd)
    b.box(0, 0.373, 0, 0.465, 0.438, 0.638, white)
    for (const x of [-0.107, 0.107]) b.box(x, 0.38, 0.321, 0.068, 0.054, 0.026, night)
    b.box(0, 0.283, 0.38, 0.071, 0.074, 0.132, gold)
  } else {
    for (const x of [-0.39, 0.39]) {
      b.box(x, 0.276, 0, 0.132, 0.57, 0.13, night)
      b.box(x, 0.095, 0, 0.237, 0.14, 0.39, gold)
    }
    for (let i = -3; i <= 3; i++) b.box(i * 0.169, 0.482, 0, 0.169, 0.32, 0.173, i % 2 ? pink : white)
  }
  return b.build()
}

function pinwheel(b: Blocks, x: number, z: number) {
  for (let i = 0; i < 6; i++)
    b.box(x, 0.21 + i * 0.43, z, 1.74 - i * 0.124, 0.47, 1.62 - i * 0.097, i % 2 ? 0xffeac1 : 0xffdbb2)
  b.box(x, 0.54, z + 0.784, 0.54, 0.98, 0.14, 0x533b68)
  for (let i = 0; i < 5; i++)
    b.box(x, 2.71 + 0.18 * i, z, 1.82 - i * 0.32, 0.21, 1.84 - i * 0.33, i % 2 ? 0xdb4b71 : 0xfe7294)
  const blade = new Blocks()
  for (const dir of [-1, 1]) {
    blade.box(0, 0, 0, 0.106, 3.9, 0.11, 0x7c4a3f)
    blade.box(0, 0, 0, 3.9, 0.11, 0.105, 0x7c4a3f)
    for (let h = 0; h < 5; h++) {
      blade.box(0.201 * dir, dir * (0.68 + 0.247 * h), 0, 0.419, 0.223, 0.094, h === 3 ? pink : white)
      blade.box(dir * (0.68 + 0.247 * h), -0.201 * dir, 0, 0.223, 0.419, 0.094, h === 3 ? pink : white)
    }
  }
  blade.box(0, 0, 0.064, 0.42, 0.42, 0.136, gold)
  const fan = blade.build()
  fan.position.set(x, 2.44, z + 1.011)
  return fan
}
function turrets(b: Blocks, x: number, z: number, h: number) {
  b.box(x, h / 2, z, 1.56, h, 1.56, 0x88b4eb)
  for (let r = 0.45; r < h; r += 0.77) b.box(x, r, z, 1.62, 0.135, 1.62, 0xc8eeff)
  b.box(x, h, z, 1.97, 0.32, 1.96, white)
  for (let r = 0; r < 6; r++)
    b.box(x, h + 0.296 + r * 0.246, z, 1.92 - 0.293 * r, 0.257, 1.97 - 0.297 * r, r % 2 ? 0x6595f5 : 0x496ac1)
  b.box(x, h + 1.97, z, 0.084, 1.18, 0.084, 0xffc155)
  b.box(x + 0.262, h + 2.31, z, 0.55, 0.34, 0.095, pink)
  b.box(x, h * 0.56, z + 0.79, 0.41, 0.67, 0.05, night)
  b.box(x, h * 0.56, z + 0.84, 0.246, 0.497, 0.042, glow, 1.32)
}
export type Glow = [x: number, y: number, z: number, size: number, color: number]
export function island(b: Blocks, scene: T.Scene, board: Board, halos: Glow[]) {
  const map = board.map,
    field = map === 'meadow',
    ice = map === 'ice',
    rnd = randomSource(field ? 557 : ice ? 788 : 991)
  const w = Math.max(...board.tiles.map((t) => coord(t.x))) + 1.55
  const d = Math.max(...board.tiles.map((t) => coord(t.z))) + 1.55
  // Stepped confectionery edges hover just above the blue water.
  const top = field ? 0x72b495 : ice ? 0x91ceee : 0xb2c7ea
  for (const [dy, inset, hue] of [
    [-1.75, 0.56, 0x242457],
    [-1.49, 0.34, 0x493f84],
    [-1.23, 0.22, 0xffbe74],
    [-0.964, 0.06, 0x554778],
    [-0.704, 0.048, 0x58486e],
    [-0.46, 0, field ? 0x39666b : 0x7888bf],
    [-0.24, 0.02, top],
  ]) {
    b.box(0, dy, 0, w * 2 - inset, 0.286, d * 2 - inset, hue)
  }
  for (const side of [-1, 1]) {
    for (let k = -Math.floor(w); k < w - 1; k += 1.8) b.box(k, -0.63, d * side, 0.257, 0.19, 0.12, glow, 1.3)
    for (let k = -Math.floor(d); k < d; k += 1.8) b.box(w * side, -0.63, k, 0.12, 0.19, 0.25, glow, 1.3)
  }
  const space = (x: number, z: number, rad: number) =>
    board.tiles.every((t) => Math.abs(coord(t.x) - x) > 1 + rad || Math.abs(coord(t.z) - z) > 1 + rad)
  const flowers = new Build()
  for (let j = 0; j < 360; j++) {
    const x = (rnd() - 0.5) * (w * 2 - 4.5),
      z = (rnd() - 0.5) * (d * 2 - 4.5)
    if (!space(x, z, 0.2) || Math.abs(x) < 2 || Math.abs(z) < 1.86) continue
    const width = 0.2 + rnd() * 0.53
    b.box(
      x,
      -0.084,
      z,
      width,
      0.05,
      width * (0.6 + rnd() * 0.4),
      field ? 0x92ce9c : ice ? 0xbadff4 : 0xe0e6ff
    )
    if (field && rnd() > 0.25) {
      const h = 0.2 + rnd() * 0.23
      b.box(x, h * 0.5 - 0.055, z, 0.072, h, 0.065, 0x418769)
      b.box(x - 0.087, h * 0.37, z, 0.23, 0.105, 0.14, 0x6ca447)
      flower(
        flowers.root,
        x,
        h,
        z,
        0.102 + rnd() * 0.078,
        [0xff91b8, 0xffd86a, 0xc695ff, 0xfff7df][j % 4],
        true
      )
    }
  }
  for (const t of flowers.bricks) b.box(t.x, t.y, t.z, t.w, t.h, t.d, t.color, 1.1, t.angle)
  // Reuse the actual town clock tower and festive props; no duplicate town mesh,
  // collider table, or second WebGL renderer. Its clock receives a live label.
  const scale = field ? 0.175 : 0.209
  landmark(b, scene, 0, -0.07, -0.63, scale)
  b.box(0, -0.06, -0.63, 3.82, 0.095, 3.63, field ? 0x518f85 : 0x849ccd)
  b.box(0, -0.018, -0.63, 3.39, 0.088, 3.37, field ? 0xb1cf9c : 0xf0dfca)
  const animate: T.InstancedMesh[] = []
  for (const s of [-1, 1]) {
    b.box(s * 2.5, -0.066, 0.31, 2.91, 0.088, 1.45, field ? 0xf9dda0 : 0xdfeaff)
    b.box(s * 2.69, -0.016, 0.29, 3.85, 0.043, 1.063, field ? 0xeab979 : 0xb3b1d9)
    stamp(b, s * 1.355, -0.04, 1.135, 0.71, (p) => waylight(p))
    halos.push([s * 1.355, 1.13, 1.135, 1.57, 0xffac51])
    if (field) {
      if (s < 0) {
        animate.push(pinwheel(b, -4.35, -2.06))
      } else {
        stamp(b, 3.72, -0.12, -1.95, 0.77, (p) => shadeTent(p, 3.55, 2.04))
        stamp(b, 3.77, 0, -0.93, 0.5, (p) => parcel(p, 1, 0xff7492))
      }
    } else if (ice) {
      turrets(b, 3.38 * s, -2.06, 1.95)
      for (let i = 0; i < 12; i++) {
        const x = s * (3.08 + i * 0.223),
          z = 1.89 + i * 0.196,
          y = 1.42 - 0.114 * i
        b.box(x, y * 0.5 - 0.082, z, 1.64, y, 0.342, 0x5084ca, 1, 0.8 * s)
        b.box(x, y - 0.053, z, 1.76, 0.103, 0.42, white, 1, 0.8 * s)
        for (const sign of [-1, 1])
          b.box(
            x + sign * 0.56,
            y + 0.064,
            z - s * sign * 0.58,
            0.19,
            0.109,
            0.47,
            sign < 0 ? pink : 0x477fed,
            1,
            0.8 * s
          )
      }
      const friend = snowman(s < 0 ? pink : 0x4e83e9)
      friend.position.set(s * 2.24, 0, 1.38)
      friend.rotation.y = -s * 0.35
      scene.add(friend)
    } else {
      store(b, s * 3.44, -2.04, 1.49, 2, s < 0 ? 0xd55174 : 0x2f978f, -0.06)
      store(b, s * 3.96, 2.67, 1.49, 1, s < 0 ? 0x6c62ba : 0xe75f4e, -0.06)
      for (const k of [-1, 1]) halos.push([s * 3.44 + k * 0.58, 0.8, -1.13, 1.62, 0xffba70])
    }
  }
  // A footpath and low lanterns lead towards the clock without ever
  // obscuring a street tile or a fork. Heights stay below the raised roads.
  for (let j = 0; j < 19; j++) {
    const z = 0.86 + j * 0.342
    if (space(0, z, 0.73)) {
      b.box(0, -0.047, z, 1.42, 0.087, 0.328, field ? 0xf5d693 : ice ? 0xa3f2ff : 0xeab79a)
      b.box(0, 0.002, z, 1.16, 0.022, 0.314, field ? 0xffe6aa : ice ? 0xd8f7ff : 0xffd9bb)
      for (const side of [-1, 1]) {
        const x = side * 1.26
        if (!space(x, z, 0.37)) continue
        if (j % 5 === 0 && j > 0) {
          b.box(x, 0.08, z, 0.295, 0.288, 0.295, chocolate)
          b.box(x, 0.348, z, 0.26, 0.285, 0.26, glow, 1.44)
          b.box(x, 0.53, z, 0.39, 0.095, 0.38, field ? 0xe66489 : 0xa84b59)
          halos.push([x, 0.378, z, 1.51, 0xffbf69])
        } else if (j % 2 === 0) {
          b.box(x, 0.017, z, 0.43, 0.143, 0.58, field ? 0x5ba36e : 0x448688)
          b.box(x, 0.116, z, 0.19, 0.12, 0.18, j % 4 === 0 ? 0xf96086 : 0xffb744, 1.3)
        }
      }
    }
  }
  if (!field && !ice) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 11; j++) {
        const x = side * (1.18 + 0.33 * j)
        if (space(x, 4.9, 0.2)) b.box(x, -0.016, 4.9, 0.307, 0.093, 0.72, 0xffdabe)
      }
      for (const z of [4.12, 5.72]) {
        const x = side * 3.45
        if (!space(x, z, 0.54)) continue
        stamp(b, x, -0.06, z, 0.56, (p) => parcel(p, 1.13, z > 5 ? 0xe35169 : 0xf4b354))
      }
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4,
      x = Math.cos(a) * 2.6,
      z = Math.sin(a) * 3.79
    if (z < 0 && Math.abs(z) > 2.6 && space(x, z, 0.73)) fir(b, x, z, 0.7 + 0.4 * rnd(), !field, rnd, -0.07)
  }
  for (let i = 0; i < 54; i++) {
    const x = (rnd() - 0.5) * (w * 2 - 4.6),
      z = (rnd() - 0.5) * (d * 2 - 4.6)
    if (!space(x, z, 0.68) || Math.abs(x) < 5.4 || Math.abs(z) < 1.7) continue
    fir(b, x, z, 0.54 + rnd() * 0.49, !field, rnd, -0.08)
  }
  for (const s of [-1, 1])
    for (const j of [-1, 1]) {
      const x = (w - 0.135) * s,
        z = (d - 0.135) * j
      b.box(x, 0.56, z, 0.15, 1.43, 0.15, chocolate)
      stamp(b, x, 1.19, z, 0.94, (p) => lantern(p))
      halos.push([x, 1.61, z, 1.8, 0xffb755])
    }
  return animate
}

// Bake one height per coastal cell. Overlapping peaks used to put differently
// colored snow and cliff tops on the same plane. Merge adjacent runs here
// so camera movement never decides which surface is drawn.
function coast(b: Blocks, field: boolean, ice: boolean) {
  const rng = randomSource(3761)
  const peaks = Array.from({ length: 53 }, (_, i) => {
    const angle = (2 * Math.PI * i) / 53,
      radius = 32 + rng() * 5.8
    return { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius, steps: 3 + Math.floor(rng() * 6) }
  })
  const pitch = 1.5,
    edge = 30,
    base = -1.91
  function level(x: number, z: number) {
    const angle = Math.atan2(z, x),
      radius = Math.hypot(x, z)
    if (radius < 18.47 + Math.sin(angle * 7) * 0.68 + Math.sin(angle * 13) * 0.41) return -1
    let high = 0
    if (radius > 26.9) {
      for (const p of peaks) {
        const distance = Math.max(Math.abs(x - p.x), Math.abs(z - p.z))
        high = Math.max(high, p.steps - Math.max(0, Math.ceil((distance - 1.7) / 0.94)))
      }
    }
    return high
  }
  for (let row = -edge; row <= edge; row++) {
    const z = row * pitch
    let left = -edge,
      previous = -1
    for (let k = -edge; k <= edge + 1; k++) {
      const n = k > edge ? -1 : level(k * pitch, z)
      if (previous === n) continue
      if (previous >= 0) {
        const height = base + previous * 1.53
        const x = (k - 1 + left) * pitch * 0.5,
          w = (k - left) * pitch
        const c = previous ? 0x333763 : field ? 0x325575 : ice ? 0x48669e : 0x6377ab
        b.box(x, (height - 3.31) / 2, z, w, height + 3.31, pitch, c)
        if (previous >= 3) b.box(x, height + 0.126, z, w, 0.252, pitch, field ? 0x738ccb : 0x9ca6e3)
      }
      previous = n
      left = k
    }
  }
  // Keep each tree and building on its own stretch of bank.
  for (let i = 0; i < 44; i++) {
    const angle = (i * Math.PI) / 22
    const distance = 21.6 + (i % 2 ? -0.58 : 1.53) + rng() * 0.88
    const x = Math.sin(angle) * distance,
      z = Math.cos(angle) * distance
    if (i % 5 === 2) {
      if (ice) {
        b.box(x, base / 2, z, 1.65, -base, 1.65, 0x88b4eb)
        turrets(b, x, z, 1 + rng() * 2)
      } else store(b, x, z, 1.54, 1, field ? 0x9a519d : 0xd85675, base)
    } else fir(b, x, z, 1.18 + rng() * 0.8, !field, rng, base)
  }
}

export function horizon(b: Blocks, map: Region, halos: Glow[]) {
  const rng = randomSource(6137),
    field = map === 'meadow',
    ice = map === 'ice'
  b.box(0, -3.2, 0, 166, 0.28, 166, field ? 0x285174 : ice ? 0x4565a0 : 0x263f74)
  coast(b, field, ice)
  // One wavelet per slot, below the lantern bases. Vary the light and
  // length without stacking light reflections at the same depth.
  for (let row = -24; row <= 24; row++)
    for (let col = -10; col <= 10; col++) {
      const x = col * 2.1 + (rng() - 0.5) * 0.5,
        z = row * 0.86 + (rng() - 0.5) * 0.46
      if ((Math.abs(x) < 10 && Math.abs(z) < 9) || Math.hypot(x, z) > 20.4 || rng() > 0.78) continue
      b.box(
        x,
        -3.047,
        z,
        0.234 + rng() * 1.29,
        0.049,
        0.081 + rng() * 0.12,
        ice ? 0x84b8db : field ? 0x47879d : 0x4b609b,
        0.6 + rng() * 0.53
      )
    }
  for (let i = 0; i < 72; i++) {
    if (rng() > 0.71) continue
    const a = (2 * Math.PI * (i + rng() * 0.46)) / 72,
      r = 15.4 + rng() * 1.36
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r * 0.92
    if (Math.abs(x) < 14.25 && Math.abs(z) < 11.5) continue
    const col = i % 2 === 0 ? 0xffc569 : 0xff6f72
    b.box(x, -2.957, z, 0.63, 0.17, 0.46, col)
    b.box(x, -2.71, z, 0.32, 0.39, 0.32, 0xffda79, 1.47)
    b.box(x, -2.89, z, 0.36, 0.06, 0.36, chocolate)
    halos.push([x, -2.64, z, 1.85, col])
  }
}
export function awardSteps(count: number) {
  const b = new Blocks()
  for (let i = 0; i < Math.min(3, count); i++) {
    const x = [0, -1.7, 1.7][i],
      h = [1.32, 0.91, 0.59][i]
    b.box(x, h / 2, 0, 1.62, h, 1.51, [0xffb537, 0x95b6f0, 0xe18365][i])
    b.box(x, h, 0, 1.67, 0.14, 1.54, cream)
    pixels(b, star, x, h / 2, 0.78, h * 0.09, white)
  }
  return b.build()
}

// The board is crowded at the end of a long game. A separate town square
// keeps the winners and the fireworks clear of every purchased building.
export function squareStage(scene: T.Scene, map: Region, halos: Glow[]) {
  const b = new Blocks(),
    rnd = randomSource(412),
    field = map === 'meadow'
  const carpet = map === 'ice' ? 0x405bc3 : field ? 0x9853a0 : 0xa32c54
  b.box(0, -0.39, 2, 39, 0.65, 35, field ? 0x659679 : 0xb6c8e7)
  b.box(0, -0.135, 2.5, 11.45, 0.22, 3.65, 0x714055)
  b.box(0, -0.022, 2.5, 11.47, 0.054, 3.56, carpet)
  b.box(0, -0.05, 11.94, 3.43, 0.1, 15.41, carpet)
  for (const side of [-1, 1]) {
    b.box(0, 0.014, 2.5 + side * 1.62, 11.41, 0.035, 0.087, gold)
    b.box(side * 1.49, 0.009, 11.94, 0.076, 0.04, 15.36, cream)
    for (let i = 1; i <= 4; i++) {
      b.box(side * 1.63 * i, 0.014, 4.14, 0.25, 0.055, 0.25, cream, 1.18, Math.PI / 4)
      b.box(side * 1.9, 0.142, 4.2 + 1.1 * i, 0.34, 0.28, 0.34, chocolate)
      b.box(side * 1.9, 0.285, 4.2 + 1.1 * i, 0.27, 0.07, 0.27, glow, 1.45)
      halos.push([side * 1.9, 0.37, 4.2 + 1.1 * i, 1.12, gold])
    }
    for (let i = 0; i < 4; i++)
      fir(b, side * (5.97 + rnd() * 1.5), 0.35 - i * 2.1, 1.1 + rnd() * 0.72, !field, rnd)
    stamp(b, side * 5.11, 0, 1.1, 0.96, (p) => waylight(p))
    halos.push([side * 5.11, 1.52, 1.1, 2.21, 0xffc966])
    for (let i = 0; i < 4; i++) {
      const x = side * (5.3 + rnd() * 1.5),
        z = 2 + rnd() * 3.74
      stamp(b, x, 0, z, 0.7 + rnd() * 0.5, (p) => parcel(p, 0.6, i % 2 ? gold : pink, cream))
    }
  }
  landmark(b, scene, -3.14, -0.065, -4.12, 0.209)
  store(b, 3.72, -3.52, 1.31, 2, field ? 0xa360af : 0xb13f69)
  store(b, 6.31, -5.57, 1.47, 1, 0x596bb6)
  for (let i = 0; i < 15; i++) {
    const x = -7.1 + i
    if (Math.abs(x + 3.14) > 1.64 && Math.abs(x - 3.72) > 1.32)
      fir(b, x, -6 - rnd() * 3, 0.5 + rnd() * 0.51, !field, rnd)
  }
  for (const x of [-5.3, 5.3]) {
    b.box(x, 1.47, -0.93, 0.107, 2.91, 0.107, night)
    stamp(b, x, 2.85, -0.93, 0.67, (p) => lantern(p))
  }
  for (let i = 0; i <= 48; i++) {
    const u = i / 48,
      x = -5.3 + 10.6 * u,
      y = 2.78 - 0.97 * Math.sin(u * Math.PI)
    b.box(x, y, -0.93, 0.255, 0.047, 0.048, chocolate)
    if (i % 4 === 0) {
      const col = i % 8 === 0 ? 0xffbe64 : 0xff7e78
      b.box(x, y - 0.14, -0.93, 0.135, 0.21, 0.134, col, 1.62)
      halos.push([x, y - 0.14, -0.83, 1.42, col])
    }
  }
  for (let i = 0; i < 158; i++) {
    const x = (rnd() - 0.5) * 25,
      y = rnd() * 12 - 1,
      k = 0.015 + rnd() * 0.044
    b.box(x, y, -13, k, k, k, white, 1.8)
  }
  return b.build()
}
