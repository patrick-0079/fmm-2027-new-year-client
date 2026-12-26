import {
  type Part,
  BEAM,
  LIGHT,
  SNOW,
  SOFT,
  STAR,
  WOOD,
  R,
  gold,
  snow,
  oak,
  cream,
  walnut,
  pine,
  star,
  pink,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { lantern, parcel, cushion } from './props.ts'
import { atticDeck, cellarDepth, cellarEnd, cellarRun, cellarSteps, roofDeck } from './valley-plan.ts'
import { balustrade, planks, stairway } from './timber.ts'
import { garland, lanternLine, paperLamp, luckyKnot } from './festive.ts'

const brass = 0xe8b766,
  plum = 0x644064,
  sea = 0x356577

function preserve(p: Part, color: number, size: number) {
  p.box(0, 0.211 * size, 0, 0.362 * size, 0.424 * size, 0.362 * size, color, SOFT)
  p.box(0, 0.456 * size, 0, 0.342 * size, 0.082 * size, 0.342 * size, brass)
  p.box(0, 0.238 * size, 0.184 * size, 0.251 * size, 0.141 * size, 0.021, cream)
  p.box(0, 0.23 * size, 0.203 * size, 0.128 * size, 0.068 * size, 0.012, pink)
}

// An open stair well east of the cottage slopes beneath a solid snowy yard.
// The subfloor is also the terrain at the foot of the stairs. Players can
// stand above one another without falling through the roof or being lifted.
function cellar(m: Motion, p: Part) {
  const room = p.at(0, -cellarDepth, -41.6)
  room.solid(0, -0.117, 0, 10.81, 0.234, 10.11, 0x94848d)
  for (let j = 0; j < 12; j++)
    for (let i = 0; i < 13; i++)
      room.box(
        (i - 6) * 0.812,
        0.001,
        (j - 5.5) * 0.809,
        0.802,
        0.032,
        0.799,
        (i + j) % 2 ? 0xce9976 : 0xecc29b
      )
  room.solid(0, cellarDepth - 0.17, 0, 10.81, 0.34, 10.05, 0x926351, WOOD)
  room.box(0, cellarDepth - 0.034, 0, 10.812, 0.083, 10.02, snow, SNOW)
  for (const side of [-1, 1]) {
    room.solid(0, 1.56, side * 5, 10.93, 3.12, 0.31, 0x875f5d)
    room.solid(0, 2.67, side * 4.71, 10.63, 0.222, 0.264, walnut, WOOD)
    for (let i = -3; i <= 3; i++) {
      room.solid(i * 1.66, 1.41, side * 4.745, 0.143, 2.82, 0.227, pine, BEAM)
      if (i % 2 === 0) room.box(i * 1.66, 1.5, side * 4.533, 0.079, 1.84, 0.152, brass)
    }
  }
  room.solid(-5.4, 1.54, 0, 0.3, 3.08, 10, 0x714950)
  room.solid(5.4, 1.54, -2.942, 0.28, 3.08, 4.116, 0x824c4d)
  room.solid(5.4, 1.54, 3.542, 0.28, 3.08, 2.916, 0x824c4d)
  room.solid(5.4, 2.987, 0.6, 0.32, 0.202, 3.046, pine, WOOD)
  for (const z of [-2.97, 0.23, 3.43]) {
    room.solid(0, 2.968, z, 10.54, 0.246, 0.267, pine, WOOD)
    lantern(room.at(0, 2.241, z), 0.72, 2.5)
  }
  // A wall of jam jars, a packing table and stacks of crates.
  for (let i = 0; i < 4; i++) {
    const q = room.at(-3.57 + 2.38 * i, 0, -4.19)
    q.solid(0, 1.273, -0.408, 2.35, 2.54, 0.169, walnut, WOOD)
    for (let j = 0; j < 4; j++) {
      const level = j * 0.582 + 0.116
      q.solid(0, level, 0, 2.337, 0.113, 0.81, oak, WOOD)
      for (let k = -2; k <= 2; k++)
        preserve(
          q.at(k * 0.421, level + 0.056, 0.123),
          [0xc74c67, 0xe58545, 0x8e5695, 0x809457][(i + j + k + 4) % 4],
          0.73 + q.rnd() * 0.22
        )
    }
    for (const sign of [-1, 1]) q.solid(sign * 1.13, 1.22, 0.363, 0.09, 2.44, 0.095, pine, BEAM)
  }
  for (let j = 0; j < 7; j++) {
    const q = room.at(-4.26 + (j % 2) * 1.22, 0, 3.83 - 1.73 * Math.floor(j / 2), Math.sin(j) * 0.083)
    for (let k = 0; k < 1 + (j % 2); k++) {
      const c = q.at(0, k * 0.873, 0)
      c.solid(0, 0.433, 0, 1.16, 0.867, 1.1, 0xb17a49, WOOD)
      for (const sign of [-1, 1]) {
        c.box(sign * 0.41, 0.432, 0, 0.111, 0.916, 1.126, 0x775545, BEAM)
        c.box(0, 0.436 + sign * 0.317, 0.561, 1.168, 0.098, 0.062, walnut)
      }
      c.box(0, 0.417, 0.557, 0.404, 0.249, 0.041, cream)
    }
  }
  const desk = room.at(0.23, 0, -1.03)
  desk.solid(0, 0.876, 0, 2.99, 0.18, 1.18, oak, WOOD)
  for (const side of [-1, 1]) {
    desk.solid(side * 1.13, 0.417, 0, 0.234, 0.834, 1.052, pine, BEAM)
    preserve(desk.at(0.66 * side, 0.969, 0.029), side > 0 ? pink : 0x845399, 1.1)
  }
  desk.action('cellarJam', '读果酱罐的标签', 0, 1.28, 0.35)
  m.moving(
    desk.at(0, 1.398, 0.139),
    (q) => {
      preserve(q.at(0, -0.425, 0), 0xf38748, 1.64)
      q.glyph(star, 0, 0.021, -0.316, 0.052, 0.072, cream, LIGHT)
    },
    (o, s) => {
      const a = Math.min(1, s.age('cellarJam') * 1.8)
      o.rotation.y = Math.PI * ((s.count('cellarJam') % 2) + (s.slow ? 0 : 1 - a))
      o.position.y = desk.y + 1.398 + (s.slow ? 0 : 0.27 * Math.sin(Math.PI * a))
    }
  )
  m.label(room.at(2.3, 2.213, -3.731), '岁末储藏室', 2.3)
  for (let i = 0; i < 4; i++)
    parcel(room.at(3.7 - i * 1.192, 0, 3.817), 0.57 + room.rnd() * 0.44, i % 2 ? pink : sea)
  const len = cellarEnd - 5.4
  for (const s of [-1, 1]) {
    const q = p.at(5.4 + len / 2, 0, -41 + s * 1.49)
    q.solid(0, -1.7, 0, len + 0.05, 3.44, 0.25, 0x9f6852)
    balustrade(q, len, walnut)
    lantern(q.at(len / 2, 1.09, 0), 0.63)
  }
  for (let i = 0; i < cellarSteps; i++) {
    const q = p.at(5.4 + (i + 0.5) * cellarRun, (i + 1) * 0.2 - cellarDepth, -41)
    q.solid(0, -0.18, 0, cellarRun, 0.36, 2.943, i % 2 ? 0xc98a5e : 0xe3b785, WOOD)
    q.box(-0.188, 0.002, 0, 0.035, 0.027, 2.767, cream)
  }
  room.light(-3.13, 1.78, -1.96, 4.72, 1.58)
  room.light(3.412, 1.713, 0.75, 4.935, 1.646)
  garland(room.at(0, 2.662, -4.4), 10.38, false)
  for (const s of [-1, 1]) {
    const entrance = p.at(11.193, 0, -41 + s * 1.586)
    entrance.solid(0, 1.563, 0, 0.142, 3.126, 0.141, pine, BEAM)
    entrance.solid(0, 3.126, 0, 0.57, 0.104, 0.531, brass)
    entrance.solid(0, 3.239, 0, 0.63, 0.129, 0.566, snow, SNOW)
    paperLamp(entrance.at(0.174, 2.558, 0.14), 0.839)
    luckyKnot(entrance.at(0.106, 1.674, 0, R), 0.421)
  }
}

function stargazer(m: Motion, p: Part) {
  const q = p.at(-12.3, roofDeck, -20.07)
  planks(q, 6.68, 3.08, 0xb07352, 0.34)
  balustrade(q.at(0, 0, 1.47), 6.57, plum)
  for (const side of [-1, 1]) {
    balustrade(q.at(side * 3.245, 0, 0, R), 2.95, plum)
    lantern(q.at(side * 3.234, 1.07, 1.46), 0.77)
  }
  balustrade(q.at(1.273, 0, -1.462), 3.977, plum)
  const scope = q.at(1.55, 0, 0.251)
  for (let i = 0; i < 3; i++) scope.at(0, 0, 0, i * 2.094).bar(0, 1.24, 0, 0, 0, 0.614, 0.116, walnut)
  scope.solid(0, 1.112, 0, 0.351, 0.47, 0.351, brass)
  for (let i = 0; i < 8; i++) {
    const w = i === 0 || i === 6 ? 0.52 : 0.411
    scope.solid(0, 1.26 + i * 0.089, (i - 3.5) * 0.196, w, w, 0.208, i === 0 || i >= 6 ? brass : sea)
  }
  scope.box(0, 1.883, 0.799, 0.334, 0.329, 0.037, 0x78f1ff, LIGHT)
  scope.action('roofStar', '追一颗流星', 0, 1.5, 0, 2.47)
  m.moving(
    q.at(0, 0, 0),
    (r) => {
      r.glyph(star, 0, 0, 0, 0.35, 0.21, 0xffedaa, STAR)
      for (let i = 1; i <= 16; i++)
        r.cube(-i * 0.66, i * 0.172, 0, 0.584 - i * 0.03, i % 3 ? cream : gold, STAR)
    },
    (o, s) => {
      const a = s.age('roofStar')
      o.visible = a < 5
      if (!o.visible) return
      o.position.set(q.x + (s.slow ? 2 : a * 5 - 12), q.y + 8 - (s.slow ? 0 : a * 0.93), q.z + 21)
    }
  )
  q.light(0.99, 2, 0.511, 5, 1.86)
}

function suitcases(m: Motion, p: Part) {
  const q = p.at(0, atticDeck, -29.476)
  planks(q, 15.35, 6.83, 0xb78058)
  for (const s of [-1, 1]) {
    q.solid(0, 0.646, 2.95 * s, 15.53, 1.292, 0.177, 0x946957, WOOD)
    q.solid(0, 1.366, 2.87 * s, 15.38, 0.28, 0.315, walnut, BEAM)
    for (let i = -3; i <= 3; i++) {
      q.solid(i * 2.258, 0.82, 2.776 * s, 0.115, 1.605, 0.115, walnut, BEAM)
      q.box(i * 2.258, 1.511, 2.669 * s, 0.114, 0.081, 0.091, gold, LIGHT)
    }
    for (let i = -1; i <= 1; i++) {
      const b = q.at(4.8 * i, 0, s * 2.39)
      parcel(b, 0.46 + i * 0.067, i % 2 ? plum : sea)
      parcel(b.at(0.56, 0, 0), 0.42, i % 2 ? cream : pink)
    }
  }
  q.solid(0, 3.113, 0, 15.33, 0.129, 0.126, walnut, WOOD)
  q.box(0, 0.021, 0, 8.63, 0.039, 2.11, plum, SOFT)
  for (let i = -9; i <= 9; i++)
    for (const s of [-1, 1]) q.box(i * 0.446, 0.046, s * 0.893, 0.24, 0.014, 0.123, i % 2 ? gold : cream)
  for (let i = -3; i <= 3; i++) {
    const b = q.at(i * 2.123, 0, 0)
    b.box(0, 2.919, 0, 0.037, 0.347, 0.041, brass)
    b.at(0, 0, 0, -R + 0.18).glyph(star, 0, 2.65, 0, 0.059, 0.089, i % 2 ? gold : cream, STAR)
    if (!i || Math.abs(i) === 2) b.light(0, 2, 0, 4, 2)
  }
  const chest = q.at(5.7, 0, 0, -R)
  chest.solid(0, 0.33, 0, 1.93, 0.66, 1.21, pine, WOOD)
  chest.solid(0, 0.483, -0.516, 1.91, 0.955, 0.148, walnut, WOOD)
  for (const s of [-1, 1]) chest.box(s * 0.665, 0.36, 0, 0.139, 0.728, 1.235, brass)
  chest.box(0, 0.577, 0.619, 0.28, 0.221, 0.086, gold)
  chest.action('atticBox', '掀开星图箱', 0, 0.823, 0.36, 2.26)
  m.moving(
    chest.at(0, 0.657, -0.598),
    (r) => {
      r.box(0, 0.094, 0.603, 1.952, 0.188, 1.258, 0x834c3a, WOOD)
      r.box(0, 0.012, 0.603, 1.589, 0.046, 0.865, 0x423952)
      for (const s of [-1, 1]) r.box(s * 0.665, 0.097, 0.603, 0.14, 0.219, 1.288, brass)
    },
    (o, s) => {
      o.rotation.order = 'YXZ'
      const k = s.slow ? 1 : Math.min(1, s.age('atticBox') * 2)
      o.rotation.x = -1.46 * (s.count('atticBox') % 2 ? k : 1 - k)
    }
  )
  m.moving(
    chest.at(0, 1.61, 0),
    (r) => {
      for (let i = 0; i < 26; i++) {
        const a = i * 2.398,
          radius = 0.51 + i * 0.058
        const q = r.at(Math.cos(a) * radius, Math.sin(i * 4) * 0.53, Math.sin(a) * radius)
        q.glyph(star, 0, 0, 0, 0.019 + (i % 4) * 0.009, 0.052, i % 3 ? gold : cream, STAR)
        q.cube(0.18, 0.135, 0.03, 0.045, 0x94e4ff, LIGHT)
      }
    },
    (o, s) => {
      o.visible = s.count('atticBox') % 2 === 1
      o.rotation.y = s.slow ? 0 : s.t * 0.22
      const k = s.slow ? 1 : Math.min(1, s.age('atticBox'))
      o.scale.setScalar(k)
      o.position.y = chest.y + 0.74 + 0.951 * k
    }
  )
  for (let i = 0; i < 3; i++) cushion(q.at(-2 + i * 1.35, 0.018, 1.68), i % 2 ? pink : 0xada4e7)
  m.label(q.at(-7.715, 2.7, 0, -R), '秘密阁楼', 1.845)
}

export function garret(m: Motion) {
  const p = m.b.root,
    rise = atticDeck / 3
  cellar(m, p)
  stairway(p.at(-10.7, 0, -20), 22, rise, 8.6)
  stairway(p.at(-13.44, rise, -28.6, Math.PI), 22, rise, 8.6)
  stairway(p.at(-10.7, rise * 2, -20), 22, rise, 8.6)
  for (let i = 1; i <= 2; i++) {
    const sign = i === 1 ? -1 : 1
    const q = p.at(-12.07, rise * i, i === 1 ? -29.78 : -18.82)
    planks(q, 5.36, 2.383)
    balustrade(q.at(0, 0, sign * 1.136), 5.33, plum)
    for (const side of [-1, 1]) {
      balustrade(q.at(side * 2.61, 0, 0, R), 2.3, plum)
      lantern(q.at(side * 2.61, 1.09, 1.083 * sign), 0.67)
    }
  }
  for (const x of [-14.9, -9.29]) {
    for (const [z, h] of [
      [-18.81, roofDeck],
      [-22.007, roofDeck],
      [-29.6, atticDeck],
      [-33.56, atticDeck],
    ]) {
      p.solid(x, h / 2, z, 0.26, h, 0.26, walnut, BEAM)
      for (let i = 0; i < h; i += 2.26) p.box(x, i + 0.33, z, 0.317, 0.19, 0.317, brass)
    }
  }
  // Tie the stair tower to the cottage with the same cornice, pale struts
  // and short ropes of scarlet lamps on every return landing.
  for (const [z, y] of [
    [-18.81, rise * 2],
    [-18.81, roofDeck],
    [-29.6, rise],
    [-33.56, atticDeck],
  ]) {
    const edge = p.at(-12.095, y, z, z < -28 ? Math.PI : 0)
    edge.solid(0, -0.303, 0, 5.93, 0.206, 0.436, 0x93608f, WOOD)
    edge.solid(0, -0.536, 0, 5.886, 0.245, 0.384, 0xf3b98d, WOOD)
    garland(edge.at(0, -0.289, 0.241), 5.775)
    lanternLine(edge.at(-2.52, -0.66, 0), 5.04, 4, 0.665, 0.49)
    for (const s of [-1, 1]) {
      edge.bar(s * 2.79, -2.476, 0, s * 1.326, -0.669, 0, 0.163, 0xefd0a6, BEAM)
      luckyKnot(edge.at(s * 2.805, -1.546, 0.202), 0.645)
    }
  }
  for (const [z, y] of [
    [-20.9, 2.75],
    [-26.5, 5.25],
    [-24.2, 9.8],
    [-28.8, 14.1],
    [-24.1, 17.3],
  ])
    p.light(-12.097, y, z, 5.24, 1.88)
  const portal = p.at(-10.77, 3.386, -19.27)
  portal.solid(0, 0.092, 0, 2.934, 0.223, 0.46, plum, WOOD)
  m.label(portal.at(0, 0, 0.239), '秘密阁楼', 2.235)
  for (const s of [-1, 1]) {
    portal.solid(1.316 * s, -1.691, 0, 0.153, 3.414, 0.156, pine, BEAM)
    paperLamp(portal.at(1.297 * s, -0.477, 0.106), 0.543)
  }
  const gallery = p.at(-11.413, atticDeck, -31.16)
  planks(gallery, 7.716, 5.134)
  planks(p.at(-8.526, atticDeck, -28.01), 1.974, 1.279)
  balustrade(gallery.at(0, 0, -2.483), 7.41, plum)
  balustrade(gallery.at(-3.73, 0, 0, R), 5, plum)
  lantern(gallery.at(-3.73, 1.092, -2.483), 0.745)
  stairway(p.at(-13.44, atticDeck, -28.6, Math.PI), 18, roofDeck - atticDeck, 7)
  stargazer(m, p)
  suitcases(m, p)
}
