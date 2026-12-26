import { type Part, BEAM, LIGHT, NEON, SOFT, WOOD, star, heart } from './blocks.ts'
import type { Motion } from './district.ts'
import { bubbleCount, bubbleStep, cloudDock } from './dream-layout.ts'
import { cloud, ice, ink, page, paperLantern, stitch, gilt, chain, starBlock } from './dream-paper.ts'
import { animate } from './dream-stage.ts'
import { dreamBubbles } from './dream-sky.ts'
import { seaWhale } from './dream-whale.ts'
import { tau } from './dream-routes.ts'

const iris = 0x9184f1,
  blue = 0x498bb9,
  foam = 0x85dfed,
  lilac = 0xeab2ff,
  coral = 0xfc8394
const palette = [0x8387ca, 0xad668e, 0x4a969e, 0x7296d4, 0xc47d76]

function jetty(m: Motion, p: Part) {
  dreamBubbles(m)
  p.light(2.2, 2.8, 11.35, 7.14, 1.98)
  for (let i = 0; i < bubbleCount; i++) {
    const { x, y, z, angle } = bubbleStep(i)
    const q = p.at(x, y, z, angle)
    q.solid(0, -0.146, 0, 1.299, 0.292, 1.358, i % 2 ? 0x937ded : 0x588bcc, SOFT)
    for (const s of [-1, 1]) {
      q.box(0, 0.01, s * 0.63, 1.263, 0.025, 0.096, foam, LIGHT)
      q.box(s * 0.603, 0.01, 0, 0.091, 0.025, 1.249, lilac, LIGHT)
    }
    q.box(0, 0.013, 0, 0.33, 0.031, 0.322, i % 4 === 0 ? gilt : ice, LIGHT, Math.PI / 4)
    if (i % 4 === 0) {
      q.light(0, 1.28, 0, 5.191, 1.621)
      q.glow(0, 0.17, 0, 0.83, 0.22, foam)
    }
  }
  const dock = p.at(0.49, cloudDock.y, -8.2)
  cloud(dock, 7.39, 0xcecbff, true)
  dock.solid(-0.49, -0.096, -2.409, 3.57, 0.214, 2.71, blue, WOOD)
  for (const s of [-1, 1]) {
    dock.solid(-0.49 + s * 1.57, 0.516, -3.43, 0.156, 1.062, 0.162, ink, BEAM)
    dock.glyph(star, -0.49 + s * 1.57, 1.274, -3.402, 0.117, 0.159, gilt, LIGHT)
    dock.glow(-0.49 + s * 1.57, 1.289, -3.32, 1.39, 0.33, gilt)
  }
  for (const side of [-1, 1]) {
    const edge = dock.at(-0.49 + side * 2.42, 0, -1.6)
    edge.solid(0, 0.862, 0, 0.1, 1.724, 0.104, ink, BEAM)
    paperLantern(edge.at(0, 1.837, 0), 0.739)
  }
  stitch(
    dock,
    [
      [1.49, 1.489],
      [-0.49, 0.136],
      [-0.49, -2.785],
    ],
    gilt
  )
  dock.light(-0.49, 2.79, -1.49, 7.67, 2.251)
  stitch(
    p,
    [
      [0, 17.108],
      [0, 14.77],
      [-1.75, 11.54],
    ],
    gilt
  )
  stitch(
    p,
    [
      [0.45, 14.962],
      [2.11, 11.38],
    ],
    foam
  )
  for (let i = 0; i < 26; i++) {
    const a = (tau * i) / 26
    p.box(
      2.2 + 1.431 * Math.sin(a),
      0.041,
      11.35 + 1.431 * Math.cos(a),
      0.276,
      0.073,
      0.087,
      i % 2 ? lilac : foam,
      LIGHT,
      a
    )
  }
}

