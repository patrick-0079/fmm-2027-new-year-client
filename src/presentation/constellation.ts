import {
  type Part,
  BEAM,
  WOOD,
  SOFT,
  LIGHT,
  SNOW,
  LEAF,
  pine,
  walnut,
  oak,
  star,
  heart,
  cream,
  snow,
  gold,
  pink,
  R,
} from '../blocks.ts'
import type { Motion } from '../district.ts'
import { buds, aperture, sightDistance } from '../core/trials.ts'
import { smooth } from '../rules.ts'
import { festoon, flower, planter, lantern } from '../props.ts'
import { garland, luckyKnot } from '../festive.ts'

const jade = 0x46817c,
  fern = 0x39655c,
  blue = 0x465385,
  dusk = 0x41314c,
  coral = 0xde5363
const tau = Math.PI * 2
function flowerLamp(m: Motion, p: Part, bud: (typeof buds)[number]) {
  const { id, key, color, name } = bud
  p.solid(0, 0.134, 0, 1.553, 0.268, 1.384, jade, WOOD)
  p.solid(0, 0.296, 0, 1.646, 0.108, 1.472, snow, SNOW)
  p.solid(0, 0.615, 0, 1.252, 0.583, 1.11, dusk, WOOD)
  p.box(0, 0.921, 0, 1.328, 0.073, 1.18, gold)
  p.solid(0, 1.377, 0, 0.136, 1.057, 0.129, fern, BEAM)
  p.box(0, 0.626, 0.58, 1.132, 0.422, 0.074, color, SOFT)
  m.label(p.at(0, 0.631, 0.623), name + '灯', 0.967, '#fff4d4', '#4a374c')
  p.action(id, '借景寻星 · ' + name + '灯', 0, 1.181, 0.548, 2.065)
  for (const k of [-1, 1]) {
    p.bar(0, 1.006, 0, k * 0.601, 1.431, 0.153, 0.182, jade, LEAF)
    p.block(0.314 * k, 0.055, 0.661, 0.207, 1.368, 1.024)
    p.cube(k * 0.521, 0.975, 0.449, 0.113, color, LIGHT)
  }
  const bulb = p.at(0, 1.893, 0)
  bulb.block(0, 0, 0.621, 0.563, 0.319, -0.303)
  bulb.glyph(star, 0, 0, 0.036, 0.111, 0.396, cream)
  p.light(0, 1.944, 0.376, 3.892, 1.365)
  for (let i = 0; i < 6; i++) {
    const q = bulb.at(0, 0, 0, (tau * i) / 6)
    m.moving(
      q,
      (x) => {
        x.box(0, 0.273, 0.306, 0.312, 0.532, 0.172, color, SOFT)
        x.box(0, 0.546, 0.284, 0.256, 0.114, 0.126, cream)
        x.box(0, 0.221, 0.4, 0.104, 0.338, 0.027, 0xffe2ba)
      },
      (o, s) => {
        const k = s.count(key) ? (s.slow ? 1 : smooth(0, 0.68, s.age(key))) : 0
        o.rotation.set(k * 1.098 - 0.216, q.angle, 0, 'YXZ')
      }
    )
  }
  m.moving(
    bulb,
    (x) => {
      x.glyph(star, 0, 0, 0.056, 0.115, 0.426, gold, LIGHT)
      x.at(0, 0, 0, R).glyph(star, 0, 0, 0, 0.097, 0.235, color, LIGHT)
      for (let i = 0; i < 5; i++)
        x.cube(
          Math.cos(i * 2.747) * 0.614,
          0.309 + i * 0.234,
          Math.sin(i * 2.747) * 0.614,
          0.075,
          color,
          LIGHT
        )
    },
    (o, s) => {
      o.visible = s.count(key) > 0
      if (!o.visible) return
      o.position.y =
        bulb.y + (s.slow ? 0.448 : 0.438 * smooth(0, 0.618, s.age(key)) + 0.089 * Math.sin(s.t * 2.7))
      o.rotation.y = bulb.angle + (s.slow ? 0 : s.age(key) * 1.05)
    }
  )
}

