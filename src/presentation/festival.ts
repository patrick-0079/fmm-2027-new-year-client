import type { Motion } from '../district.ts'
import {
  type Part,
  WOOD,
  BEAM,
  LIGHT,
  SNOW,
  R,
  oak,
  pine,
  cream,
  gold,
  heart,
  star,
  walnut,
  snow,
} from '../blocks.ts'
import { HOUSE_Z, FLOOR, THIRD, PLAZA, smooth, type Zone } from '../rules.ts'
import { lantern, planter, festoon } from '../props.ts'
import { luckyKnot, garland, cinnabar } from '../festive.ts'

const tau = Math.PI * 2,
  ink = 0x4d3450,
  apricot = 0xff9944,
  peach = 0xff5970
const lights = [gold, 0xff8297, 0xffefd1, 0x8ccdff]
function stand(p: Part, w: number) {
  p.solid(0, 0.294, 0, w, 0.579, 1.441, cinnabar, WOOD)
  p.solid(0, 0.624, 0, w + 0.079, 0.113, 1.496, walnut, WOOD)
  p.box(0, 0.699, 0, w + 0.074, 0.049, 1.516, snow, SNOW)
  for (const k of [-1, 1]) {
    p.box(0, k * 0.205 + 0.296, 0.738, w, 0.044, 0.044, gold)
    p.glyph(star, k * w * 0.34, 0.301, 0.742, 0.045, 0.041, gold, LIGHT)
  }
  p.glyph(heart, 0, 0.282, 0.754, 0.047, 0.041, cream)
  p.light(0, 1.759, 0.643, 4.995, 1.417)
}
function skyLantern(m: Motion, p: Part) {
  stand(p, 3.224)
  p.action('skyLantern', '放一盏心愿灯', 0, 1.284, 0.712, 2.447)
  for (const k of [-1, 1]) {
    const side = p.at(1.43 * k, 0, -0.588)
    side.solid(0, 1.876, 0, 0.127, 2.547, 0.164, oak, BEAM)
    side.cube(0, 3.155, 0, 0.196, gold, LIGHT)
  }
  p.solid(0, 2.978, -0.567, 2.942, 0.513, 0.121, cinnabar, WOOD)
  p.box(0, 3.283, -0.567, 3.207, 0.115, 0.314, snow, SNOW)
  m.label(p.at(0, 2.972, -0.493), '心 愿 灯', 1.81, '#fff1c6', '#a63042')
  for (let i = -1; i <= 1; i++) {
    const q = p.at(i * 0.95, 0.731, 0)
    q.box(0, 0.045, 0, 0.763, 0.09, 0.748, ink)
    q.box(0, 0.103, 0, 0.64, 0.047, 0.624, gold)
    q.cube(0, 0.18, 0, 0.177, cream, LIGHT)
    m.moving(
      q,
      (mesh) => {
        mesh.box(0, 0.821, 0, 0.721, 0.972, 0.721, [peach, 0xffc359, 0xef5264][i + 1], LIGHT)
        for (const t of [-1, 1]) {
          mesh.box(0, 0.812 + t * 0.457, 0, 0.742, 0.056, 0.746, cinnabar)
          mesh.box(0, 0.812 + t * 0.457, 0, 0.75, 0.021, 0.75, gold)
          for (const k of [-1, 1]) mesh.box(0.348 * k, 0.761, t * 0.346, 0.04, 1.311, 0.041, walnut)
          mesh
            .at(0, 0, 0, t > 0 ? 0 : Math.PI)
            .glyph(i ? star : heart, 0, 0.821, 0.367, 0.067, 0.032, cream, LIGHT)
        }
        mesh.box(0, 0.128, 0, 0.651, 0.067, 0.656, walnut)
        mesh.cube(0, 0.227, 0, 0.163, apricot, LIGHT)
      },
      (o, s) => {
        const a = s.age('skyLantern') - (i + 1) * 0.382
        const f = smooth(0, 11.8, a)
        const flying = a >= 0 && a < 11.8
        const u = flying ? f : 0
        o.position.set(
          q.x + u * (4.479 + i * 2.59) + 0.65 * Math.sin(u * Math.PI),
          q.y + u * 19.311 + (s.slow ? 0 : 0.046 * Math.sin(s.t * 1.872 + i)),
          q.z - u * (5.848 + i * 2.53) + 1.1 * Math.sin(u * Math.PI)
        )
        o.rotation.y = q.angle + u * tau * 0.621
        o.scale.setScalar(
          flying ? 1 - smooth(0.845, 1, f) : a >= 11.8 ? 0.012 + 0.988 * smooth(11.8, 12.33, a) : 1
        )
      }
    )
  }
}
function drum(m: Motion, p: Part) {
  stand(p, 3.022)
  const drum = p.at(0, 1.704, 0)
  for (let j = -6; j <= 6; j++) {
    const x = j * 0.144,
      h = Math.sqrt(0.99 - x * x)
    drum.box(x, 0, 0, 0.151, h * 2, 1.269, cinnabar, WOOD)
    for (const side of [-1, 1]) {
      drum.box(x, 0, side * 0.565, 0.153, h * 2 + 0.039, 0.093, brass)
      drum.box(x, 0, side * 0.635, 0.154, h * 1.817, 0.034, 0xffdfa8)
    }
  }
  for (let i = 0; i < 20; i++) {
    const a = (tau * i) / 20
    drum.cube(Math.cos(a) * 0.861, Math.sin(a) * 0.861, 0.667, 0.067, gold)
  }
  drum.glyph(heart, 0, 0.013, 0.661, 0.127, 0.043, peach)
  drum.glyph(heart, 0, 0.037, 0.69, 0.071, 0.045, cinnabar)
  drum.block(0, 0, 1.981, 1.369, 0.784, -0.781)
  drum.block(0, 0, 1.095, 1.369, 0.984, -0.989)
  p.action('drum', '敲响迎春鼓', 0, 1.545, 0.797, 2.42)
  for (let i = 0; i < 4; i++) {
    const q = p.at(i < 2 ? -1.281 : 1.281, 1.049 + (i % 2) * 0.603, 0)
    q.solid(0, 0, 0, 0.418, 0.473, 0.474, ink)
    m.moving(
      q,
      (x) => x.glyph(star, 0, 0, 0.249, 0.054, 0.078, gold, LIGHT),
      (o, s) => {
        o.visible = !!(s.count('drum') % 4 > i || s.age('drumWin') < 1.812)
      }
    )
  }
  for (const k of [-1, 1]) {
    const stick = drum.at(0.718 * k, -0.924, 0.857)
    m.moving(
      stick,
      (x) => {
        x.bar(0, 0, 0, -0.428 * k, 0.887, 0.265, 0.087, oak, BEAM)
        x.cube(-0.428 * k, 0.887, 0.265, 0.272, cinnabar)
        x.box(-0.428 * k, 0.887, 0.265, 0.293, 0.094, 0.291, gold)
      },
      (o, s) => {
        const u = s.age('drum') - (k + 1) * 0.039
        o.rotation.set(-0.296 * Math.sin(smooth(0, 0.252, u) * Math.PI), stick.angle, 0, 'YXZ')
      }
    )
  }
  for (let i = 0; i < 6; i++) {
    const angle = (tau * i) / 6
    m.moving(
      p,
      (x) => {
        for (let j = 0; j < 8; j++)
          x.box(
            0.531 * Math.sin(j * 2.3),
            j * 0.242,
            0.527 * Math.cos(j * 2.3),
            0.064,
            0.189,
            0.039,
            lights[(j + i) % 4],
            LIGHT
          )
      },
      (o, s) => {
        const u = s.age('drumWin') / 2.3
        o.visible = u < 1 && !s.slow
        if (o.visible) {
          const r = u * 3.31
          o.position.set(p.x + Math.sin(angle) * r, 2.389 + u * (14.316 - 16 * u), p.z + Math.cos(angle) * r)
          o.rotation.set(angle + u * 5, u * 3.141, angle * u * 2)
          o.scale.setScalar(1 - smooth(0.69, 1, u))
        }
      }
    )
  }
}
const brass = 0xd98436
function skyRoom(m: Motion, p: Part) {
  p.solid(0, 0.381, 0, 0.745, 0.744, 0.707, walnut, WOOD)
  p.solid(0, 0.798, 0, 0.911, 0.098, 0.879, oak, WOOD)
  p.solid(0, 0.882, 0, 0.634, 0.1, 0.619, ink)
  p.solid(0, 1.132, 0, 0.533, 0.407, 0.528, 0x545480)
  p.box(0, 1.154, 0, 0.543, 0.048, 0.551, gold)
  p.box(0, 1.415, 0, 0.286, 0.177, 0.267, 0x989fe7, LIGHT)
  p.glyph(star, 0, 1.127, 0.293, 0.051, 0.043, gold, LIGHT)
  p.light(0, 1.447, 0.354, 3.129, 0.931)
  p.action('projector', '开关卧室星空灯', 0, 1.181, 0.282, 2.028)
  const axis = p.at(0, 0, 3.74)
  for (let j = 0; j < 3; j++) {
    m.moving(
      axis,
      (x) => {
        const n = 7 + 2 * j,
          r = 0.984 + 0.837 * j
        for (let i = 0; i < n; i++) {
          const q = x
            .at(0, 0, 0, (tau * (i + 0.5 * j)) / n)
            .at(0, 2.667 + 0.247 * Math.sin(i * 3.591 + j), r, Math.PI)
          const unit = i % 3 ? 0.027 : 0.045
          q.glyph(i % 4 ? star : heart, 0, 0, 0, unit, unit * 1.2, lights[(j + i) % 4], LIGHT)
          q.cube(0.326, 0.067, 0.216, 0.046, cream, LIGHT)
        }
      },
      (o, s) => {
        o.visible = !!(s.count('projector') % 2)
        if (o.visible) {
          o.rotation.y = axis.angle + (s.slow ? 0 : s.age('projector') * (j % 2 ? 0.114 : -0.135))
          o.scale.setScalar(s.slow ? 1 : smooth(0, 0.841, s.age('projector')))
        }
      }
    )
  }
}
function photo(m: Motion, p: Part) {
  const button = p.at(-8.618, 1.229, -1.305, R)
  button.solid(0, 0, 0.218, 0.729, 0.662, 0.173, cinnabar, WOOD)
  button.box(0, 0, 0.313, 0.637, 0.579, 0.023, ink)
  button.glyph(star, 0, 0.008, 0.349, 0.069, 0.05, gold, LIGHT)
  button.action('photoLights', '开关广场合照星灯', 0, 0, 0.454, 2.267)
  for (const k of [-1, 1]) {
    m.moving(
      p.at(k * 7.069, 0, -5.873),
      (q) => {
        for (let i = 0; i < 9; i++) {
          const x = k * (-1.922 + i * 0.371)
          const y = 2.659 + 0.416 * i + 0.555 * Math.cos(1.414 * i)
          const u = q.at(x, y, (i % 2) * 0.395, Math.PI / 4)
          for (let r = 0; r < 2; r++)
            u.at(0, 0, 0, r * R).glyph(
              i % 3 ? star : heart,
              0,
              0,
              0,
              i % 2 ? 0.097 : 0.131,
              0.057,
              lights[(k + 1 + i) % 4],
              LIGHT
            )
          u.cube(0.633, 0.327, 0, 0.09, cream, LIGHT)
        }
      },
      (o, s) => {
        o.visible = !!(s.count('photoLights') % 2)
        if (o.visible)
          o.position.y = s.slow
            ? 0
            : -(1 - smooth(0, 0.71, s.age('photoLights'))) * 1.154 + 0.13 * Math.sin(s.t * 1.621 + k)
      }
    )
  }
}

