import { winterWalk } from './presentation/constellation.ts'
import {
  type Part,
  BEAM,
  WOOD,
  LEAF,
  LIGHT,
  SNOW,
  CASCADE,
  R,
  SOFT,
  oak,
  pine,
  walnut,
  cream,
  gold,
  pink,
  violet,
  heart,
} from './blocks.ts'
import { type Motion, outskirts, field, spriteSwarm, traveler, deciduous, route } from './district.ts'
import { flower, blossoms, lantern, waylight, bench } from './props.ts'
import { smooth, seeded } from './rules.ts'
import { tint } from './lighting.ts'

import { couragePath } from './surfaces.ts'
import { luckyKnot, paperLamp } from './festive.ts'
function ancient(m: Motion, p: Part) {
  // Forked copse made from tapering square logs and overlapping tiers of leaves.
  for (let j = 0; j < 11; j++) {
    const a = (j * Math.PI * 2) / 11,
      q = p.at(0, 0, 0, a)
    const len = 2.8 + p.rnd()
    for (let i = 0; i < 9; i++) {
      const h = 0.251 + Math.exp(-i * 0.39) * 1.713
      q.solid(0, h * 0.5, i * 0.124 * len, 0.77 - 0.051 * i, h, 0.657, pine, BEAM)
      if (i > 4) q.box(0.116, h, i * 0.124 * len, 0.31, 0.119, 0.47, 0x889547, LEAF)
    }
    const f = q.at(0, 0, 4.27)
    blossoms(f, 1.588, 1.235, false)
    f.solid(0, 0.174, 0, 2.631, 0.193, 0.132, oak)
    f.solid(1.267, 0.282, 0, 0.159, 0.556, 0.161, pine)
    if (j % 2 === 0) flower(f, 0.369, 0.614, 0.261, 0.156, violet)
  }
  for (let i = 0; i < 7; i++) {
    const q = p.at(0, 0, 0, i * 2.4)
    for (let j = 0; j < 8; j++) {
      const width = 1.038 - j * 0.056
      q.solid(
        0,
        j * 0.606 + 0.37,
        0.64 + 0.25 * Math.cos(i + j * 0.438),
        width,
        0.695,
        width,
        tint(pine, 0.79 + 0.283 * p.rnd()),
        BEAM
      )
    }
    const end = 4.122 + p.rnd() * 2.188,
      height = 5.382 + p.rnd() * 2.783
    for (let j = 0; j < 10; j++) {
      const t = j / 10
      q.solid(
        0,
        3.188 + Math.sqrt(t) * (height - 3.188),
        0.64 + t * end,
        1.071 - t * 0.706,
        1.313 - t * 0.817,
        1.111 - t * 0.315,
        0x8e5430,
        BEAM
      )
    }
    const leaf = q.at(0, height, end)
    for (let j = 0; j < 14; j++) {
      const a = j * 2.4,
        d = Math.sqrt(j / 14) * 3
      const v = leaf.at(d * Math.cos(a), 1.267 - d * 0.28 + p.rnd() * 0.926, d * Math.sin(a))
      const size = 1.146 + p.rnd() * 1.677
      const col = [0x659339, 0x84ae39, 0xa9c744, 0x92b646][Math.floor(p.rnd() * 4)]
      v.block(0, 0, size, size * 0.989, size * 0.3155, -size * 0.3155)
      v.block(0, 0, size * 0.841, size * 0.827, size * 0.521 + 0.066, size * 0.31)
      v.block(0.282, 0.08, size * 0.569, size * 0.569, 0.0155 * size, -0.5535 * size)
      v.box(0, 0, 0, size, size * 0.631, size * 0.989, col, LEAF)
      v.box(0, size * 0.342, 0, size * 0.841, size * 0.292, size * 0.825, tint(col, 1.19), LEAF)
      v.box(0, size * 0.521, 0, size * 0.84, 0.132, size * 0.827, 0xecf3ff, SNOW)
      v.cube(0.282, -size * 0.269, 0.08, size * 0.569, tint(col, 0.841), LEAF)
      for (const k of [-1, 1]) flower(v, 0.451 * k, -0.383, size * 0.501, 0.151, j % 3 ? 0xffd35f : cream)
    }
    const chain = q.at(0, 0, end - 0.185)
    const y = 3.16 + p.rnd() * 1.358
    chain.box(0, (height + y) / 2, 0, 0.044, height - y, 0.05, gold)
    if (i % 2 === 0) paperLamp(chain.at(0, y - 0.382, 0), 0.963)
    else lantern(chain.at(0, y - 0.485, 0), 0.964, 2.673)
    for (let k = 0; k < 3; k++) {
      const w = chain.at(0.223 + k * 0.22, height + 0.34, 0.572)
      for (let j = 0; j < 3 + k; j++)
        w.cube(0, -j * 0.256, 0, 0.317 - j * 0.022, j % 2 ? violet : 0xd991d9, LEAF)
    }
  }
  for (let i = 0; i < 4; i++) {
    p.solid(0, 7.369 + i * 0.861, 0, 8 - i * 1.689, 1.532, 7.911 - i * 1.521, 0x87b944, LEAF)
  }
  // The trunk, roots and individual boughs leave real gaps around the canopy.
  p.action('tree', '挂一张心愿签', 0, 1.696, 4.288, 2.404)
  for (const i of [-1, 1]) {
    const q = p.at(3.299 * i, 3.368, 3.011, i * 0.423)
    q.box(0, 1.498, 0, 0.045, 2.167, 0.045, 0xc83b51)
    for (const h of [0.57, 0.73, 0.889]) q.cube(0, h, 0, 0.107, h === 0.73 ? pink : gold, LIGHT)
    luckyKnot(q, 0.834)
  }
  for (let i = -2; i <= 2; i++) {
    const q = p.at(i * 1.174, 4.973, 4.411 - 0.137 * i * i)
    q.block(0, 0, 0.433, 0.101, -1.53, -2.447)
    m.moving(
      q,
      (a) => {
        a.box(0, -0.768, 0, 0.024, 1.544, 0.021, gold)
        a.box(0, -1.979, 0, 0.416, 0.886, 0.068, i % 2 ? pink : 0xf9bc68)
        a.glyph(heart, 0, -1.893, 0.046, 0.044, 0.027, cream)
        a.box(0, -2.407, 0, 0.446, 0.106, 0.089, walnut)
        a.box(0, -1.578, 0, 0.452, 0.053, 0.102, 0xd63d52)
        a.box(0, -2.302, 0, 0.419, 0.036, 0.084, gold)
        a.box(0, -2.536, 0, 0.055, 0.214, 0.06, 0xe72d3f)
        a.cube(0, -2.619, 0, 0.107, gold, LIGHT)
      },
      (mesh, s) => {
        const k = s.count('tree')
        mesh.visible = i !== 0 || k > 0
        mesh.rotation.z = s.slow ? 0 : 0.127 * Math.sin(s.t * 1.396 + i * 1.884)
        mesh.scale.y = i === 0 ? smooth(0, 1.193, s.age('tree')) : 1
      }
    )
  }
}

