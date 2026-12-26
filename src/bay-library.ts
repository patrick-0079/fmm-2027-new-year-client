import { type Motion } from './district.ts'
import {
  type Part,
  BEAM,
  WOOD,
  SOFT,
  LIGHT,
  SNOW,
  R,
  cream,
  gold,
  walnut,
  oak,
  pink,
  snow,
  star,
} from './blocks.ts'
import {
  board,
  column,
  door,
  flight,
  interact,
  lamp,
  midnight,
  pane,
  pendant,
  railing,
  teal,
  brass,
  nearbyMotion,
} from './bay-kit.ts'
import { bench, bouquet, lantern, planter } from './props.ts'
import { smooth } from './rules.ts'

const level = 4.8,
  parchment = 0xf3d5a3
function books(p: Part, w: number, rows = 4, moving = false) {
  const h = rows * 0.593 + 0.137
  if (!moving) p.block(0, 0, w + 0.055, 0.6, h, 0)
  p.box(0, h / 2, -0.238, w, h, 0.1, walnut, BEAM)
  for (let i = 0; i <= rows; i++) {
    const y = i * 0.593 + 0.062
    p.box(0, y, 0, w + 0.064, 0.124, 0.588, oak, WOOD)
    if (i === rows) continue
    const colors = [0x35817f, 0xb94f52, 0xc69a5f, 0x48629a, 0x733e5a, 0xffcb80]
    const n = Math.round(w / 0.234)
    for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) / n - 0.5) * w,
        shade = colors[(j * 11 + i * 13 + (j % 5) * i) % colors.length]
      const height = 0.308 + 0.136 * Math.abs(Math.sin(i * 6 + j * 4.79))
      p.box(x, y + 0.074 + height / 2, 0.03, w / n - 0.014, height, 0.395, shade, SOFT)
      if (j % 3 === 0) p.box(x, y + 0.182, 0.235, w / n - 0.032, 0.036, 0.02, gold)
    }
  }
  for (const k of [-1, 1]) p.box(k * (w / 2 - 0.039), h / 2, 0, 0.084, h, 0.591, walnut, BEAM)
}