function jellyfish(m: Motion, p: Part) {
  const colours = [foam, lilac, coral, 0xffc871]
  for (let j = 0; j < 9; j++) {
    const colour = colours[j % 4]
    const x = j === 0 ? 13.9 : 12.5 + 0.85 * j
    const z = j === 0 ? 3.7 : 9.4 - j * 2.26
    const y = j === 0 ? 1.71 : 3.7 + (j % 4) * 1.23
    const centre = p.at(x, y, z)
    animate(
      m,
      centre,
      (q) => {
        q.box(0, 0, 0, 1.939, 0.36, 1.85, colour, NEON)
        q.box(0, 0.307, 0, 1.653, 0.323, 1.655, colour, LIGHT)
        q.box(0, 0.593, 0, 1.18, 0.311, 1.18, ice, LIGHT)
        for (const k of [-1, 1]) {
          q.cube(0.382 * k, 0.018, 0.945, 0.159, ink)
          q.box(0.707 * k, -0.069, 0.952, 0.197, 0.111, 0.082, page, LIGHT)
        }
        for (let i = 0; i < 7; i++) {
          const a = (tau * i) / 7
          for (let l = 0; l < 4; l++) {
            q.box(
              0.646 * Math.cos(a) + 0.085 * Math.sin(l * 1.348),
              -0.316 - 0.271 * l,
              0.635 * Math.sin(a) + 0.066 * Math.cos(l * 1.34),
              0.149,
              0.323,
              0.149,
              l % 2 ? colour : ice,
              NEON
            )
          }
        }
      },
      (mesh, s, a) => {
        const time = s.slow ? 0 : s.t
        const wave = s.slow ? 0 : Math.sin(time * 1.8 + j)
        const lit = a.glow > 0 ? Math.min(1, a.glow / 3, (18 - a.glow) / 3) : 0
        const target = lit * Number(j > 0)
        mesh.position.set(
          centre.x + 0.31 * Math.sin(time * 0.82 + j) * (s.slow ? 0 : 1) - target * (1.24 * j + 2.42),
          centre.y + wave * 0.161 + target * (1.875 + j * 0.29),
          centre.z + target * (0.71 * j - 5.72)
        )
        mesh.rotation.y = -0.494 + 0.472 * Math.sin(time * 0.62 - j)
        const r = (j === 0 ? 0.89 : 0.53 + 0.121 * (j % 4)) * (1 + 0.128 * lit)
        mesh.scale.set(r * (1 + 0.0623 * wave), r * (1 - 0.071 * wave), r * (1 + 0.0623 * wave))
      }
    )
    centre.light(0, 0.153, 0, 5.67, 1.384)
  }
  stitch(
    p,
    [
      [3.83, 12.49],
      [10.571, 7.44],
      [13.59, 4.51],
    ],
    ice
  )
}

function shell(p: Part) {
  const q = p.at(-18.5, 0, -6, 0.37)
  for (let i = 0; i < 31; i++) {
    const a = i * 0.324,
      t = 1 - i / 34
    const r = 0.34 + 1.88 * t
    q.solid(
      r * Math.cos(a),
      2.52 + r * Math.sin(a),
      -0.264 + i * 0.044,
      0.28 + t * 0.724,
      0.24 + t * 0.718,
      1.382 + 0.75 * t,
      i % 2 ? coral : 0xffbcaa,
      SOFT
    )
    q.box(r * Math.cos(a), 2.52 + r * Math.sin(a), 0.838 + i * 0.037, 0.084, 0.076, 0.431, gilt, LIGHT)
  }
  q.solid(0, 0.358, 0, 4.96, 0.716, 2.751, iris, SOFT)
  q.solid(0, 0.738, 0, 4.731, 0.268, 2.514, lilac, SOFT)
  q.glyph(heart, 0, 0.497, 1.413, 0.089, 0.067, page, LIGHT)
  q.glow(0, 2.64, 1.34, 4.129, 0.308, lilac)
  q.light(0, 3.19, 2.571, 7.141, 2.22)
  stitch(
    p,
    [
      [-3, 10.384],
      [-12.87, 5.39],
      [-17.8, -3.46],
    ],
    coral
  )
}

