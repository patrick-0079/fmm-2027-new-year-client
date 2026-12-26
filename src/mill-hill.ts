import {
  type Part,
  BEAM,
  LIGHT,
  NEON,
  R,
  SNOW,
  SOFT,
  WOOD,
  cream,
  gold,
  oak,
  pine,
  snow,
  star,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { fir } from './garden.ts'
import { lantern, fence, planter } from './props.ts'
import { archSign, balustrade, planks, stairway, trail } from './timber.ts'
import { millTop as top } from './valley-plan.ts'
import { smooth } from './rules.ts'
import { tint } from './lighting.ts'
import {
  beacon,
  bow,
  honey,
  indigo,
  mint,
  plaque,
  rope,
  ruby,
  silk,
  sky,
  tau,
  visibleNear,
  teal,
  violet,
} from './ridge-kit.ts'
import { skiCourse } from './mill-ski.ts'

function bluff(p: Part, x0: number, x1: number, z0: number, z1: number) {
  const w = x1 - x0,
    d = z1 - z0,
    x = (x0 + x1) / 2,
    z = (z0 + z1) / 2
  const stone = 0x61779b
  p.solid(x, top / 2, z, w, top, d, stone)
  p.box(x, top - 0.08, z, w + 0.09, 0.18, d + 0.09, 0xd5dffc, SNOW)
  for (const side of [-1, 1])
    for (const [q, len] of [
      [p.at(x, 0, z + (side * d) / 2, side > 0 ? 0 : Math.PI), w],
      [p.at(x + (side * w) / 2, 0, z, side * R), d],
    ] as const) {
      const n = Math.ceil(len / 1.27)
      for (let j = 0; j < n; j++) {
        const r = q.at(len * ((j + 0.5) / n - 0.5), 0, 0)
        for (let k = 0; k < 5; k++) {
          // Shallow facets keep all summit access stairs free of protrusions.
          const depth = 0.106 + r.rnd() * 0.094
          const y = (top * (k + 0.5)) / 5
          r.box(0, y, 0, len / n - 0.016, top / 5 - 0.021, depth, tint(stone, 0.71 + r.rnd() * 0.44))
          if (k === 4 || r.rnd() < 0.29)
            r.box(0, y + top / 10 - 0.07, 0, len / n, 0.163, depth + 0.068, snow, SNOW)
          if (r.rnd() < 0.19) r.box(0, y, 0.108, 0.56, 0.124, 0.03, 0xabc5de)
        }
      }
    }
}
function approach(m: Motion, p: Part) {
  p.box(-61.5, -0.316, -8.5, 29, 0.631, 51, 0xdbe7ff, SNOW)
  fence(p.at(-76, 0, -34), 29)
  fence(p.at(-76, 0, -34, -R), 51)
  fence(p.at(-76, 0, 17), 29)
  fence(p.at(-47, 0, -34, -R), 17)
  bluff(p, -75.5, -54, -32.5, -13.68)
  bluff(p, -75.71, -62.82, -7.95, 1.88)
  // Two flights share a landing. From the top the ring of warm guide
  // lamps forks into the observatory and the suspended mill walkway.
  stairway(p.at(-49.5, 0, -6.2, R), 26, 5.2, 10.4, 2.53)
  planks(p.at(-61.26, 5.2, -6.2), 2.72, 3.08)
  for (const x of [-62.46, -60.02])
    for (const z of [-7.58, -4.82]) p.solid(x, 2.47, z, 0.239, 4.94, 0.229, pine, BEAM)
  balustrade(p.at(-62.55, 5.2, -6.19, R), 3.04)
  balustrade(p.at(-61.26, 5.2, -4.74), 2.62)
  stairway(p.at(-61.26, 5.2, -7.74), 18, 3.6, 5.94, 2.49)
  archSign(m, p.at(-49.28, 0, -6.2, R), '风车山脊')
  for (const side of [-1, 1]) {
    silk(p.at(-49.29, 2.71, -6.2 + 1.61 * side, R), 0.83, 0.478)
    bow(p.at(-61.26 + 1.16 * side, top + 0.847, -13.79))
  }
  for (let i = 0; i < 4; i++) p.light(-51.4 - i * 2.67, 2.18 + i * 1.34, -6.2, 5.46, 2.7)
  trail(
    p,
    [
      [-47, 1],
      [-51, 1],
      [-51, -4.67],
    ],
    2.36
  )
  trail(
    p,
    [
      [-47, 14],
      [-52, 14],
      [-54.23, 13.5],
    ],
    2.27
  )
  trail(
    p,
    [
      [-51, 1],
      [-51, 11.45],
      [-52, 14],
    ],
    2.31
  )
  for (const [x, z, h] of [
    [-48.83, -26, 5.15],
    [-51.74, -31, 6.62],
    [-49.4, -18.76, 5.61],
    [-52.29, -16.5, 4.43],
    [-53.6, -10.83, 3.59],
    [-60.72, -1.89, 4.22],
    [-56.75, -2.56, 4.18],
    [-48.47, 5.9, 4.67],
    [-48.57, 10.35, 3.64],
    [-67.32, 13.38, 4.82],
    [-70.29, 14.45, 4.63],
    [-73.7, 12.64, 3.6],
  ])
    fir(p.at(x, 0, z), h, 1, true)
  for (const [x, z, h] of [
    [-73.55, -29.34, 5.66],
    [-69.61, -28.46, 4.37],
    [-70.66, -24.17, 5.18],
    [-74.29, -17.12, 3.71],
    [-56.51, -30.61, 4.21],
    [-65.34, -15.47, 2.91],
    [-74.44, -5.94, 3.34],
    [-68.2, -6.71, 3.01],
  ])
    fir(p.at(x, top, z), h, 1, true)
  for (const [x, z] of [
    [-48.91, 3.12],
    [-53.14, 14.88],
    [-48.61, -10.35],
    [-52.49, -13.66],
    [-54.37, -3.81],
  ])
    beacon(p.at(x, 0, z), 2.6)
  for (const [x, z] of [
    [-55.29, -16.32],
    [-68.1, -17.08],
    [-68.81, -20.23],
    [-73.84, -14.83],
    [-69.84, -8.82],
    [-63.89, -6.65],
  ])
    beacon(p.at(x, top, z), 2.84)
  for (const [x, z, span, a] of [
    [-75.19, -23, 18.93, R],
    [-54.32, -22.97, 18.09, R],
    [-64.71, -32.23, 21.3, 0],
    [-75.5, -3.71, 8.4, R],
    [-63.02, -3.28, 8.96, R],
    [-67.18, 1.713, 7.73, 0],
  ])
    balustrade(p.at(x, top, z, a), span, teal)
  // A cloud bank far below the handrail leaves the two ends of each
  // walkway visible, even at the lowest view distance.
  for (const x of [-72, -64.62]) {
    const deck = p.at(x, top, -10.815)
    planks(deck, 2.724, 5.73)
    for (const side of [-1, 1]) {
      balustrade(deck.at(side * 1.282, 0, 0, R), 5.73, teal)
      for (const z of [-2.566, 2.566]) {
        const q = deck.at(side * 1.282, 0, z)
        q.solid(0, -4.51, 0, 0.28, 8.57, 0.287, pine, BEAM)
        q.box(0, 1.42, 0, 0.17, 1.53, 0.17, oak, BEAM)
        lantern(q.at(0, 2.21, 0), 0.68)
      }
      rope(deck.at(1.282 * side, 2.2, 0, R), 5.32, 0.57)
    }
  }
  for (let i = 0; i < 10; i++) {
    const altitude = 4.78 + p.rnd() * 1.48
    const origin = -74.9 + i * 2.07
    m.moving(
      p.at(origin, altitude, -10.7),
      (q) => {
        for (let k = 0; k < 10; k++) {
          const w = 0.61 + q.rnd() * 1.61
          q.box(q.rnd() * 3.62 - 1.8, q.rnd() * 0.65, q.rnd() * 2.29 - 1.14, w, w * 0.51, w, 0x96c8ef, SOFT)
        }
      },
      (mesh, s) => {
        if (!visibleNear(mesh, s, 82)) return
        const t = s.slow ? 0 : s.t * 0.21 + i
        mesh.position.x = 35 + origin + Math.sin(t) * 1.97
        mesh.position.y = altitude + Math.cos(t * 0.71) * 0.51
      }
    )
  }
}

function blades(p: Part, color: number) {
  for (let j = 0; j < 4; j++) {
    // Blade coordinates live in the rotor plane. A cross-braced leading
    // edge and tapered stepped sail keep the wooden toy silhouette.
    const axis = (u: number, v: number) =>
      j === 0 ? [u, v] : j === 1 ? [v, -u] : j === 2 ? [-u, -v] : [-v, u]
    for (let i = 0; i < 17; i++) {
      const [x, y] = axis(0, 0.22 + i * 0.203)
      p.cube(x, y, 0.07, 0.208, oak, WOOD)
      if (i < 4) continue
      const n = i > 5 && i < 15 ? 5 : 4
      for (let k = 1; k < n; k++) {
        const [a, b] = axis(k * 0.179, 0.222 + i * 0.203)
        p.box(
          a,
          b,
          0,
          j % 2 ? 0.206 : 0.18,
          j % 2 ? 0.18 : 0.206,
          0.093,
          i > 13 ? color : i % 3 ? cream : 0xedd4bd,
          SOFT
        )
      }
      const [u, v] = axis(n * 0.179, 0.222 + i * 0.203)
      p.cube(u, v, 0.044, 0.151, i % 4 ? pine : honey, i % 4 ? WOOD : LIGHT)
    }
  }
  p.box(0, 0, 0, 0.738, 0.738, 0.46, teal, SOFT)
  p.glyph(star, 0, 0, 0.247, 0.086, 0.076, honey, NEON)
}

function windmill(m: Motion, p: Part) {
  const q = p.at(-69, top, -2, R)
  // The mill faces the approach. The sails never swing below head height.
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18
    const wall = q.at(0, 0, 0, a)
    for (let i = 0; i < 3; i++) {
      const r = 2.46 - i * 0.22
      wall.solid(0, 1.02 + i * 2.02, r, r * 0.353, 2.05, 0.34, i === 0 ? 0x92879b : cream, i === 0 ? 0 : WOOD)
      wall.box(0, 0.18 + i * 2.03, r + 0.17, r * 0.368, 0.227, 0.141, teal, WOOD)
      if (j % 2 === 0) wall.box(r * 0.153, 1.174 + i * 2.02, r + 0.183, 0.062, 1.68, 0.093, oak, BEAM)
    }
    if (j % 3 === 0) {
      if (j !== 0) silk(wall.at(0, 4.487, 2.65), 0.81, 1.18)
      bow(wall.at(0, 3.708, 2.539))
      wall.box(0, 3.01, 2.43, 0.57, 1.073, 0.104, honey, LIGHT)
      wall.box(0, 3.041, 2.515, 0.742, 0.089, 0.086, pine)
      wall.box(0, 3.041, 2.512, 0.07, 1.22, 0.077, pine)
      wall.light(0, 2.88, 2.631, 4.74, 2.55)
    }
    for (let i = 0; i < 6; i++) {
      const r = 2.69 - 0.434 * i
      wall.solid(0, 6.11 + 0.317 * i, r, 0.361 * r, 0.36, 0.561, i % 2 ? teal : 0x395d84, WOOD)
      if (i === 0) wall.box(0, 5.997, r + 0.221, 0.89, 0.071, 0.082, honey, NEON)
    }
  }
  q.solid(0, 8.42, 0, 0.18, 1.42, 0.181, gold)
  q.glyph(star, 0, 9.21, 0, 0.167, 0.17, honey, LIGHT)
  q.box(0, 5.85, 2.688, 0.262, 0.293, 1.342, indigo)
  q.box(0, 1.26, 2.679, 1.04, 2.52, 0.182, teal, WOOD)
  q.block(0, 2.679, 1.057, 0.183, 2.541, 0)
  q.box(0, 1.068, 2.84, 0.66, 0.71, 0.16, indigo)
  q.glyph(star, 0, 1.926, 2.798, 0.114, 0.085, honey, LIGHT)
  q.action('millBreeze', '开合风车木闸', 0, 1.218, 3.04, 2.53)
  m.moving(
    q.at(0, 1.119, 2.989),
    (r) => {
      r.box(0, 0.213, 0.14, 0.084, 0.535, 0.121, gold)
      r.box(0, 0.49, 0.14, 0.48, 0.17, 0.193, ruby)
    },
    (mesh, s) => (mesh.rotation.x = s.count('millBreeze') % 2 ? 2.05 : 0.18)
  )
  for (const [z, h] of [
    [-25, 4.7],
    [-9.1, 2.5],
    [6.7, 3.89],
  ]) {
    const tower = p.at(-80.31, h, z, R)
    tower.box(0, 3.64, 0, 2.44, 7.74, 2.41, 0x9094ba)
    tower.box(0, 7.61, 0, 3.11, 1.3, 3.18, indigo)
    tower.box(0, 5.53, 1.31, 0.83, 1.55, 0.12, honey, LIGHT)
    m.moving(
      tower.at(0, 6.23, 1.95),
      (r) => blades(r, violet),
      (mesh, s) => {
        mesh.rotation.z = s.slow ? 0 : s.t * 0.38 + z
      }
    )
  }
  m.moving(
    q.at(0, 5.85, 3.384),
    (r) => blades(r, ruby),
    (mesh, s) => {
      const speed = s.count('millBreeze') % 2 ? 1.48 : 0.289
      if (!s.slow) mesh.rotation.z = (mesh.rotation.z + speed * s.dt) % tau
    }
  )
  m.moving(
    q,
    (r) => {
      for (let j = 0; j < 66; j++) {
        const a = r.rnd() * tau,
          h = r.rnd() * 2.13
        r.box(
          Math.sin(a) * 2.36,
          Math.cos(a) * 1.91 + h * 0.23,
          0.31 * h,
          0.19,
          0.057,
          0.138,
          j % 3 ? honey : mint,
          NEON
        )
      }
    },
    (mesh, s) => {
      const t = s.age('millBreeze')
      mesh.visible = t < 5
      if (mesh.visible) {
        mesh.position.set(q.x + 3.74 + (s.slow ? 0 : t * 1.58), q.y + 5.89 + 0.53 * t, q.z)
        mesh.rotation.z = s.slow ? 0 : t * 1.54
        mesh.scale.setScalar(1 - smooth(3.17, 5, t))
      }
    }
  )
}
function observatory(m: Motion, p: Part) {
  const q = p.at(-61, top, -23)
  const copper = 0xb87058
  // A slotted rotating shell over an open circular gallery. Pedestal and
  // telescope turn together. The visitor can walk under the mechanism.
  for (let n = 0; n < 32; n++) {
    const a = (tau * n) / 32
    const wall = q.at(0, 0, 0, a)
    if (n > 1 && n < 31) {
      wall.solid(0, 0.421, 5.63, 1.116, 0.84, 0.32, indigo)
      wall.box(0, 0.897, 5.63, 1.143, 0.11, 0.43, gold)
      if (n % 2 === 0) wall.solid(0, 2.339, 5.59, 0.284, 3.11, 0.32, teal, BEAM)
      if (n % 4 === 0) {
        wall.box(0, 2.16, 5.381, 0.182, 1.43, 0.115, honey, LIGHT)
        wall.light(0, 2.086, 4.844, 6.118, 3.12)
        silk(wall.at(0, 3.08, 4.87), 0.72, 0.59, 0xf15845)
      }
    }
    wall.solid(0, 4.02, 5.57, 1.141, 0.34, 0.609, copper, WOOD)
    wall.box(0, 3.887, 5.217, 1.091, 0.098, 0.116, honey, LIGHT)
    wall.box(0, 0.032, 4.93, 0.952, 0.062, 1.122, indigo)
    wall.box(0, 0.078, 4.941, 0.082, 0.039, n % 4 ? 0.297 : 0.71, n % 4 ? gold : honey, NEON)
    wall.box(0, 0.043, 2.48, 0.465, 0.066, 0.073, n % 4 ? gold : mint, NEON)
    if (n % 4 === 0) wall.glyph(star, 0, 3.129, 5.366, 0.123, 0.148, mint, LIGHT)
  }
  for (let i = 0; i < 4; i++) {
    q.at(0, 0, 0, (i * Math.PI) / 4).block(0, 0, 10.77, 4.66, 9.85, 4.219)
  }
  q.solid(0, 2.252, 0, 1.23, 4.504, 1.23, indigo)
  for (let j = 0; j < 10; j++)
    q.at(0, 0, 0, (j * tau) / 10).solid(0, 0.67, 1.08, 0.823, 1.34, 0.59, teal, WOOD)
  q.solid(0, 0.867, 1.797, 1.757, 1.726, 0.352, indigo)
  q.box(0, 1.268, 2.01, 1.57, 0.604, 0.133, teal)
  for (let j = 0; j < 4; j++) {
    q.cube(-0.53 + j * 0.351, 1.255, 2.113, 0.21, [honey, sky, mint, violet][j], NEON)
  }
  q.action('hillSky', '切换月相 · 转动望远镜', 0, 1.304, 2.32, 2.26)
  q.light(0, 3.486, 0, 6.326, 3.7)
  q.light(0, 2.58, 3.41, 4.813, 2.77)
  rope(q.at(0, 3.73, 5.889), 7.16, 0.643, true)
  for (const s of [-1, 1]) planter(q.at(s * 2.29, 0, 5.413), 1.26)
  plaque(m, q.at(0, 3.581, 5.985), '月相天文台', 3.184, indigo)
  function phase(count: number, age: number, slow: boolean) {
    return count === 0 ? 0 : count - 1 + (slow ? 1 : smooth(0, 2.73, age))
  }
  m.moving(
    q,
    (r) => {
      for (let j = 0; j < 36; j++) {
        const a = (tau * j) / 36
        if (j <= 1 || j >= 35) continue
        const rib = r.at(0, 0, 0, a)
        for (let k = 0; k < 13; k++) {
          const angle = (k / 13) * R,
            radius = Math.max(0.54, Math.cos(angle) * 5.57)
          const y = 4.28 + Math.sin(angle) * 5.33
          rib.box(0, y, radius, 0.18 * radius + 0.044, 0.705, 0.76, j % 3 ? teal : indigo, WOOD)
          if (j % 3 === 0)
            rib.box(0, y, radius + 0.371, 0.116, 0.696, 0.078, k % 3 ? gold : honey, k % 3 ? 0 : NEON)
          if (j === 2 || j === 34) rib.box(0, y, radius - 0.382, 0.183, 0.716, 0.089, honey, NEON)
        }
      }
      r.box(0, 9.561, 0, 1.721, 0.59, 1.721, copper)
      r.glyph(star, 0, 10.134, 0, 0.211, 0.191, honey, LIGHT)
    },
    (mesh, s) => (mesh.rotation.y = -phase(s.count('hillSky'), s.age('hillSky'), s.slow) * R)
  )
  m.moving(
    q.at(0, 5.44, 0),
    (r) => {
      for (let i = 0; i < 16; i++) {
        const u = r.at(0, 0, 0)
        const x = Math.sin((i * tau) / 16),
          y = Math.cos((i * tau) / 16)
        u.box(x * 0.644, y * 0.644, 2.57, 0.304, 0.314, 7.84, i % 4 ? indigo : teal)
        for (const z of [-1.4, 0, 2.7, 5.73, 6.48]) u.box(x * 0.79, y * 0.79, z, 0.345, 0.342, 0.24, gold)
        u.box(x * 0.77, y * 0.77, 6.715, 0.316, 0.319, 0.126, sky, LIGHT)
      }
      r.box(0, 0, 6.621, 1.38, 1.38, 0.11, 0x4e9cc7, NEON)
      r.box(0, 0, -1.627, 0.534, 0.538, 0.334, cream)
    },
    (mesh, s) => {
      const value = phase(s.count('hillSky'), s.age('hillSky'), s.slow)
      mesh.rotation.set(-0.296 - 0.108 * Math.sin(value * R), -value * R, 0, 'YXZ')
    }
  )
  // A physical four-phase projection above the brass control panel.
  for (let n = 0; n < 4; n++)
    m.moving(
      q.at(0, 2.92, 1.57),
      (r) => {
        const radius = 8.25
        for (let row = -8; row <= 8; row++) {
          const w = Math.sqrt(radius ** 2 - row ** 2)
          const cut = n === 0 ? 0.31 * w : n === 1 ? 0 : n === 2 ? -0.52 * w : -w
          r.box(0, row * 0.114, -0.081, w * 0.228, 0.115, 0.11, 0x2a345d)
          r.box(
            (cut + w) * 0.057,
            row * 0.114,
            0.017,
            (w - cut) * 0.114,
            0.11,
            0.098,
            n === 3 ? cream : honey,
            LIGHT
          )
        }
        for (let j = 0; j < 24; j++) {
          const a = (tau * j) / 24
          r.cube(1.064 * Math.cos(a), 1.064 * Math.sin(a), 0, 0.086, j % 3 ? gold : mint, LIGHT)
        }
      },
      (mesh, s) => {
        mesh.visible = s.count('hillSky') % 4 === n
        mesh.scale.setScalar(s.slow ? 1 : 1 + 0.126 * Math.max(0, 1 - s.age('hillSky') / 1.66))
      }
    )
}

export function millHill(m: Motion) {
  // The parent district is translated by -35. Use world coordinates for
  // authoring this section so HUD markers and course samples stay identical.
  const p = m.b.root.at(35, 0, 0)
  approach(m, p)
  windmill(m, p)
  observatory(m, p)
  skiCourse(m, p)
}
