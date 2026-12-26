import {
  type Part,
  WOOD,
  BEAM,
  SNOW,
  LIGHT,
  R,
  snow,
  pine,
  oak,
  cream,
  walnut,
  gold,
  star,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { TOWER, smooth } from './rules.ts'
import { cinnabar, balustrade, stairs, paperLamp, luckyKnot, year } from './festive.ts'

function dial(m: Motion, p: Part) {
  p.block(0, 0.139, 3.939, 0.362, 1.935, -1.935)
  p.solid(0, 0, -0.174, 4.109, 4.153, 0.324, 0x6d4036, WOOD)
  for (let i = -10; i <= 10; i++) {
    const w = 2 * Math.round(Math.sqrt(112 - i * i)) * 0.183
    p.box(0, i * 0.183, 0, w, 0.184, 0.181, 0x582d38)
    p.box(0, i * 0.183, 0.088, w - 0.143, 0.184, 0.112, 0xf4a948)
    p.box(0, i * 0.183, 0.147, w - 0.306, 0.184, 0.081, 0xffd889, LIGHT)
  }
  for (const k of [-1, 1]) {
    p.solid(0, 2.024 * k, 0.087, 4.296, 0.162, 0.231, oak, WOOD)
    p.box(0, 2.111 * k, 0.125, 4.467, 0.069, 0.242, gold)
    for (const side of [-1, 1]) p.glyph(star, 1.711 * side, 1.707 * k, 0.137, 0.081, 0.077, gold, LIGHT)
  }
  for (let i = 0; i < 60; i++) {
    const angle = (i * Math.PI) / 30
    const major = i % 5 === 0,
      cardinal = i % 15 === 0
    const r = cardinal ? 1.528 : major ? 1.564 : 1.634
    p.box(
      Math.sin(angle) * r,
      Math.cos(angle) * r,
      0.212,
      cardinal ? 0.163 : major ? 0.122 : 0.046,
      cardinal ? 0.263 : major ? 0.14 : 0.046,
      0.057,
      major ? walnut : 0xc78643
    )
  }
  p.cube(0, 0, 0.377, 0.238, 0x873c3e)
  p.cube(0, 0, 0.498, 0.128, gold)
  for (const [rate, len, w] of [
    [1, 1.298, 0.093],
    [12, 0.928, 0.151],
  ]) {
    m.moving(
      p.at(0, 0, 0.224 + w * 0.674),
      (q) => {
        q.box(0, len / 2, 0, w, len, 0.051, 0x392941)
        q.box(0, len * 0.82, 0, w * 1.617, len * 0.177, 0.06, 0x562843)
        q.cube(0, len * 0.82, 0.037, w * 0.701, gold)
        q.box(0, -0.144, 0, w, 0.297, 0.06, 0x562843)
      },
      (mesh, s) => {
        mesh.rotation.order = 'YXZ'
        mesh.rotation.z = (-Math.PI * 2 * s.hour) / rate
      }
    )
  }
  p.glow(0, 0, 0.352, 6.1, 0.267)
  p.light(0, 0, 1.226, 5.64, 1.514)
}

function bronzeBell(m: Motion, deck: Part) {
  deck.solid(0, 4.361, 0, 10.574, 0.406, 0.514, pine, WOOD)
  deck.solid(0, 4.103, 0, 1.494, 0.207, 1.069, 0x9e5433)
  for (const i of [-1, 1]) {
    const post = deck.at(i * 1.976, 0, 0)
    post.solid(0, 2.149, 0, 0.403, 4.311, 0.443, 0xae4640, BEAM)
    post.box(0, 3.898, 0, 0.732, 0.376, 0.621, walnut, WOOD)
    post.solid(0, 0.379, 0, 0.677, 0.736, 0.679, oak, WOOD)
    post.box(0, 0.71, 0, 0.739, 0.143, 0.74, gold)
    luckyKnot(post.at(0, 2.649, 0.26), 0.734)
    post.light(0, 2.11, 0.699, 4.363, 1.91)
  }
  deck.solid(0, 0.096, 0, 3.491, 0.192, 2.568, 0xc53049, WOOD)
  // Split the lip, taper, clapper and cord so a throw can pass below the lip.
  for (const [w, lo, hi] of [
    [2.24, 1.32, 1.86],
    [1.85, 1.86, 2.58],
    [1.59, 2.58, 3.13],
    [1.17, 3.13, 3.44],
    [0.33, 3.44, 4.19],
    [0.416, 0.91, 1.33],
    [0.12, 0.34, 0.91],
    [0.224, 0.242, 0.474],
  ]) {
    deck.block(0, 0, w, w, hi, lo).impact = 'bell'
  }
  deck.action('bell', '敲响新年钟', 0, 1.34, 1.161, 3.156)
  m.moving(
    deck.at(0, 3.996, 0),
    (q) => {
      q.box(0, -0.287, 0, 0.319, 0.71, 0.329, 0x7f4131)
      for (let i = 0; i < 12; i++) {
        const w = [0.81, 1.236, 1.448, 1.524, 1.594, 1.66, 1.684, 1.749, 1.82, 1.924, 2.102, 2.254][i]
        const y = -0.646 - i * 0.176
        const c = [1, 4, 9, 11].includes(i) ? 0xffbe49 : 0xce812a
        q.box(0, y, 0, w, 0.181, w * 0.686, c)
        q.box(0, y + 0.003, 0, w * 0.686, 0.18, w, c)
        q.box(0, y + 0.007, 0, w * 0.866, 0.179, w * 0.866, c)
      }
      for (let i = 0; i < 4; i++) {
        const f = q.at(0, 0, 0, i * R)
        f.glyph(star, 0, -1.761, 0.904, 0.111, 0.106, 0xffdc74, LIGHT)
        for (const side of [-1, 1]) f.cube(side * 0.492, -1.777, 0.945, 0.125, 0x9e502d)
      }
      q.cube(0, -2.878, 0, 0.412, 0x71352f)
      q.box(0, -3.278, 0, 0.103, 0.684, 0.082, 0xe9464b)
      q.cube(0, -3.641, 0, 0.223, gold)
    },
    (mesh, s) => {
      const age = s.age('bell')
      mesh.rotation.z = s.slow ? 0 : Math.sin(age * 5.89) * Math.exp(-age * 0.981) * 0.436
    }
  )
  for (let i = 0; i < 3; i++)
    m.moving(
      deck.at(0, 1.658, 0),
      (q) => {
        for (let k = 0; k < 48; k++)
          q.at(0, 0, 0, (k * Math.PI) / 24).box(0, 0, 1, 0.089, 0.042, 0.022, 0xffda83, LIGHT)
      },
      (mesh, s) => {
        const t = s.age('bell') - i * 0.366
        mesh.visible = t >= 0 && t < 2.172 && !s.slow
        if (mesh.visible) {
          const r = 1.048 + t * 5.112
          mesh.scale.set(r, Math.max(0.001, 1 - t / 2.172), r)
          mesh.position.y = 1.812 + t * t * 0.497
        }
      }
    )
}
export function clockTower(m: Motion, p: Part) {
  const deck = p.at(0, TOWER.deck, 0)
  // The three landings are flush with treads 14, 28 and 42.
  for (let i = 0; i < 3; i++) {
    const flight = p.at(0, i * 3.08, 0, i * R)
    stairs(flight.at(4, 0, 2.8), 14, TOWER.run, TOWER.width, -1)
    if (i < 2) flight.solid(4, 3.08 - 0.201, -4, 2.411, 0.402, 2.411, oak, WOOD)
    const corner = flight.at(4, 3.08, -4)
    paperLamp(corner.at(0, 2.706, 0), 0.759)
    corner.box(0, 3.319, 0, 0.06, 0.703, 0.06, walnut)
    corner.light(0, 2.253, 0, 4.861, 1.72)
    // Golden step lights guide the turn without blocking the walkway.
    flight.box(4, 0.02, 3.41, 0.993, 0.028, 0.168, gold, LIGHT)
  }
  for (const i of [-1, 1]) {
    const cap = deck.at(0, 0, 4.038 * i)
    cap.solid(0, -0.213, 0, 10.847, 0.426, 2.482, oak, WOOD)
    cap.box(0, -0.24, i * 1.334, 10.947, 0.347, 0.281, walnut, WOOD)
    for (let j = -5; j <= 5; j++) cap.box(j * 0.949, 0.003, 0, 0.941, 0.025, 2.472, 0xe0a774, WOOD)
  }
  deck.solid(1.312, -0.211, 0, 8.216, 0.422, 5.613, oak, WOOD)
  for (let j = 0; j < 15; j++)
    deck.box(1.314, 0.003, (j - 7) * 0.373, 8.212, 0.024, 0.365, j % 2 ? 0xd69b6c : 0xe0a774, WOOD)
  balustrade(deck.at(-2.747, 0, 0, -R), 5.571)
  balustrade(deck.at(-3.933, 0, -2.791), 2.352)
  for (let i = 0; i < 4; i++) {
    const q = p.at(0, 0, 0, i * R)
    const front = q.at(0, 0, 5.204)
    if (i === 0) {
      for (const k of [-1, 1]) front.solid(3.492 * k, 2.131, 0, 3.458, 4.268, 0.357, 0xf6c993, BEAM)
      front.solid(0, 3.718, 0, 3.546, 1.09, 0.441, pine, WOOD)
    } else front.solid(0, 2.131, 0, 10.441, 4.268, 0.357, 0xf6c993, BEAM)
    front.solid(0, 6.673, 0, 10.455, 4.95, 0.341, 0xffdeb5, BEAM)
    front.solid(0, 4.153, 0.126, 10.908, 0.336, 0.557, pine, WOOD)
    front.box(0, 4.372, 0.177, 11.088, 0.137, 0.643, snow, SNOW)
    dial(m, front.at(0, 6.594, 0.353))
    for (const side of [-1, 1]) {
      const v = front.at(side * 3.454, 0, 0.194)
      for (const y of [2.089, 6.266]) {
        v.block(0, 0.126, 1.515, 0.278, y + 1.238, y - 1.279)
        v.box(0, y, 0, 1.486, 2.474, 0.276, pine, WOOD)
        v.box(0, y, 0.148, 1.192, 2.226, 0.092, 0xffc472, LIGHT)
        v.box(0, y + 0.386, 0.213, 1.271, 0.088, 0.078, walnut)
        v.box(0, y, 0.219, 0.092, 2.264, 0.086, walnut)
        v.box(0, y - 1.249, 0.134, 1.788, 0.17, 0.486, snow, SNOW)
      }
      v.light(0, 2.044, 0.536, 4.931, 1.481)
      if (i === 0) {
        const jamb = front.at(side * 1.866, 0, 0.256)
        jamb.solid(0, 1.958, 0, 0.342, 3.948, 0.482, pine, BEAM)
        paperLamp(jamb.at(0, 3.06, 0.486), 1.073)
        jamb.light(0, 1.634, 1.149, 3.67, 1.461)
      }
    }
    const corner = front.at(5.076, 0, -0.131)
    corner.solid(0, 6.786, 0, 0.539, 13.653, 0.574, 0xab5146, BEAM)
    for (const y of [0.332, 3.813, 8.759, 9.778, 13.422])
      corner.box(0, y, 0, 0.793, 0.431, 0.792, walnut, WOOD)
    const gallery = front.at(0, TOWER.deck, 0)
    balustrade(gallery, 9.912, true, true)
    gallery.solid(0, 4.226, 0, 11.157, 0.49, 0.582, pine, WOOD)
    for (const side of [-1, 1]) {
      paperLamp(gallery.at(side * 4.421, 3.223, 0.319), 1.096)
      gallery.box(side * 4.421, 3.823, 0.319, 0.074, 0.44, 0.073, walnut)
    }
    gallery.solid(0, -0.089, 0.117, 10.96, 0.214, 0.578, cream, WOOD)
    gallery.solid(0, -0.416, 0.199, 11.122, 0.188, 0.414, cinnabar)
    gallery.box(0, -0.547, 0.25, 11.158, 0.061, 0.341, gold, LIGHT)
  }
  const center = p.at(0, 0, 0)
  center.solid(0, 4.516, -0.674, 4.782, 9.041, 3.667, 0xd39769, BEAM)
  for (let i = 0; i < 4; i++) {
    const q = center.at(0, 0, -0.674, R * i).at(0, 0, i % 2 ? 2.419 : 1.864)
    for (const x of [-1.46, 1.46]) q.box(x, 4.465, 0, 0.237, 8.852, 0.209, pine, BEAM)
    q.solid(0, 2.168, 0.094, 2.313, 1.056, 0.119, 0x96334c)
    year(q.at(0, 2.185, 0.166), 0.085)
    for (const y of [1.519, 2.784]) q.solid(0, y, 0.193, 2.709, 0.115, 0.247, oak, WOOD)
    q.light(0, 2.669, 0.467, 5.118, 1.747)
    for (const k of [4.677, 7.713]) q.light(0, k, 1.406, 4.553, 1.594)
  }
  for (let i = 0; i < 4; i++)
    for (const k of [-1, 1])
      p.box(1.536 + i * 0.613, 0.027, 3.643 + k * 0.133, 0.354, 0.034, 0.104, gold, LIGHT, k * 0.777)
  m.label(p.at(0, 3.653, 5.591), '迎新钟楼', 2.851)
  p.light(0, 2.756, 3.117, 6.265, 1.866)
  p.solid(0, 13.819, 0, 11.893, 0.518, 11.893, walnut, WOOD)
  for (let j = 0; j < 14; j++) {
    const w = 12.473 - j * 0.838
    const y = 14.149 + j * 0.371
    p.block(0, 0, w + 0.127, w + 0.127, y + 0.2735, y - 0.206)
    p.box(0, y, 0, w, 0.412, w, j % 2 ? 0x34637c : 0x387078, WOOD)
    p.box(
      0,
      y + 0.205,
      0,
      w + 0.127,
      0.137,
      w + 0.127,
      j % 3 === 0 ? snow : 0x5b8b96,
      j % 3 === 0 ? SNOW : WOOD
    )
  }
  p.solid(0, 19.412, 0, 0.239, 1.112, 0.249, gold)
  for (const a of [0, R]) {
    const top = p.at(0, 20.447, 0, a)
    top.glyph(star, 0, 0, 0, 0.361, 0.329, 0xffdc88, LIGHT)
    top.block(0, 0, 1.756, 0.329, 0.54, -1.206)
    top.block(0, 0, 2.527, 0.329, 0.54, 0.18)
    top.block(0, 0, 0.693, 0.329, 1.264, 0.54)
  }
  p.glow(0, 20.553, 0, 5.268, 0.409)
  // The ridge's light relay reaches all four dials at the same time.
  // The halo uses the shared elapsed time, including when joining late.
  m.moving(
    p.at(0, 20.36, 0),
    (q) => {
      for (let i = 0; i < 48; i++) {
        const a = (i * Math.PI) / 24
        const ring = q.at(0, 0, 0, a)
        const tone = [0x6dffd7, 0x9ce9ff, 0xe1aaff, 0xffdc8c][Math.floor(i / 12)]
        ring.box(0, 0.66 * Math.sin(a * 3), 3.13, 0.297, 0.104, 0.176, tone, LIGHT)
        if (i % 6 === 0) ring.glyph(star, 0, 0.4, 3.31, 0.092, 0.141, tone, LIGHT)
        if (i % 3 === 0) ring.box(0, 1.36, 2.121, 0.061, 2.3 + 0.92 * Math.sin(a * 3), 0.082, tone, LIGHT)
      }
    },
    (o, s) => {
      const age = s.illumination
      o.visible = age >= 12 && age < 35
      if (!o.visible) return
      const u = smooth(12, 13.4, age) * (1 - smooth(33.3, 35, age))
      o.scale.setScalar(0.05 + 0.94 * u)
      o.rotation.y = s.slow ? 0 : age * 0.557
    }
  )
  bronzeBell(m, deck)
}