// The spiral rises exactly one storey every turn. Each tread is oriented
// radially, wide enough for the outside path. A lamp marks every landing.
function spiral(p: Part) {
  p.solid(0, 5, 0, 1.82, 10, 1.82, teal, BEAM)
  for (let i = 0; i < 48; i++) {
    const q = p.at(0, (i + 1) * 0.2, 0, ((i - 23.5) * Math.PI) / 12)
    q.solid(0, -0.141, 2.182, 0.9, 0.282, 2.472, i % 2 ? oak : 0xb16d47, WOOD)
    q.box(0, 0.005, 2.084, 0.67, 0.012, 1.19, 0xc34a55, SOFT)
    q.box(-0.293, 0.023, 2.084, 0.052, 0.023, 1.119, gold)
    if (i % 24 < 2 || i % 24 > 21) continue
    q.solid(0, 0.51, 3.32, 0.112, 1.042, 0.123, teal, BEAM, false)
    q.solid(0, 0.978, 3.32, 0.902, 0.123, 0.126, brass, WOOD, false)
    if (i % 4 === 0) {
      q.cube(0, 1.068, 3.32, 0.19, gold, LIGHT)
      q.light(0, 0.87, 2.3, 3.67, 0.919)
    }
  }
  for (const y of [level, level * 2]) {
    p.solid(0, y - 0.15, 3.504, 1.064, 0.3, 0.48, oak, WOOD)
    p.light(0, y + 1.7, 3.92, 5, 1.71)
  }
  p.block(0, 0, 1.519, 0.356, 11.35, 9.84)
  p.glyph(star, 0, 10.59, 0, 0.217, 0.356, gold, LIGHT)
  p.glow(0, 10.6, 0, 1.731, 0.453)
}
function secret(m: Motion, p: Part) {
  // The rolling shelf reveals a reading window over a fixed low desk.
  // The side door stays open so no one can be trapped by another player.
  p.solid(0, 0.51, 0, 7.05, 1.02, 0.71, walnut, WOOD)
  p.solid(0, 3.93, 0, 7.05, 1.74, 0.29, teal, WOOD)
  p.solid(0, 2.175, 0.031, 0.36, 4.35, 0.42, brass, BEAM)
  books(p.at(1.72, 0.946, 0), 3, 3)
  p.solid(-2.09, 1.164, 0.307, 0.462, 0.626, 0.394, 0x4877ab)
  p.glyph(star, -2.09, 1.16, 0.528, 0.043, 0.069, gold, LIGHT)
  interact(p, 'bayShelf', -2.09, 1.45, 0.56)
  const shelf = p.at(-1.786, 1.117, -0.432)
  nearbyMotion(
    m,
    39,
    shelf,
    (q) => books(q, 3.13, 3, true),
    (o, s) => {
      const u = s.slow ? 1 : smooth(0, 1.07, s.age('bayShelf'))
      const x = (s.count('bayShelf') % 2 ? u : 1 - u) * 3.503
      o.position.x = shelf.x + shelf.c * x
      o.position.z = shelf.z - shelf.s * x
    }
  )
  p.solid(-3.371, 2.281, -1.419, 0.263, 4.562, 2.657, teal)
  bench(p.at(1.36, 0, -4.71), 'Hidden')
  const tea = p.at(-0.791, 0, -4.14)
  tea.solid(0, 0.43, 0, 1.211, 0.86, 0.82, oak, WOOD)
  lantern(tea.at(0, 0.876, 0), 0.845)
  books(p.at(2.956, 0, -2.74, -R), 3.2, 5)
  p.light(0, 2.361, -3.68, 5.67, 2.56)
}
function globe(m: Motion, p: Part) {
  p.solid(0, 0.494, 0, 1.073, 0.988, 1.073, teal)
  p.solid(0, 0.992, 0, 1.399, 0.104, 1.407, brass)
  p.solid(0, 1.852, 0, 0.942, 1.397, 0.964, midnight)
  interact(p, 'bayGlobe', 0, 1.371, 0.617)
  nearbyMotion(
    m,
    48,
    p.at(0, 1.828, 0),
    (q) => {
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 36; i++) {
          const a = (i * Math.PI) / 18,
            r = 0.839 + 0.093 * j
          q.cube(
            Math.cos(a) * r,
            Math.sin(a) * r * (j - 1) * 0.764,
            Math.sin(a) * r * (j === 1 ? 1 : 0.656),
            i === 3 + j * 9 ? 0.284 : 0.083,
            i % 4 ? gold : cream,
            LIGHT
          )
        }
    },
    (o, s) => {
      const t = s.age('bayGlobe')
      o.rotation.y = s.slow ? 0 : s.t * 0.228 - 6.28 * (1 - smooth(0, 5, t))
      o.rotation.z = 0.245
    }
  )
  p.light(0, 2.743, 0, 5.418, 1.6)
}
function library(m: Motion, p: Part) {
  // The three floors wrap the stairwell, connected on two sides, with
  // a north door on the middle floor leading out to the roof walk.
  p.solid(0, -0.08, 0, 16, 0.24, 20, oak, WOOD)
  for (let i = 0; i < 3; i++) {
    const floor = p.at(0, i * level, 0)
    if (i) {
      floor.solid(0, -0.142, 4.4, 16, 0.284, 11.2, oak, WOOD)
      floor.solid(4.25, -0.142, -4.9, 7.5, 0.284, 7.4, oak, WOOD)
      floor.solid(-7.45, -0.142, -4.9, 1.1, 0.284, 7.4, oak, WOOD)
      floor.solid(0, -0.142, -9.3, 16, 0.284, 1.4, oak, WOOD)
      for (const k of [-1, 1]) {
        railing(floor.at(-3.2 + 2.512 * k, 0, -1.153), 2.301)
        railing(floor.at(-3.2 + 3.727 * k, 0, -4.87, R), 7.4)
      }
      railing(floor.at(-3.2, 0, -8.652), 7.401)
    }
    const front = floor.at(0, 0, 9.9)
    if (!i) door(front, 16, level, 4.7, parchment, 3.8)
    else {
      for (const k of [-1, 1]) front.solid(k * 4.71, 0.541, 0, 6.48, 1.082, 0.258, parchment)
      front.solid(0, 4.125, 0, 16, 1.35, 0.258, parchment)
      for (let k = -3; k <= 3; k++) if (k !== 0) column(front.at(k * 2.5, 0, 0), level, teal, 0.274)
      // Open upper loggias look down to the cobbles, unlike the lit panes below.
      floor.solid(0, -0.108, 10.828, 16, 0.216, 1.864, teal, WOOD)
      railing(floor.at(0, 0, 11.686), 16, teal, true)
      for (const k of [-1, 1]) railing(floor.at(k * 7.91, 0, 10.84, R), 1.74)
    }
    floor.solid(0, 2.4, -9.912, 16, 4.8, 0.243, parchment)
    for (const k of [-1, 1]) {
      const side = floor.at(7.915 * k, 0, 0, k * R)
      if (k > 0 && i === 1) {
        const cut = floor.at(7.915, 0, 7.01, R)
        door(cut, 5.94, level, 3.04, parchment)
        floor.solid(7.915, level / 2, -2.97, 0.242, level, 14.06, parchment)
      } else side.solid(0, level / 2, 0, 20, level, 0.242, parchment)
      for (const j of [-2, -1, 0, 1, 2]) {
        if (k > 0 && i === 1 && j === -2) continue
        pane(side.at(j * 3.81, 2.35, 0.211), 2.306, 2.674, 0xffc67c)
      }
      side.solid(0, 4.637, 0.127, 20.496, 0.328, 0.429, teal, WOOD)
      column(front.at(k * 7.58, 0, 0.188), level, teal, 0.556)
      if (!i) pane(front.at(k * 4.973, 2, 0.19), 3.34, 2.744)
      if (k === 1) front.solid(0, 4.549, 0.19, 16.65, 0.446, 0.472, teal)
      floor.light(k * 4.25, 2.706, 5.365, 7.216, 2.35)
      floor.light(k * 3.91, 2.834, -5.37, 7.42, 2.149)
      books(floor.at(k * 7.292, 0, 2.119, -k * R), 4.71, 6)
    }
    for (const side of [-1, 1]) {
      // Golden ceiling lights frame the red carpet and the stair landings.
      pendant(floor.at(1.845 * side, 4.618, 3.954), 0.415, 0xffd893, 6.3)
      pendant(floor.at(5.328 * side, 4.618, 9.281), 0.314, 0xff795f)
      floor.light(4.372 * side, 2.594, 0.035, 5.39, 1.472)
      floor.box(6.421 * side, 3.764, 2.112, 0.114, 0.102, 4.772, 0xffda8d, LIGHT)
    }
    floor.box(0, 0.056, 5.287, 4.411, 0.029, 8.756, 0xa8414f, SOFT)
    for (const k of [-1, 1]) floor.box(2.042 * k, 0.073, 5.287, 0.089, 0.023, 8.708, gold)
    if (!i) secret(m, floor.at(4.112, 0, -3.716))
    else {
      books(floor.at(4.238, 0, -9.4), 6.13, 6)
      if (i === 2) globe(m, floor.at(4.253, 0, -5.751))
      else bench(floor.at(5.67, 0, -5.428, -R), 'Library')
    }
    if (i === 2) {
      const desk = floor.at(0, 0, 5.967)
      desk.solid(0, 0.463, 0, 4, 0.926, 1.52, walnut, WOOD)
      for (const k of [-1, 1]) {
        lantern(desk.at(k * 1.67, 0.926, 0), 0.622)
        desk.box(k * 0.351, 0.946, 0, 0.67, 0.111, 0.938, cream)
        for (let j = -2; j <= 2; j++) desk.box(k * 0.351, 1.005, j * 0.147, 0.427, 0.015, 0.034, oak)
      }
    }
  }
  spiral(p.at(-3.2, 0, -4.9))
  p.solid(0, 14.51, 0, 17.006, 0.337, 21.124, teal, WOOD)
  for (let j = 0; j < 10; j++) {
    const w = 16.957 - j * 1.627
    p.solid(0, 14.87 + 0.439 * j, 0, w, 0.467, 21.08 - j * 0.387, j % 3 ? teal : snow, j % 3 ? WOOD : SNOW)
  }
  for (const side of [-1, 1]) {
    const q = p.at(4.616 * side, 0, 11.801)
    // Red silk bookmark bands on the loggias.
    for (const y of [5.279, 10.074]) {
      q.box(0, y, 0, 4.583, 0.746, 0.083, 0xad2b42, SOFT)
      q.box(0, y - 0.326, 0.059, 4.591, 0.051, 0.045, brass)
      for (let i = -3; i <= 3; i++)
        q.glyph(star, i * 0.594, y, 0.092, i % 2 ? 0.041 : 0.062, 0.047, i % 2 ? gold : cream, LIGHT)
    }
  }
  board(m, p.at(0, 4.561, 11.92), '星湾图书馆', 5.119)
  const crest = p.at(0, 15.838, 10.529)
  for (const k of [-1, 1]) {
    crest.solid(k * 1.5, 0.301, 0, 2.894, 2.596, 0.271, parchment)
    for (let j = 0; j < 4; j++) crest.box(k * 1.5, j * 0.423 - 0.347, 0.152, 1.853, 0.072, 0.053, brass)
  }
  crest.glyph(star, 0, 1.454, 0.236, 0.23, 0.19, gold, LIGHT)
  crest.glow(0, 1.454, 0.391, 2.971, 0.43)
}

