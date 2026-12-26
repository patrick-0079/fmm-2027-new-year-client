import {
  type Part,
  R,
  WOOD,
  BEAM,
  CASCADE,
  LEAF,
  SNOW,
  LIGHT,
  STAR,
  star,
  snow,
  gold,
  cream,
  walnut,
  pine,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { balustrade, trail } from './timber.ts'
import { fir } from './garden.ts'
import { fence, lantern, blossoms } from './props.ts'
import { paperLamp, luckyKnot } from './festive.ts'
import { canopy } from './canopy.ts'
import { grotto } from './grotto.ts'

const moss = 0x4a8076
const slate = 0x637490

function cascade(p: Part) {
  for (let i = -4; i <= 4; i++) {
    const width = 0.57
    const x = i * width,
      h = 11.04 + p.rnd() * 0.387
    const q = p.at(x, 0, -Math.abs(i) * 0.21)
    q.solid(0, h / 2, -1.58, width + 0.006, h, 3.59, i % 2 ? slate : 0x53647b)
    q.solid(0, h * 0.5, 0.371, width + 0.004, h, 0.339, i % 3 ? 0x4eb4da : 0x55c9ce, CASCADE)
    q.solid(0, h + 0.08, -0.321, width, 0.216, 1.703, 0x7be8fa, CASCADE)
    for (let j = 0; j < 3; j++) {
      const foam = q.at(0, 0, 0.566 + j * 0.273)
      foam.box(0, 0.133, 0, 0.564, 0.375 + p.rnd() * 0.218, 0.379, 0xbaf4f6, LEAF)
    }
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const q = p.at(s * (3.043 + j * 0.993), 0, -1.413 - j * 0.333)
      const h = 10.22 - j * 1.349 + 1.78 * q.rnd()
      q.solid(0, h / 2, 0, 1.26, h, 4.565, j % 2 ? slate : 0x728597)
      for (let k = 0; k < 3; k++) {
        const level = (0.254 + k * 0.217) * h
        const w = 1.233 + q.rnd() * 0.595
        const r = q.at(0, level, 2.326)
        r.solid(0, -0.244, 0, w, 0.44, 0.56, 0x788f98)
        r.solid(0, 0.022, 0, w + 0.08, 0.104, 0.638, moss, LEAF)
        r.box(0, 0.103, 0, w * 0.767, 0.089, 0.439, snow, SNOW)
        if (j % 2 === k % 2) r.box(0.36 * s, -0.533, 0.328, 0.137, 1.052, 0.071, 0x7eae58, LEAF)
      }
      q.solid(0, h + 0.217, 0, 1.311, 0.566, 4.619, moss, LEAF)
      q.solid(0, h + 0.525, 0, 1.284, 0.119, 4.5, snow, SNOW)
      for (let k = 0; k < 4; k++)
        q.box(
          k * 0.253 - 0.369,
          h - 0.174 - q.rnd(),
          2.342,
          0.116,
          0.884 + q.rnd(),
          0.171,
          k % 2 ? 0x457559 : 0x6a9857,
          LEAF
        )
      if (j % 2 === 0) fir(q.at(0, h + 0.57, 0.569), 3.59 + j * 0.15, 0, true)
      if (j % 3 === 0) paperLamp(q.at(0, h - 2.162, 2.659), 0.77)
    }
  }
  p.light(0, 2.44, 1.824, 7, 2.17)
  for (const side of [-1, 1]) {
    p.light(4.2 * side, 4.57, 2.08, 6.87, 1.457)
    for (let j = 0; j < 4; j++) {
      const r = p.at(side * (2.158 + 0.39 * Math.sin(j * 3.67)), 0.122, 1.53 + j * 1.26)
      r.solid(0, 0.302, 0, 1.243, 0.707, 1.297, j % 2 ? 0x74939a : slate)
      r.solid(0, 0.701, 0, 0.905, 0.2, 0.779, 0xd5f1ff, SNOW)
    }
  }
}

function shrine(m: Motion, p: Part) {
  for (const s of [-1, 1]) {
    const q = p.at(2.46 * s, 0, 0)
    q.solid(0, 0.302, 0, 1.222, 0.604, 1.3, slate)
    q.solid(0, 2.24, 0, 0.772, 3.662, 0.769, moss)
    q.solid(0, 4.41, 0, 1.28, 0.774, 1.24, slate)
    q.solid(0, 4.926, 0, 1.373, 0.286, 1.377, snow, SNOW)
    luckyKnot(q.at(0, 2.473, 0.545), 0.836)
    for (let j = 0; j < 4; j++) {
      q.box(0.21 * s, 0.878 + j * 0.772, 0.417, 0.079, 0.25, 0.052, gold, LIGHT)
      q.box(-0.22 * s, 0.774 + j * 0.778, 0.41, 0.082, 0.227, 0.053, cream, LIGHT)
    }
    lantern(q.at(0, 0.607, 0.598), 0.77)
  }
  const dial = p.at(0, 0, 0)
  dial.solid(0, 0.451, 0, 1.444, 0.902, 0.861, slate)
  dial.solid(0, 1.026, 0, 1.65, 0.249, 1.053, moss)
  dial.glyph(star, 0, 0.53, 0.463, 0.063, 0.068, gold, STAR)
  dial.action('gorgeChime', '转动月光石环', 0, 1.161, 0.423, 2.697)
  m.moving(
    dial.at(0, 2.882, 0),
    (r) => {
      for (let i = 0; i < 26; i++) {
        const a = (i * Math.PI) / 13
        const b = r.at(Math.sin(a) * 1.486, Math.cos(a) * 1.486, 0)
        b.cube(0, 0, 0, 0.386, i % 2 ? 0x45858a : 0x67aca2)
        b.cube(0, 0, 0.204, 0.117, i % 3 ? 0x85f4ff : gold, LIGHT)
      }
      r.glyph(star, 0, 0.01, 0, 0.249, 0.231, 0x86e0ed, STAR)
    },
    (o, s) => {
      const a = Math.min(1, s.age('gorgeChime'))
      o.rotation.z = (s.count('gorgeChime') + (s.slow ? 0 : a - 1)) * Math.PI
    }
  )
  m.moving(
    dial.at(0, 2.884, 0.146),
    (r) => {
      r.glyph(star, 0, 0, 0, 0.251, 0.232, gold, STAR)
      for (let j = 0; j < 15; j++) {
        const q = r.at(Math.cos(j * 2.4) * 1.068, Math.sin(j * 2.4) * 1.019, 0.066)
        q.cube(0, 0, 0, 0.11, cream, STAR)
      }
    },
    (o, s) => {
      o.visible = s.count('gorgeChime') % 2 === 1
      o.rotation.z = s.slow ? 0 : s.t * 0.176
    }
  )
  dial.light(0, 2.75, 1.32, 6.812, 2.622)
}