function boulevard(p: Part) {
  // The two side walks leave the sight line to the tower clear.
  for (const side of [-1, 1]) {
    const corner = p.at(side * 10.298, 0, -17.63)
    for (let i = side > 0 ? 1 : 0; i < 3; i++) {
      const post = corner.at(0, 0, 6.62 * i)
      post.solid(0, 2.05, 0, 0.231, 4.1, 0.242, cinnabar, BEAM)
      post.solid(0, 0.29, 0, 0.513, 0.589, 0.533, ink)
      for (const y of [0.647, 3.623, 4.141]) post.box(0, y, 0, 0.331, 0.113, 0.349, gold)
      post.box(0, 4.239, 0, 0.411, 0.099, 0.423, snow, SNOW)
      luckyKnot(post.at(0, 2.629, 0.134, -R * side), 0.813)
      if (i < 2) festoon(post.at(0, 4.031, 0, -R), 6.62, 7, 0.729, true)
    }
    if (side < 0) {
      const q = p.at(side * 7.187, 0, -20.756, side * -0.364)
      for (const s of [-1, 1]) {
        const u = q.at(1.281 * s, 0, 0)
        u.solid(0, 1.747, 0, 0.154, 3.49, 0.153, pine, BEAM)
        u.solid(0, 0.258, 0, 0.398, 0.514, 0.382, oak, WOOD)
        u.box(0, 3.525, 0, 0.376, 0.102, 0.372, snow, SNOW)
        lantern(u.at(0, 2.311, 0.31), 0.693)
      }
      q.solid(0, 3.227, 0, 2.924, 0.245, 0.311, cinnabar, WOOD)
      garland(q.at(0, 3.305, 0.168), 2.741)
      for (const i of [-1, 1]) planter(p.at(side * (12.731 + i * 1.171), 0, -20.512), 2.061, 0.878)
    }
    for (let i = -1; i <= 1; i++) planter(p.at(side * 26.83, 0, 11.471 + i * 1.981, R), 1.919, 0.833)
  }
}
export function festival(m: Motion, zone: Zone) {
  const p = m.b.root
  if (zone === 'town') {
    skyLantern(m, p.at(-7.8, 0, -13.45, 0.61))
    drum(m, p.at(7.8, 0, -13.45, -0.61))
    boulevard(p)
  } else if (zone === 'garden') {
    photo(m, p.at(PLAZA.x, 0, PLAZA.z))
    skyRoom(m, p.at(-4.08, FLOOR + THIRD, HOUSE_Z - 5.863, R))
  }
}
