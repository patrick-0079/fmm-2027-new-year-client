import { type Part, LEAF, LIGHT, SOFT, R, cream, gold, pink, star } from './blocks.ts'
import type { Motion } from './district.ts'
import { tint } from './lighting.ts'
import { smooth, seeded } from './rules.ts'
import { brass, teal, midnight, nearbyMotion } from './bay-kit.ts'
import { tideAction } from './tide-port.ts'

const coral = 0xff635e,
  mango = 0xffab54,
  pearl = 0xffedc7,
  mint = 0x74ffdc,
  blue = 0x6acbff,
  orchid = 0xe79aff
const tips = [coral, blue, mint, pink, mango, orchid]
function antler(q: Part, s: number, c: number) {
  q.solid(0, 0.522 * s, 0, 0.301 * s, 1.114 * s, 0.284 * s, c, SOFT, false)
  for (const k of [-1, 1]) {
    const y = (k === 1 ? 0.496 : 0.736) * s
    q.box(k * 0.286 * s, y, 0, 0.465 * s, 0.153 * s, 0.213 * s, c, SOFT)
    q.box(k * 0.438 * s, y + 0.261 * s, 0, 0.163 * s, 0.512 * s, 0.191 * s, c, SOFT)
    q.cube(k * 0.438 * s, y + 0.529 * s, 0, 0.169 * s, k > 0 ? cream : c, LIGHT)
  }
  q.solid(0, 1.195 * s, 0, 0.182 * s, 0.326 * s, 0.184 * s, c, LIGHT)
}
function rock(p: Part, s: number, c: number) {
  p.solid(0, 0.394 * s, 0, 1.641 * s, 0.826 * s, 1.155 * s, c, 0, false)
  p.solid(0.086 * s, 0.878 * s, 0, 1.093 * s, 0.271 * s, 0.854 * s, tint(c, 1.159), 0, false)
  p.box(-0.29 * s, 0.654 * s, 0.587 * s, 0.396 * s, 0.064 * s, 0.063 * s, blue, LIGHT)
}
function wall(p: Part, w: number) {
  // A continuous reef edge bounds the walkable basin. Alternating heads
  // leave enough distance for the rays and schools to circle above.
  p.solid(0, 1.39, 0, w, 2.891, 1.545, 0x426281)
  const n = Math.round(w / 2.713)
  for (let i = 0; i < n; i++) {
    const q = p.at(((i + 0.5) / n - 0.5) * w, 0, 0)
    const height = 2.17 + p.rnd() * 2.616
    q.solid(0, height * 0.499, 0.391, w / n + 0.025, height, 1.633, i % 2 ? 0x3f6985 : 0x447c94)
    q.box(0, height, 0.413, w / n - 0.263, 0.095, 1.319, 0x73a5ac)
    q.box(0, height - 0.219, 1.206, 1.392, 0.102, 0.157, tips[i % 6], LIGHT)
    if (i % 3 === 0) antler(q.at(0.333, height, 0.418), 0.756 + p.rnd() * 0.94, tips[i % 6])
    if (i % 4 === 0) q.light(0, 2.456, 1.891, 6.128, 1.517)
  }
}
// The seabed stays at a single physical level. Broad scalloped bands of
// sand lead from the glass gallery through the ruins to the second stair.
export function basin(p: Part) {
  const rng = seeded(4821)
  for (let i = 0; i < 52; i++)
    for (let j = 0; j < 38; j++) {
      const x = -48 + 2 * i,
        z = 124 + 2 * j
      const hue = Math.sin(x * 0.199 + z * 0.311 + Math.sin(z * 0.61) + 0.676 * Math.cos(x * 0.72))
      const shore = hue > 0.37 ? 0x6cabb8 : hue > -0.45 ? 0x5894aa : 0x4d879e
      p.box(x, -0.166, z, 2.002, 0.332, 2.002, tint(shore, 0.962 + rng() * 0.074))
      if (rng() < 0.332)
        p.box(
          x + rng() - 0.5,
          0.011,
          z + rng() - 0.5,
          0.038 + rng() * 0.157,
          0.026,
          0.137,
          j % 4 ? mint : cream,
          LIGHT
        )
    }
  wall(p.at(3, 0, 123.793), 104)
  wall(p.at(3, 0, 198.205, Math.PI), 104)
  wall(p.at(-48.186, 0, 161, R), 76)
  wall(p.at(54.183, 0, 161, -R), 76)
  const gardens = [
    [-41, 137],
    [-30, 148],
    [-26, 157],
    [-42, 165],
    [-39, 183],
    [-29, 194],
    [-17, 193],
    [-9, 184],
    [-9, 152],
    [-6, 135],
    [7, 132],
    [9, 148],
    [9, 183],
    [18, 191],
    [28, 188],
    [40, 191],
    [48, 176],
    [45, 162],
    [47, 146],
    [32, 132],
    [16, 139],
    [15, 157],
    [29, 161],
  ]
  for (const [i, [x, z]] of gardens.entries()) {
    const q = p.at(x, 0, z, i * 1.53)
    const s = 0.981 + rng() * 1.113
    rock(q, s, i % 2 ? 0x60849f : 0x566b98)
    antler(q.at(0, s, 0), 1.05 + rng() * 1.402, tips[i % 6])
    for (let j = 0; j < 7; j++) {
      const k = q.at(0, 0, 0, j * 0.898).at(0, 0, 1.958 + rng() * 0.424)
      if (j % 3) {
        for (let h = 0; h < 5; h++) {
          const y = (h + 0.5) * 0.392 * s
          k.box(
            0.136 * Math.sin(h * 1.457),
            y,
            0,
            0.255,
            0.436 * s,
            0.144,
            h === 4 ? mint : 0x308479,
            h === 4 ? LIGHT : LEAF
          )
        }
      } else antler(k, 0.426 + 0.683 * rng(), tips[(i + j) % 6])
    }
    q.light(0, 2.39, 0, 6.322, 1.459)
    q.glow(0, s + 0.721, 0, 2.784, 0.27, tips[i % 6])
  }
  // Sea fans, starfish and small colonies of tube sponges between the rocks.
  // They are soft scatter at ankle height, without extra animated meshes.
  for (let i = 0; i < 114; i++) {
    const x = -44 + rng() * 93,
      z = 129 + rng() * 63
    if (Math.abs(x + 18) < 3 || Math.abs(z - 172) < 2.8 || Math.hypot(x, z - 162) < 6.7) continue
    const q = p.at(x, 0, z, rng() * Math.PI)
    const c = tips[i % 6]
    if (i % 3 === 0) {
      for (let j = 0; j < 5; j++) {
        const v = q.at(0, 0, 0, j * Math.PI * 0.4)
        v.box(0, 0.061, 0.235, 0.184, 0.103, 0.453, c, SOFT)
        v.cube(0, 0.118, 0.255, 0.057, cream, LIGHT)
      }
    } else if (i % 3 === 1) {
      for (let j = -1; j <= 1; j++) {
        const h = 0.257 + rng() * 0.511
        q.box(j * 0.21, h * 0.5, 0, 0.188, h, 0.197, c, LEAF)
        q.box(j * 0.21, h, 0.002, 0.219, 0.083, 0.226, pearl, LIGHT)
        q.box(j * 0.21, h + 0.045, 0.002, 0.146, 0.025, 0.151, midnight)
      }
    } else {
      for (let j = -2; j <= 2; j++) {
        const h = 0.308 + 0.199 * Math.abs(j)
        q.box(j * 0.175, h * 0.5, 0, 0.154, h, 0.13, 0x44a38c, LEAF)
        q.cube(j * 0.175, h, 0, 0.169, c, LIGHT)
      }
    }
  }
  // Flat pearl trails are visible from both directions. A distinct colour
  // identifies the western coral route, the eastern forest and the shell.
  for (const [ax, az, bx, bz, color] of [
    [-18, 183, -31, 181, mango],
    [-31, 176, -22, 170, mango],
    [-18, 183, 0, 174, mint],
    [0, 174, 0, 165, mint],
    [0, 165, 0, 153, mint],
    [0, 174, 32, 172, orchid],
    [35, 172, 37, 185, orchid],
  ]) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.557)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n,
        q = p.at(ax + t * (bx - ax), 0, az + t * (bz - az), Math.atan2(bx - ax, bz - az))
      q.box(0, 0.022, 0, 0.338, 0.039, 0.347, color, LIGHT, Math.PI * 0.25)
      for (const side of [-1, 1]) q.cube(0.419 * side, 0.034, 0, 0.095, cream, LIGHT)
      if (i % 5 === 0) q.light(0, 1.571, 0, 5.827, 1.134)
    }
  }
}
export function ruins(m: Motion, world: Part) {
  const p = world.at(-31, 0, 181)
  const stone = [0x6babae, 0x7f9bb9, 0x688aa5]
  for (let j = -1; j <= 1; j++) {
    const gate = p.at(0, 0, 4.221 * j)
    for (const side of [-1, 1]) {
      const q = gate.at(3.282 * side, 0, 0)
      q.solid(0, 0.318, 0, 1.986, 0.647, 1.918, stone[0])
      q.solid(0, 2.679, 0, 1.188, 4.244, 1.154, stone[j + 1])
      for (let i = 0; i < 5; i++) {
        q.box(0, 1.048 + i * 0.736, 0, 1.237, 0.135, 1.197, i % 2 ? brass : teal)
        q.cube(0, 1.085 + i * 0.738, -0.621, 0.137, i % 2 ? coral : cream, LIGHT)
      }
      q.solid(0, 4.981, 0, 1.872, 0.514, 1.622, stone[2])
      for (let i = 0; i < 5; i++)
        q.solid(
          -side * (0.872 + 0.563 * i),
          5.451 + i * 0.349,
          0,
          1.873 - 0.114 * i,
          0.496,
          1.326,
          stone[(i + 2) % 3]
        )
      antler(q.at(0.178 * side, 5.253, -0.467), 1.457, j ? coral : pink)
      q.light(-side * 0.889, 2.274, -0.685, 6.741, 1.897)
      q.light(-side * 1.647, 5.329, 0.052, 5.86, 1.343)
    }
    gate.glyph(star, 0, 6.222, -0.76, 0.181, 0.199, gold, LIGHT)
    nearbyMotion(
      m,
      49,
      gate,
      (q) => {
        for (let i = 0; i < 24; i++) {
          const a = (Math.PI * i) / 23
          q.cube(
            Math.cos(a) * 2.355,
            1.654 + Math.sin(a) * 4.291,
            -0.743,
            0.286,
            i % 2 ? coral : pearl,
            LIGHT
          )
        }
      },
      (o, s) => {
        const age = s.age('tideCoral') - (j + 1) * 0.447
        o.visible = age >= 0 && age < 17
        if (o.visible) o.scale.y = s.slow ? 1 : 0.14 + 0.86 * smooth(0, 0.82, age)
      }
    )
  }
  const keys = p.at(1.514, 0, -5.455, Math.PI)
  keys.solid(0, 0.449, 0, 1.994, 0.913, 0.809, teal)
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.26
    keys.solid(x, 0.928, 0, 0.237, 0.155, 0.797, i % 2 ? cream : brass)
    keys.box(x, 1.178 + 0.062 * i, -0.29, 0.135, 0.489 + 0.124 * i, 0.154, tips[i % 6], LIGHT)
  }
  tideAction(keys, 'tideCoral', 0, 1.119, 0.334)
}
export function pearlGarden(m: Motion, world: Part) {
  const p = world.at(0, 0, 162, Math.PI)
  for (let i = 0; i < 14; i++) {
    const q = p.at(0, 0, 0, (i * Math.PI) / 7)
    if (i === 0 || i === 7) continue
    q.solid(0, 0.312, 6.371, 1.295, 0.631, 1.356, teal)
    antler(q.at(0, 0.646, 6.381), 0.966 + 0.337 * (i % 3), tips[i % 6])
    q.light(0, 1.673, 5.716, 5.671, 1.349)
  }
  // The scalloped foot and lip share a footprint. A jumper cannot use a
  // projecting step to climb into the volume swept by the moving lid.
  for (let i = -6; i <= 6; i++) {
    const v = i * 0.437
    const d = 4.423 - 0.069 * i * i
    const width = 0.438,
      depth = d * 0.5 + 2.135,
      middle = d * 0.5 - depth * 0.5
    p.solid(v, 0.489, middle, width, 1.016, depth, i % 2 ? 0x69809e : 0x777faf)
    p.solid(v, 1.119, middle, width, 0.259, depth, 0xb182b9)
    p.solid(v, 1.443, middle, width, 0.411, depth, i % 2 ? pink : 0xe8a4c5, SOFT)
    p.box(v, 1.688, middle + 0.018, 0.436, 0.128, depth - 0.134, pearl, SOFT)
    for (const k of [-1, 1]) {
      p.box(v, 1.495, middle + k * depth * 0.5, 0.338, 0.112, 0.097, cream, LIGHT)
      p.box(v, 0.907, middle + k * depth * 0.5, 0.431, 0.073, 0.064, brass)
      p.box(
        v,
        0.536,
        middle + k * depth * 0.5,
        0.121,
        0.397 - 0.178 * Math.abs(i % 2),
        0.078,
        i % 2 ? blue : mint,
        LIGHT
      )
    }
  }
  const hinge = p.at(0, 1.734, -1.811)
  // Hinge at the back of the plinth. No walkable surface rests on the lid.
  nearbyMotion(
    m,
    51,
    hinge,
    (q) => {
      for (let i = -6; i <= 6; i++) {
        const h = 3.833 - 0.066 * i * i
        q.box(i * 0.436, h * 0.5, 0, 0.443, h, 0.343, i % 2 ? 0xec8aa4 : 0xffbbbf, SOFT)
        q.box(i * 0.436, h * 0.517, 0.214, 0.428, h * 0.95, 0.143, i % 2 ? cream : 0xffd9c9, SOFT)
        q.box(i * 0.436, h, 0.231, 0.309, 0.148, 0.133, pearl, LIGHT)
        q.box(i * 0.436, h * 0.5, 0.313, 0.084, h - 0.731, 0.079, pink, LIGHT)
      }
    },
    (o, s) => {
      const age = s.age('tidePearl'),
        u = s.slow ? 1 : smooth(0, 1.26, age)
      o.rotation.order = 'YXZ'
      o.rotation.x = 1.368 - 1.228 * (s.count('tidePearl') % 2 ? u : 1 - u)
    }
  )
  nearbyMotion(
    m,
    51,
    p.at(0, 1.864, 0),
    (q) => {
      for (let i = -3; i <= 3; i++) {
        const w = Math.sqrt(1.806 - (i * 0.367) ** 2)
        q.box(0, i * 0.201, 0, w, 0.218, w, 0xffe5b1, LIGHT)
      }
      q.glyph(star, 0, 0, 0.668, 0.121, 0.093, 0xf59d6c, LIGHT)
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        q.cube(
          1.557 * Math.cos(a),
          0.168 * Math.sin(4 * a),
          1.557 * Math.sin(a),
          0.118,
          i % 2 ? pearl : mint,
          LIGHT
        )
      }
    },
    (o, s) => {
      const u = s.slow ? 1 : smooth(0.366, 1.836, s.age('tidePearl'))
      const r = s.count('tidePearl') % 2 ? u : 1 - u
      o.visible = r > 0.01
      o.scale.setScalar(0.036 + 0.964 * r)
      o.position.y = p.y + 1.734 + r * 1.227
      o.rotation.y = p.angle + (s.slow ? 0 : s.t * 0.683)
    }
  )
  p.light(0, 2.513, 0, 8.741, 2.94)
  p.glow(0, 1.886, 1.698, 2.791, 0.332, 0xffad72)
  tideAction(p, 'tidePearl', 0, 1.206, 2.151)
}
export function jellyGrove(m: Motion, world: Part) {
  const p = world.at(35, 0, 171)
  const base = p.at(-1.778, 0, 0.096)
  base.solid(0, 0.384, 0, 1.239, 0.778, 1.128, teal)
  base.solid(0, 0.953, 0, 0.806, 0.371, 0.746, orchid, LIGHT)
  base.glyph(star, 0, 1.413, 0.123, 0.119, 0.117, cream, LIGHT)
  base.glow(0, 1.11, 0.11, 2.443, 0.349, orchid)
  tideAction(base, 'tideJelly', 0, 1.225, 0)
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9,
      color = tips[i % 6]
    const q = p.at(Math.cos(a) * 5.669, 0, Math.sin(a) * 5.114)
    q.light(0, 2.617, 0, 6.239, 1.841)
    q.glow(0, 1.944, 0, 3.56, 0.226, color)
    const s = 0.874 + 0.263 * (i % 3)
    for (let j = 0; j < 4; j++) {
      const flower = q.at(0, 0, 0, j * R)
      flower.box(0.273, 0.327, 0.29, 0.207, 0.676, 0.195, 0x31858f, LEAF)
      flower.cube(0.273, 0.703, 0.29, 0.176, color, LIGHT)
    }
    nearbyMotion(
      m,
      49,
      q,
      (v) => {
        for (let j = 0; j < 5; j++) {
          const w = (1.627 - 0.066 * j * j) * s
          v.box(0, j * 0.185 * s, 0, w, 0.199 * s, w * 0.844, j === 0 ? cream : color, LIGHT)
        }
        for (let j = -3; j <= 3; j++) {
          const h = s * (0.787 + 0.393 * Math.sin(j * 2.879))
          v.box(j * 0.221 * s, -h * 0.5, Math.cos(j) * 0.341, 0.106, h, 0.126, color, LIGHT)
          v.cube(j * 0.221 * s, -h, Math.cos(j) * 0.341, 0.131, cream, LIGHT)
        }
        for (const k of [-1, 1]) v.cube(k * 0.209 * s, 0.242 * s, 0.702 * s, 0.117, midnight)
      },
      (o, state) => {
        const t = state.slow ? 0 : state.t * 0.894 + i * 1.722
        const age = state.age('tideJelly')
        const rise = state.slow ? (age < 9.4 ? 0.783 : 0) : Math.sin(Math.PI * smooth(0, 9.4, age))
        o.position.y = q.y + 3.988 + Math.sin(t) * 0.61 + rise * 3.211
        o.rotation.y = 0.372 * Math.sin(t) + a
        o.scale.y = 1 + 0.081 * Math.cos(t * 3)
      }
    )
  }
}
