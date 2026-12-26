import {
  type Part,
  BEAM,
  WOOD,
  LIGHT,
  NEON,
  SOFT,
  SNOW,
  R,
  cream,
  gold,
  oak,
  pine,
  snow,
  star,
  walnut,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { fir } from './garden.ts'
import { lantern, parcel, planter } from './props.ts'
import {
  beacon,
  bow,
  candy,
  honey,
  indigo,
  mint,
  plaque,
  railing,
  rope,
  ruby,
  silk,
  sky,
  stars,
  stationArch,
  tau,
  visibleNear,
  teal,
} from './ridge-kit.ts'
import { stairway, planks } from './timber.ts'
import { skyIsles, skyWalks } from './sky-plan.ts'
import { rideDocks } from './rides.ts'
import { trackedFleet } from './rides-art.ts'
import { airship, cutter, glider } from './rides-sky.ts'

const verdigris = 0x38858c,
  copper = 0xbf7260,
  brass = 0xdf9942

function islands(m: Motion) {
  const p = m.b.root
  // Build the islands downward. Floating keels leave enough clearance for
  // both the late part of the glider descent and the gold-sailed cutter.
  for (const [i, [a, b, c, d, h]] of skyIsles.entries()) {
    const q = p.at((a + b) / 2, h, (c + d) / 2)
    const w = b - a,
      depth = d - c
    q.solid(0, -0.451, 0, w, 0.902, depth, indigo)
    q.box(0, -0.12, 0, w + 0.09, 0.145, depth + 0.081, copper, WOOD)
    q.box(0, -0.069, 0, w + 0.017, 0.161, depth + 0.017, i === 1 ? 0xc8d5e9 : 0xd8e8ef, SNOW)
    // Frosted paving with thin inlaid bronze navigation lines.
    const nx = Math.ceil(w / 2.1),
      nz = Math.ceil(depth / 2.1)
    for (let j = 1; j < nx; j++) q.box((j / nx - 0.5) * w, 0.016, 0, 0.026, 0.012, depth - 0.6, 0x8ea4bb)
    for (let j = 1; j < nz; j++) q.box(0, 0.017, (j / nz - 0.5) * depth, w - 0.61, 0.013, 0.025, 0x8ea4bb)
    for (const sign of [-1, 1]) {
      for (const [side, len] of [
        [q.at(0, 0, (depth * sign) / 2, sign === 1 ? 0 : Math.PI), w],
        [q.at((w * sign) / 2, 0, 0, sign * R), depth],
      ] as const) {
        side.box(0, 0.018, -0.62, len - 1.19, 0.019, 0.082, brass)
        side.box(0, -0.39, 0, len, 0.135, 0.115, honey, LIGHT)
        const n = Math.ceil(len / 1.49)
        for (let k = 0; k < n; k++) {
          const x = ((k + 0.5) / n - 0.5) * len
          const drop = 0.542 + 0.91 * side.rnd()
          side.solid(x, -0.863 - drop / 2, -0.783, len / n - 0.014, drop, 1.35, k % 2 ? 0x61799e : 0x596587)
          side.box(x, -0.826 - drop, -0.701, len / n + 0.013, 0.093, 1.402, teal, WOOD)
          if (k % 3 === 1) {
            side.box(x, -1.328 - drop, -0.658, 0.082, 0.923, 0.088, gold)
            side.glyph(star, x, -1.863 - drop, -0.659, 0.111, 0.14, k % 2 ? honey : mint, LIGHT)
            side.glow(x, -1.862 - drop, -0.659, 1.816, 0.419, k % 2 ? honey : mint)
          }
        }
      }
    }
    for (let j = 0; j < 4; j++) {
      const t = 0.843 - j * 0.172
      q.solid(0, -1.26 - 0.644 * j, 0, w * t, 0.724, depth * t, j % 2 ? verdigris : indigo)
      q.box(
        0,
        -1.591 - 0.644 * j,
        0,
        w * t + 0.033,
        0.087,
        depth * t + 0.033,
        j % 2 ? gold : mint,
        j % 2 ? 0 : LIGHT
      )
    }
    for (let k = 0; k < 4; k++) {
      // Separate drifting banks make the platform look buoyant from the
      // foot of the stairs without covering the deck or a flight lane.
      const a = k * R + i
      const x = Math.sin(a) * w * 0.519,
        z = Math.cos(a) * depth * 0.518
      m.moving(
        q.at(x, -1.31, z),
        (r) => {
          for (let j = 0; j < 9; j++) {
            const w = 1.36 + 1.99 * r.rnd()
            r.box(
              (r.rnd() - 0.5) * 4.82,
              r.rnd() * 0.64,
              (r.rnd() - 0.5) * 3.42,
              w,
              w * 0.46,
              w,
              j % 3 ? 0xcbe7ff : 0x9cc3ef,
              SOFT
            )
          }
        },
        (mesh, s) => {
          if (!visibleNear(mesh, s, 86)) return
          const t = s.slow ? a : s.t * 0.246 + a
          mesh.position.x = q.x + x + 1.688 * Math.sin(t)
          mesh.position.y = q.y - 2.168 + 0.292 * Math.cos(1.36 * t)
        }
      )
    }
  }
}

function decks(m: Motion) {
  const p = m.b.root
  for (const [a, b, c, d, h] of skyWalks) {
    const q = p.at((a + b) / 2, h, (c + d) / 2)
    planks(q, b - a, d - c, h === 19 ? verdigris : oak, 0.29)
    if (h === 0) {
      for (const s of [-1, 1])
        for (let i = 0; i <= Math.ceil((d - c) / 4); i++) {
          const z = (i / Math.ceil((d - c) / 4) - 0.5) * (d - c - 0.49)
          q.solid(((b - a) * 0.5 - 0.266) * s, -1.132, z, 0.256, 2.264, 0.258, pine, BEAM)
        }
    } else {
      for (const s of [-1, 1]) q.solid(s * (b - a) * 0.41, -0.364, 0, 0.191, 0.237, d - c, indigo, WOOD)
    }
  }
  stairway(p.at(58, 0, 141, -R), 55, 11, 22, 4)
  stairway(p.at(82.5, 11, 139), 40, 8, 16, 4)
  for (const [start, n] of [
    [p.at(58, 0, 141, -R), 55],
    [p.at(82.5, 11, 139), 40],
  ] as const) {
    for (let j = 0; j < n; j += 5) {
      const q = start.at(0, (j + 1) * 0.2, -(j + 0.5) * 0.4)
      q.box(0, -0.018, 0.19, 3.78, 0.054, 0.059, j % 10 ? honey : mint, LIGHT)
      q.light(0, 1.61, 0, 4.83, 2.74)
      for (const s of [-1, 1]) {
        const r = q.at(s * 1.949, 0, 0)
        r.box(0, -0.831, 0, 0.12, 1.314, 0.127, copper, BEAM)
        r.cube(0, -1.519, 0, 0.253, j % 10 ? mint : honey, NEON)
        if (j % 10 === 0) {
          r.solid(0, 1.82, 0, 0.112, 1.621, 0.113, teal, BEAM)
          r.box(0, 2.647, 0, 0.75, 0.109, 0.123, walnut, WOOD)
          silk(r.at(0.337 * s, 2.06, 0), 0.704, 0.346)
        }
      }
    }
  }
  // Rails use the same gaps as the stair flights, piers and both bridges.
  for (const [x0, x1, z, y] of [
    [55, 58, 138, 0],
    [58, 69, 177, 0],
    [55, 69, 183, 0],
    [80, 80.5, 139, 11],
    [84.5, 85, 139, 11],
    [80, 85, 143, 11],
    [80.5, 103, 120, 19],
    [84.5, 94, 137, 19],
    [98, 103, 137, 19],
    [82, 94, 153, 19],
    [98, 111, 153, 19],
    [82, 111, 175, 19],
    [76, 82, 163, 19],
    [76, 82, 167, 19],
    [65, 76, 159, 19],
    [65, 76, 173, 19],
  ]) {
    railing(p.at((x0 + x1) / 2, y, z), x1 - x0, 1.429, teal)
  }
  for (const [x, z0, z1, y] of [
    [55, 144, 177, 0],
    [58, 138, 139, 0],
    [58, 143, 177, 0],
    [69, 177, 183, 0],
    [85, 139, 143, 11],
    [80.5, 120, 123, 19],
    [84.5, 123, 137, 19],
    [103, 120, 137, 19],
    [94, 137, 153, 19],
    [98, 137, 153, 19],
    [82, 153, 163, 19],
    [82, 167, 175, 19],
    [111, 153, 175, 19],
    [65, 159, 173, 19],
    [76, 159, 163, 19],
    [76, 167, 173, 19],
  ])
    railing(p.at(x, y, (z0 + z1) / 2, R), z1 - z0, 1.429, teal)

  for (const s of [-1, 1]) {
    for (let i = 0; i <= 4; i++) {
      const q = p.at(56.5 + s * 1.406, 0, 144.39 + 8.012 * i, R)
      q.solid(0, 1.672, 0, 0.14, 3.344, 0.158, teal, BEAM)
      q.box(0, 3.349, 0, 0.486, 0.107, 0.482, gold)
      silk(q.at(0, 2.646, -s * 0.284), 0.844, 0.371)
      if (i < 4) rope(q.at(-4, 3.174, 0), 8, 0.747, true)
    }
  }
  for (const [x, y, z] of [
    [84.61, 11, 142.71],
    [81, 19, 120.35],
    [94.1, 19, 136.73],
    [98, 19, 136.73],
    [94.1, 19, 153.32],
    [98, 19, 153.32],
    [80.61, 19, 163.05],
    [80.61, 19, 167.01],
    [57.3, 0, 138.45],
    [62, 0, 177.23],
    [68.7, 0, 178.33],
    [68.7, 0, 181.69],
  ])
    beacon(p.at(x, y, z), 2.82)
  for (const id of ['skyBoat', 'skyShip', 'skyGlider'] as const) {
    const { start, title } = rideDocks[id]
    const q = p.at(start.x, start.y, start.z)
    q.action(id, title, 0, 1, 0, 1.97)
    stars(q.at(0, 0.073, 0))
    q.light(0, 2.09, 0, 5.73, 3.11)
  }
}

function carp(q: Part, s: number) {
  // The same hand-sewn koi silhouette is a small harbour windsock and
  // the giant fish that leaps out of the clouds on the bell's downstroke.
  for (let i = 0; i < 15; i++) {
    const u = i / 14
    const h = s * (0.26 + Math.sqrt(Math.max(0, 1 - (u * 1.69 - 0.69) ** 2)) * 0.688)
    const w = 0.786 * h
    const z = (6 - i) * s * 0.208
    q.box(0, 0, z, w, h, s * 0.214, i === 0 ? gold : i < 4 || i % 4 !== 1 ? 0xef523c : cream, SOFT)
    q.box(0, -0.401 * h, z, w * 0.71, h * 0.238, s * 0.217, cream, SOFT)
    if (i >= 5 && i <= 11) q.box(0, h * 0.517, z, 0.08 * s, h * 0.228, s * 0.214, gold)
    for (const side of [-1, 1]) {
      if (i > 3 && i < 11)
        q.box(
          w * 0.503 * side,
          i % 2 ? h * 0.174 : 0.047 * h,
          z,
          0.041 * s,
          0.17 * h,
          0.126 * s,
          honey,
          LIGHT
        )
      if (i > 4 && i < 8)
        q.box(w * 0.659 * side, -0.124 * h, z, 0.34 * s, 0.128 * s, 0.283 * s, 0xff9c4d, SOFT)
    }
  }
  for (const side of [-1, 1]) {
    q.box(0.341 * side * s, s * 0.12, 0.927 * s, s * 0.096, 0.312 * s, 0.274 * s, cream)
    q.cube(0.385 * side * s, s * 0.122, 0.958 * s, 0.163 * s, indigo)
    q.cube(0.461 * side * s, s * 0.163, 1.011 * s, 0.052 * s, honey, LIGHT)
    for (let j = 0; j < 5; j++)
      q.box(0, s * side * (0.044 + 0.069 * j), s * (-1.79 - j * 0.144), 0.101 * s, 0.138 * s, 0.211 * s, ruby)
    for (let j = 0; j < 5; j++)
      q.box(
        0.184 * s * side,
        (-0.182 - 0.064 * j) * s,
        1.272 * s,
        0.051 * s,
        0.076 * s,
        0.049 * s,
        honey,
        LIGHT
      )
  }
}

function bell(m: Motion) {
  const p = m.b.root.at(93, 19, 127)
  // Twin flared eaves with gilded ridges. Both layers are proper collision
  // volumes, including the top curl and the little light under each corner.
  for (const x of [-2.914, 2.914])
    for (const z of [-2.914, 2.914]) {
      const q = p.at(x, 0, z)
      q.solid(0, 2.838, 0, 0.383, 5.676, 0.398, 0xbd4236, BEAM)
      for (const y of [0.14, 0.51, 4.68, 5.17]) {
        q.box(0, y, 0, 0.589, 0.216, 0.581, indigo)
        q.box(0, y + 0.135, 0, 0.647, 0.091, 0.637, brass)
      }
      lantern(q.at(0.264 * Math.sign(x), 0.38, 0.267 * Math.sign(z)), 0.81)
      silk(q.at(0.677 * Math.sign(x), 4.155, 0.677 * Math.sign(z)), 1.3, 0.871)
      bow(q.at(0, 2.292, 0.251), 1.41)
      q.light(0, 2.31, 0, 6.55, 3.14)
    }
  for (let i = 0; i < 4; i++) {
    const q = p.at(0, 0, 0, i * R)
    q.solid(0, 5.296, 2.904, 6.867, 0.362, 0.394, teal, WOOD)
    q.box(0, 5.221, 3.114, 6.683, 0.11, 0.068, honey, LIGHT)
    rope(q.at(0, 4.941, 2.913), 5.64, 0.574)
    for (let j = 0; j < 3; j++) {
      const x = 3.17 + j * 0.412
      q.solid(x, 5.79 + 0.168 * j, 3.695 + j * 0.196, 0.587, 0.33, 0.571, indigo)
      q.box(x, 5.623 + 0.168 * j, 3.967 + j * 0.196, 0.594, 0.12, 0.12, brass)
    }
  }
  for (const [n, base, y, rise] of [
    [6, 8.32, 5.75, 0.242],
    [6, 5.354, 7.252, 0.278],
  ]) {
    for (let i = 0; i < n; i++) {
      const size = base - 0.714 * i
      p.solid(0, y + i * rise, 0, size, rise + 0.021, size, i % 2 ? 0x225266 : verdigris, WOOD)
      if (i === 0) p.box(0, y - 0.051, 0, size + 0.1, 0.095, size + 0.112, brass)
      if (i === n - 1) p.solid(0, y + i * rise + 0.186, 0, size, 0.186, size, snow, SNOW)
    }
  }
  p.solid(0, 9.071, 0, 0.338, 1.247, 0.331, brass)
  p.glyph(star, 0, 9.932, 0, 0.237, 0.254, honey, LIGHT)
  p.block(0, 0, 1.654, 0.273, 10.769, 9.093)
  p.glow(0, 10, 0, 5.362, 0.63, honey)
  p.solid(0, 5.063, 0, 0.279, 1.244, 0.288, pine, BEAM)
  p.solid(0, 0.548, 0, 2.391, 1.096, 2.431, indigo, WOOD)
  p.box(0, 1.084, 0, 2.462, 0.112, 2.511, brass)
  // The moving bronze bell never swings beyond its carriage.
  for (let i = 0; i < 4; i++) p.at(0, 0, 0, (i * R) / 2).block(0, 0, 2.87, 1.137, 4.537, 1.065)
  const clapper = p.at(0, 0, 2.577)
  clapper.solid(0, 0.663, 0, 0.349, 1.326, 0.361, pine, BEAM)
  clapper.solid(0, 1.172, 0, 0.409, 0.431, 1.627, 0xc8593f, WOOD)
  clapper.box(0, 1.175, 0.591, 0.463, 0.484, 0.129, brass)
  clapper.cube(0, 1.179, 0.839, 0.243, honey, NEON)
  clapper.action('skyBell', '敲响迎年云钟', 0, 1.18, 0.766, 2.39)
  p.light(0, 3.463, 0.526, 7.68, 4.03)
  m.moving(
    p.at(0, 4.491, 0),
    (q) => {
      for (let i = 0; i < 24; i++) {
        const side = q.at(0, 0, 0, (i * tau) / 24)
        for (let j = 0; j < 7; j++) {
          const r = [0.49, 0.841, 1.05, 1.127, 1.196, 1.239, 1.406][j]
          side.box(0, -0.211 - j * 0.373, r, r * 0.27, 0.399, 0.214, i % 2 ? brass : 0xd18c44)
          if (j === 2 || j === 5)
            side.box(0, -0.221 - j * 0.373, r + 0.114, r * 0.27, 0.102, 0.066, honey, LIGHT)
        }
        side.cube(0, -0.443, 0.981, 0.143, gold)
        if (i % 4 === 0) side.glyph(star, 0, -1.523, 1.31, 0.089, 0.11, cream, LIGHT)
      }
    },
    (mesh, s) => {
      const age = s.age('skyBell')
      mesh.rotation.x = s.slow || age > 6 ? 0 : Math.sin(age * 7.724) * Math.exp(-0.617 * age) * 0.129
    }
  )
  m.moving(
    p,
    (q) => carp(q, 1.88),
    (mesh, s) => {
      const t = Math.min(1, s.age('skyBell') / 6.415)
      mesh.visible = t < 1
      if (!mesh.visible) return
      const u = s.slow ? 0.56 : t
      mesh.position.set(
        78.4 + 29.2 * u,
        14.5 + 19.76 * Math.sin(u * Math.PI),
        121.51 + 3.83 * Math.sin(u * Math.PI)
      )
      mesh.rotation.set(-0.877 * Math.cos(u * Math.PI), R, 0.126 * Math.sin(u * 28), 'YXZ')
      mesh.scale.setScalar(Math.min(1, t * 6, (1 - t) * 6))
    }
  )
}

function pierKite(m: Motion) {
  const q = m.b.root.at(60.64, 0, 182.131)
  q.solid(0, 2.811, 0, 0.156, 5.621, 0.163, pine, BEAM)
  q.box(0, 5.61, 0, 0.256, 0.296, 0.261, honey, LIGHT)
  q.box(0, 1, 0, 0.467, 0.511, 0.327, teal)
  q.box(0, 0.94, -0.221, 0.587, 0.116, 0.218, gold)
  q.cube(0.201, 0.943, -0.37, 0.177, honey, NEON)
  q.action('skyKite', '放飞锦鲤风筝', 0, 0.93, -0.48, 1.76)
  q.light(0, 2.2, 0, 5.68, 3.372)
  for (let i = 0; i < 3; i++) {
    const z = 4.229 + 2.849 * i
    m.moving(
      q,
      (r) => {
        carp(r, 1.09 - i * 0.173)
        r.box(0, 0, (z + 1.376) * 0.5, 0.043, 0.043, z - 1.367, gold)
      },
      (mesh, s) => {
        const t = s.slow ? 0 : s.t
        const y = s.count('skyKite') % 2 === 1 ? 0.391 : -0.054
        const angle = -2.84 + 0.101 * Math.sin(t * 1.847 + i)
        const a = y + 0.044 * Math.cos(t * 2.17 + i)
        mesh.position.set(
          q.x - z * Math.cos(a) * Math.sin(angle),
          q.y + 5.58 + z * Math.sin(a),
          q.z - z * Math.cos(a) * Math.cos(angle)
        )
        mesh.rotation.set(a, angle, Math.sin(t * 2.01 + i) * 0.094, 'YXZ')
      }
    )
  }
  for (const x of [58.976, 62.117]) {
    const p = m.b.root.at(x, 0, 182.19)
    p.solid(0, 0.438, 0, 0.845, 0.877, 0.844, oak, WOOD)
    p.box(0, 0.697, 0, 0.897, 0.102, 0.898, pine, WOOD)
    parcel(p.at(0, 0.881, 0), 0.621, x > 60 ? teal : ruby, gold)
  }
}

function lounge(m: Motion) {
  // The air terminal has a wide doorway on the bridge side and another
  // facing the mooring. Warm windows light both the room and the quay.
  const p = m.b.root.at(90.5, 19, 170.1)
  p.box(0, 0.039, 0, 8.473, 0.091, 6.995, 0x9f6444, WOOD)
  p.box(0, 0.095, 0, 3.196, 0.047, 6.946, 0xb44958, SOFT)
  for (const s of [-1, 1]) p.box(1.37 * s, 0.121, 0, 0.099, 0.016, 6.94, brass)
  for (let i = 0; i < 4; i++) {
    const q = p.at(0, 0, 0, R * i)
    const w = i % 2 ? 7.09 : 8.716,
      depth = i % 2 ? 4.279 : 3.484
    const open = i === 1 || i === 2
    for (const side of [-1, 1]) {
      const width = w / 2 - (open ? 1.322 : 0)
      const e = q.at(((w - width) * side) / 2, 0, depth)
      e.solid(0, 2.18, 0, width, 4.394, 0.208, verdigris, WOOD)
      e.box(0, 0.486, 0, width, 0.894, 0.334, 0x285b77, WOOD)
      e.box(0, 2.13, 0, width - 0.464, 1.684, 0.282, honey, LIGHT)
      for (const k of [-1, 1]) {
        e.box((width * 0.5 - 0.157) * k, 2.14, 0, 0.109, 1.977, 0.312, walnut, BEAM)
        e.box(0, 2.136 + 0.964 * k, 0, width - 0.244, 0.133, 0.348, pine, WOOD)
      }
      e.box(0, 2.14, 0, 0.097, 1.926, 0.325, pine, BEAM)
      e.box(0, 2.147, 0, width - 0.373, 0.112, 0.329, pine, WOOD)
      e.light(0, 2.296, 0.343, 5.013, 2.764)
      if (open) silk(e.at(-side * (width / 2 - 0.108), 2.917, 0.549), 0.774, 1.119)
      else bow(e.at(0, 3.196, 0.242), 1.214)
    }
    q.solid(0, 3.846, depth, w, 1.062, 0.341, indigo, WOOD)
    q.box(0, 3.326, depth, w, 0.089, 0.381, brass)
    rope(q.at(0, 4.362, depth + 0.468), w + 0.768, 0.426, true)
  }
  for (let k = 0; k < 7; k++) {
    p.solid(0, 4.423 + 0.204 * k, 0, 9.76 - 0.784 * k, 0.216, 8.322 - 0.784 * k, k % 2 ? teal : indigo)
    if (k === 0 || k === 6)
      p.box(0, 4.505 + 0.204 * k, 0, 9.84 - 0.784 * k, 0.093, 8.426 - 0.784 * k, snow, SNOW)
  }
  plaque(m, p.at(0, 3.615, -3.752, Math.PI), '浮鲸空港', 2.74)
  p.light(0, 2.769, 0.04, 6.17, 3.74)
  for (const x of [-2.79, 0.12, 2.739]) {
    const q = p.at(x, 0, 2.76)
    q.solid(0, 0.328, 0, 2.27, 0.569, 0.816, teal, WOOD)
    q.solid(0, 0.879, 0.373, 2.271, 0.716, 0.157, teal, WOOD)
    for (const s of [-1, 1]) {
      q.box(s * 0.515, 0.648, -0.011, 0.983, 0.148, 0.701, s === 1 ? ruby : cream, SOFT)
      q.box(s * 0.524, 0.943, 0.287, 0.973, 0.514, 0.14, s === 1 ? ruby : cream, SOFT)
    }
    silk(q.at(0, 3.135, 0.26), 0.767, 1.019)
  }
  const pouches = [
    [-3.5, -2.53, 0.927],
    [-3.45, -1.39, 0.784],
    [-2.62, -2.42, 0.659],
    [3.31, -2.38, 0.876],
    [3.271, 1.61, 0.681],
  ]
  for (const [i, [x, z, size]] of pouches.entries()) {
    parcel(p.at(x, 0.064, z), size, candy[(i + 1) % candy.length], cream)
    if (i === 0 || i === 3) parcel(p.at(x, 0.064 + size, z), size * 0.621, ruby, honey)
  }
  // A clear line of sight from the central aisle to the small model fleet.
  const shelf = p.at(-3.87, 0, 0.38, R)
  shelf.solid(0, 1.021, 0, 2.863, 0.216, 0.783, pine, WOOD)
  for (const s of [-1, 1]) shelf.solid(1.227 * s, 0.513, 0, 0.205, 0.887, 0.74, walnut, BEAM)
  shelf.box(0, 1.319, 0, 1.883, 0.364, 0.515, ruby, SOFT)
  shelf.box(0, 1.512, 0, 1.581, 0.131, 0.487, brass)
  shelf.box(0, 1.99, 0, 0.084, 1.154, 0.076, pine, BEAM)
  for (let j = 0; j < 6; j++) {
    const w = 0.724 - j * 0.109
    shelf.box(
      0.083 + w * 0.5,
      1.656 + j * 0.137,
      0,
      w,
      0.136,
      0.117,
      j % 2 ? cream : honey,
      j % 2 ? SOFT : LIGHT
    )
  }
  for (const s of [-1, 1]) planter(p.at(s * 2.67, 0, -4.041), 1.58)
}

function bridge(m: Motion) {
  const p = m.b.root
  for (const side of [-1, 1]) {
    const q = p.at(96 + side * 1.932, 19, 145, R)
    for (const x of [-6, -2, 2, 6]) {
      q.solid(x, 1.889, 0, 0.164, 3.774, 0.171, teal, BEAM)
      q.box(x, 3.858, 0, 0.351, 0.247, 0.334, copper)
      q.glyph(star, x, 4.348, 0, 0.113, 0.164, honey, LIGHT)
      q.light(x, 2.29, 0, 4.84, 2.33)
      q.glow(x, 4.351, 0, 1.817, 0.637, honey)
      if (x < 6) rope(q.at(x + 2, 3.52, 0), 4, 0.61, true)
    }
    for (let j = 0; j < 47; j++)
      q.box(j * 0.336 - 7.721, 0.023, -0.324 * side, 0.281, 0.044, 0.111, j % 3 ? honey : mint, LIGHT)
  }
  for (const z of [139, 143, 147, 151]) {
    const q = p.at(96, 19, z)
    q.bar(-1.923, 3.79, 0, 0, 4.641, 0, 0.083, brass)
    q.bar(1.923, 3.79, 0, 0, 4.641, 0, 0.083, brass)
    q.box(0, 4.174, 0, 0.058, 0.816, 0.063, brass)
    q.glyph(star, 0, 3.614, 0, 0.119, 0.177, mint, LIGHT)
    q.glow(0, 3.619, 0, 2.69, 0.531, mint)
  }
  const s = p.at(87.5, 19, 159.39)
  s.solid(0, 0.679, 0, 1.15, 1.36, 1.176, indigo, WOOD)
  for (const y of [0.086, 0.353, 1.208]) {
    s.box(0, y, 0, 1.317, 0.126, 1.327, brass)
    s.box(0, y + 0.083, 0, 1.291, 0.056, 1.291, honey, NEON)
  }
  s.box(0, 1.392, 0, 0.78, 0.126, 0.783, teal)
  s.glyph(star, 0, 0.813, 0.641, 0.088, 0.131, honey, LIGHT)
  s.action('skyBeacon', '点亮流星航标', 0, 1.091, 0.538, 2.241)
  s.light(0, 1.898, 0, 6.082, 3.491)
  s.glow(0, 2.249, 0, 3.11, 0.443, sky)
  m.moving(
    s.at(0, 2.191, 0),
    (r) => {
      r.glyph(star, 0, 0, 0, 0.123, 0.212, mint, NEON)
      for (let j = 0; j < 28; j++) {
        const a = (j * tau) / 28
        r.cube(0.718 * Math.sin(a), 0.718 * Math.cos(a), 0, 0.159, j % 4 ? honey : gold, LIGHT)
      }
    },
    (mesh, t) => {
      mesh.rotation.y = t.slow ? 0 : t.t * 0.986
      mesh.position.y = s.y + 2.191 + (t.slow ? 0 : 0.126 * Math.sin(t.t * 2.411))
    }
  )
  m.moving(
    s,
    (q) => {
      q.glyph(star, 0, 0, 0, 0.169, 0.138, honey, LIGHT)
      for (let i = 0; i < 64; i++) {
        const r = 0.46 + 0.342 * Math.sin(i * 0.83)
        q.cube(Math.sin(i) * r, Math.cos(i) * r, i * 0.068, (1 - i / 64) * 0.168, i % 3 ? mint : honey, LIGHT)
      }
    },
    (mesh, t) => {
      const age = Math.min(t.age('skyBeacon'), t.illumination - 14 >= 0 ? t.illumination - 14 : Infinity)
      mesh.visible = age < 8
      if (!mesh.visible) return
      const u = t.slow ? 0.493 : age / 8
      const a = Math.min(1, u * 3.39),
        b = Math.max(0, (u - 0.69) / 0.31)
      mesh.position.set(
        87.5 + 8.5 * a - 3 * b,
        21.25 + 5.19 * Math.sin(u * Math.PI * 0.7) + 4.417 * b,
        159.39 - u * 32
      )
      mesh.rotation.y = -0.861 * (1 - a) + b * 0.411
      mesh.rotation.z = u * 4.283
      mesh.scale.setScalar(Math.min(1, age * 3, (8 - age) * 3))
    }
  )
}

function moorings(m: Motion) {
  const p = m.b.root
  for (const [x, z, h] of [
    [99.52, 124.81, 5.56],
    [87.219, 124.336, 3.81],
    [100.23, 157.68, 4.973],
    [106, 172.72, 5.02],
    [74.46, 170.856, 3.991],
    [74.67, 161.511, 4.133],
  ])
    fir(p.at(x, 19, z), h, 1, true)
  stationArch(m, p.at(70.97, 19, 166, R), '飞鱼跳台', 4.222, teal)
  stationArch(m, p.at(104.74, 19, 166, -R), '浮鲸飞艇', 5.74, 0xad4d4f)
  stationArch(m, p.at(64.994, 0, 182.474, Math.PI), '流金船埠', 4.24, teal)
  for (const [x, z] of [
    [86.3, 132.96],
    [101.21, 124.1],
    [101.13, 134.17],
    [108.87, 155.28],
    [108.22, 172.73],
    [84.46, 155.39],
    [67.47, 161.116],
    [67.73, 170.62],
  ]) {
    const q = p.at(x, 19, z)
    q.solid(0, 0.467, 0, 1.21, 0.931, 1.228, indigo, WOOD)
    q.box(0, 0.796, 0, 1.317, 0.091, 1.331, brass)
    q.solid(0, 2.648, 0, 0.164, 3.536, 0.18, teal, BEAM)
    q.box(0, 4.418, 0, 0.381, 0.352, 0.383, honey, LIGHT)
    q.glow(0, 4.419, 0, 2.116, 0.447, honey)
    q.light(0, 2.731, 0, 5.32, 2.686)
    m.moving(
      q.at(0, 4.044, 0),
      (r) => {
        for (let j = 0; j < 9; j++) {
          const h = 0.957 - 0.063 * j
          r.box(
            0.158 + j * 0.217,
            -0.238,
            0.073 * Math.sin(j * 0.79),
            0.23,
            h,
            0.128,
            j > 6 ? cream : x < 90 ? ruby : teal,
            SOFT
          )
        }
        r.glyph(star, 0.579, -0.192, 0.159, 0.086, 0.071, honey, LIGHT)
      },
      (mesh, s) => {
        if (visibleNear(mesh, s, 57) && !s.slow) {
          mesh.rotation.y = 0.613 + 0.227 * Math.sin(s.t * 1.487 + x)
          mesh.rotation.z = 0.071 * Math.cos(s.t * 3.409 + z)
        }
      }
    )
  }
  for (const [x, z] of [
    [88.32, 135.74],
    [100.98, 129.34],
    [83.41, 169.79],
    [100.74, 173.36],
    [99.43, 155.72],
    [72.81, 160.17],
    [72, 171.718],
  ]) {
    const q = p.at(x, 19, z)
    planter(q, 2.39, 1.32)
    beacon(q.at(1.636, 0, 0), 2.379)
  }
  for (const [x, z, w, d] of [
    [105.35, 166, 10.34, 3.17],
    [70.32, 166, 9.781, 3.12],
    [96, 158, 3.29, 9.44],
  ]) {
    const q = p.at(x, 19, z)
    q.box(0, 0.03, 0, w, 0.035, d, indigo)
    for (const s of [-1, 1]) {
      if (w > d) q.box(0, 0.051, s * (d * 0.5 - 0.163), w, 0.033, 0.088, honey, LIGHT)
      else q.box(s * (w * 0.5 - 0.163), 0.051, 0, 0.088, 0.033, d, honey, LIGHT)
    }
  }
}

export function skyHarbour(m: Motion) {
  islands(m)
  decks(m)
  bell(m)
  pierKite(m)
  lounge(m)
  bridge(m)
  moorings(m)
  trackedFleet(m, { skyBoat: cutter, skyShip: airship, skyGlider: glider })
}