function upsideTown(m: Motion, p: Part) {
  // The coast is above the reader. The slate roofs point towards the
  // rider while the foundations disappear into the ocean.
  const q = p.at(0, 30.84, -3.4)
  q.solid(0, -0.379, 0, 37.73, 0.749, 11.619, blue, SOFT)
  q.solid(0, -0.652, 0, 22.213, 1.08, 18.351, blue, SOFT)
  q.solid(0, -0.85, 0, 15.088, 1.314, 22.574, iris, SOFT)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const tower = q.at(s * (5.33 + i * 3.916), -1, (i % 2 === 0 ? 1 : -1) * (5.28 + i * 0.436), s * 0.185)
      const h = 4.1 + (i % 3) * 1.176
      tower.solid(0, 0.36, 0, 5.76, 1.379, 5.636, blue, SOFT)
      tower.solid(0, -h / 2, 0, 4.39, h, 4.671, palette[i], SOFT)
      for (let j = 0; j < 5; j++) {
        tower.solid(0, -h - j * 0.384, 0, 5.372 - j * 0.951, 0.387, 5.218, (i + j) % 2 ? ink : iris, SOFT)
      }
      for (let k = 0; k < 4; k++) {
        const front = tower.at(0, 0, 0, (k * Math.PI) / 2)
        for (const d of [-1, 1]) {
          front.solid(d * 1.112, -h * 0.63, 2.336, 0.91, 1.575, 0.311, gilt, LIGHT)
          front.box(d * 1.112, -h * 0.63, 2.508, 0.116, 1.574, 0.089, ink)
          front.box(d * 1.112, -h * 0.63, 2.508, 0.928, 0.113, 0.089, ink)
          front.box(d * 2.113, -h * 0.533, 2.32, 0.157, h * 0.933, 0.183, ink, SOFT)
        }
      }
      tower.solid(0, -h - 2.25, 0, 0.188, 0.98, 0.188, gilt, NEON)
      tower.glyph(star, 0, -h - 2.696, 0, 0.146, 0.237, page, LIGHT)
      tower.glow(0, -h - 2.746, 0, 2.26, 0.274, gilt)
    }
  }
  const clock = q.at(0, -1, 0)
  clock.solid(0, -3.211, 0, 5.861, 6.437, 5.84, ink, BEAM)
  for (let i = 0; i < 4; i++) {
    const face = clock.at(0, -3.7, 0, (i * Math.PI) / 2)
    face.solid(0, 0, 2.96, 4.244, 4.228, 0.253, ice, NEON)
    for (let j = 0; j < 12; j++)
      face.box(
        1.781 * Math.sin((j * tau) / 12),
        1.781 * Math.cos((j * tau) / 12),
        3.117,
        0.203,
        0.207,
        0.112,
        ink
      )
    animate(
      m,
      face.at(0, 0, 3.239),
      (t) => {
        t.box(0, -0.694, 0, 0.115, 1.679, 0.155, ink)
        t.box(0.462, 0, 0, 1.244, 0.153, 0.155, ink)
        t.cube(0, 0, 0, 0.325, gilt, LIGHT)
      },
      (mesh, s) => {
        mesh.rotation.order = 'YXZ'
        mesh.rotation.z = s.slow ? 0 : s.t * 0.202
      }
    )
  }
  for (let j = 0; j < 7; j++) {
    const w = 7.061 - j * 0.91
    clock.solid(0, -6.631 - j * 0.442, 0, w, 0.478, w, j % 2 ? 0x9e8595 : iris, SOFT)
  }
  starBlock(clock.at(0, -10.334, 0), 0.445, 0.486)
  clock.glow(0, -10.364, 0, 4.763, 0.462, gilt)
  chain(q.at(-23, -6, 8.4), [18, 1, 3.47], 2.624, [lilac, gilt, foam])
  chain(q.at(5, -5, 11.87), [18, -1, -4.48], 2.624, [lilac, gilt, foam])
  for (let i = 0; i < 12; i++) {
    const fish = p.at(0, 11.32 + (i % 4) * 2.24, 0)
    animate(
      m,
      fish,
      (t) => {
        const colour = i % 2 ? foam : lilac
        t.box(0, 0, 0, 0.346, 0.578, 1.156, colour, LIGHT)
        t.box(0, 0, 0.63, 0.217, 0.322, 0.271, colour, LIGHT)
        t.box(0, 0, -0.642, 0.241, 0.349, 0.231, colour, LIGHT)
        t.box(0, 0, -0.822, 0.137, 0.657, 0.202, gilt, LIGHT)
        t.box(0, 0, -1, 0.11, 0.837, 0.207, gilt, LIGHT)
        for (const s of [-1, 1]) t.cube(s * 0.178, 0.087, 0.39, 0.123, ink)
      },
      (mesh, s) => {
        const t = (s.slow ? 0 : s.t * 0.127) + i * 0.104 + (i % 2 === 0 ? Math.PI : 0)
        const r = 8.27 + (i % 3) * 2.267
        mesh.position.x = p.x + r * Math.sin(t)
        mesh.position.z = p.z + r * Math.cos(t)
        mesh.rotation.y = t + Math.PI / 2
      }
    )
  }
}

export function skySea(m: Motion, p: Part) {
  jetty(m, p)
  jellyfish(m, p)
  shell(p)
  upsideTown(m, p)
  seaWhale(m, p)
  for (const [x, z] of [
    [-22, 12],
    [14, 16],
    [21, -8],
    [-9, -18],
    [9, -20],
    [-10, 21],
    [0, 16],
    [3, 3],
  ]) {
    const q = p.at(x, 0, z)
    q.light(0, 2.66, 0, 7.76, 1.635)
    if (Math.hypot(x, z) < 18) continue
    for (let i = 0; i < 11; i++) {
      const a = i * 2.411,
        r = 1.104 + 1.948 * p.rnd(),
        h = 0.875 + p.rnd() * 2.915
      const b = q.at(Math.sin(a) * r, 0, Math.cos(a) * r, a)
      const colour = i % 2 ? 0x366f9a : 0x8564b1
      b.solid(0, h * 0.36, 0, 0.169, h * 0.72, 0.168, colour, BEAM)
      b.solid(0.263, h * 0.674, 0, 0.659, 0.142, 0.151, colour, BEAM)
      b.solid(0.523, h * 0.852, 0, 0.149, h * 0.37, 0.149, colour, BEAM)
      b.glyph(star, 0.526, h, 0, 0.077, 0.098, i % 2 ? foam : lilac, LIGHT)
    }
  }
}