function roofWalk(p: Part) {
  // Two 22-step paths sit just above the snow, leaving the old gable
  // colliders and chimney intact. The route always has stairs back down.
  for (const [x, z] of [
    [-41.6, 53],
    [-21.6, 50],
  ]) {
    flight(p.at(x, 5.84, z + 7.672), 22, 7.63, 1.862, 0.214, 1, 0x85624e)
    p.solid(x, 10.427, z - 0.914, 2.13, 0.242, 2.06, oak, WOOD)
    railing(p.at(x, 10.548, z - 1.894), 2.112, teal, true)
    p.solid(x, 5.684, z + 8.556, 2.15, 0.312, 1.98, oak, WOOD)
  }
  // The library threshold and landing are separated by a five-riser run.
  p.solid(-36, 4.655, 62.365, 2.48, 0.29, 3.33, oak, WOOD)
  flight(p.at(-37.226, 4.8, 61.81, R), 5, 1.87, 2.05, 0.208, -1)
  flight(p.at(-34.774, 4.8, 61.81, -R), 5, 1.87, 2.05, 0.208, 1)
  p.solid(-40.347, 5.694, 61.78, 2.53, 0.292, 2.21, oak, WOOD)
  p.solid(-31.89, 5.694, 60.183, 2.03, 0.292, 5.386, oak, WOOD)
  railing(p.at(-40.67, 5.84, 62.768), 3.613, teal, true)
  woodLink(p.at(-26.749, 5.84, 58.556), 10.295)
  for (const x of [-32.212, -28.21, -24.312]) {
    column(p.at(x, 0, 59.246), 5.693, teal, 0.241)
    p.light(x, 3.3, 59.811, 4.82, 1.373)
  }
}
function woodLink(p: Part, w: number) {
  p.solid(0, -0.144, 0, w, 0.288, 2.07, oak, WOOD)
  for (let j = 1; j < 35; j++)
    p.box((j / 35 - 0.5) * w, 0.008, 0, 0.374, 0.021, 2.03, j % 2 ? brass : oak, WOOD)
  for (const s of [-1, 1]) railing(p.at(0, 0, s * 0.974), w - 2.155, teal, true)
}
function greenhouse(m: Motion, p: Part) {
  // Narrow wintergarden behind the flower shop, entered at either end
  // or through the shop. Cyan mullions surround clear glazed openings.
  const glass = 0x7bc4c3
  p.solid(0, -0.098, 0, 4.15, 0.246, 13.855, teal, WOOD)
  for (const k of [-1, 1]) {
    door(p.at(0, 0, k * 6.86, k < 0 ? Math.PI : 0), 4.18, 4.25, 2.15, teal)
    for (let j = -3; j <= 3; j++) {
      if (k > 0 && !j) continue
      const pole = p.at(k * 2.032, 0, j * 2.248)
      column(pole, 4.024, teal, 0.119)
      if (k < 0 && Math.abs(j) < 3) {
        const tub = pole.at(0.677, 0, 0)
        tub.solid(0, 0.34, 0, 1.069, 0.68, 1.18, oak, WOOD)
        bouquet(tub.at(0, 0.68, 0), 1.408)
        nearbyMotion(
          m,
          36,
          tub.at(0, 1.133, 0),
          (q) => {
            for (let u = 0; u < 6; u++)
              q.cube(
                Math.sin(u) * 0.336,
                0.51 + u * 0.083,
                Math.cos(u) * 0.283,
                0.136,
                u % 2 ? pink : gold,
                LIGHT
              )
          },
          (o, s) => {
            const amount = s.count('bayBloom') % 2
            o.scale.setScalar(
              0.27 +
                0.693 *
                  (s.slow
                    ? amount
                    : amount
                      ? smooth(0, 0.836, s.age('bayBloom'))
                      : 1 - smooth(0, 0.836, s.age('bayBloom')))
            )
            o.rotation.y = s.slow ? 0 : s.t * 0.834
          }
        )
      }
    }
    for (let j = 0; j < 4; j++) {
      const q = p.at(k * (1.806 - j * 0.517), 4.084 + j * 0.245, 0)
      q.solid(0, 0, 0, 0.536, 0.127, 13.921, j % 2 ? teal : glass)
      for (let i = -3; i <= 3; i++) q.box(0, 0.08, 2.205 * i, 0.543, 0.13, 0.084, cream)
    }
  }
  p.solid(-2.024, 0.492, 0, 0.155, 0.984, 13.745, teal)
  const valve = p.at(-1.43, 0, 1.14)
  valve.solid(0, 0.618, 0, 0.484, 1.236, 0.479, brass)
  valve.cube(0, 1.307, 0, 0.322, gold, LIGHT)
  interact(valve, 'bayBloom', 0, 1.37, 0)
  for (const z of [-4.5, 0, 4.5]) p.light(0, 2.31, z, 5.718, 1.936)
  board(m, p.at(0, 3.682, 7.003), '冬日温室', 2.45, teal)
}