function stoneBridge(m: Motion, p: Part) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const q = p.at(2.535 * side, 0, i - 18)
      q.box(0, -0.286, 0, 0.515, 0.541, 1.03, 0x737e71)
      q.box(0, -0.026, 0, 0.53, 0.152, 1.028, 0x99ae54, LEAF)
    }
    for (let i = -17; i < 17; i++) {
      if (i >= -2 && i <= 1) continue
      const q = p.at(side * 2.622, 0, i + 0.466)
      q.box(0, -0.148, 0, 0.88, 0.371, 1.014, 0x698646, LEAF)
      for (let k = 0; k < 3; k++) {
        const w = 0.164 + p.rnd() * 0.573
        q.box(-side * 0.411, -0.102, k * 0.351 - 0.36, w, 0.267 + 0.262 * p.rnd(), 0.413, 0x687673)
      }
      if (i % 2 === 0) {
        q.box(0.1, 0.077, 0.2, 0.479, 0.13, 0.531, 0xf3f7ff, SNOW)
        flower(q, 0, 0.346, 0.326, 0.136, i % 4 ? 0xc5aff9 : cream)
        q.box(0, 0.159, 0.326, 0.073, 0.318, 0.086, 0x5f833b)
      }
    }
    // The stones mark the water boundary. Their rim must exceed a walkable
    // step, but still let a low-angle picture or a shot cross the stream.
    for (const [z, length] of [
      // Leave the whole opening between the rails clear on both banks.
      [-9.75, 16.5],
      [9.25, 15.5],
    ])
      p.block(side * 2.38, z, 0.52, length, 0.24, -0.45, false)
  }
  for (let i = -6; i <= 6; i++) {
    const h = (6 - Math.abs(i)) * 0.118
    p.box(0.5 * i, h - 0.267, 0, 0.505, 0.535, 3.681, i % 2 ? 0xb7afa2 : 0xb2ac9c)
    for (const side of [-1, 1]) {
      const q = p.at(0.5 * i, h, 1.724 * side)
      q.block(0, 0, 0.508, 0.404, 0.5645, -0.08)
      q.box(0, 0.217, 0, 0.502, 0.518, 0.377, 0xc6baa4)
      q.box(0, 0.492, 0, 0.511, 0.145, 0.449, 0xf3dcba)
      if (Math.abs(i) === 6) {
        q.solid(0, 0.526, 0, 0.531, 1.046, 0.518, cream)
        q.box(0, 0.971, 0, 0.563, 0.152, 0.573, 0xbc384e, WOOD)
        q.box(0, 1.067, 0, 0.606, 0.069, 0.619, gold)
        paperLamp(q.at(0, 1.412, 0), 0.774)
        luckyKnot(q.at(0, 0.613, 0.292 * side, side === 1 ? 0 : Math.PI), 0.405)
      }
    }
  }
  const falls = p.at(0, 0, -16.054)
  const rng = seeded(835)
  for (let i = -4; i <= 4; i++) {
    const ridge = falls.at(i * 1.03, 0, -2.567 + rng() * 0.465)
    const h = 3.34 + rng() * 1.1 + Math.abs(i) * 0.249
    ridge.box(0, h * 0.5 - 0.294, 0, 1.262, h + 0.533, 2.114, 0x778194)
    ridge.box(0, h + 0.026, 0, 1.295, 0.237, 2.158, 0xe5f2ff, SNOW)
    if (Math.abs(i) > 1)
      for (let k = 0; k < 4; k++) {
        const rock = ridge.at(Math.sign(i) * k * 0.203, 0, 0.736 + k * 0.666)
        const height = h * (0.82 - 0.222 * k) + 0.51 * rng()
        rock.box(0, height * 0.5 - 0.2, 0, 1.344, height + 0.393, 1.325, k % 2 ? 0x708095 : 0x8796ac)
        rock.block(0, 0, 1.336, 1.324, height + 0.115)
        rock.box(0, height + 0.042, 0, 1.374, 0.132, 1.381, 0xf2f7ff, SNOW)
        if (k === 2) {
          const ice = rock.at(0.234, height - 0.49, 0.597)
          for (let j = 0; j < 4; j++) {
            const length = 0.366 + rng() * 0.398
            ice.box(-0.665 + 0.184 * j, 0.512 - length * 0.5, 0.107, 0.118, length, 0.114, 0xb4e8f6, SOFT)
          }
        }
      }
  }
  for (let i = -5; i <= 5; i++) {
    const ribbon = falls.at(i * 0.342, 0, 0.154 * rng())
    const height = 3.639 + 0.139 * Math.cos(i)
    const w = 0.354
    const blue = [0x6bd4eb, 0x7bcee1, 0x60afcb, 0xa2dcea][(i + 8) % 4]
    ribbon.box(0, height - 0.046, -1.46, w, 0.432, 1.222, blue, CASCADE)
    ribbon.box(0, height * 0.5, -0.871, w, height, 0.57, blue, CASCADE)
    ribbon.box(0, 0.733, -0.347, w, 1.55 + rng() * 0.313, 0.793, blue, CASCADE)
    ribbon.box(0, 0.194, 0.15, w, 0.73 + rng() * 0.246, 0.616, blue, CASCADE)
    ribbon.box(0, -0.067, 0.489, w, 0.244, 0.701 + rng() * 0.515, 0x80dfe9, CASCADE)
    ribbon.box(0, -0.115, 0.986 + rng() * 0.46, w, 0.135, 0.481, 0xafdfeb, CASCADE)
  }
  for (let j = 0; j < 3; j++) {
    m.moving(
      falls,
      (q) => {
        for (let k = 0; k < 14; k++) {
          const size = 0.053 + rng() * 0.089
          q.cube(rng() * 3.533 - 1.767, 0.136 * rng(), 0.53 + 0.39 * rng(), size, 0xcbdfea, LIGHT)
        }
      },
      (mesh, s) => {
        const progress = (s.t * 1.52 + j / 3) % 1
        mesh.visible = !s.slow
        mesh.position.y = progress * (1.46 - 1.64 * progress)
        mesh.position.z = falls.z + progress * 0.48
      }
    )
  }
}

