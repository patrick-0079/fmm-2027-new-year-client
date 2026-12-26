import { type Part, BEAM, CHECK, GINGHAM, LIGHT, R, SOFT, WOOD, heart, star } from './blocks.ts'
import type { Motion } from './district.ts'
import { deskTop, folds } from './dream-layout.ts'
import {
  chain,
  gilt,
  ice,
  ink,
  lettering,
  page,
  raspberry,
  paperLantern,
  starGate,
  stitch,
} from './dream-paper.ts'
import { cup, dreamRides, tau, trackLength, trainAt } from './dream-routes.ts'
import { animate, moveModel, paperStep } from './dream-stage.ts'

const oak = 0xb16852,
  dark = 0x63374e,
  mint = 0x69cbb7,
  sky = 0x6699d3,
  peach = 0xff9d83
const bindings = [raspberry, sky, 0x47988f, 0xeb9657, 0x9966ac]

function room(m: Motion, p: Part) {
  // A room the size of a district. Long floorboards, large checks, split
  // window frames and outsized brass fittings establish the player's scale.
  for (let j = -13; j <= 13; j++) {
    const row = p.at(0, 0, j * 2)
    for (let i = -3; i <= 3; i++) {
      row.box(
        i * 9.5 + (j % 2) * 2.45,
        -0.19,
        0,
        9.486,
        0.378,
        1.988,
        [0xd78057, 0xcc7150, 0xc46a4a][(i + j + 33) % 3],
        WOOD
      )
      for (const s of [-1, 1]) row.box(i * 9.5 + (j % 2) * 2.45 + s * 4.33, 0.004, 0, 0.1, 0.008, 0.1, dark)
    }
  }
  for (const s of [-1, 1]) {
    const wall = p.at(s * 29.7, 0, 0, -s * R)
    wall.solid(0, 9.5, 0, 54, 19, 0.56, 0xd67b73, SOFT)
    const back = p.at(0, 0, 26.7, Math.PI)
    if (s === 1) back.solid(0, 9.5, 0, 60, 19, 0.56, 0xd67b73, SOFT)
    for (const q of s === 1 ? [wall, back] : [wall]) {
      const w = q === wall ? 54 : 60
      q.solid(0, 1.61, 0.318, w, 3.22, 0.226, 0x743b4c, WOOD)
      for (const y of [0.44, 2.89, 3.18, 17, 18.4]) {
        q.solid(0, y, 0.46, w, 0.216, 0.35, y === 2.89 ? gilt : oak, WOOD)
      }
      for (let i = -12; i <= 12; i++) {
        q.solid(i * 2.15, 1.71, 0.475, 0.102, 2.18, 0.125, oak, BEAM)
        q.solid(i * 2.15, 10.07, 0.3, 0.43, 13.5, 0.095, 0xfbb48c, SOFT)
        for (let j = 0; j < 4; j++) {
          q.glyph(
            (j + i) % 2 ? star : heart,
            i * 2.15 + 1.066,
            5.36 + j * 3.24,
            0.338,
            0.13,
            0.072,
            (i + j) % 2 ? 0xffc47f : 0xf6a69d,
            SOFT
          )
        }
      }
      q.light(0, 5.3, 1, 13.5, 1.43)
      for (const x of [-18, 18]) q.light(x, 4.4, 1.65, 11.4, 1.37)
    }
  }
  const front = p.at(0, 0, -26.65)
  front.solid(0, 3.04, 0, 60, 6.08, 0.67, 0x7c3d55, WOOD)
  front.solid(16.43, 7.05, 0.21, 19, 2.12, 0.764, oak, WOOD)
  front.solid(16.43, 8.123, 0.265, 19, 0.151, 0.927, gilt, WOOD)
  front.solid(-11.5, 12.5, 0, 37, 13, 0.67, 0xeea087, SOFT)
  front.solid(28, 12.5, 0, 4, 13, 0.67, 0xeea087, SOFT)
  for (const x of [7, 25.8]) {
    front.solid(x, 12.41, 0.2, 0.61, 12.6, 0.95, oak, BEAM)
    front.solid(x, 12.45, 0.83, 0.27, 12.75, 0.46, gilt, WOOD)
  }
  front.solid(16.4, 18.7, 0.23, 20, 0.64, 0.96, oak, WOOD)
  front.solid(16.4, 15, 0.137, 18.2, 0.244, 0.57, oak, WOOD)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 7; j++) {
      const y = 8.12 + j * 1.51,
        w = 2.72 - 1.21 * Math.sin((j * Math.PI) / 6)
      front.solid(16.4 + s * (8.9 - w / 2), y, 1.05, w, 1.54, 0.69, raspberry, SOFT)
      front.box(16.4 + s * (8.9 - w), y, 1.113, 0.146, 1.5, 0.91, gilt, SOFT)
    }
    front.light(16.4 + 7 * s, 9.2, 2.33, 9.3, 2.61)
  }
  // Face of the grandfather clock and a slowly swinging pendulum.
  const clock = front.at(-12, 11, 0.62)
  clock.solid(0, 0, 0, 10, 10, 0.73, dark, WOOD)
  clock.solid(0, 0, 0.409, 9.375, 9.375, 0.27, 0xffd8a2, SOFT)
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12
    clock.box(
      3.91 * Math.sin(a),
      3.91 * Math.cos(a),
      0.633,
      j % 3 ? 0.21 : 0.48,
      j % 3 ? 0.26 : 0.55,
      0.13,
      ink,
      SOFT
    )
  }
  for (const hour of [true, false])
    animate(
      m,
      clock.at(0, 0, hour ? 0.809 : 0.878),
      (q) => {
        const h = hour ? 2.13 : 3.19
        q.box(0, h / 2 - 0.38, 0, hour ? 0.34 : 0.207, h, 0.107, hour ? raspberry : ink)
        q.box(0, h - 0.38, 0, 0.37, 0.37, 0.12, gilt, LIGHT)
      },
      (mesh, s) => {
        mesh.rotation.z = -s.hour * (hour ? tau / 12 : tau)
      }
    )
  clock.box(0, 0, 1, 0.61, 0.61, 0.17, gilt, LIGHT)
  animate(
    m,
    clock.at(0, -4.72, 0.52),
    (q) => {
      q.box(0, -1.84, 0, 0.146, 3.68, 0.15, gilt, BEAM)
      q.glyph(star, 0, -3.8, 0, 0.338, 0.46, gilt, LIGHT)
    },
    (mesh, s) => {
      mesh.rotation.z = s.slow ? 0 : 0.3 * Math.sin(s.t * 2.81)
    }
  )
  clock.light(0, 0, 4, 8.3, 2.41)
  chain(front.at(-25, 17, 1.3), [31, 0, 0], 1.25, [gilt, ice, peach])
  chain(front.at(7, 18.4, 1.5), [19, 0, 0], 1.11, [gilt, ice])
  for (const [x, y, z, s] of [
    [-23, 11, -18, 1.86],
    [-5, 13, -19, 1.35],
    [4, 10.7, -16, 1.72],
    [22, 13, -19, 1.43],
    [-16, 9.5, 1, 1.4],
    [12, 11.41, 3, 1.54],
  ]) {
    p.solid(x, (19 + y) / 2, z, 0.046, 19 - y, 0.046, gilt, BEAM)
    paperLantern(p.at(x, y, z), s)
  }
  for (const [x, z] of [
    [-7, 15],
    [1, 16],
    [11, 15],
    [12, 0],
    [-18, 2],
    [2, -9],
    [-19, -12],
    [-6, -14],
  ]) {
    p.light(x, 3.55, z, 11.1, 1.58)
  }

  const rug = p.at(-1, 0, 13)
  rug.box(0, 0.012, 0, 16.7, 0.028, 11.3, raspberry, GINGHAM)
  for (const i of [-1, 1]) {
    rug.box(i * 8.08, 0.033, 0, 0.21, 0.018, 11.21, gilt)
    rug.box(0, 0.033, i * 5.34, 16.36, 0.018, 0.18, gilt)
    for (let j = 0; j < 42; j++) rug.box(7.97 - j * 0.389, 0.035, i * 5.78, 0.171, 0.04, 0.424, page, SOFT)
  }
  stitch(
    rug.at(0, 0.043, 0),
    [
      [1, 4.32],
      [-2.96, 1.85],
      [-3, -1],
    ],
    page
  )
}