function viewpoint(m: Motion, p: Part, b: (typeof buds)[number]) {
  const { key, color, starY, ringY } = b
  const foot = p.at(0, 0, sightDistance)
  // A mosaic camera on the snow. It has no interaction radius and never
  // takes control of the player's viewpoint.
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24
    foot.box(0.88 * Math.cos(a), 0.019, 0.88 * Math.sin(a), 0.171, 0.035, 0.171, j % 3 ? color : dusk)
  }
  foot.box(0, 0.022, 0, 1.018, 0.03, 0.624, dusk)
  foot.box(-0.247, 0.021, -0.358, 0.33, 0.033, 0.172, dusk)
  foot.box(0, 0.044, 0, 0.432, 0.019, 0.422, cream)
  foot.box(0, 0.056, 0, 0.276, 0.018, 0.273, color)
  foot.box(0.338, 0.047, -0.188, 0.138, 0.025, 0.101, cream)
  // Mark the route back to the viewpoint. These stay underneath both
  // sight elements so the near aperture remains a completely open void.
  for (let i = 0; i < 5; i++) {
    for (const k of [-1, 1])
      p.box(k * 0.209, 0.014, 1.332 + i * 0.751, 0.177, 0.023, 0.287, i % 2 ? color : cream, SOFT, 0.284 * k)
  }
  const ring = p.at(0, ringY, aperture)
  m.moving(
    ring,
    (q) => {
      for (let j = 0; j < 32; j++) {
        const a = (tau * j) / 32
        const x = Math.cos(a) * 0.603,
          y = Math.sin(a) * 0.603
        q.cube(x, y, 0, 0.106, j % 4 ? color : cream, LIGHT)
        if (j % 8 === 0) {
          q.cube(x * 1.267, y * 1.267, 0, 0.17, gold, LIGHT)
          q.cube(x * 1.472, y * 1.472, 0, 0.086, cream, LIGHT)
        }
      }
    },
    (o, s) => {
      const age = s.age(key)
      o.visible = !s.count(key) || age < 0.633
      if (!o.visible) return
      const t = s.count(key) ? smooth(0, 0.633, age) : 0
      o.scale.setScalar(1 - t)
      o.rotation.set(0, p.angle, s.slow ? 0 : t * 3.14, 'YXZ')
    }
  )
  const starPos = p.at(0, starY, 0)
  m.moving(
    starPos,
    (q) => {
      q.glyph(star, 0, 0, 0, 0.196, 0.129, dusk)
      for (const j of [-1, 1]) {
        q.glyph(star, 0, 0, j * 0.091, 0.152, 0.093, color, LIGHT)
        q.glyph(star, 0, 0, j * 0.148, 0.081, 0.041, cream, LIGHT)
      }
      for (let i = 0; i < 8; i++)
        q.cube(0.889 * Math.cos((tau * i) / 8), 0.898 * Math.sin((tau * i) / 8), 0, 0.119, gold, LIGHT)
    },
    (o, s) => {
      const t = s.count(key) ? smooth(0.185, 1.107, s.age(key)) : 0
      o.visible = t < 1
      o.position.y = starY - (starY - 2.24) * t
      o.scale.setScalar(1 - t)
      o.rotation.set(0, p.angle, s.slow ? 0 : 0.086 * Math.sin(s.t * 2.16), 'YXZ')
    }
  )
}

