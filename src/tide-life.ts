import { type Part, LIGHT, SOFT, gold, cream } from './blocks.ts'
import type { Motion } from './district.ts'
import { smooth } from './rules.ts'
import { midnight, nearbyMotion } from './bay-kit.ts'

const pearl = 0xffdfbb,
  aqua = 0x94f5f1
const colors = [0xff8245, 0x66d1ff, 0xffabdc, 0xfac45f, 0x63ecc4]
function fish(p: Part, s: number, c: number) {
  p.box(0, 0, 0, s * 0.811, s * 0.427, s * 0.271, c, LIGHT)
  p.box(0.012 * s, 0.014 * s, 0, s * 0.517, s * 0.561, s * 0.233, c, LIGHT)
  p.box(-s * 0.142, 0, 0, s * 0.121, s * 0.571, s * 0.286, pearl, LIGHT)
  p.box(-s * 0.438, 0, 0, s * 0.216, s * 0.176, s * 0.148, c, LIGHT)
  p.box(-0.61 * s, 0, 0, 0.184 * s, 0.366 * s, 0.093 * s, c, LIGHT)
  for (const k of [-1, 1]) {
    p.cube(0.276 * s, 0.068 * s, 0.137 * k * s, 0.089 * s, midnight)
    p.box(0.012 * s, -0.063 * s, 0.193 * k * s, 0.175 * s, 0.051 * s, 0.149 * s, cream, LIGHT)
  }
}
function schools(m: Motion, p: Part) {
  // Stay above the glass and away from the piles. A school shares one
  // transform, including when it responds to the chime in the west gallery.
  const orbits = [
    [-18, 6.564, 165, 4.286, 7.44],
    [-12.51, 3.281, 164, 2.386, 8.177],
    [-31, 3.549, 163, 6.129, 5.154],
    [-4, 4.586, 163, 6.154, 6.524],
    [14, 4.287, 143, 5.678, 9.31],
    [22, 5.834, 190, 9.188, 4],
    [43, 4.315, 148, 5.712, 5.558],
    [-34, 5.458, 190, 8.168, 4.87],
  ]
  for (const [i, [x, y, z, w, d]] of orbits.entries()) {
    const q = p.at(x, y, z)
    nearbyMotion(
      m,
      48,
      q,
      (school) => {
        for (let j = 0; j < 9; j++) {
          const side = j % 2 ? 1 : -1,
            k = Math.floor((j + 1) / 2)
          fish(
            school.at(-k * 0.936, Math.cos(j * 4.23) * 0.554, k * 0.487 * side, 0.032 * side),
            0.472 + 0.153 * (j % 4),
            colors[(i + Math.floor(j / 4)) % 5]
          )
        }
      },
      (o, s) => {
        const age = s.age('tideShoal')
        const speed = i < 2 ? 6.283185 * smooth(0, 9.443, age) : 0
        const t = i * 2.411 + (s.slow ? 0 : s.t * (0.287 - 0.016 * i) + speed)
        o.position.set(q.x + w * Math.sin(t), q.y + 0.472 * Math.sin(2.014 * t), q.z + d * Math.cos(t))
        o.rotation.y = Math.atan2(d * Math.sin(t), w * Math.cos(t))
        o.rotation.z = 0.111 * Math.cos(t * 2)
      }
    )
  }
}
function ray(m: Motion, p: Part, offset: number) {
  // The two fins hinge along the ray's torso. The tail trails behind the
  // direction of travel and the upper face carries a trail of pearl spots.
  for (const wing of [0, -1, 1]) {
    nearbyMotion(
      m,
      57,
      p,
      (q) => {
        if (!wing) {
          for (let j = -5; j <= 5; j++) {
            const w = Math.sqrt(1 - (j / 6) ** 2)
            q.box(j * 0.372, 0, 0, 0.387, w * 0.883, w * 2.784, 0x5474b8, SOFT)
            q.box(j * 0.372, -0.388 * w, 0, 0.382, w * 0.224, w * 2.556, aqua, LIGHT)
          }
          for (let i = 0; i < 15; i++)
            q.box(
              -2.046 - i * 0.218,
              -0.142 + 0.158 * Math.sin(i * 0.477),
              0,
              0.239,
              0.112,
              0.226 - i * 0.008,
              i % 4 ? 0x668ed1 : aqua,
              LIGHT
            )
          for (const k of [-1, 1]) {
            q.box(1.406, 0.163, k * 0.937, 0.774, 0.157, 0.231, 0x7f9ff2)
            q.cube(1.588, 0.248, k * 0.723, 0.243, midnight)
            q.cube(1.646, 0.301, k * 0.838, 0.088, cream, LIGHT)
          }
        } else
          for (let i = 0; i < 9; i++) {
            const w = 2.416 - 0.232 * i
            q.box(0.218 - 0.094 * i, 0.082, i * 0.341 * wing, w, 0.334 - 0.024 * i, 0.366, 0x6a8fc4, SOFT)
            q.box(
              0.218 - 0.094 * i,
              -0.096 + 0.012 * i,
              i * 0.341 * wing,
              w - 0.036,
              0.069,
              0.352,
              aqua,
              LIGHT
            )
            q.cube(0.185 - 0.094 * i + w * 0.25, 0.231 - i * 0.01, i * 0.341 * wing, 0.107, aqua, LIGHT)
          }
      },
      (o, s) => {
        const t = offset + (s.slow ? 0 : s.t * 0.167)
        const yaw = Math.atan2(6.394 * Math.sin(t), 12.334 * Math.cos(t))
        const shift = wing * 1.083
        o.position.set(
          p.x + 12.334 * Math.sin(t) + Math.sin(yaw) * shift,
          p.y + 0.647 * Math.sin(t * 1.28),
          p.z + 6.394 * Math.cos(t) + Math.cos(yaw) * shift
        )
        o.rotation.order = 'YXZ'
        o.rotation.y = yaw
        o.rotation.x = wing * 0.426 * Math.sin(t * 8.351)
      }
    )
  }
}
export function seaLife(m: Motion, seabed: Part) {
  schools(m, seabed)
  ray(m, seabed.at(-2, 6.653, 143), 1.38)
  ray(m, seabed.at(5, 6.051, 186), 3.77)
  const crab = seabed.at(-24, 0, 186)
  nearbyMotion(
    m,
    38,
    crab,
    (q) => {
      q.box(0, 0.356, 0, 1.275, 0.372, 0.775, 0xdb453a)
      q.box(0, 0.546, 0, 1.011, 0.231, 0.618, 0xff7661, LIGHT)
      for (const side of [-1, 1]) {
        q.cube(0.219 * side, 0.727, -0.164, 0.178, cream, LIGHT)
        q.cube(0.219 * side, 0.727, -0.258, 0.089, midnight)
        for (let j = -1; j <= 1; j++) {
          q.box(0.649 * side, 0.213, j * 0.332, 0.491, 0.117, 0.112, 0xf15b58)
          q.box(0.849 * side, 0.109, j * 0.337, 0.121, 0.241, 0.12, 0xf67854)
        }
        q.cube(0.721 * side, 0.526, -0.41, 0.318, 0xea614a)
        q.cube(0.721 * side, 0.776, -0.46, 0.212, gold, LIGHT)
      }
    },
    (o, s) => {
      const t = s.slow ? 0 : s.t
      o.position.x = crab.x + 2.206 * Math.sin(t * 0.788)
      o.position.y = crab.y + 0.045 * Math.abs(Math.sin(t * 8))
      o.rotation.z = 0.055 * Math.sin(t * 11)
    }
  )
}