function rail(m: Motion, p: Part) {
  const n = Math.ceil(trackLength / 0.533)
  for (let i = 0; i < n; i++) {
    const t = trainAt((trackLength * i) / n)
    const q = p.at(t.x, 0, t.z, t.heading)
    q.box(0, 0.026, 0, 1.99, 0.067, 0.207, dark, WOOD)
    for (const side of [-1, 1]) {
      q.box(side * 0.72, 0.076, 0, 0.112, 0.104, 0.675, 0x92afc6, SOFT)
      q.box(side * 0.72, 0.136, 0, 0.074, 0.019, 0.66, page)
    }
  }
  const depot = p.at(-10, 0, 18.57)
  depot.light(0, 2.7, 1, 7.2, 1.56)
  depot.solid(0, 0.075, 0, 5.27, 0.15, 1.19, sky, WOOD)
  for (const side of [-1, 1]) depot.glyph(star, side * 2.211, 0.436, 0.22, 0.112, 0.199, gilt, LIGHT)
  for (let i = 0; i < 2; i++) {
    animate(
      m,
      p,
      (q) => {
        q.box(0, -0.216, 0, 1.91, 0.412, 2.69, i ? mint : raspberry, WOOD)
        q.box(0, -0.012, 0, 1.93, 0.033, 2.644, page)
        for (const side of [-1, 1]) {
          q.box(side * 0.911, 0.244, 0, 0.125, 0.527, 2.42, i ? sky : raspberry)
          q.box(side * 0.911, 0.521, 0, 0.126, 0.088, 2.45, gilt, LIGHT)
          for (const k of [-1, 1]) {
            q.box(side * 0.92, -0.271, k * 0.78, 0.201, 0.55, 0.539, ink)
            q.box(side * 1.038, -0.271, k * 0.78, 0.069, 0.242, 0.242, gilt, LIGHT)
          }
        }
        if (i) {
          for (const k of [-1, 1]) q.box(0, 0.273, k * 1.22, 1.66, 0.53, 0.11, sky)
          for (let j = -1; j <= 1; j++) {
            q.box(0, 0.294, j * 0.716, 1.38, 0.56, 0.62, j ? peach : raspberry, CHECK)
            q.box(0, 0.606, j * 0.716, 0.182, 0.055, 0.638, gilt)
            q.box(0, 0.615, j * 0.716, 1.392, 0.05, 0.101, gilt)
          }
        } else {
          q.box(0, 0.31, 1.53, 1.15, 0.94, 1.18, 0x543655, SOFT)
          q.box(0, 1.054, 1.7, 0.55, 0.58, 0.58, dark, BEAM)
          q.box(0, 1.36, 1.7, 0.714, 0.167, 0.715, gilt)
          q.glyph(star, 0, 0.397, 2.15, 0.121, 0.055, gilt, LIGHT)
          q.box(0, 0.34, -1.19, 1.63, 0.68, 0.104, raspberry)
        }
      },
      (mesh, _s, a) => {
        const u = a.ride === 'dreamTrain' ? a.phase : 0
        const distance = trackLength * (u - (Math.sin(tau * u) * 0.78) / tau)
        moveModel(mesh, 1, i ? trainAt(distance - 3.06) : dreamRides.dreamTrain.at(u))
      }
    )
  }
}

