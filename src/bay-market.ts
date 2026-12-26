import {
  type Part,
  BEAM,
  WOOD,
  SOFT,
  LIGHT,
  SNOW,
  R,
  cream,
  gold,
  walnut,
  oak,
  snow,
  pink,
  star,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { bench, cafe, lantern, festoon, planter } from './props.ts'
import {
  board,
  clockwork,
  column,
  door,
  interact,
  lamp,
  midnight,
  pane,
  pendant,
  steam,
  teal,
  brass,
  cherry,
  nearbyMotion,
} from './bay-kit.ts'
import { smooth } from './rules.ts'

function tabletop(p: Part, width: number) {
  for (const k of [-1, 1]) p.solid(k * (width / 2 - 0.19), 0.454, 0, 0.177, 0.908, 0.977, walnut, BEAM)
  p.solid(0, 0.942, 0, width, 0.182, 1.391, oak, WOOD)
  p.box(0, 1.038, 0, width - 0.138, 0.031, 1.205, cream, SOFT)
}
function restaurant(m: Motion, p: Part) {
  p.solid(0, -0.067, 0, 12.2, 0.24, 15, oak, WOOD)
  door(p.at(0, 0, 7.38), 12.2, 5.72, 3.42, 0xffc58f, 3.95)
  p.solid(0, 2.863, -7.391, 12.19, 5.726, 0.221, 0xffcb91)
  for (const k of [-1, 1]) {
    pane(p.at(3.917 * k, 2.338, 7.561), 3.153, 2.472)
    const side = p.at(6 * k, 0, 0, k * R)
    side.solid(0, 2.856, 0, 14.827, 5.712, 0.219, 0xf7ca99)
    for (const j of [-2, -1, 0, 1, 2]) pane(side.at(j * 2.758, 2.851, 0.173), 2.257, 3.347)
    for (const j of [-1, 1]) {
      const nook = p.at(k * 3.884, 0.054, 0.183 + j * 3.437)
      tabletop(nook, 2.634)
      for (const s of [-1, 1]) {
        bench(nook.at(0, 0, s * 1.613, s > 0 ? Math.PI : 0), 'Dine' + k + '_' + j + '_' + s)
        nook.solid(0.614 * s, 1.142, 0, 0.571, 0.196, 0.471, teal)
        nook.box(0.614 * s, 1.239, 0, 0.471, 0.051, 0.397, 0xffb763)
        for (const q of [-1, 1]) nook.cube(0.614 * s + 0.104 * q, 1.298, 0.042 * s, 0.102, cream)
      }
      lantern(nook.at(0, 1.097, 0), 0.577)
      nook.light(0, 2.746, 0, 5.7, 1.781)
    }
    column(p.at(k * 5.798, 0, 7.656), 5.797, cherry)
    planter(p.at(k * 3.8, 0, 8.078), 3.095, 0.864)
    for (let ix = 0; ix < 8; ix++)
      p.solid(
        0,
        5.6 + 0.173 * ix,
        (7.45 - ix * 0.961) * k,
        13.23,
        0.22,
        1.083,
        ix % 2 ? teal : snow,
        ix % 2 ? WOOD : SNOW
      )
  }
  for (const side of [-1, 1]) {
    const wall = p.at(5.815 * side, 0, 0, -side * R)
    for (let i = -2; i <= 2; i++) {
      pane(wall.at(i * 2.761, 3.091, 0.086), 2.137, 2.942, 0xf6b974)
      column(wall.at((i + 0.5) * 2.761, 0, 0.096), 5.491, teal, 0.136)
    }
    const nook = p.at(side * 3.971, 0, -7.172)
    nook.solid(0, 2.46, 0, 2.318, 4.578, 0.21, cherry, WOOD)
    nook.box(0, 2.439, 0.121, 2.12, 4.31, 0.081, teal)
    for (let j = -1; j <= 1; j++) nook.glyph(star, 0, 2.43 + j * 1.216, 0.171, 0.129, 0.053, cream, LIGHT)
    p.solid(0, 5.375, side * 2.705, 11.887, 0.357, 0.418, walnut, WOOD)
    for (const k of [-1, 1]) {
      p.box(k * 3.891, 4.92, side * 2.705, 0.07, 0.864, 0.061, brass)
      lantern(p.at(k * 3.89, 4.107, side * 2.705), 0.776)
    }
  }
  for (const i of [-2, 0, 2]) {
    pendant(p.at(i * 1.244, 5.45, 6.626), 0.516, i ? 0xff554b : 0xffd46e, 5.256)
    p.light(0, 2.533, i * 1.896, 5.21, 1.42)
  }
  board(m, p.at(0, 3.794, -7.132), '今夜热汤', 3.214, cherry)
  tabletop(p.at(0, 0.056, -5.481), 3.34)
  steam(m, p.at(0, 1.633, -5.479), 'bayYam')
  p.solid(0, 1.274, -5.487, 1.28, 0.484, 0.761, cherry)
  board(m, p.at(0, 4.694, 7.763), '临河餐厅', 4.517, cherry)
  p.light(0, 2.999, 5.617, 6.825, 2.12)
  p.light(0, 2.091, -5.416, 5.21, 1.6)
}

function stall(m: Motion, p: Part, row: number) {
  const [id, name, color] = (
    [
      ['bayBerry', '冰糖葫芦', cherry],
      ['bayYam', '炭烤红薯', 0xbf6237],
      ['bayLatte', '棉花糖可可', teal],
    ] as const
  )[row]
  tabletop(p, 3.479)
  p.solid(0, 0.515, 0.541, 3.477, 1.03, 0.161, color)
  for (const k of [-1, 1]) {
    column(p.at(k * 1.6, 0, -0.58), 3.541, color, 0.102)
    p.box(k * 1.12, 0.52, 0.641, 0.563, 0.633, 0.058, cream)
    p.glyph(star, k * 1.12, 0.52, 0.696, 0.069, 0.044, color)
  }
  p.block(0, 0, 3.934, 2.466, 3.881, 3.131)
  for (let i = -5; i <= 5; i++) {
    const c = i % 2 ? cream : color
    p.box(0.358 * i, 3.521, 0, 0.36, 0.172, 2.364, c, SOFT)
    p.box(0.358 * i, 3.314, 1.14, 0.359, 0.379, 0.168, c, SOFT)
    p.cube(0.358 * i, 3.129, 1.14, 0.138, gold, LIGHT)
  }
  board(m, p.at(0, 2.693, -0.501), name, 2.953, color)
  p.light(0, 2.239, 0.544, 4.827, 1.917)
  interact(p, id, 0, 1.394, 0.71)
  if (row === 0) {
    p.solid(0, 1.312, 0, 2.036, 0.535, 0.547, walnut, WOOD)
    for (let k = -3; k <= 3; k++) {
      const q = p.at(k * 0.269, 1.55, 0)
      q.box(0, 0.23, 0, 0.035, 0.546, 0.035, cream)
      for (let j = 0; j < 3; j++) q.cube(0, 0.199 + j * 0.174, 0, 0.151, k % 2 ? 0xe33449 : 0xff9a41)
    }
    for (let i = 0; i < 2; i++)
      nearbyMotion(
        m,
        32,
        p.at(0, 1.334, 0.498),
        (q) => {
          q.box(0, 0.235, 0, 0.034, 0.75, 0.034, oak)
          for (let j = 0; j < 3; j++) q.cube(0, 0.333 + j * 0.196, 0, 0.194, i ? cream : 0xff5d34, LIGHT)
        },
        (o, s) => {
          const age = s.age(id)
          o.visible = age < 3 && s.count(id) % 2 !== i
          if (!o.visible) return
          o.position.y = 1.334 + (s.slow ? 0.22 : 0.387 * Math.sin((age * Math.PI) / 3))
        }
      )
  } else if (row === 1) {
    p.solid(0, 1.19, 0, 2.366, 0.287, 1.028, midnight)
    for (let j = -3; j <= 3; j++) p.box(0.311 * j, 1.328, 0, 0.15, 0.087, 0.773, 0xe86126, LIGHT)
    nearbyMotion(
      m,
      32,
      p.at(0, 1.547, 0),
      (q) => {
        for (let i = -1; i <= 1; i++) {
          q.box(i * 0.622, 0, 0, 0.448, 0.295, 0.69, 0x9b4557)
          q.box(i * 0.622, 0.125, 0.047, 0.369, 0.051, 0.442, 0xffc066)
        }
      },
      (o, s) => {
        const age = s.age(id)
        const h = s.slow ? 0 : Math.sin(Math.PI * smooth(0, 0.953, age))
        o.position.y = 1.547 + h * 0.588
        o.rotation.set(Math.PI * 2 * smooth(0, 0.953, age), p.angle, 0, 'YXZ')
      }
    )
    steam(m, p.at(0.468, 1.684, -0.204), id)
  } else {
    for (let i = -2; i <= 2; i++) {
      const q = p.at(i * 0.531, 1.057, 0)
      q.solid(0, 0.189, 0, 0.378, 0.374, 0.402, i % 2 ? cream : cherry)
      q.box(0, 0.381, 0, 0.323, 0.021, 0.325, walnut)
      q.cube(0.213, 0.24, 0, 0.105, gold)
    }
    for (let i = 0; i < 2; i++)
      nearbyMotion(
        m,
        32,
        p.at(0, 1.452, 0),
        (q) => {
          for (let k = -2; k <= 2; k++) {
            if (i) q.glyph(star, k * 0.531, 0.086, 0, 0.043, 0.087, gold, LIGHT)
            else {
              q.cube(k * 0.531, 0.071, 0, 0.228, cream)
              for (const j of [-1, 1]) {
                q.cube(k * 0.531 + j * 0.093, 0.188, 0, 0.077, cream)
                q.cube(k * 0.531 + j * 0.053, 0.095, 0.121, 0.024, midnight)
              }
            }
          }
        },
        (o, s) => {
          o.visible = s.count(id) % 2 !== i
          o.position.y = 1.452 + (s.slow ? 0 : 0.136 * Math.sin(smooth(0, 0.77, s.age(id)) * Math.PI))
        }
      )
  }
}
function mill(m: Motion, p: Part) {
  const q = p.at(27.234, 1.712, 49, R)
  q.solid(0, 0, -0.79, 0.415, 0.41, 2.733, walnut, BEAM)
  m.moving(
    q,
    (o) => {
      for (let j = 0; j < 28; j++) {
        const a = (Math.PI * j) / 14
        const x = Math.sin(a),
          y = Math.cos(a)
        for (const k of [-1, 1]) o.box(x * 1.813, y * 1.813, k * 0.412, 0.422, 0.429, 0.121, oak, WOOD)
        if (j % 2 === 0) o.box(x * 2.017, y * 2.017, 0, 0.379, 0.379, 1.134, teal, WOOD)
        if (j % 4 === 0) {
          o.bar(0, 0, 0, x * 1.733, y * 1.733, 0, 0.135, brass, WOOD)
          o.cube(x * 1.827, y * 1.827, 0.483, 0.159, gold, LIGHT)
        }
      }
    },
    (o, s) => {
      o.rotation.z = s.slow ? 0 : s.t * (s.count('bayWheel') % 2 ? 0.82 : 0.236)
    }
  )
  const lever = p.at(25.111, 0, 51.965)
  lever.solid(0, 0.612, 0, 0.557, 1.221, 0.628, teal, BEAM)
  lever.solid(0, 1.336, 0, 0.708, 0.199, 0.665, brass)
  nearbyMotion(
    m,
    34,
    lever.at(0, 1.416, 0),
    (q) => {
      q.box(0, 0.28, 0, 0.137, 0.533, 0.134, walnut)
      q.cube(0, 0.608, 0, 0.268, 0xff7547, LIGHT)
    },
    (o, s) => {
      o.rotation.z = s.count('bayWheel') % 2 ? 0.636 : -0.636
    }
  )
  interact(lever, 'bayWheel', 0, 1.532, 0)
}
function floatingLights(m: Motion, p: Part) {
  const quay = p.at(25.338, 0, 56.135, -R)
  quay.solid(0, 0.623, 0, 2.249, 1.246, 0.867, oak, WOOD)
  for (let i = -1; i <= 1; i++) lantern(quay.at(i * 0.586, 1.248, 0), 0.562)
  interact(quay, 'bayBoat', 0, 1.371, 0.482)
  // Floating lanterns disappear in the span's shadow, reappearing on the
  // far side. The player-launched lantern follows the same channel.
  const bridges = [38, 60, 84, 108]
  for (let i = 0; i < 7; i++) {
    const q = p.at(28.479 + 0.693 * Math.sin(i * 7), -0.304, 0)
    m.moving(
      q,
      (b) => {
        const c = [0xff925a, 0xff6683, 0xffc35e][i % 3]
        b.box(0, 0, 0, 0.464, 0.089, 0.588, oak)
        b.cube(0, 0.164, 0, 0.237, 0xffdf91, LIGHT)
        for (let k = 0; k < 6; k++)
          b.at(0, 0, 0, (k * Math.PI) / 3).box(0, 0.108, 0.208, 0.224, 0.126, 0.174, c, LIGHT)
      },
      (o, s) => {
        const z = i ? 23 + ((i * 15.82 + (s.slow ? 0 : s.t * 0.784)) % 93) : 56.135 + 2.252 * s.age('bayBoat')
        const dx = q.x - s.x,
          dz = q.z - z - s.z
        o.visible = z < 116 && dx * dx + dz * dz < 43 * 43 && !bridges.some((v) => Math.abs(z - v) < 2.5)
        if (!o.visible) return
        o.position.z = q.z - z
        o.position.y = -0.307 + (s.slow ? 0 : 0.034 * Math.sin(z * 3.46))
        o.rotation.y = 0.27 * z
      }
    )
  }
}

function factory(m: Motion, p: Part) {
  p.solid(0, -0.068, 0, 15.4, 0.236, 16.4, oak, WOOD)
  door(p.at(0, 0, 8.08), 15.333, 9.5, 4.271, 0xc07a56, 4.14)
  door(p.at(0, 0, -8.08, Math.PI), 15.333, 9.5, 3.2, 0xc07a56)
  for (const k of [-1, 1]) {
    const side = p.at(k * 7.588, 0, 0, k * R)
    side.solid(0, 4.75, 0, 16.212, 9.5, 0.23, 0xb9694f)
    for (let i = -2; i <= 2; i++) {
      for (const y of [2.58, 6.82]) pane(side.at(i * 3.129, y, 0.204), 2.139, 2.8, 0xffb76a)
      column(side.at((i + 0.5) * 3.129, 0, 0.14), 9.55, midnight, 0.333)
    }
    p.solid(k * 7.078, 4.65, 8.49, 0.571, 9.278, 0.576, brass)
    p.solid(k * 6, 7.061, -5.634, 1.272, 14.121, 1.272, 0x9d5443)
    for (const y of [10.523, 12.43, 14.12]) p.solid(k * 6, y, -5.634, 1.58, 0.329, 1.57, cream)
    steam(m, p.at(k * 6, 14.43, -5.634), 'bayToy')
    pane(p.at(k * 4.727, 2.65, 8.225), 3.06, 3.121)
    const gear = p.at(k * 4.277, 6.928, 8.567)
    nearbyMotion(
      m,
      67,
      gear,
      (q) => clockwork(q, 1.768, k > 0 ? brass : teal),
      (o, s) => {
        o.rotation.z = k * (s.slow ? 0 : s.t * 0.241 + Math.PI * smooth(0, 3.1, s.age('bayToy')))
      }
    )
    for (const j of [-1, 0, 1]) {
      pane(p.at(k * 7.394, 3.947, j * 5.219, -k * R), 2.731, 4.174)
      p.solid(k * 6.89, 6.591, j * 5.219, 0.181, 0.215, 3.226, 0xffc267, LIGHT)
    }
    p.light(k * 4.27, 6.17, 9.133, 6.532, 1.485)
    p.light(k * 3.8, 3.6, 1.44, 7.52, 2.168)
  }
  // Warm work lights under the gantries, alternating red and brass.
  for (const z of [-5.139, 3.593]) {
    p.solid(0, 6.628, z, 15.176, 0.19, 0.18, midnight, WOOD)
    for (const i of [-1, 0, 1]) {
      const x = 4.645 * i
      pendant(p.at(x, 6.534, z), 0.523, i ? 0xffbc66 : 0xff5f56, 6.648)
      p.light(x, 2.557, z, 6.018, 1.556)
    }
  }
  p.solid(0, 9.598, 0, 16.314, 0.431, 17.161, midnight, WOOD)
  p.box(0, 9.878, 0, 16.41, 0.147, 17.29, snow, SNOW)
  board(m, p.at(0, 5.256, 8.432), '玩具工厂', 4.622)
  for (let i = 0; i < 4; i++) {
    const gear = p.at(-3.98 + 2.48 * i, 4.37, -1.431)
    p.solid(-3.98 + 2.48 * i, 2.153, -1.649, 0.397, 4.306, 0.427, teal)
    nearbyMotion(
      m,
      38,
      gear,
      (q) => clockwork(q, 1.062, i % 2 ? brass : teal),
      (o, s) => {
        o.rotation.z =
          (i % 2 ? 1 : -1) * (s.slow ? 0 : s.t * 0.542 + Math.PI * 2 * smooth(0, 4, s.age('bayToy')))
      }
    )
  }
  p.solid(0, 0.714, 0, 10.82, 1.371, 1.792, teal)
  for (let i = -18; i <= 18; i++) p.box(i * 0.288, 1.415, 0, 0.241, 0.123, 1.698, midnight)
  const panel = p.at(0, 0, 1.177)
  panel.solid(0, 0.693, 0, 1.439, 1.386, 0.651, brass)
  panel.cube(0, 1.423, 0, 0.295, 0xffb055, LIGHT)
  interact(panel, 'bayToy', 0, 1.418, 0.297)
  for (const k of [0, 1]) {
    const q = p.at(0, 1.528, 0)
    nearbyMotion(
      m,
      38,
      q,
      (a) => {
        a.box(0, 0.084, 0, 1.057, 0.172, 1.069, cherry)
        if (k) a.glyph(star, 0, 0.784, 0, 0.159, 0.348, gold, LIGHT)
        else {
          a.cube(0, 0.544, 0, 0.768, cream)
          for (const side of [-1, 1]) {
            a.box(side * 0.224, 1.16, 0, 0.207, 0.691, 0.16, cream)
            a.box(side * 0.224, 1.16, 0.077, 0.12, 0.539, 0.06, pink)
            a.cube(side * 0.158, 0.639, 0.392, 0.078, midnight)
          }
          a.cube(0, 0.476, 0.396, 0.095, pink)
        }
      },
      (o, s) => {
        o.visible = s.count('bayToy') % 2 !== k
        const u = s.slow ? 1 : smooth(0, 3.42, s.age('bayToy'))
        o.position.z = q.z - q.s * (u * 8.96 - 4.48)
        o.rotation.y = q.angle + Math.PI * 2 * u
      }
    )
  }
}
function train(m: Motion, p: Part) {
  // One elevated shuttle runs over the maker street. Its viaduct stays
  // clear of the front doors, and of both cross-town routes below it.
  const viaduct = p.at(34.4, 0, 72.5)
  for (const k of [-1, 1]) viaduct.solid(k * 0.686, 6.08, 0, 0.154, 0.327, 55, midnight, BEAM)
  for (let i = -39; i <= 39; i++) viaduct.solid(0, 5.783, i * 0.69, 1.985, 0.206, 0.362, oak, WOOD)
  for (const i of [-25, -17, -7, 4, 10, 19, 26]) {
    const post = viaduct.at(0, 0, i)
    column(post, 5.582, teal, 0.362)
    post.solid(0, 5.431, 0, 2.612, 0.487, 0.519, brass)
    post.light(0, 4.87, 0, 6.21, 1.232)
  }
  const track = viaduct.at(0, 6.365, 0)
  m.moving(
    track,
    (q) => {
      for (let j = -1; j <= 1; j++) {
        const car = q.at(0, 0, j * 2.624)
        car.box(0, 0.282, 0, 1.579, 0.384, 2.452, teal)
        car.box(0, 1.137, 0, 1.449, 1.332, 2.259, j ? cherry : teal)
        for (const side of [-1, 1]) {
          const door = car.at(side * 0.726, 1.218, 0, side * R)
          for (let k = -1; k <= 1; k++) door.box(k * 0.666, 0, 0, 0.505, 0.739, 0.084, 0xffcf74, LIGHT)
          for (const k of [-1, 1]) car.cube(side * 0.728, 0.139, k * 0.73, 0.422, midnight)
        }
        car.box(0, 1.844, 0, 1.674, 0.22, 2.433, cream)
        if (j) {
          car.box(0, 1.181, j * 1.134, 1.21, 0.755, 0.074, 0xffbd55, LIGHT)
          car.cube(0, 0.54, j * 1.15, 0.232, gold, LIGHT)
        }
      }
    },
    (o, s) => {
      o.position.z = track.z + (s.slow ? 0 : 22.421 * Math.cos(s.t * 0.271))
    }
  )
}
export function canalDistrict(m: Motion, p: Part) {
  restaurant(m, p.at(45.4, 0, 29.4, -R))
  cafe(p.at(40.86, 0, 38.227, R), 'Port')
  for (const [i, z] of [31.635, 35.744, 43.582].entries()) stall(m, p.at(36.18, 0, z, -R), i)
  for (const z of [48, 65, 73]) {
    bench(p.at(32.177, 0, z, R), 'Quay' + z)
    lamp(p.at(32.129, 0, z + 1.854))
  }
  for (const z of [28.461, 34.5, 40.858]) {
    for (const x of [31.44, 36.425]) column(p.at(x, 0, z), 4.454, cherry, 0.141)
    festoon(p.at(31.44, 4.278, z), 4.984, 9, 0.255, true)
    for (const i of [-1, 1]) pendant(p.at(33.934 + i * 1.639, 4.135, z), 0.252, 0xff4e42, 4.414)
  }
  mill(m, p)
  floatingLights(m, p)
  factory(m, p.at(44.4, 0, 96.6, -R))
  train(m, p)
}
