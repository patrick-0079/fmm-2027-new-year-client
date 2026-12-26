import { type Part, BEAM, WOOD, LIGHT, SOFT, R, cream, gold, oak, star, snow } from './blocks.ts'
import type { Motion } from './district.ts'
import { bench } from './props.ts'
import {
  board,
  column,
  door,
  flight,
  interact,
  midnight,
  pane,
  pendant,
  railing,
  brass,
  cherry,
  nearbyMotion,
} from './bay-kit.ts'
import { smooth } from './rules.ts'

const pearl = 0xd5e9fa,
  blue = 0x5188ac
function shell(m: Motion, p: Part) {
  // A breaching beluga. Arched back, fin tips, rising tail and luminous
  // eyes are also readable from the library terrace and the causeway.
  p.solid(0, -0.083, 0, 17, 0.258, 20, 0xa66a43, WOOD)
  door(p.at(0, 0, 9.88), 16.997, 9.76, 4.632, pearl, 4.921)
  p.solid(0, 4.88, -9.874, 16.97, 9.76, 0.254, blue)
  for (const side of [-1, 1]) {
    const wall = p.at(side * 8.364, 0, 0, side * R)
    if (side > 0) {
      wall.solid(2.214, 4.88, 0, 15.53, 9.76, 0.246, pearl)
      door(wall.at(-7.76, 0, 0), 4.432, 4.046, 2.491, pearl)
      door(wall.at(-7.76, 4.046, 0), 4.432, 5.714, 2.491, pearl)
    } else wall.solid(0, 4.88, 0, 19.897, 9.76, 0.245, pearl)
    for (let j = -1; j <= 2; j++) pane(wall.at(j * 3.682, 2.72, 0.176), 2.228, 3.639, 0xffc595)
    if (side > 0) wall.solid(2.189, 5.413, 0.121, 15.752, 0.336, 0.37, blue, WOOD)
    else wall.solid(0, 5.413, 0.121, 20.13, 0.336, 0.37, blue, WOOD)
    for (const j of [-1, 0, 1]) {
      const q = wall.at(j * 4.118, 7.911, 0.202)
      pane(q, 2.277, 2.117, 0xffc987)
      q.glyph(star, 0, -1.424, 0.13, 0.101, 0.064, cream, LIGHT)
    }
    for (let j = 0; j < 6; j++) {
      const fin = wall.at(j * 0.5 * side, 5.941 - 0.359 * j, 0.38 + 0.425 * j)
      fin.solid(0, 0, 0, 3.1 - 0.39 * j, 0.612, 0.571, j % 2 ? pearl : snow)
    }
    column(p.at(side * 7.888, 0, 10.036), 9.574, blue, 0.667)
    column(p.at(side * 2.744, 0, 10.084), 5.109, brass, 0.451)
    const eye = p.at(side * 5.376, 7.642, 10.113)
    eye.solid(0, 0, 0, 1.125, 1.436, 0.354, midnight)
    eye.solid(0, 0, 0.014, 1.427, 1.129, 0.356, midnight)
    eye.cube(-side * 0.22, 0.22, 0.19, 0.359, cream, LIGHT)
    eye.solid(0, -1.073, 0.044, 1.754, 0.393, 0.185, 0xee98a3)
    for (let k = 0; k < 4; k++)
      p.solid(side * (1.088 + 1.974 * k), 4.967 + 0.086 * k * k, 10.308, 2.055, 0.441, 0.806, blue, BEAM)
    pane(p.at(side * 5.332, 2.389, 10.039), 3.86, 3.171)
    p.light(side * 5, 5.72, 11.587, 8.22, 2.141)
  }
  for (const k of [-1, 1]) pendant(p.at(5.421 * k, 4.985, 12.048), 0.302, 0xff6c56)
  const awning = p.at(0, 5.184, 11.176)
  awning.solid(0, 0, 0, 11.907, 0.393, 2.813, midnight)
  for (let i = -15; i <= 15; i++) awning.cube(i * 0.376, 0, 1.415, 0.181, i % 2 ? gold : cream, LIGHT)
  board(m, awning.at(0, 0.903, 1.381), '白鲸大剧院', 5.934, cherry)
  for (let j = -9; j <= 9; j++) {
    const a = j * 0.927,
      h = 9.891 + 3.633 * Math.sqrt(1 - (j / 9.77) ** 2)
    p.solid(a, (h + 9.541) / 2, -0.043, 0.931, h - 9.541, 20.186, pearl)
    p.solid(a, h, -0.739, 0.942, 0.304, 21.613, snow)
  }
  for (let i = 0; i < 7; i++) {
    p.solid(0, 10 + i * 0.566, -10.069 - i * 0.343, 3.49 - i * 0.31, 0.771, 1.211, pearl)
    for (const k of [-1, 1]) {
      p.solid(k * (0.63 + i * 0.667), 13.537 + i * 0.37, -12.132, 0.925, 1.462 - i * 0.12, 2.009, blue)
      p.box(k * (0.63 + i * 0.667), 14.168 + i * 0.314, -12.13, 0.946, 0.187, 2.047, cream)
    }
  }
  for (let i = 0; i < 3; i++)
    m.moving(
      p.at(0, 13.949, 5.232),
      (q) => {
        for (let j = 0; j < 10; j++) {
          const a = (j * Math.PI) / 5
          q.box(Math.sin(a), 0, Math.cos(a), 0.137, 0.34, 0.13, 0x92e3ff, LIGHT)
        }
      },
      (o, s) => {
        const r = (i / 3 + (s.slow ? 0 : s.t * 0.512)) % 1
        o.scale.set(0.123 + r * 2.43, 1 - r * 0.68, 0.123 + r * 2.43)
        o.position.y = 13.63 + 10.13 * r - 9.151 * r * r
      }
    )
}

