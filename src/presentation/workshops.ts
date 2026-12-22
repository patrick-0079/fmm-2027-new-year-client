import { trailGuide } from './trials.ts'
import {
  type Part,
  BEAM,
  WOOD,
  SOFT,
  LIGHT,
  CHECK,
  GINGHAM,
  R,
  cream,
  gold,
  star,
  heart,
  pine,
  walnut,
  oak,
  pink,
} from '../blocks.ts'
import type { Motion } from '../district.ts'
import { workshops, bakeTime, recordTime, type ShopId } from '../core/scene-events.ts'
import { smooth } from '../rules.ts'
import { flower, lantern, pennants } from '../props.ts'

const brass = 0xd08b39,
  navy = 0x343050,
  ink = 0x27213c,
  mint = 0x59c6b6,
  rose = 0xe44666,
  blue = 0x617cd4
const colors = [pink, mint, 0xffcb4b, blue]
const moon = ['..##.', '.##..', '###..', '###..', '.####', '..##.']
const paw = ['.#.#.', '.....', '#.#.#', '.###.', '.###.']
const petals = ['..#..', '.#.#.', '#.#.#', '.#.#.', '..#..']

// Each version has fixed buffers. Change visibility and transform only.
function variants(m: Motion, p: Part, id: string, n: number, draw: (q: Part, i: number) => void) {
  for (let i = 0; i < n; i++)
    m.moving(
      p,
      (q) => draw(q, i),
      (mesh, s) => {
        const count = s.count(id)
        mesh.visible = (count ? count - 1 : 0) % n === i
        if (!mesh.visible) return
        const u = !s.slow && count ? smooth(0, 0.42, s.age(id)) : 1
        mesh.scale.y = 0.16 + 0.84 * u
        mesh.position.y = p.y + 0.13 * Math.sin(u * Math.PI)
      }
    )
}
function oven(m: Motion, p: Part) {
  p.solid(0, 0.581, -0.507, 2.194, 1.153, 0.132, 0x873743, BEAM)
  for (const i of [-1, 1]) {
    p.solid(i * 0.99, 0.532, 0, 0.249, 1.075, 1.144, 0xb84340, BEAM)
    for (let j = 0; j < 4; j++)
      p.box(i * 0.984, j * 0.259 + 0.183, 0.603, 0.225, 0.219, 0.086, j % 2 ? rose : 0xed7355)
  }
  p.solid(0, 1.055, 0, 2.312, 0.229, 1.173, 0xbc4b3d, WOOD)
  p.box(0, 1.186, 0, 2.346, 0.05, 1.235, cream)
  p.box(0, 0.462, -0.424, 1.75, 0.887, 0.08, ink)
  p.solid(0, 0.116, 0.033, 1.882, 0.181, 1.155, navy)
  p.box(0, 0.228, 0, 1.684, 0.046, 1, brass)
  p.block(0, 0.059, 1.725, 0.951, 0.694, 0.193)
  for (const side of [-1, 1]) {
    p.cube(side * 0.685, 1.054, 0.62, 0.128, gold)
    p.bar(side * 0.204, 0.231, -0.366, side * 0.701, 0.723, -0.36, 0.109, 0xfc7229, LIGHT)
  }
  p.box(0, 1.111, 0.619, 0.663, 0.152, 0.043, navy)
  m.moving(
    p.at(0, 1.111, 0.664),
    (q) => q.box(0, 0, 0, 0.549, 0.084, 0.045, 0xffec85, LIGHT),
    (o, s) => {
      o.visible = !!(s.count('oven') % 2) && s.age('oven') >= bakeTime
    }
  )
  m.moving(
    p.at(0, 0.249, 0.065),
    (q) => {
      for (let i = -1; i <= 1; i++) {
        const x = i * 0.531
        q.box(x, 0.133, 0, 0.484, 0.266, 0.677, 0xe79140)
        q.box(x, 0.315, 0, 0.406, 0.137, 0.561, 0xffbc60)
        for (let j = -1; j <= 1; j++) q.box(x, 0.388, j * 0.152, 0.283, 0.036, 0.051, cream, SOFT, 0.29)
      }
    },
    (o, s) => {
      const n = s.count('oven'),
        baking = n % 2
      o.scale.y = n === 0 ? 0.87 : baking ? 0.34 + 0.66 * smooth(0.03, bakeTime, s.age('oven')) : 1
      const out = !baking && n > 0 ? 0.28 * (s.slow ? 1 : smooth(0, 0.34, s.age('oven'))) : 0
      o.position.x = p.x + p.s * (0.065 + out)
      o.position.z = p.z + p.c * (0.065 + out)
    }
  )
}
function arrange(m: Motion, p: Part) {
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.72
    p.solid(x, 0.22, 0, 0.504, 0.427, 0.487, i === 0 ? mint : cream, SOFT)
    p.box(x, 0.391, 0, 0.566, 0.118, 0.556, brass)
    p.glyph(heart, x, 0.219, 0.254, 0.031, 0.022, i ? rose : cream)
    p.block(x, 0, 0.527, 0.459, 1.047, 0.45)
  }
  variants(m, p.at(0, 0.438, 0), 'arrange', 3, (q, i) => {
    const palette = [
      [rose, 0xffb1af, cream],
      [0xffac24, cream, 0xffcb4b],
      [0x719fea, 0xc584fd, 0x9cbcfb],
    ][i]
    for (let j = -1; j <= 1; j++)
      for (let k = -1; k <= 1; k++) {
        const x = j * 0.72 + k * 0.214,
          h = 0.402 + (k === 0 ? 0.266 : 0.029) + (j === 0 ? 0.172 : 0)
        q.bar(j * 0.72, 0, 0, x, h, k * 0.116, 0.043, 0x419461)
        q.box(x, h * 0.56, k * 0.116, 0.226, 0.088, 0.116, 0x5aaa76, SOFT, 0.67)
        flower(q, x, h, k * 0.116, 0.186, palette[(k + 3 + j + 1) % 3])
      }
  })
}
function press(m: Motion, p: Part) {
  p.solid(0, 0.086, 0, 1.944, 0.175, 1.016, navy, WOOD)
  p.box(0, 0.193, 0.18, 1.133, 0.062, 0.661, cream)
  for (const k of [-1, 1]) {
    p.solid(k * 0.773, 0.773, -0.278, 0.13, 1.271, 0.218, brass, BEAM)
    p.cube(k * 0.773, 1.527, -0.278, 0.18, gold)
  }
  p.solid(0, 1.369, -0.25, 1.849, 0.138, 0.315, walnut, WOOD)
  p.block(0, -0.143, 0.413, 0.483, 1.372, 0.399)
  m.moving(
    p.at(0, 0.812, -0.115),
    (q) => {
      q.box(0, 0.131, 0, 0.152, 0.741, 0.15, gold)
      q.box(0, -0.119, 0, 0.124, 0.133, 0.394, brass)
      q.box(0, -0.273, 0, 0.719, 0.201, 0.51, rose)
      q.box(0, -0.384, 0, 0.774, 0.054, 0.546, ink)
      q.bar(0, 0.188, 0, 0.626, 0.473, 0.461, 0.077, brass)
      q.cube(0.626, 0.473, 0.461, 0.159, rose)
    },
    (o, s) => {
      o.position.y =
        p.y + 0.812 - (s.slow ? 0 : 0.214 * Math.sin(smooth(0, 0.55, s.age('imprint')) * Math.PI))
    }
  )
  p.solid(0.809, 0.548, 0.346, 0.49, 0.756, 0.152, cream)
  variants(m, p.at(0.809, 0.548, 0.445), 'imprint', 4, (q, i) =>
    q.glyph([petals, paw, star, moon][i], 0, 0, 0, 0.059, 0.038, [rose, 0xd16e4c, brass, blue][i])
  )
}
function loom(m: Motion, p: Part) {
  for (const k of [-1, 1]) {
    p.solid(k * 0.984, 0.729, 0.02, 0.143, 1.492, 0.201, oak, BEAM)
    p.cube(k * 0.984, 1.54, 0.02, 0.197, gold)
  }
  for (const y of [0.16, 1.284]) p.solid(0, y, 0.007, 2.322, 0.161, 0.223, pine, WOOD)
  p.block(0, 0.198, 1.671, 0.183, 1.314, 0.136)
  for (let i = -6; i <= 6; i++) p.box(i * 0.124, 0.766, 0.011, 0.035, 1.065, 0.046, cream)
  variants(m, p.at(0, 0.151, 0.169), 'loom', 3, (q, i) => {
    const col = [0xce344f, blue, 0xf97a3a][i]
    q.box(0, 0.505, 0, 1.609, 1.024, 0.092, col, i ? SOFT : GINGHAM)
    q.glyph([heart, star, petals][i], 0, 0.532, 0.066, 0.105, 0.068, cream)
    for (const d of [-1, 1]) {
      q.box(d * 0.681, 0.527, 0.078, 0.058, 1.03, 0.052, gold)
      for (let j = -3; j <= 3; j++) q.box(d * 0.602, 0.555 + j * 0.13, 0.091, 0.084, 0.087, 0.021, cream)
    }
  })
  m.moving(
    p.at(0, 1.277, 0.344),
    (q) => {
      q.box(0, 0, 0, 0.462, 0.14, 0.15, walnut, WOOD)
      q.box(0, 0.027, 0, 0.237, 0.149, 0.166, gold)
    },
    (o, s) => {
      const x = (s.count('loom') % 2 ? 0.667 : -0.667) * (s.slow ? 1 : 2 * smooth(0, 0.45, s.age('loom')) - 1)
      o.position.x = p.x + x * p.c + 0.344 * p.s
      o.position.z = p.z - x * p.s + 0.344 * p.c
    }
  )
}
function capsules(m: Motion, p: Part) {
  const x = -0.402
  p.solid(x, 0.341, 0.005, 1.411, 0.682, 1.021, rose, WOOD)
  p.solid(x, 1.091, -0.382, 1.263, 0.852, 0.121, navy)
  p.solid(x, 1.536, 0.02, 1.45, 0.156, 1.052, rose)
  p.box(x, 1.64, 0.005, 0.835, 0.064, 0.554, cream)
  for (const k of [-1, 1]) {
    p.box(x + k * 0.508, 1.869, 0, 0.194, 0.628, 0.189, cream)
    p.box(x + k * 0.508, 1.91, 0.096, 0.099, 0.4, 0.04, pink)
    p.block(x + k * 0.508, 0, 0.194, 0.189, 2.187, 1.611)
    p.box(x + k * 0.658, 1.111, 0.453, 0.055, 0.873, 0.056, gold)
  }
  p.block(x, 0.096, 1.291, 0.834, 1.479, 0.676)
  for (let i = -2; i <= 2; i++)
    for (let j = 0; j < 3; j++) {
      p.box(
        x + i * 0.245,
        0.791 + j * 0.247,
        0.26 - (i % 2) * 0.084,
        0.216,
        0.215,
        0.216,
        colors[(i + j + 3) % 4]
      )
      p.box(x + i * 0.245, 0.743 + j * 0.247, 0.26 - (i % 2) * 0.084, 0.222, 0.096, 0.222, cream)
    }
  p.box(x + 0.31, 0.341, 0.526, 0.437, 0.21, 0.025, ink)
  m.moving(
    p.at(x - 0.283, 0.36, 0.591),
    (q) => {
      q.box(0, 0, 0, 0.409, 0.146, 0.134, cream)
      q.cube(0, 0, 0.066, 0.143, gold)
    },
    (o, s) => {
      o.rotation.set(0, p.angle, s.slow ? 0 : Math.PI * smooth(0, 0.452, s.age('capsule')), 'YXZ')
    }
  )
  p.solid(0.699, 0.139, 0, 0.672, 0.277, 0.631, brass, WOOD)
  p.block(0.699, 0, 0.542, 0.478, 0.974, 0.277)
  variants(m, p.at(0.699, 0.574, 0.043), 'capsule', 3, (q, i) => {
    const col = colors[i]
    q.box(0, 0, 0, 0.511, 0.435, 0.399, col, SOFT)
    q.box(0, -0.092, 0.201, 0.347, 0.16, 0.044, cream)
    q.box(0, -0.065, 0.23, 0.078, 0.065, 0.037, ink)
    for (const k of [-1, 1]) {
      q.cube(k * 0.109, 0.026, 0.212, 0.061, ink)
      q.box(k * 0.171, 0.235, 0, 0.138, i === 0 ? 0.364 : 0.162, 0.131, col)
      q.box(k * 0.171, 0.242, 0.083, 0.069, i === 0 ? 0.246 : 0.091, 0.054, cream)
      q.box(k * 0.238, -0.192, 0.223, 0.098, 0.132, 0.103, col)
    }
  })
}
function popUp(m: Motion, p: Part) {
  p.solid(0, 0.103, 0, 2.271, 0.196, 1.167, walnut, WOOD)
  p.solid(0, 0.217, 0, 2.166, 0.134, 1.051, cream, SOFT)
  p.box(0, 0.26, 0, 0.112, 0.069, 1.202, rose)
  for (const k of [-1, 1])
    for (let i = 0; i < 4; i++) p.box(0.806 * k, 0.289, i * 0.184 - 0.344, 0.4, 0.011, 0.044, 0xcb9468)
  p.block(0, -0.065, 1.273, 0.224, 1.226, 0.25)
  variants(m, p.at(0, 0.279, -0.08), 'popup', 3, (q, i) => {
    if (i === 0) {
      q.box(0, 0.369, 0, 0.894, 0.74, 0.172, 0xde7862, WOOD)
      q.glyph(
        ['....#....', '...###...', '..#####..', '.#######.', '#########'],
        0,
        0.857,
        0,
        0.141,
        0.193,
        navy
      )
      q.box(0, 0.261, 0.097, 0.285, 0.496, 0.032, pine)
      for (const s of [-1, 1]) q.box(s * 0.305, 0.43, 0.096, 0.19, 0.227, 0.061, gold, LIGHT)
    } else if (i === 1) {
      q.box(0, 0.136, 0, 0.141, 0.273, 0.15, pine)
      for (let j = 0; j < 4; j++)
        q.box(0, 0.342 + j * 0.208, 0, 1.177 - j * 0.255, 0.229, 0.177, j % 2 ? 0x45b38e : 0x28957c)
      q.glyph(star, 0, 1.143, 0.086, 0.069, 0.129, gold, LIGHT)
    } else {
      q.glyph(
        [
          '...........#.#',
          '..#####.....#.',
          '#########...#.',
          '###########.#.',
          '#############.',
          '.########.....',
          '..#####.......',
        ],
        0,
        0.658,
        0,
        0.118,
        0.182,
        blue
      )
      q.box(-0.179, 0.431, 0.101, 0.861, 0.116, 0.078, cream)
      q.cube(-0.515, 0.663, 0.091, 0.11, ink)
      q.box(-0.218, 0.176, 0, 0.081, 0.426, 0.097, brass)
    }
  })
}
function vinyl(m: Motion, p: Part) {
  p.solid(0, 0.17, 0, 2.143, 0.344, 1.113, pine, WOOD)
  p.solid(0, 0.361, 0, 2.179, 0.099, 1.139, brass)
  p.box(0, 0.163, 0.58, 1.094, 0.136, 0.05, navy)
  for (let i = -4; i <= 4; i++) p.box(i * 0.105, 0.162, 0.607, 0.033, 0.121, 0.02, gold)
  p.block(0, 0, 1.98, 1.043, 0.555, 0.398)
  p.solid(0.779, 0.851, -0.346, 0.133, 0.9, 0.153, walnut, BEAM)
  for (let j = 0; j < 5; j++) {
    const w = 0.227 + j * 0.182
    p.box(0.779, 1.261, -0.279 + j * 0.151, w, w, 0.16, j === 4 ? gold : brass)
  }
  p.block(0.779, 0.144, 0.912, 0.6, 1.734, 0.772)
  p.box(0.779, 1.261, 0.413, 0.829, 0.827, 0.05, walnut)
  p.glyph(['..##.', '..#.#', '..#..', '###..', '###..'], 0.779, 1.272, 0.45, 0.102, 0.064, gold, LIGHT)
  m.moving(
    p.at(-0.261, 0.449, 0.033),
    (q) => {
      for (let i = 0; i < 6; i++) q.box(0, 0, 0, 0.943, 0.08, 0.523, ink, SOFT, (i * Math.PI) / 6)
      q.box(0.319, 0.047, 0, 0.209, 0.014, 0.069, 0xa79cb8)
      q.cube(0, 0.031, 0, 0.118, brass)
    },
    (o, s) => {
      o.rotation.y =
        p.angle + (s.count('vinyl') && !s.slow ? Math.PI * 2 * Math.min(recordTime, s.age('vinyl')) : 0)
    }
  )
  variants(m, p.at(-0.261, 0.501, 0.033), 'vinyl', 3, (q, i) =>
    q.box(0, 0, 0, 0.314, 0.024, 0.319, colors[i])
  )
  p.bar(0.617, 0.57, 0.478, -0.253, 0.563, 0.346, 0.052, gold)
}