function apple(q: Part) {
  q.box(0, 0, 0, 0.264, 0.251, 0.269, 0xec3757, SOFT)
  q.box(0, -0.081, 0, 0.229, 0.177, 0.227, 0xd8334c, SOFT)
  q.box(0, 0.161, 0, 0.05, 0.114, 0.039, walnut)
  q.box(0.093, 0.188, 0, 0.147, 0.057, 0.081, 0x80b539)
  q.cube(-0.059, 0.057, 0.136, 0.049, cream)
}
function orchard(m: Motion, p: Part) {
  const start = p.world.blocks.length
  deciduous(p, 4.986, 0x739a31, false)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    p.at(Math.sin(a) * 1.544, 2.588 + p.rnd() * 0.647, Math.cos(a) * 1.632, a).solid(
      0,
      0,
      0,
      0.291,
      0.287,
      0.294,
      0xea3151
    )
  }
  // The moving bough in front of the tree is wider than the trunk. Its
  // rest volume catches a ball on either side, without closing the path below.
  p.block(0, 1.252, 2.483, 1.045, 3.087, 2.494)
  p.block(0, 1.252, 2.886, 0.861, 3.38, 2.954)
  for (const b of p.world.blocks.slice(start)) b.impact = 'apple'
  p.action('apple', '摇一摇苹果树', 0, 1.465, 1.035, 2.485)
  const basket = p.at(1.361, 0, 2.109)
  basket.box(0, 0.268, 0, 1.163, 0.536, 0.925, oak, WOOD)
  for (const y of [0.132, 0.432]) basket.box(0, y, 0, 1.198, 0.111, 0.956, walnut)
  basket.block(0, 0, 1.181, 0.937, 0.754)
  for (let i = -1; i <= 1; i++) apple(basket.at(i * 0.303, 0.612, 0.079))
  for (let j = 0; j < 3; j++) {
    const q = p.at((j - 1) * 0.763, 2.518 + j * 0.248, 1.047)
    let y = 0,
      vy = 0,
      x = 0,
      vx = 0,
      z = 0,
      vz = 0,
      last = -1
    m.moving(q, apple, (mesh, s) => {
      const age = s.age('apple') - j * 0.159
      if (last !== s.count('apple')) {
        last = s.count('apple')
        y = q.y
        x = q.x
        z = q.z
        vy = 1.031
        vx = (j - 1) * 0.588
        vz = 0.927 + j * 0.128
      }
      if (age >= 0 && last > 0 && age < 7) {
        const n = Math.ceil(s.dt * 120)
        for (let k = 0; k < n; k++) {
          const h = s.dt / n
          vy -= 9.81 * h
          y += vy * h
          x += vx * h
          z += vz * h
          // Let a falling apple bounce away from the player instead of
          // passing through their boots or pushing the whole player aside.
          const dx = x - s.x,
            dz = z - s.z,
            d = Math.hypot(dx, dz)
          if (y < 2.026 && d < 0.475) {
            const nx = d > 0.0001 ? dx / d : 0,
              nz = d > 0.0001 ? dz / d : 1
            x = s.x + nx * 0.477
            z = s.z + nz * 0.477
            vx = nx * 1.716
            vz = nz * 1.716
            vy = Math.max(0.883, -vy * 0.292)
          }
          const floor = Math.abs(x - basket.x) < 0.617 && Math.abs(z - basket.z) < 0.541 ? 0.728 : 0.175
          if (y < floor) {
            y = floor
            vy = vy < -0.46 ? -vy * 0.382 : 0
            vx *= 0.737
            vz *= 0.737
          }
        }
        mesh.position.set(x, y, z)
        mesh.rotation.z = (z - q.z) * 2.524
        mesh.scale.setScalar(1 - smooth(6, 7, age))
      } else {
        mesh.position.set(q.x, q.y, q.z)
        mesh.rotation.z = 0
        mesh.scale.setScalar(last < 1 || age < 0 ? 1 : smooth(7, 7.891, age))
      }
    })
  }
  m.moving(
    p.at(0, 2.79, 1.252),
    (q) => {
      q.box(0, 0, 0, 2.483, 0.593, 1.045, 0x649537, LEAF)
      q.box(0, 0.377, 0, 2.886, 0.426, 0.861, 0x87b944, LEAF)
    },
    (mesh, s) => {
      mesh.rotation.z = s.slow ? 0 : 0.21 * Math.sin(s.age('apple') * 23.9) * Math.exp(-s.age('apple') * 3.23)
    }
  )
}