function tea(m: Motion, p: Part) {
  const q = p.at(cup.x, deskTop, cup.z)
  q.light(4.38, 2.98, 0, 6.47, 1.68)
  q.solid(0, 0.27, 0, 7.8, 0.54, 7.72, 0x8d5139, SOFT)
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24,
      b = q.at(Math.sin(a) * cup.r, 0, Math.cos(a) * cup.r, a)
    b.solid(0, 0.515, 0, 1.18, 1.03, 0.4, page, SOFT)
    b.solid(0, 1.058, 0, 1.2, 0.154, 0.52, 0xffcf71)
    b.box(0, 0.258, 0.21, 1.16, 0.174, 0.089, mint, SOFT)
    const inner = q.at(Math.sin(a) * 3.61, 0.614, Math.cos(a) * 3.61, a)
    inner.solid(0, 0, 0, 0.955, 0.237, 1.212, 0xa96243, SOFT)
    if (i % 3 === 1) b.glyph(heart, 0, 0.68, 0.24, 0.074, 0.059, raspberry, SOFT)
  }
  q.solid(0, 0.622, 0, 6.48, 0.228, 6.48, 0xa96243, SOFT)
  q.solid(-5.152, 0.816, 0, 1.4, 0.236, 0.734, gilt)
  q.solid(-5.861, 0.517, 0, 0.187, 0.77, 0.768, page, SOFT)
  q.solid(-5.134, 0.165, 0, 1.52, 0.17, 0.762, gilt)
  q.light(0, 3, 0, 7.25, 2.5)
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    q.box(Math.cos(a) * 1.12, 0.756, Math.sin(a) * 1.12, 0.704, 0.031, 0.144, 0xf6c180, SOFT, -a)
  }
  for (const s of [-1, 1]) {
    q.solid(s * 0.41, 0.931, 0.13, 0.63, 0.431, 0.776, s === 1 ? page : peach, SOFT)
  }
  animate(
    m,
    p,
    (b) => {
      b.box(0, -0.115, 0, 1.41, 0.21, 1.83, page, SOFT)
      for (const s of [-1, 1]) {
        b.box(0.677 * s, 0.141, 0, 0.102, 0.449, 1.907, s === 1 ? ice : page, SOFT)
        b.box(0.421 * s, 0.167, 1.1, 0.798, 0.524, 0.109, page, SOFT, s * 0.612)
        b.box(0.421 * s, 0.14, -1.1, 0.798, 0.481, 0.109, page, SOFT, -s * 0.612)
        b.box(0.691 * s, 0.381, 0, 0.124, 0.087, 1.88, raspberry)
      }
    },
    (mesh, s, a) => {
      const u = a.ride === 'dreamBoat' ? a.phase : 0
      moveModel(mesh, 1, dreamRides.dreamBoat.at(u))
      mesh.rotation.z = s.slow ? 0 : 0.027 * Math.sin(s.t * 2.15)
    }
  )
}