export function bookDistrict(m: Motion, p: Part) {
  library(m, p.at(-43, 0, 72, R))
  roofWalk(p)
  greenhouse(m, p.at(-53.52, 0, 33))
  // The bakery lane climbs to a little two-level attic house: a through
  // kitchen below, laundry and a snow-covered roof terrace above.
  const house = p.at(-8.03, 0, 25.92)
  flight(house.at(0, 0, 6.23), 6, 2.4, 6.23, 0.2)
  house.solid(0, 0.573, 0, 6.67, 1.254, 7.802, 0xc38963)
  door(house.at(0, 1.2, 3.72), 6.624, 4.35, 2.21, 0xf4ba96)
  house.solid(0, 3.341, -3.752, 6.668, 4.29, 0.25, parchment)
  for (const k of [-1, 1]) {
    house.solid(k * 3.196, 3.341, 0, 0.231, 4.29, 7.591, parchment)
    pane(house.at(k * 2.293, 3.291, 3.897), 1.115, 2.273)
    pane(house.at(k * 3.325, 3.331, 0, k * R), 2.41, 2.572)
  }
  house.solid(1.23, 5.371, 0, 4.202, 0.298, 7.59, oak, WOOD)
  house.solid(-2.114, 5.372, 3.106, 2.439, 0.296, 1.452, oak, WOOD)
  flight(house.at(-2.031, 1.2, -2.253, Math.PI), 20, 4.677, 2.126, 0.216, 1)

  for (const k of [-1, 1]) {
    if (k > 0) door(house.at(3.173 * k, 5.52, 0, k * R), 7.651, 3.77, 2.71, 0xc36647)
    else house.solid(-3.173, 7.405, 0, 0.26, 3.77, 7.651, 0xc36647)
    house.solid(0, 7.319, k * 3.694, 6.46, 3.621, 0.238, 0xc36647)
    for (const j of [-1, 1]) pane(house.at(j * 1.49, 7.356, k * 3.867, k < 0 ? Math.PI : 0), 1.832, 2.068)
  }
  for (let j = 0; j < 7; j++)
    house.solid(
      0,
      9.356 + j * 0.343,
      0,
      7.12 - j * 0.976,
      0.366,
      8.167,
      j % 2 ? teal : snow,
      j % 2 ? WOOD : SNOW
    )
  bench(house.at(1.627, 1.2, -2.794), 'Baker')
  pendant(house.at(0.536, 5.214, -1.862), 0.247)
  pendant(house.at(1.21, 9.221, 0.862), 0.481, 0xffd677)
  house.light(0, 3.612, 2.431, 5.71, 2.225)
  house.light(0, 7.614, 0, 5.69, 2.06)
  for (const k of [-1, 1]) {
    if (k < 0) continue
    house.solid(k * 4.15, 5.374, 0, 2.03, 0.292, 5.08, snow, SNOW)
    railing(house.at(k * 5.097, 5.52, 0, R), 5.015, teal, true)
    for (const z of [-2.47, 2.47]) railing(house.at(k * 4.097, 5.52, z), 2.072)
  }
  const yard = p.at(-45, 0, 43)
  for (const k of [-1, 1]) {
    lamp(yard.at(k * 5.44, 0, 0))
    planter(yard.at(k * 3.992, 0, 0.805), 2.15, 1.074)
  }
  yard.box(0, 3.239, 0, 11, 0.052, 0.06, walnut)
  for (let i = -4; i <= 4; i++) {
    const cloth = yard.at(i * 1.052, 0, 0)
    cloth.box(0, 2.742, 0, 0.794, 0.982, 0.085, [cream, pink, teal][(i + 4) % 3], SOFT)
    cloth.box(0, 2.43, 0.001, 0.821, 0.109, 0.092, brass)
  }
}
