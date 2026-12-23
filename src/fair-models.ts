import { snowHoops, starTrail } from './presentation/trials.ts'
import {
  type Part,
  LIGHT,
  BEAM,
  WOOD,
  SOFT,
  SNOW,
  cream,
  gold,
  oak,
  walnut,
  snow,
  star,
  heart,
  pink,
  violet,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { type Zone, FLOOR, THIRD, HOUSE_Z, smooth } from './rules.ts'
import { pads } from './core/scene-events.ts'

const blue = 0x456bb4,
  teal = 0x2b777e,
  red = 0xcd3f53,
  ink = 0x393148,
  aqua = 0x7de3de,
  ruby = 0xff577e
const tones = [ruby, 0xffae55, 0x67c994, 0x4dace3, violet]
const tau = 2 * Math.PI

// All animated assemblies are local to their district, including their fixed
// mounts. Collision and use points are installed even when a pack supplies the scenery.
export function fair(m: Motion, zone: Zone) {
  const p = m.b.root
  if (zone === 'garden') {
    snowHoops(m, p)
    music(m, p.at(-6.03, FLOOR + THIRD, HOUSE_Z - 11.87))
  } else if (zone === 'town') {
    starTrail(m, p)
    cocoa(m, p.at(-7.52, 0, -6.58, 0.86))
    fortune(m, p.at(7.52, 0, -6.58, -0.86))
  } else if (zone === 'courage') {
    bells(m, p.at(16.79, 0, 5.463, -Math.PI / 2))
    windmill(m, p.at(-4.51, 0, -10.49, 0.84))
  } else if (zone === 'hill') telescope(m, p.at(-4.97, 0, -5.653, 0.57))
}

function music(m: Motion, p: Part) {
  m.moving(p, (q) => {
    q.box(0, 0.38, 0, 1.19, 0.757, 0.847, walnut, WOOD)
    for (const y of [0.079, 0.756]) q.box(0, y, 0, 1.283, 0.118, 0.935, oak, WOOD)
    for (const y of [0.261, 0.548]) {
      q.box(0, y, 0.442, 1.052, 0.235, 0.092, red, WOOD)
      q.box(0, y, 0.518, 0.163, 0.069, 0.081, gold)
    }
    q.box(0, 0.896, 0, 1.043, 0.189, 0.757, ink)
    q.box(0, 0.962, 0, 1.078, 0.047, 0.789, gold)
    q.box(0.563, 0.91, 0, 0.136, 0.073, 0.07, gold)
    q.box(0.628, 0.938, 0, 0.044, 0.135, 0.18, cream)
    for (const i of [-1, 1]) q.glyph(heart, i * 0.357, 0.891, 0.389, 0.018, 0.039, pink, LIGHT)
  })
  p.block(0, 0, 1.264, 0.938, 0.827, 0)
  p.block(0, 0, 1.091, 0.795, 1.06, 0.81)
  p.block(0, 0, 0.738, 0.732, 1.523, 1.033)
  p.action('musicbox', '拧动八音盒', 0, 1.174, 0.366, 1.95)
  m.moving(
    p.at(0, 1.027, 0),
    (q) => {
      for (let j = 0; j < 4; j++) q.box(0, j * 0.007, 0, 0.556, 0.066, 0.558, ink, SOFT, (j * Math.PI) / 8)
      q.box(0, 0.266, 0, 0.043, 0.513, 0.044, gold)
      q.glyph(star, 0, 0.527, 0, 0.022, 0.054, gold, LIGHT)
      for (const i of [-1, 1]) {
        const bunny = q.at(i * 0.221, 0.066, 0, i * Math.PI * 0.29)
        bunny.box(0, 0.074, 0, 0.117, 0.151, 0.12, i === 1 ? pink : blue, SOFT)
        bunny.cube(0, 0.216, 0.015, 0.179, cream, SOFT)
        bunny.box(0, 0.147, 0, 0.176, 0.047, 0.184, i === 1 ? red : aqua)
        for (const j of [-1, 1]) {
          bunny.box(0.054 * j, 0.352, 0, 0.045, 0.14, 0.051, cream)
          bunny.box(0.053 * j, 0.342, 0.028, 0.02, 0.088, 0.012, pink)
          bunny.cube(0.046 * j, 0.213, 0.106, 0.026, ink)
        }
      }
    },
    (mesh, s) => {
      const age = s.age('musicbox')
      const cycle = Math.min(1, age / 6.86)
      mesh.rotation.y = p.angle + (s.slow ? 0 : tau * 2 * smooth(0, 1, cycle))
    }
  )
}

function cocoa(m: Motion, p: Part) {
  m.moving(p, (q) => {
    q.box(0, 0.558, 0, 1.417, 0.733, 0.907, red, WOOD)
    q.box(0, 0.896, 0, 1.572, 0.129, 1.117, cream)
    q.box(0, 1.137, -0.155, 0.598, 0.36, 0.447, ink)
    q.box(0, 1.318, -0.218, 0.625, 0.719, 0.291, 0x735154)
    q.box(0, 1.625, -0.065, 0.721, 0.332, 0.652, teal, SOFT)
    q.box(0, 1.409, 0.183, 0.102, 0.194, 0.128, gold)
    q.box(0, 1.834, -0.07, 0.851, 0.096, 0.752, snow, SNOW)
    for (const s of [-1, 1]) {
      const wheel = q.at(s * 0.554, 0.271, 0.463)
      wheel.glyph(['.###.', '#####', '#####', '#####', '.###.'], 0, 0, 0, 0.104, 0.153, ink)
      wheel.cube(0, 0, 0.107, 0.194, gold)
      q.box(s * 0.556, 1.114, -0.037, 0.219, 0.329, 0.227, walnut, WOOD)
      for (let j = 0; j < 3; j++) {
        const stick = q.at(0.558 * s - 0.057 + j * 0.056, 1.25, 0)
        for (let i = 0; i < 6; i++) stick.cube(0, 0.055 * i + j * 0.028, 0, 0.053, i % 2 ? red : cream)
        stick.box(0.021 * s, 0.305 + j * 0.028, 0, 0.086, 0.047, 0.05, cream)
      }
      q.cube(0.247 * s, 1.53, 0.264, 0.064, s > 0 ? gold : pink, LIGHT)
    }
    q.glyph(heart, 0, 1.623, 0.28, 0.036, 0.057, pink, LIGHT)
  })
  m.label(p.at(0, 0.569, 0.463), '热可可', 0.796, '#ffedc0', '#a5394a')
  p.block(0, 0, 1.423, 0.933, 0.911, 0.152)
  for (const k of [-1, 1]) p.block(k * 0.554, 0.46, 0.428, 0.208, 0.522)
  p.block(0, 0, 1.575, 1.1, 0.958, 0.83)
  p.block(0, -0.055, 0.781, 0.649, 1.885, 0.934)
  for (const k of [-1, 1]) p.block(k * 0.55, -0.031, 0.209, 0.217, 1.58, 0.96)
  p.action('cocoa', '接一杯热可可', 0, 1.225, 0.386, 2.11)
  m.moving(
    p.at(0, 0.965, 0.278),
    (q) => {
      q.box(0, 0.103, 0, 0.241, 0.204, 0.232, pink)
      q.box(0, 0.202, 0, 0.252, 0.033, 0.241, cream)
      q.box(0, 0.224, 0, 0.213, 0.021, 0.213, walnut)
      q.glyph(heart, 0, 0.107, 0.123, 0.018, 0.02, cream)
      for (const y of [0.051, 0.158]) q.box(0.172, y, 0, 0.134, 0.043, 0.064, cream)
      q.box(0.22, 0.101, 0, 0.045, 0.127, 0.063, cream)
      for (let i = -1; i <= 1; i++) q.cube(i * 0.054, 0.248, 0.04 * Math.cos(3 * i), 0.055, cream)
    },
    (mesh, s) => {
      const a = s.age('cocoa')
      const d = s.slow ? 0 : smooth(0.462, 1.08, a) * (1 - smooth(4.64, 5.27, a))
      mesh.position.set(p.x + p.s * (0.285 + 0.38 * d), 0.965 + 0.162 * d, p.z + p.c * (0.285 + 0.38 * d))
    }
  )
  m.moving(
    p.at(0, 1.318, 0.179),
    (q) => q.box(0, -0.059, 0, 0.052, 0.189, 0.055, walnut),
    (mesh, s) => {
      mesh.visible = s.age('cocoa') < 0.475
    }
  )
}

function fortune(m: Motion, p: Part) {
  m.moving(p, (q) => {
    q.box(0, 0.073, 0, 1.664, 0.146, 1.139, walnut, WOOD)
    q.box(0, 0.454, 0, 1.442, 0.723, 0.883, red, BEAM)
    q.box(0, 0.831, 0, 1.605, 0.127, 1.087, walnut, WOOD)
    q.box(0, 0.903, 0, 1.599, 0.034, 1.069, gold)
    for (const i of [-1, 1]) {
      q.box(0.672 * i, 1.382, -0.114, 0.104, 0.986, 0.123, red, BEAM)
      for (const j of [1.035, 1.751]) q.box(0.672 * i, j, -0.114, 0.149, 0.065, 0.169, gold)
      q.glyph(heart, i * 0.498, 0.452, 0.466, 0.029, 0.065, gold, LIGHT)
    }
    q.box(0, 1.909, -0.117, 1.741, 0.138, 0.96, teal, WOOD)
    q.box(0, 2.019, -0.117, 1.751, 0.097, 0.96, snow, SNOW)
    q.box(0.231, 1.105, 0.348, 0.428, 0.359, 0.334, red)
    q.box(0.231, 1.286, 0.348, 0.473, 0.066, 0.386, gold)
    q.box(0.231, 1.321, 0.348, 0.353, 0.036, 0.263, ink)
    for (let k = 0; k < 6; k++) {
      const dx = 0.119 + (k % 3) * 0.114,
        dz = 0.302 + 0.093 * (k % 2)
      q.box(dx, 1.385, dz, 0.046, 0.251 + 0.089 * Math.sin(k * 1.38), 0.057, cream)
    }
  })
  m.label(p.at(0, 0.481, 0.453), '新年签', 0.641, '#ffe3a3', '#99344c')
  p.block(0, 0, 1.665, 1.134, 0.146)
  p.block(0, 0, 1.446, 0.911, 0.824)
  p.block(0, 0, 1.608, 1.078, 0.912, 0.761)
  for (const s of [-1, 1]) p.block(s * 0.67, -0.114, 0.122, 0.122, 1.842, 0.86)
  p.block(0, -0.117, 1.749, 0.958, 2.07, 1.849)
  p.block(-0.181, -0.02, 0.725, 0.657, 1.708, 0.931)
  p.block(0.231, 0.348, 0.447, 0.372, 1.497, 0.915)
  p.glow(0, 1.191, 0.572, 1.745, 0.211, 0xff8f64)
  p.action('fortune', '摇一支新年签', 0, 1.212, 0.539, 2.1)
  m.moving(
    p.at(-0.195, 1.317, -0.042),
    (q) => {
      for (let j = -1; j <= 1; j++) {
        q.box(0, j * 0.235, 0, 0.571, 0.222, 0.577, j ? red : teal, WOOD)
        q.box(0, j * 0.236 + 0.091, 0, 0.581, 0.031, 0.588, gold)
      }
      q.glyph(star, 0, 0, 0.312, 0.043, 0.052, cream, LIGHT)
      q.box(0, 0.349, 0, 0.157, 0.034, 0.079, ink)
    },
    (mesh, s) => {
      const t = s.age('fortune')
      mesh.rotation.z = t < 0.97 && !s.slow ? 0.308 * Math.sin(23 * t) * (1 - t) : 0
    }
  )
  m.moving(
    p.at(-0.195, 1.524, -0.042),
    (q) => {
      q.box(0, 0, 0, 0.081, 0.283, 0.036, cream)
      q.box(0, 0.094, 0.002, 0.082, 0.066, 0.038, red)
    },
    (mesh, s) => {
      const t = s.age('fortune')
      mesh.visible = t > 0.64 && t < 5.4
      mesh.position.y = 1.512 + 0.218 * (s.slow ? 1 : smooth(0.64, 1.16, t) * (1 - smooth(5, 5.39, t)))
    }
  )
}

function bells(m: Motion, p: Part) {
  // Tuned bronze bells surround the player in an arc. The hanging part
  // responds to close interaction and to shots from across the path.
  const notes = ['宫', '商', '角', '徵', '羽']
  pads.forEach((id, i) => {
    const a = (i - 2) * 0.472
    const q = p.at(2.328 * Math.sin(a), 0, 2.328 * (1 - Math.cos(a)) - 0.434, -a)
    const h = [1.02, 1.297, 1.556, 1.182, 0.936][i],
      height = 0.981 - i * 0.088
    const color = tones[i]
    q.solid(0, 0.179, 0, 0.948, 0.361, 0.867, walnut, WOOD)
    q.solid(0, 0.376, 0, 0.977, 0.125, 0.894, snow, SNOW)
    q.solid(0, h * 0.5 + 0.257, -0.266, 0.137, h + 0.361, 0.149, teal, BEAM)
    q.solid(0, h + height * 0.52 + 0.171, -0.124, 0.484, 0.102, 0.535, teal, WOOD)
    q.box(0, h + height * 0.52 + 0.242, -0.124, 0.523, 0.079, 0.562, gold)
    q.box(0, h + height * 0.52 + 0.291, -0.124, 0.538, 0.055, 0.579, snow, SNOW)
    q.glyph(star, 0, h + height * 0.52 + 0.419, -0.133, 0.037, 0.082, color, LIGHT)
    q.block(0, 0.105, 0.675, 0.51, h + height * 0.5 + 0.118, h - height * 0.5).impact = id
    q.action(id, '敲响风铃 · ' + notes[i], 0, h, 0.369, 1.84)
    const pivot = q.at(0, h + height * 0.5 + 0.079, 0.107)
    m.moving(
      pivot,
      (r) => {
        r.box(0, -0.101, 0, 0.122, 0.224, 0.122, gold)
        r.box(0, -height * 0.532, 0, 0.427, height * 0.797, 0.369, color, SOFT)
        r.box(0, -height * 0.759, 0, 0.541, height * 0.336, 0.452, color)
        r.box(0, -height * 0.936, 0, 0.676, 0.105, 0.512, gold)
        r.box(0, -height * 0.276, 0, 0.481, 0.084, 0.413, gold)
        r.box(0, -height - 0.061, 0, 0.139, 0.163, 0.143, ink)
        r.cube(0, -height * 0.525, 0.197, 0.121, cream, LIGHT)
      },
      (o, s) => {
        const age = s.age(id)
        o.rotation.set(
          0,
          q.angle,
          s.slow || age > 1.16 ? 0 : 0.262 * Math.sin(19 * age) * Math.exp(-3.14 * age),
          'YXZ'
        )
      }
    )
    m.moving(
      pivot,
      (r) => r.glyph(star, 0, 0.368, 0, 0.066, 0.067, color, LIGHT),
      (o, s) => {
        const age = s.age(id)
        o.visible = age < 0.93
        if (o.visible) o.position.y = pivot.y + (s.slow ? 0.642 : age * 1.035)
      }
    )
    q.light(0, h, 0.486, 1.844, 0.721)
  })
}

function windmill(m: Motion, p: Part) {
  m.moving(p, (q) => {
    q.box(0, 0.106, 0, 0.866, 0.239, 0.838, walnut, WOOD)
    q.box(0, 0.419, 0, 0.659, 0.435, 0.667, teal, WOOD)
    q.box(0, 0.647, 0, 0.775, 0.117, 0.78, cream)
    q.box(0, 1.348, 0, 0.176, 1.624, 0.188, walnut, BEAM)
    q.glyph(heart, 0, 0.415, 0.346, 0.044, 0.076, pink, LIGHT)
    for (let i = 0; i < 3; i++) q.box(0, 1.055 + i * 0.164, 0, 0.192, 0.073, 0.206, i % 2 ? red : cream)
    q.box(0, 1.997, 0.117, 0.13, 0.135, 0.292, gold)
  })
  p.block(0, 0, 0.85, 0.84, 0.234)
  p.block(0, 0, 0.716, 0.733, 0.704, 0.215)
  p.block(0, 0, 0.181, 0.196, 2.114, 0.679)
  p.block(0, 0.267, 1.86, 0.135, 2.869, 1.096).impact = 'windmill'
  p.action('windmill', '拨动花风车', 0, 1.466, 0.389, 2.268)
  m.moving(
    p.at(0, 1.997, 0.268),
    (q) => {
      for (let j = 0; j < 6; j++) {
        const a = (j * tau) / 6
        const x = Math.cos(a),
          y = Math.sin(a)
        for (let k = 1; k <= 7; k++) {
          const u = k * 0.11,
            v = k * k * 0.005
          q.box(u * x - v * y, u * y + v * x, 0, 0.177, 0.177, 0.083, tones[j % 5])
          if (k >= 3) q.cube(u * x - (v - 0.121) * y, u * y + (v - 0.121) * x, 0.015, 0.129, cream)
        }
        q.cube(x * 0.77 - y * 0.247, y * 0.77 + x * 0.247, 0.067, 0.082, gold, LIGHT)
      }
      q.cube(0, 0, 0.087, 0.286, gold)
      q.glyph(heart, 0, 0, 0.236, 0.033, 0.044, red)
    },
    (mesh, s) => {
      const age = s.age('windmill')
      const speed = 3.02 * (1 - smooth(0, 5.63, age)) + (s.slow ? 0 : 0.261)
      mesh.rotation.z += (s.count('windmill') % 2 ? -1 : 1) * speed * s.dt * (s.slow ? 0.12 : 1)
    }
  )
}

function telescope(m: Motion, p: Part) {
  m.moving(p, (q) => {
    for (let j = 0; j < 3; j++) {
      const leg = q.at(0, 0, 0, (j * tau) / 3)
      leg.box(0, 0.072, 0.431, 0.143, 0.148, 0.172, ink)
      leg.bar(0, 0.136, 0.427, 0, 1.224, 0.054, 0.081, walnut, BEAM)
      leg.box(0, 0.449, 0.318, 0.106, 0.122, 0.112, gold)
    }
    q.box(0, 1.228, 0, 0.309, 0.193, 0.296, blue)
    q.box(0, 1.345, 0, 0.147, 0.198, 0.15, gold)
  })
  for (let j = 0; j < 3; j++) {
    const foot = p.at(0, 0, 0, (j * tau) / 3)
    for (let k = 0; k < 3; k++) foot.block(0, 0.386 - 0.127 * k, 0.112, 0.218, 0.411 * (k + 1), 0.405 * k)
  }
  p.block(0, 0, 0.301, 0.299, 1.446, 1.134)
  p.block(0, 0.288, 0.294, 0.723, 1.632, 1.144)
  p.block(0, -0.361, 0.533, 0.703, 1.997, 1.262)
  p.action('telescope', '转动寻星镜', 0, 1.363, 0.469, 2.085)
  m.moving(
    p.at(0, 1.503, 0),
    (q) => {
      q.box(0, 0, 0, 0.357, 0.359, 1.061, blue, SOFT)
      for (const z of [-0.456, -0.066, 0.146, 0.473]) q.box(0, 0, z, 0.396, 0.396, 0.071, gold)
      q.box(0, 0, 0.592, 0.202, 0.191, 0.281, ink)
      q.box(0, 0, 0.737, 0.118, 0.117, 0.025, aqua, LIGHT)
      q.box(0, 0, -0.527, 0.458, 0.46, 0.139, ink)
      q.box(0, 0, -0.608, 0.359, 0.36, 0.045, aqua, LIGHT)
      q.box(0, 0.218, 0.036, 0.085, 0.082, 0.339, cream)
      q.glyph(star, 0, 0.081, -0.636, 0.031, 0.024, cream, LIGHT)
    },
    (mesh, s) => {
      const t = s.age('telescope')
      mesh.rotation.x = 0.172 + (s.slow ? 0.146 : 0.477 * smooth(0, 0.96, t) * (1 - smooth(10.711, 12.16, t)))
    }
  )
  const sky = p.at(0, 9.689, -5.686)
  m.moving(
    sky,
    (q) => {
      // A little whale constellation, joined by dotted starlight.
      const outline = [
        [-2.93, 1.23],
        [-2.33, 0.19],
        [-2.96, -0.45],
        [-2.061, -0.33],
        [-1.661, 0.031],
        [-0.63, -0.9],
        [1, -0.993],
        [2.244, -0.626],
        [2.781, 0.157],
        [2.49, 0.91],
        [1.356, 1.262],
        [0.536, 1.228],
        [-0.682, 0.649],
        [-1.55, 0.482],
        [-2.043, 1.06],
        [-2.93, 1.23],
      ]
      for (let j = 1; j < outline.length; j++) {
        const [x, y] = outline[j],
          [a, b] = outline[j - 1]
        q.cube(x, y, 0, 0.113, cream, LIGHT)
        for (let k = 1; k < 9; k++)
          q.cube(a + ((x - a) * k) / 9, b + ((y - b) * k) / 9, 0, 0.047, aqua, LIGHT)
      }
      q.glyph(star, 1.964, 0.296, 0, 0.047, 0.121, gold, LIGHT)
      for (let i = 0; i < 11; i++)
        for (const side of [-1, 1]) {
          const u = i * 0.093
          q.cube(0.899 + side * u, 1.433 + 2.42 * u - 2.202 * u * u, 0, 0.066, aqua, LIGHT)
        }
      for (let i = 0; i < 3; i++) q.cube(-0.63 + i * 0.366, -1.176 - 0.178 * i, 0.063, 0.107, cream, LIGHT)
    },
    (mesh, s) => {
      const age = s.age('telescope')
      mesh.visible = age > 0.648 && age < 13.78
      if (!mesh.visible) return
      mesh.position.y = sky.y + (s.slow ? 0 : 0.323 * Math.sin(age * 1.973))
      mesh.scale.setScalar(s.slow ? 1 : smooth(0.649, 1.45, age) * (1 - smooth(12.6, 13.78, age)))
    }
  )
}

export function fireflyJar(m: Motion, p: Part) {
  m.moving(p, (q) => {
    for (let j = 0; j < 4; j++) q.box(0, 0.343, 0, 0.612, 0.693, 0.616, walnut, BEAM, (j * Math.PI) / 4)
    q.box(0, 0.704, 0, 0.741, 0.091, 0.736, snow, SNOW)
    q.box(0, 0.763, 0, 0.452, 0.071, 0.446, teal)
    q.box(0, 1.218, 0, 0.426, 0.073, 0.421, teal)
    for (const i of [-1, 1])
      for (const j of [-1, 1]) q.box(0.181 * i, 0.995, 0.18 * j, 0.041, 0.469, 0.041, aqua, SOFT)
    q.box(0, 0.346, 0.417, 0.435, 0.432, 0.063, teal, WOOD)
    q.glyph(star, 0, 0.346, 0.46, 0.043, 0.057, cream, LIGHT)
  })
  p.block(0, 0, 0.798, 0.812, 0.748)
  p.block(0, 0, 0.437, 0.429, 1.369, 0.746)
  p.action('firefly', '打开萤火罐', 0, 1.03, 0.231, 1.739)
  m.moving(
    p.at(0, 1.297, 0),
    (q) => {
      q.box(0, 0, 0, 0.371, 0.09, 0.372, oak, WOOD)
      q.cube(0, 0.057, 0, 0.094, gold)
    },
    (mesh, s) => {
      const t = s.age('firefly')
      const open = smooth(0, 0.408, t) * (1 - smooth(2.096, 2.518, t))
      mesh.position.y = 1.295 + 0.262 * open
      mesh.rotation.z = open * 0.286
    }
  )
  m.moving(
    p.at(0, 1, 0),
    (q) => {
      for (let j = 0; j < 8; j++)
        q.cube(
          0.11 * Math.cos(j * 2.4),
          0.042 * j - 0.14,
          0.106 * Math.sin(j * 2.4),
          0.046,
          j % 2 ? gold : aqua,
          LIGHT
        )
    },
    (mesh, s) => {
      mesh.visible = s.age('firefly') > 18
      mesh.rotation.y = s.slow ? 0 : s.t * 0.436
    }
  )
}