function desk(m: Motion, p: Part) {
  const base = p.at(-9.3, 0, -6.1)
  base.solid(0, deskTop - 0.326, 0, 20, 0.65, 14.02, oak, WOOD)
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      base.solid(i * 8.86, 1.497, j * 5.726, 1.1, 2.998, 1.13, dark, BEAM)
      base.solid(i * 8.86, 0.321, j * 5.726, 1.46, 0.642, 1.428, oak, WOOD)
    }
    base.box(0, deskTop - 0.296, i * 7.017, 19.95, 0.133, 0.06, gilt, WOOD)
  }
  const { x, width, count, depth, step, start } = folds
  const baseStep = p.at(x, 0, start)
  for (let i = 0; i < count; i++) {
    const h = (i + 1) * step
    paperStep(baseStep.block(0, -(i + 0.5) * depth, width, depth, h, h - step - 0.028))
  }
  animate(
    m,
    baseStep,
    (q) => {
      for (let i = 0; i < count; i++) {
        const h = (i + 1) * step
        q.box(0, h - 0.046, -(i + 0.5) * depth, width, 0.092, depth, i % 2 ? page : 0xffe7bd, SOFT)
        q.box(0, h - step * 0.53, -i * depth - 0.026, width, step, 0.059, i % 2 ? 0xf79977 : 0x92b5e8, SOFT)
        for (const s of [-1, 1])
          q.box(s * 1.57, h + 0.006, -(i + 0.5) * depth, 0.145, 0.018, depth, raspberry, SOFT)
        q.box(0, h + 0.007, -(i + 0.5) * depth, 0.33, 0.022, 0.159, gilt, LIGHT)
      }
    },
    (mesh, _s, a) => {
      mesh.scale.y = 0.018 + 0.982 * a.fold
    }
  )
  for (const side of [-1, 1]) {
    const candle = p.at(x + side * 2.28, 0, 10.65)
    candle.solid(0, 0.311, 0, 0.391, 0.623, 0.391, raspberry, SOFT)
    candle.box(0, 0.674, 0, 0.122, 0.245, 0.122, gilt, LIGHT)
    candle.glyph(star, 0, 0.85, 0, 0.077, 0.167, gilt, LIGHT)
    candle.glow(0, 0.855, 0.151, 1.563, 0.53, 0xffb542)
  }
  p.box(x, 0.064, 10.77, 3.84, 0.076, 1.55, page, SOFT)
  for (const s of [-1, 1]) p.box(x + s * 0.854, 0.116, 10.58, 2.02, 0.074, 0.128, raspberry, SOFT, s * 0.347)
  p.box(x, 0.115, 10.916, 0.49, 0.126, 0.429, raspberry)
  p.light(x, 1.92, 10.63, 6, 1.77)
  tea(m, p)
  const lamp = p.at(-3.3, deskTop, -10.7)
  lamp.solid(0, 0.261, 0, 3.311, 0.522, 2.256, mint, SOFT)
  lamp.solid(0, 2.94, -0.37, 0.489, 5.01, 0.463, ink, BEAM)
  lamp.solid(0, 5.51, 0.736, 0.484, 0.422, 2.499, mint)
  lamp.solid(0, 0.595, 0.674, 0.668, 0.217, 0.565, gilt)
  for (let j = 0; j < 5; j++)
    lamp.solid(0, 5.638 - 0.314 * j, 1.812, 1.406 + 0.53 * j, 0.32, 1.22 + 0.46 * j, mint, SOFT)
  lamp.solid(0, 4.143, 1.812, 3.641, 0.207, 3.19, gilt)
  lamp.solid(0, 3.899, 1.812, 1.411, 0.425, 1.248, page, LIGHT)
  lamp.light(0, 3.29, 1.812, 7.4, 2.13)
  animate(
    m,
    lamp.at(0, 3.526, 1.892),
    (q) => {
      for (let i = 0; i < 9; i++) {
        const angle = (i * tau) / 9
        q.glyph(
          star,
          1.13 * Math.cos(angle),
          -0.27 - 1.09 * Math.sin(angle * 3),
          1.13 * Math.sin(angle),
          0.066,
          0.088,
          gilt,
          LIGHT
        )
      }
    },
    (mesh, s, a) => {
      mesh.visible = a.lamp
      mesh.rotation.y = s.slow ? 0 : s.t * 0.48
    }
  )
  const top = p.at(0, deskTop, 0)
  stitch(
    top,
    [
      [-4, 0.61],
      [-4, -5.9],
      [-0.25, -7.19],
    ],
    ice
  )
  // Yellow pencil suspended between desk and book stack.
  const pencil = p.at(5.38, deskTop, -7.22)
  pencil.solid(0, -0.451, 0, 9.46, 0.902, 2.522, 0xf4ac48, WOOD)
  pencil.solid(0, -0.986, 0, 8.96, 0.242, 1.758, 0xe3793e, WOOD)
  for (const s of [-1, 1]) {
    pencil.solid(0, -0.421, s * 1.402, 9.46, 0.564, 0.281, 0xc95438, WOOD)
    pencil.box(0, -0.013, s * 1.131, 9.438, 0.04, 0.181, page, SOFT)
  }
  pencil.solid(-4.116, -0.474, 0, 1.232, 0.989, 2.65, raspberry, SOFT)
  pencil.solid(-3.32, -0.491, 0, 0.447, 1.07, 2.711, ice)
  for (let i = 0; i < 5; i++)
    pencil.solid(3.868 + i * 0.431, -0.28, 0, 0.432, 0.601, 2.47 - i * 0.447, i === 4 ? ink : page, SOFT)
  pencil.light(0, 1.816, 0, 6.53, 1.85)
}