function nursery(m: Motion, p: Part) {
  for (const i of [-1, 1]) {
    p.box(0, 0.179, i * 0.687, 3.682, 0.339, 0.143, oak, WOOD)
    p.box(i * 1.773, 0.192, 0, 0.142, 0.389, 1.257, oak, WOOD)
  }
  p.box(0, 0.142, 0, 3.416, 0.258, 1.262, 0x794b32)
  p.block(0, 0, 3.68, 1.52, 0.367)
  p.action('water', '给小花浇水', 0.068, 0.518, 0.895, 2.207)
  for (let j = -3; j <= 3; j++) {
    const q = p.at(j * 0.446, 0.269, j % 2 ? 0.243 : -0.24)
    const h = 0.632 + p.rnd() * 0.402
    m.moving(
      q,
      (a) => {
        a.box(0, h * 0.5, 0, 0.069, h, 0.068, 0x427d37)
        a.box(0.081, h * 0.566, 0, 0.211, 0.098, 0.136, 0x70ac37, LEAF)
        flower(a, 0, h, 0, 0.148, [pink, violet, cream, gold][(j + 3) & 3])
      },
      (mesh, s) => {
        const growth = s.count('water') ? smooth(0.464 + j * 0.123, 1.895 + j * 0.123, s.age('water')) : 0
        mesh.scale.set(0.33 + growth * 0.67, 0.24 + growth * 0.76, 0.33 + growth * 0.67)
        mesh.rotation.z = s.slow ? 0 : 0.085 * Math.sin(j + s.t * 1.756)
      }
    )
  }
  m.moving(
    p.at(0, 1.416, 1.453),
    (q) => {
      q.box(0, 0, 0, 0.586, 0.456, 0.481, 0x579ac9)
      q.box(-0.442, 0.033, 0, 0.393, 0.156, 0.152, 0xa6cdeb)
      q.box(0.367, 0, 0, 0.196, 0.344, 0.112, 0x37729e)
    },
    (mesh, s) => {
      const age = s.age('water')
      mesh.visible = age < 2.341
      mesh.position.x = p.x + Math.sin(age * 2.719) * 1.143 + 0.441
      mesh.rotation.z = 0.485 + 0.168 * Math.sin(age * 7)
    }
  )
  for (let j = 0; j < 5; j++) {
    m.moving(
      p,
      (q) => q.box(0, 0, 0, 0.065, 0.133, 0.062, 0x85dcfb, LIGHT),
      (mesh, s) => {
        const age = s.age('water'),
          k = (age * 1.832 + 0.2 * j) % 1
        mesh.visible = age < 2.391
        mesh.position.set(
          p.x + Math.sin((age - k * 0.546) * 2.719) * 1.143 - 0.122,
          1.229 - k * k * 0.906,
          p.z + 1.428 - k * 1.416
        )
      }
    )
  }
}
export function courage(m: Motion) {
  const p = m.b.root
  outskirts(p, 'courage')
  p.box(-8.7, -0.197, 0, 24.6, 0.321, 34.6, 0xc4b296)
  p.box(14.7, -0.197, 0, 12.6, 0.321, 34.6, 0xc4b296)
  field(p, 0xecc38b, couragePath, (x) => x > 3.6 && x < 8.4)
  ancient(m, p.at(-6, 0, -2))
  stoneBridge(m, p.at(6, 0, 1))
  orchard(m, p.at(14.644, 0, -5.047))
  nursery(m, p.at(-4.521, 0, 8.592))
  traveler(m, p.at(-2.387, 0, 10.115, 0.917), 'gardener', '园丁爷爷', 0xe6b751, true)
  bench(p.at(15.098, 0, 8.763, 2.438), 'orchard')
  bench(p.at(-12.952, 0, 5.094, 0.968), 'ancient')
  for (const [x, z] of [
    [-13, -10],
    [-17.094, 1.521],
    [-3, 12],
    [2.996, 8.347],
    [2.774, -7.133],
    [9.843, 5.683],
    [10.114, -6.59],
    [15, 9.756],
    [14, -14],
    [-2.323, -10.555],
  ]) {
    waylight(p.at(x, 0, z), 0.913)
  }
  for (const [x, z] of [
    [-19.18, -15.191],
    [-17, -4],
    [-19.21, 7.958],
    [-9, 12],
    [12.18, 15.386],
    [18, -10],
    [9.987, -14.864],
    [19.183, 7.909],
    [-8, -13],
  ]) {
    deciduous(p.at(x, 0, z), 4 + p.rnd() * 2, p.rnd() > 0.42 ? 0x689446 : 0xf395ac)
  }
  for (let j = 0; j < 181; j++) {
    const x = p.rnd() * 38 - 19,
      z = p.rnd() * 30 - 15
    if (
      couragePath(x, z) ||
      (x > -1 && x < 10) ||
      Math.abs(z - 1) < 1.621 ||
      Math.abs(x - 13) < 1.269 ||
      Math.abs(Math.hypot(x + 6, z + 2) - 6.252) < 1.426
    )
      continue
    const q = p.at(x, 0, z, p.rnd() * R)
    for (let i = -1; i <= 1; i++) {
      const y = 0.216 + p.rnd() * 0.391
      q.box(i * 0.228, y / 2, 0, 0.057, y, 0.067, 0x5b8231)
      flower(q, i * 0.228, y, 0.056, 0.099, [cream, gold, pink, violet][j % 4])
    }
  }
  const lily = p.at(0.981, 0, -12.149)
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5
    const q = lily.at(Math.sin(a) * 1.72, 0, Math.cos(a) * 1.72, a)
    q.solid(0, 0.181, 0, 1.071, 0.351, 0.326, 0xdfcca6)
    if (i % 2 === 1) lantern(q.at(0, 0.341, 0), 0.523, 0.666)
    else blossoms(q.at(0, 0.334, 0), 0.763, 0.713, false)
  }
  lily.box(0, 0.876, 0, 0.158, 1.752, 0.158, 0x67a846, LEAF)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      lily.box(
        s * (0.189 + j * 0.142),
        0.706 + 0.079 * j + 0.073 * s,
        0.084,
        0.215,
        0.18 + j * 0.024,
        0.241,
        0x7cac53,
        LEAF
      )
      if (j < 4)
        lily.box(
          s * (0.231 + j * 0.142),
          0.642 + 0.072 * j + 0.073 * s,
          0.079,
          0.163,
          0.145,
          0.242,
          0x549256,
          LEAF
        )
    }
  }
  const blossom = lily.at(0, 1.846, 0)
  m.moving(
    blossom,
    (q) => {
      const petals = [
        '.....###.....',
        '..##.###.##..',
        '.###########.',
        '.###########.',
        '..#########..',
        '#############',
        '#############',
        '#############',
        '..#########..',
        '.###########.',
        '.###########.',
        '..##.###.##..',
        '.....###.....',
      ]
      q.glyph(petals, 0, 0, -0.019, 0.132, 0.221, 0xffbcc5, SOFT)
      q.glyph(petals, 0, 0, 0.014, 0.119, 0.246, 0xfff8ed, LIGHT)
      for (const s of [-1, 1]) {
        q.box(s * 0.499, 0, 0.143, 0.318, 0.111, 0.066, 0xffeacb, LIGHT)
        q.box(0, s * 0.499, 0.143, 0.111, 0.318, 0.066, 0xffeacb, LIGHT)
      }
      q.box(0, 0, 0.148, 0.462, 0.697, 0.173, 0xffbf45, LIGHT)
      q.box(0, 0, 0.147, 0.687, 0.451, 0.194, 0xffbd3b, LIGHT)
      q.box(0, 0, -0.126, 0.461, 0.473, 0.156, 0xffbe37, SOFT)
      q.box(0, 0, 0.243, 0.443, 0.429, 0.108, 0xffdf65, LIGHT)
      q.cube(-0.081, 0.085, 0.291, 0.127, 0xfffae0, LIGHT)
    },
    (mesh, s) => {
      const age = s.age('lily')
      const spring = s.slow ? 0 : Math.exp(-age * 1.09) * Math.sin(age * 7.92)
      mesh.scale.setScalar(0.944 + spring * 0.235)
      mesh.rotation.z = s.slow ? 0 : Math.sin(s.t * 0.881) * 0.063 + spring * 0.46
      mesh.rotation.y = s.slow ? 0 : Math.sin(s.t * 0.576) * 0.132
    }
  )
  lily.glow(0, 1.653, 0, 3, 0.456)
  lily.light(0, 1.61, 0.192, 4, 1.946)
  lily.block(0, 0, 0.172, 0.183, 1.74)
  lily.block(0, 0, 1.85, 0.568, 2.626, 0.743)
  lily.action('lily', '轻触勇气之花', 0, 1.68, 0, 2.787)

  winterWalk(m, p)
  route(m, p.at(-13.776, 0, 12.879, Math.PI), 'town')
  spriteSwarm(m, false)
}