function gallery(m: Motion, p: Part) {
  p.box(0, 0.059, 4.073, 3.162, 0.023, 11.73, cherry, SOFT)
  for (const k of [-1, 1]) {
    p.box(k * 1.389, 0.074, 4.073, 0.058, 0.018, 11.72, gold)
    for (let j = 0; j < 4; j++) {
      const q = p.at(k * 3.527, 0.046, 1.496 + j * 1.935, Math.PI)
      bench(q, 'Beluga' + k + '_' + j)
      q.box(0, 0.565, 0, 2.156, 0.097, 0.676, cherry, SOFT)
      q.box(0, 0.975, -0.223, 2.101, 0.369, 0.167, cherry, SOFT)
    }
    flight(p.at(k * 6.841, 0.046, -0.928, Math.PI), 20, 7.039, 2.236, 0.2, -k, 0x98543f)
    const balcony = p.at(k * 5.526, 4.046, 7.798)
    balcony.solid(0, -0.169, 0, 5.865, 0.338, 3.42, oak, WOOD)
    balcony.solid(-k * 1.312, -0.166, -2.683, 3.171, 0.332, 1.993, oak, WOOD)
    railing(balcony.at(-k * 1.312, 0, -3.611), 3.165, cherry)
    railing(balcony.at(-k * 2.875, 0, -0.882, R), 5.443, cherry)
    bench(balcony.at(-k * 1.217, 0, -1.579, Math.PI), 'Box' + k)
    balcony.light(0, 2.833, 0, 5.954, 2.37)
    board(m, balcony.at(-k * 1.284, -0.499, -3.682, Math.PI), '二楼包厢', 2.422)
    p.light(k * 3.428, 3.379, 4.48, 7.3, 1.617)
    for (const z of [-6.743, -1.296, 3.375]) {
      const sconce = p.at(k * 7.816, 6.679, z, k * R)
      sconce.box(0, 0.072, 0.211, 0.196, 0.162, 0.593, brass)
      pendant(sconce, 0.129, 0xffc768)
      p.light(k * 6.885, 2.726, z, 5.836, 1.83)
    }
    for (let j = 0; j < 8; j++) p.cube(k * 1.582, 0.119, 0.86 + 1.121 * j, 0.127, j % 3 ? gold : cream, LIGHT)
    p.light(k * 2.542, 1.965, 8.131, 5.189, 1.671)
    p.light(k * 2.821, 2.423, -0.471, 5.59, 1.44)
  }
}
function makeup(m: Motion, p: Part) {
  // Dressing room is behind the fixed scenery, reached through a passage
  // on either side of the stage. The mirror bulbs are lit on all qualities.
  p.solid(0, 3.384, -6.363, 11.39, 6.774, 0.246, midnight)
  const vanity = p.at(0, 0, -9.218)
  vanity.solid(0, 0.564, 0, 6.337, 1.128, 1.31, oak, WOOD)
  vanity.solid(0, 1.157, 0, 6.484, 0.148, 1.374, cream)
  for (const k of [-1, 1]) {
    const mirror = vanity.at(1.651 * k, 2.317, -0.227)
    mirror.solid(0, 0, 0, 2.827, 2.206, 0.226, cherry)
    mirror.box(0, 0, 0.124, 2.397, 1.789, 0.087, 0xaed5e7)
    for (const side of [-1, 1]) {
      for (let j = -2; j <= 2; j++) mirror.cube(side * 1.283, j * 0.451, 0.138, 0.154, gold, LIGHT)
      mirror.box(side * 0.352, 0, 0.183, 0.025, 1.467, 0.02, cream)
    }
    mirror.light(0, 0, 1.141, 4.181, 1.587)
    for (let j = -2; j <= 2; j++)
      vanity.solid(
        k * 1.662 + j * 0.341,
        1.347,
        0.325,
        0.183,
        j % 2 ? 0.229 : 0.322,
        0.183,
        j % 2 ? cherry : brass
      )
  }
  board(m, p.at(0, 3.951, -9.362), '后台化妆间', 3.081)
}
function production(m: Motion, p: Part) {
  p.solid(0, 0.451, -4.149, 11.314, 0.914, 4.228, oak, WOOD)
  p.solid(0, 0.922, -4.178, 11.377, 0.064, 4.182, 0xb1504e, SOFT)
  flight(p.at(0, 0.046, -0.41), 4, 1.626, 4.842, 0.216)
  const stage = p.at(0, 0.908, -4.15)
  for (const k of [-1, 1]) {
    column(stage.at(k * 5.31, 0, 1.974), 6.418, cherry, 0.627)
    stage.solid(k * 4.941, 2.873, -1.918, 0.713, 5.698, 0.484, brass)
    for (let i = 0; i < 10; i++)
      stage.box(k * 5.461, i * 0.592 + 0.49, 2.292, 0.129, 0.217, 0.072, gold, LIGHT)
    const curtain = stage.at(k * 4.689, 5.56, -1.539)
    nearbyMotion(
      m,
      46,
      curtain,
      (q) => {
        for (let j = 0; j < 15; j++)
          q.box(
            -k * (0.155 + j * 0.311),
            -2.77,
            0.094 * (j % 2),
            0.335,
            5.546,
            0.201,
            j % 2 ? cherry : 0x872441,
            SOFT
          )
        q.box(-k * 2.323, -5.431, 0.13, 4.673, 0.118, 0.183, brass)
      },
      (o, s) => {
        const u = s.slow ? 1 : smooth(0, 1.441, s.age('bayCurtain'))
        o.scale.x = 1 - 0.834 * (s.count('bayCurtain') % 2 ? u : 1 - u)
      }
    )
  }
  stage.solid(0, 6.216, 1.971, 11.258, 0.742, 0.713, cherry, WOOD)
  for (let i = -7; i <= 7; i++) stage.glyph(star, i * 0.684, 6.172, 2.349, 0.067, 0.071, gold, LIGHT)
  stage.block(0, -1.917, 3.444, 0.22, 4.965, 1.51)
  stage.glyph(star, 0, 3.234, -1.917, 0.492, 0.22, gold, LIGHT)
  for (const [i, color] of [0xffcd7a, 0xff72b9, 0x6eeaff].entries())
    nearbyMotion(
      m,
      46,
      stage,
      (q) => {
        for (let j = -3; j <= 3; j++) {
          q.box(j * 1.322, 5.697, 1.993, 0.602, 0.204, 0.519, color, LIGHT)
          q.box(j * 1.322, 0.048, 0.287, 1.153, 0.036, 2.471, color, LIGHT)
        }
        for (let j = 0; j < 24; j++) {
          const a = (j * Math.PI) / 12
          q.cube(Math.sin(a) * 2.377, 3.221 + Math.cos(a) * 2.213, -1.864, 0.172, color, LIGHT)
        }
      },
      (o, s) => {
        o.visible = s.count('bayLights') % 3 === i
      }
    )
  for (let j = 0; j < 3; j++)
    nearbyMotion(
      m,
      46,
      stage,
      (q) => {
        for (let i = 0; i < 24; i++) {
          const x = Math.sin(i * 2.372) * 4.298
          q.box(
            x,
            Math.sin(i * 5) * 0.717,
            Math.cos(i * 3.18) * 1.345,
            0.082,
            0.242,
            0.039,
            [gold, cream, 0xff8ab2][i % 3],
            LIGHT
          )
        }
      },
      (o, s) => {
        const t = (s.age('bayEncore') - j * 0.713) / 2.154
        o.visible = t >= 0 && t < 1
        if (o.visible) {
          o.position.y = stage.y + 5.621 - 5.21 * t * t
          o.position.x = stage.x + (s.slow ? 0 : 0.414 * Math.sin(t * 14))
          o.scale.y = 0.135 + Math.sin(t * Math.PI)
        }
      }
    )
  for (const [i, id] of ['bayCurtain', 'bayLights', 'bayEncore'].entries()) {
    const control = stage.at([-4.519, 4.5, 4.465][i], 0, [0.893, 0.895, -1.141][i])
    control.solid(0, 0.492, 0, 0.852, 0.987, 0.716, midnight)
    control.solid(0, 1.027, 0, 0.955, 0.167, 0.803, brass)
    control.cube(0, 1.223, 0, 0.261, [0xff5664, 0x78d7ff, gold][i], LIGHT)
    interact(control, id, 0, 1.145, 0.218, 1.849)
  }
  stage.light(0, 3.154, 1.485, 8.922, 2.452)
  for (const k of [-1, 1]) stage.light(k * 4.834, 3.863, 0, 5.7, 1.954)
}
export function theatre(m: Motion, world: Part) {
  const p = world.at(-41, 0, 104, R)
  shell(m, p)
  gallery(m, p)
  production(m, p)
  makeup(m, p)
}