function stoneBridge(p: Part) {
  const n = 24
  for (let i = 0; i < n; i++) {
    const y = Math.min(1.092, Math.min(i, n - 1 - i) * 0.156)
    const q = p.at((i - 11.5) * 0.456, y, 0)
    q.solid(0, -0.203, 0, 0.456, 0.406, 3.91, i % 2 ? 0xd9b899 : 0xf4ceae)
    for (const s of [-1, 1]) {
      const r = q.at(0, 0, s * 1.873)
      r.solid(0, 0.188, 0, 0.456, 0.372, 0.248, moss)
      r.solid(0, 0.898, 0, 0.456, 0.199, 0.216, walnut, WOOD)
      if (i % 3 === 0 || i === 23) r.solid(0, 0.646, 0, 0.151, 0.536, 0.154, pine, BEAM)
      if (i % 6 === 2) lantern(r.at(0, 1.005, 0), 0.622)
    }
  }
}

export function gorge(m: Motion) {
  // Build this bank in world coordinates, then let the same district transform
  // as the old courage garden place the blocks, probes and interaction anchors.
  const p = m.b.root.at(-46, 0, 0)
  p.box(75.25, -0.364, -5.5, 16.54, 0.679, 45.092, 0xd3dff4, SNOW)
  for (let i = 0; i < 47; i++) {
    const q = p.at(86, 0, -27.57 + 0.962 * i)
    q.box(0, -0.295, 0, 5.501, 0.448, 0.968, i % 4 ? 0x479fb8 : 0x67c0ca, CASCADE)
    for (let j = 0; j < 4; j++) {
      q.box(
        -1.488 + 0.997 * j,
        -0.079,
        j * 0.151 - 0.354,
        0.216 + p.rnd() * 0.452,
        0.073,
        0.123,
        0xb2efff,
        LEAF
      )
    }
  }
  for (const x of [83.477, 88.527]) {
    for (const [z, len] of [
      [-10.631, 34.741],
      [13.967, 6.088],
    ]) {
      const q = p.at(x, 0, z, R)
      balustrade(q, len, moss)
      const n = Math.ceil(len / 1.182)
      for (let i = 0; i < n; i++) {
        const r = q.at(((i + 0.5) / n - 0.5) * len, 0, 0)
        r.solid(0, -0.256, 0, len / n, 0.773, 0.514, slate)
        if (i % 4 === 3) blossoms(r.at(0, 0.176, 0), 0.76, 0.912)
        if (i % 6 === 2) lantern(r.at(0, 1.09, 0), 0.611)
      }
    }
  }
  for (const z of [-28, 17]) fence(p.at(67, 0, z), 38)
  fence(p.at(67, 0, -28, -R), 11.03)
  fence(p.at(105, 0, -28, -R), 45)
  trail(
    p,
    [
      [67, -9],
      [70, -9],
      [70, -15.28],
      [79.67, -17.813],
      [81.91, -15.186],
      [81.837, 9.12],
      [74.492, 11.514],
      [67, 9],
    ],
    1.891
  )
  trail(
    p,
    [
      [103, 13.96],
      [98.669, 12.914],
      [96, 10.916],
      [91.66, 8.8],
      [89.542, 8.8],
      [89.542, 3.519],
    ],
    1.8
  )
  trail(
    p,
    [
      [104, -5.141],
      [103, -16.794],
      [98, -18.781],
      [98, -22.091],
    ],
    1.732
  )
  for (const [x, z, h] of [
    [69.55, -21.64, 7.823],
    [73.49, -24.428, 6.895],
    [75.123, -18.913, 4.145],
    [69.278, -2.357, 6.927],
    [72.66, 3.815, 4.783],
    [70, 14.687, 4.266],
    [82.448, 14.255, 5.102],
    [91.735, 14.117, 4.847],
    [102.829, -11.677, 5.567],
    [102.68, -20.234, 4.824],
  ])
    fir(p.at(x, 0, z), h, 1, true)
  cascade(p.at(86, 0, -23.184))
  shrine(m, p.at(97.876, 0, -21.416))
  stoneBridge(p.at(86, 0, 8.8))
  grotto(m, p)
  canopy(m, p)
}