function stack(p: Part, w: number, d: number, h: number, n: number) {
  const height = h / n
  for (let i = 0; i < n; i++) {
    const q = p.at(i % 2 ? 0.21 : -0.21, height * i, 0)
    const colour = bindings[i % bindings.length]
    q.solid(0, height / 2, 0, w - 0.36, height - 0.141, d - 0.207, page, SOFT)
    for (const j of [0, height - 0.077]) q.solid(0, j + 0.0385, 0, w, 0.077, d, colour, SOFT)
    q.solid(-w / 2 + 0.076, height / 2, 0, 0.163, height, d, colour, SOFT)
    q.box(0, height * 0.44, d / 2 - 0.087, w - 0.503, 0.028, 0.054, 0xd49b81)
    q.box(0, height * 0.681, d / 2 - 0.087, w - 0.503, 0.03, 0.054, 0xedc7a6)
  }
}

function books(m: Motion, p: Part) {
  stack(p.at(16.029, 0, -8.528), 12.54, 14.85, deskTop, 5)
  stack(p.at(19.874, deskTop, -4.854), 4.29, 7.42, 2.184, 3)
  const thread = p.at(14.97, deskTop, -9.04)
  for (let i = 0; i < 14; i++) {
    const h = (i + 1) * 0.2,
      z = -(i + 0.5) * 0.517
    thread.solid(0, h - 0.148, z, 3.54, 0.296, 0.517, i % 2 ? 0xff89a2 : raspberry, SOFT)
    for (const s of [-1, 1]) {
      thread.box(1.391 * s, h + 0.018, z, 0.122, 0.027, 0.494, page, SOFT)
      if (i % 2 === 0) thread.solid(1.836 * s, h + 0.155, z, 0.194, 0.631, 0.242, peach, SOFT)
    }
  }
  stitch(
    p.at(0, deskTop, 0),
    [
      [10.27, -7.22],
      [14.82, -7.22],
      [14.95, -8.86],
    ],
    sky
  )
  const ball = p.at(19.74, deskTop, -12.01)
  for (let j = -3; j <= 3; j++) {
    const w = 4.07 - 0.25 * j * j
    ball.solid(0, 2.12 + j * 0.59, 0, w, 0.59, w, j % 2 ? raspberry : 0xff9b9d, SOFT)
    for (let i = -2; i <= 2; i++)
      ball.box(0, 2.128 + j * 0.59 + i * 0.117, 0, w + 0.029, 0.053, w + 0.029, peach, SOFT)
  }
  ball.light(0, 2.88, 2.83, 6.95, 1.84)
  const sill = p.at(16.2, 6.4, -21.02)
  sill.solid(0, -0.352, 0, 17.79, 0.704, 9.882, oak, WOOD)
  for (const s of [-1, 1]) sill.solid(7.188 * s, -3.49, -3.55, 1.24, 5.776, 1.163, dark, BEAM)
  sill.box(0, 0.019, 0, 7.74, 0.041, 7.68, 0x7c567f, CHECK)
  starGate(m, sill.at(-1.2, 0, 0.24), ice)
  for (let i = 0; i < 5; i++) {
    animate(
      m,
      sill.at(-1.2, 2.14, -1.1),
      (q) => {
        q.box(0, 0, 0, 0.375, 0.132, 0.914, page, SOFT)
        for (const s of [-1, 1]) {
          q.box(0.35 * s, 0.08, 0, 0.664, 0.089, 0.66, page, SOFT, -s * 0.425)
          q.box(0.666 * s, 0.17, -0.102, 0.198, 0.082, 0.327, ice, LIGHT)
        }
      },
      (mesh, s) => {
        const t = s.slow ? i / 5 : (s.t * 0.127 + i * 0.2) % 1
        mesh.position.x = sill.x - 1.2 + Math.cos(t * 7.22 + i) * t * 6
        mesh.position.y = sill.y + 1.96 + t * 6.44
        mesh.position.z = sill.z - 0.113 - t * 5.349
        mesh.rotation.z = Math.cos(t * 5.13 + i) * 0.26
        mesh.scale.setScalar((s.slow ? 1 : Math.sin(Math.PI * t)) * 0.8)
      }
    )
  }
}