// Common hand-height work surfaces, with a two-person booth facing each one.
export function workshop(m: Motion, unit: Part, shop: ShopId, accent: number) {
  const p = unit.at(-5.485, 0.073, 2.425, R - 0.181)
  const [id, title, prompt] = workshops[shop]
  p.solid(0, 0.435, 0, 2.714, 0.863, 1.376, oak, WOOD)
  p.solid(0, 0.921, 0, 2.866, 0.133, 1.495, cream, WOOD)
  p.box(0, 0.521, 0.697, 2.476, 0.588, 0.055, accent, CHECK)
  p.box(0, 0.23, 0.734, 2.46, 0.046, 0.052, gold)
  p.glyph(heart, 0, 0.517, 0.75, 0.071, 0.08, cream)
  for (const k of [-1, 1]) {
    p.box(k * 0.83, 0.478, 0.739, 0.111, 0.115, 0.081, gold)
    p.solid(k * 1.242, 2.156, -0.648, 0.087, 2.475, 0.088, brass, BEAM)
    p.cube(k * 1.239, 3.733, -0.663, 0.144, gold, LIGHT)
  }
  const head = p.at(0, 3.5, -0.64)
  head.solid(0, 0, 0, 2.81, 0.606, 0.168, walnut, WOOD)
  head.box(0, 0, 0.091, 2.74, 0.548, 0.044, gold)
  head.box(0, 0, 0.132, 2.638, 0.499, 0.061, ink)
  for (const k of [-1, 1]) head.glyph(star, k * 1.105, 0, 0.175, 0.043, 0.033, gold, LIGHT)
  m.label(head.at(0, 0, 0.166), title, 1.871, '#fff4c8', '#27213c')
  p.light(0, 2.357, 0.852, 3.725, 1.614)
  p.action(id, prompt, 0, 1.416, 0.621, 2.141)
  const draw = { oven, trailGuide, arrange, imprint: press, capsule: capsules, loom, popup: popUp, vinyl }
  draw[id](m, p.at(0, 0.991, 0))
  const b = unit.at(6.039, 0.075, 2.477, -R - 0.197)
  b.solid(0, 0.216, 0, 2.602, 0.414, 1.012, pine, WOOD)
  b.solid(0, 0.529, 0, 2.533, 0.21, 0.969, accent, SOFT)
  b.solid(0, 0.941, -0.477, 2.578, 0.953, 0.207, accent, SOFT)
  b.box(0, 1.381, -0.475, 2.585, 0.111, 0.223, cream)
  for (const k of [-1, 1]) {
    b.solid(k * 1.205, 0.724, 0, 0.236, 0.391, 1.037, oak, WOOD)
    b.glyph(heart, k * 0.537, 1.134, -0.363, 0.049, 0.035, cream)
  }
  b.action('benchShop' + shop, '在休息角坐一会儿', 0, 0.642, 0.128, 1.721)
  const tea = b.at(0, 0, 1.894)
  tea.solid(0, 0.273, 0, 0.541, 0.545, 0.501, walnut, WOOD)
  tea.solid(0, 0.586, 0, 1.675, 0.126, 0.913, oak, WOOD)
  tea.box(0, 0.66, 0, 0.62, 0.035, 0.867, accent, GINGHAM)
  lantern(tea.at(0, 0.676, -0.096), 0.471, 1.146)
  for (const k of [-1, 1]) {
    tea.box(k * 0.548, 0.67, 0, 0.333, 0.04, 0.31, cream)
    tea.solid(k * 0.548, 0.793, 0, 0.197, 0.207, 0.194, accent)
    tea.box(k * 0.548, 0.901, 0, 0.162, 0.02, 0.16, walnut)
    tea.cube(k * 0.441, 0.803, 0, 0.097, gold)
  }
  pennants(unit.at(0, 4.027, 3.688), 11.115, 15)
}