function guide(m: Motion, p: Part) {
  p.solid(0, 0.328, 0, 2.181, 0.636, 1.322, fern, BEAM)
  p.solid(0, 0.727, 0, 2.348, 0.166, 1.485, jade, WOOD)
  p.solid(0, 0.852, 0, 2.366, 0.092, 1.511, snow, SNOW)
  p.box(0, 0.905, 0, 1.916, 0.035, 0.925, blue)
  p.solid(0, 1.524, -0.449, 2.43, 1.36, 0.206, walnut, WOOD)
  p.box(0, 1.49, -0.33, 2.279, 1.18, 0.046, dusk)
  p.box(0, 2.232, -0.451, 2.535, 0.116, 0.313, snow, SNOW)
  m.label(p.at(0, 1.924, -0.28), '借 景 寻 星', 1.662, '#ffe9ae', '#41314c')
  p.action('constellation', '借景寻星 · 观星台', 0, 1.282, 0.424, 2.188)
  for (let i = 0; i < 3; i++) {
    const b = buds[i],
      x = (i - 1) * 0.692
    p.glyph(star, x, 1.403, -0.26, 0.079, 0.064, b.color)
    p.box(x, 1.006, 0.176, 0.532, 0.157, 0.539, blue)
    p.cube(x, 1.117, 0.176, 0.167, b.color)
    m.label(p.at(x, 1.026, 0.462), ['西北', '西南', '东南'][i], 0.509)
    m.moving(
      p.at(x, 1.403, -0.155),
      (q) => {
        q.glyph(star, 0, 0, 0, 0.094, 0.088, b.color, LIGHT)
        q.glyph(star, 0, 0, 0.065, 0.038, 0.054, cream, LIGHT)
      },
      (o, s) => {
        o.visible = !!s.count(b.key)
      }
    )
  }
  p.light(0, 2.015, 0.463, 4.257, 1.136)
}
// Each lantern sends a comet from its own corner. The formation then opens
// under the boughs, clear of the canopy when seen from the observatory.
function trails(m: Motion, p: Part) {
  for (const [i, b] of buds.entries()) {
    m.moving(
      p.at(-7.124, 0, 3.154),
      (q) => {
        for (let j = 0; j <= 57; j++) {
          const a = (j / 57 - 0.5) * 2.914
          const x = Math.sin(a) * (3.775 + i * 0.163),
            y = 3.519 + Math.cos(a) * (1.853 + i * 0.135)
          q.cube(x, y, 0.413 * Math.cos(a) + i * 0.068, j % 3 ? 0.087 : 0.111, j % 7 ? b.color : cream, LIGHT)
          if (j % 3 === 0) q.cube(x, y - 0.826 - Math.sin(a * 7.273 + i) * 0.719, 0.38, 0.084, b.color, LIGHT)
        }
      },
      (o, s) => {
        const t = s.age('bloom') - 1.845 - i * 0.188
        o.visible = t >= 0 && t < 7.13
        if (!o.visible) return
        const k = s.slow ? 1 : smooth(0, 1.47, t) * (1 - smooth(5.832, 7.127, t))
        o.scale.set(k, Math.max(k, 0.03), k)
        o.position.y = s.slow ? 0 : 0.12 * Math.sin(t * 1.871 + i * 0.55)
      }
    )
  }
  for (const [i, b] of buds.entries()) {
    const start = p.at(b.x, 2.421, b.z)
    for (let j = 0; j < 3; j++) {
      m.moving(
        start,
        (q) => {
          q.glyph(star, 0, 0, 0, j ? 0.072 : 0.164, 0.094, b.color, LIGHT)
          q.at(0, 0, 0, R).glyph(star, 0, 0, 0, j ? 0.072 : 0.164, 0.094, b.color, LIGHT)
          for (let k = 1; k <= 4; k++) q.cube(0, -0.195 * k, 0, 0.166 - k * 0.026, cream, LIGHT)
        },
        (o, s) => {
          const u = s.age('bloom') - 0.167 * j
          o.visible = u >= 0 && u < 9
          if (!o.visible) return
          const t = s.slow ? 1 : smooth(0, 2.787, u)
          const a = (i * 3 + j - 4) * 0.323
          const x = -7.124 + Math.sin(a) * 4.231,
            z = 3.19 + Math.cos(a) * 0.515
          const y = 3.718 + 2.067 * Math.cos(a) + (s.slow ? 0 : 0.169 * Math.sin(u * 2.428 + a * 4))
          o.position.set(
            b.x + (x - b.x) * t,
            2.421 + t * (y - 2.421) + Math.sin(t * Math.PI) * 4.328,
            b.z + (z - b.z) * t
          )
          o.rotation.y = s.slow ? 0 : u * 1.228
          o.scale.setScalar((j ? 1.177 : 0.836) * (1 - smooth(7.512, 9, u)))
        }
      )
    }
  }
}
function mill(m: Motion, p: Part) {
  // Local +z extends out over the water. The paddle wheel turns perpendicular
  // to the bridge, with solid supports on dry land and no invisible wall.
  const q = p.at(0, 1.418, 1.731)
  m.moving(
    q,
    (x) => {
      for (let j = 0; j < 16; j++) {
        const a = (tau * j) / 16,
          b = (tau * (j + 1)) / 16
        const u = Math.cos(a),
          v = Math.sin(a)
        for (const k of [-1, 1]) {
          x.bar(
            u * 1.197,
            v * 1.197,
            k * 0.39,
            Math.cos(b) * 1.197,
            Math.sin(b) * 1.197,
            k * 0.39,
            0.129,
            pine,
            BEAM
          )
          if (j % 2 === 0) x.bar(0, 0, k * 0.362, u * 1.212, v * 1.212, k * 0.362, 0.092, oak, BEAM)
          x.cube(u * 1.189, v * 1.189, k * 0.468, 0.097, gold)
        }
        x.bar(u * 1.076, v * 1.076, 0, u * 1.348, v * 1.348, 0, 0.225, j % 2 ? walnut : jade, BEAM)
        x.box(u * 1.184, v * 1.184, 0, 0.172, 0.172, 0.854, j % 2 ? oak : jade, BEAM)
      }
      x.box(0, 0, 0, 0.337, 0.341, 1.251, walnut, WOOD)
      x.glyph(star, 0, 0, 0.656, 0.069, 0.054, gold, LIGHT)
    },
    (o, s) => {
      const t = Math.min(1e5, s.age('wheel'))
      const a = s.count('wheel') % 2 ? t - (1 - Math.exp(-t)) : 0.849 * (1 - Math.exp(-t * 2.4))
      o.rotation.set(0, q.angle, s.count('wheel') ? a * (s.slow ? 0.19 : 0.823) : 0, 'YXZ')
    }
  )
  q.block(0, 0, 2.625, 1.044, 0.856, -0.856)
  q.block(0, 0, 1.705, 1.044, 1.328, -1.328)
  p.solid(0, 1.414, 0.745, 0.194, 0.196, 1.715, walnut, WOOD)
  p.solid(0, 0.672, 0, 0.339, 1.345, 0.298, oak, BEAM)
  for (const side of [-1, 1]) {
    const t = p.at(side * 1.215, 0, 0)
    t.solid(0, 1.294, 0, 0.18, 2.531, 0.187, pine, BEAM)
    t.solid(0, 0.191, 0, 0.474, 0.387, 0.469, jade)
    lantern(t.at(0, 1.831, -0.313), 0.528)
  }
  p.solid(0, 2.548, 0, 2.956, 0.221, 0.95, jade, WOOD)
  p.solid(0, 2.689, 0, 3.01, 0.103, 1.016, snow, SNOW)
  garland(p.at(0, 2.687, -0.499, Math.PI), 2.847)
  const crank = p.at(0, 1.439, -0.298, Math.PI)
  crank.block(0, 0, 0.842, 0.328, 0.405, -0.414)
  m.moving(
    crank,
    (x) => {
      for (let j = 0; j < 8; j++) {
        const a = (tau * j) / 8
        x.bar(0, 0, 0, 0.35 * Math.sin(a), 0.35 * Math.cos(a), 0, 0.085, coral)
        x.cube(0.328 * Math.sin(a), 0.328 * Math.cos(a), 0, 0.165, coral)
      }
      x.cube(0, 0, 0.126, 0.195, gold)
    },
    (o, s) => {
      o.rotation.set(0, crank.angle, s.slow ? 0 : Math.PI * smooth(0, 0.521, s.age('wheel')), 'YXZ')
    }
  )
  p.action('wheel', '开关水闸', 0, 1.49, -0.257, 2.379)
  p.light(0, 1.788, -0.351, 3.018, 1.276)
}
function lotus(m: Motion, p: Part) {
  p.solid(0, 0.482, 0, 1.629, 0.141, 0.812, oak, WOOD)
  for (const k of [-1, 1]) {
    p.solid(k * 0.601, 0.226, 0, 0.181, 0.447, 0.188, pine, BEAM)
    p.box(k * 0.646, 0.578, 0, 0.225, 0.063, 0.744, snow, SNOW)
  }
  p.glyph(heart, 0, 0.433, 0.428, 0.049, 0.042, coral, LIGHT)
  p.action('lotus', '放一盏莲花灯', 0, 0.814, 0.124, 2.071)
  p.light(0, 0.988, 0.278, 2.892, 1.057)
  for (let j = 0; j < 3; j++) {
    const lamp = p.at((j - 1) * 0.455, 0.662, 0)
    m.moving(
      lamp,
      (x) => {
        x.box(0, 0, 0, 0.37, 0.087, 0.357, jade, LEAF)
        for (let i = 0; i < 6; i++) {
          const v = x.at(0, 0, 0, (i * tau) / 6)
          v.box(0, 0.054, 0.17, 0.139, 0.116, 0.121, i % 2 ? cream : buds[j].color)
          v.box(0, 0.147, 0.183, 0.108, 0.085, 0.077, buds[j].color)
        }
        x.cube(0, 0.118, 0, 0.149, gold, LIGHT)
        x.cube(0, 0.23, 0, 0.083, cream, LIGHT)
      },
      (o, s) => {
        const age = s.age('lotus') - j * 0.693
        const f = age / (s.count('lotusFlow') ? 9.113 : 17.342)
        if (f <= 0 || f >= 1) {
          o.position.set(lamp.x, lamp.y, lamp.z)
          o.scale.setScalar(f < 1 ? 1 : smooth(1, 1.049, f))
          return
        }
        const u = smooth(0, 0.128, f)
        const z = -4.681 + f * 19.76
        const x = 5.997 + 0.916 * Math.sin(f * 7.448 + j * 2.09)
        const y =
          0.014 +
          (s.slow ? 0 : 0.031 * Math.sin(age * 3.731)) -
          0.359 * (1 - smooth(1.919, 2.64, Math.abs(z - 1)))
        o.position.set(
          lamp.x + (x - lamp.x) * u,
          lamp.y + (y - lamp.y) * u + 0.362 * Math.sin(u * Math.PI),
          lamp.z + (z - lamp.z) * u
        )
        o.scale.setScalar(1 + 0.459 * u - 1.459 * smooth(0.9, 1, f))
        o.rotation.y = lamp.angle + (s.slow ? 0 : age * 0.638)
      }
    )
  }
}
function trellis(p: Part) {
  for (const k of [-1, 1]) {
    const pillar = p.at(k * 1.816, 0, 0)
    pillar.solid(0, 1.633, 0, 0.216, 3.269, 0.259, jade, BEAM)
    pillar.solid(0, 0.328, 0, 0.554, 0.642, 0.599, fern, WOOD)
    pillar.box(0, 0.669, 0, 0.613, 0.079, 0.649, snow, SNOW)
    pillar.box(0, 3.478, 0, 0.43, 0.148, 0.431, snow, SNOW)
    for (let i = 0; i < 6; i++) {
      const a = i * 1.479
      const x = 0.143 * Math.sin(a),
        z = 0.183 * Math.cos(a),
        y = 0.782 + 0.369 * i
      pillar.cube(x, y, z, 0.258, 0x479476, LEAF)
      flower(pillar, x, y, z + 0.092, 0.106, i % 2 ? pink : cream)
    }
    luckyKnot(pillar.at(0, 2.517, 0.203), 0.552)
  }
  p.solid(0, 3.098, 0, 4.547, 0.243, 0.394, fern, WOOD)
  p.solid(0, 3.276, 0, 4.614, 0.132, 0.437, snow, SNOW)
  festoon(p.at(-1.818, 3.126, 0.221), 3.636, 8, 0.384)
  p.glyph(heart, 0, 3.311, 0.318, 0.108, 0.197, coral)
  p.glyph(heart, 0, 3.343, 0.426, 0.058, 0.041, gold, LIGHT)
}
export function winterWalk(m: Motion, root: Part) {
  for (const bud of buds) {
    const p = root.at(bud.x, 0, bud.z, bud.angle)
    flowerLamp(m, p, bud)
    viewpoint(m, p, bud)
  }
  guide(m, root.at(-8.091, 0, 5.946, -0.297))
  trails(m, root)
  mill(m, root.at(9.138, 0, -9.846, -R))
  lotus(m, root.at(2.452, 0, -4.681, -R))
  trellis(root.at(-14.588, 0, -2.087, 0.103))
  trellis(root.at(-15.534, 0, 7.29, -0.156))
  for (const [x, z, a, n] of [
    [-18.743, -0.04, R, 3],
    [-10.614, 6.013, 0.5, 2],
    [-10.012, -12.487, R, 2],
    [16.437, 2.992, 0, 3],
    [-5.15, 14.468, 0.04, 3],
  ]) {
    const row = root.at(x, 0, z, a)
    for (let i = 0; i < n; i++) planter(row.at((i - (n - 1) * 0.5) * 1.832, 0, 0), 1.764, 0.827)
  }
}