function plush(p: Part) {
  // Stitched fox sitting among the cushions on the other side of the rug.
  const q = p.at(18, 0, 8, -0.98)
  for (const s of [-1, 1]) {
    q.solid(s * 1.73, 0.88, 1.31, 1.95, 1.76, 2.63, peach, SOFT)
    q.box(s * 1.73, 0.89, 2.664, 1.204, 0.79, 0.078, page, SOFT)
    q.glyph(heart, s * 1.73, 0.88, 2.737, 0.096, 0.094, raspberry, SOFT)
    q.solid(s * 2.64, 2.47, 0, 1.39, 2.79, 1.918, 0xe86653, SOFT)
  }
  q.solid(0, 2, 0, 4.83, 3.87, 3.863, 0xed7259, SOFT)
  q.solid(0, 2.34, 1.797, 3.464, 2.706, 0.493, page, SOFT)
  q.solid(0, 4.122, 0, 5.326, 0.649, 4.491, mint, GINGHAM)
  q.solid(1.84, 3.178, 2.171, 0.875, 2.07, 0.345, mint, GINGHAM)
  q.solid(0, 6.77, 0, 7.086, 4.731, 4.94, peach, SOFT)
  q.solid(0, 5.287, 2.463, 5.63, 1.512, 0.41, page, SOFT)
  q.solid(0, 6.173, 2.738, 1.072, 0.526, 0.477, ink, SOFT)
  for (const s of [-1, 1]) {
    q.solid(s * 1.866, 6.86, 2.51, 0.61, 1.086, 0.266, ink, SOFT)
    q.box(s * 1.812, 7.132, 2.657, 0.251, 0.317, 0.123, page, LIGHT)
    q.box(s * 2.829, 6.052, 2.467, 0.919, 0.473, 0.114, 0xff7493, SOFT)
    q.box(s * 1.926, 5.451, 2.684, 0.991, 0.082, 0.078, raspberry, SOFT)
    q.solid(s * 2.273, 9.765, 0.035, 2.265, 1.515, 1.416, peach, SOFT)
    q.solid(s * 2.733, 10.81, 0.035, 1.345, 1.097, 1.314, peach, SOFT)
    q.solid(s * 2.37, 9.766, 0.777, 1.538, 1.246, 0.118, 0xf9788e, SOFT)
  }
  q.glyph(star, 0, 8.29, 2.486, 0.196, 0.121, gilt, LIGHT)
  q.light(0, 5.227, 5.27, 9.32, 2.48)
  const gift = p.at(-16.8, 0, 8.19, 0.36)
  for (let i = 0; i < 3; i++) {
    const t = gift.at((i - 1) * 3.31, 0, i % 2 ? 2 : -0.1)
    const height = [3.66, 2.47, 4.96][i]
    t.solid(0, height * 0.5, 0, 3.3, height, 3.54, bindings[i], CHECK)
    t.solid(0, height + 0.14, 0, 3.54, 0.36, 3.74, bindings[i], SOFT)
    t.box(0, height * 0.5, 0, 0.456, height + 0.11, 3.581, gilt, SOFT)
    t.box(0, height + 0.334, 0, 0.441, 0.032, 3.731, gilt, SOFT)
    for (const k of [-1, 1]) t.glyph(heart, 0.54 * k, height + 0.67, 0, 0.164, 0.34, gilt, SOFT)
  }
}

export function tinyHouse(m: Motion, p: Part) {
  room(m, p)
  rail(m, p)
  desk(m, p)
  books(m, p)
  plush(p)
  lettering(m, p.at(0, 4.664, 26.363, Math.PI), '灯火小屋', 6.84)
}
