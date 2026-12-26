import * as T from 'three'
import {
  type Part,
  BEAM,
  WOOD,
  LIGHT,
  SOFT,
  SNOW,
  cream,
  oak,
  walnut,
  gold,
  snow,
  star,
  R,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { bench, festoon, lantern } from './props.ts'
import { year } from './festive.ts'
import {
  brass,
  cherry,
  teal,
  midnight,
  flight,
  door,
  pane,
  pendant,
  railing,
  lamp,
  nearbyMotion,
} from './bay-kit.ts'
import { tideActivities } from './tide-plan.ts'
import { smooth } from './rules.ts'

export function tideAction(p: Part, key: string, x: number, y: number, z: number, range = 2.34) {
  p.action(key, tideActivities[key][0], x, y, z, range)
}
function lifeRing(p: Part, r: number) {
  for (let j = 0; j < 16; j++) {
    const angle = (j * Math.PI) / 8
    p.box(
      r * Math.sin(angle),
      r * Math.cos(angle),
      0,
      0.464 * r,
      0.464 * r,
      0.34 * r,
      j % 4 <= 1 ? 0xef4a44 : cream,
      SOFT
    )
  }
  p.box(0, 1.183 * r, 0, r * 0.447, 0.148 * r, 0.452 * r, brass)
}
function pier(q: Part, width: number, depth: number) {
  q.solid(0, -0.214, 0, width, 0.428, depth, 0x77444a, WOOD)
  const n = Math.ceil(depth / 0.5)
  for (let i = 0; i < n; i++) {
    const z = ((i + 0.5) / n - 0.5) * depth
    q.box(
      0,
      -0.018,
      z,
      width - 0.022,
      0.051,
      depth / n - 0.015,
      i % 4 === 0 ? 0xd29567 : i % 2 ? 0xb17655 : 0xc78a5e,
      WOOD
    )
    if (i % 4 === 1)
      for (const s of [-1, 1])
        q.box(s * (width * 0.5 - 0.469), 0.004, z, 0.228, 0.026, 0.113, 0xffc979, LIGHT)
  }
  for (const s of [-1, 1]) {
    q.box(s * (width * 0.5 - 0.26), -0.236, 0, 0.28, 0.217, depth, teal)
    for (let i = 0; i < Math.floor(depth / 8); i++) {
      const z = ((i + 0.5) / Math.floor(depth / 8) - 0.5) * depth
      const pile = q.at(s * (width * 0.5 - 0.392), 0, z)
      pile.solid(0, -6.14, 0, 0.497, 11.72, 0.513, 0x567285, BEAM)
      for (const y of [-0.631, -9.723]) pile.solid(0, y, 0, 0.669, 0.304, 0.683, brass)
      pile.box(0, -9.921, 0, 0.672, 0.094, 0.684, 0x8aecfe, LIGHT)
      pile.light(0, -9.746, 0, 5.102, 1.324)
    }
  }
}
function guard(p: Part, x0: number, z0: number, x1: number, z1: number, high = false) {
  const len = Math.hypot(x1 - x0, z1 - z0)
  const q = p.at((x0 + x1) * 0.5, 0, (z0 + z1) * 0.5, Math.atan2(z0 - z1, x1 - x0))
  // At the shoreline the town already owns the corner post. Recess the
  // wooden rails past its crossbar, keeping the guard continuous for feet.
  railing(q, len, teal, true, high ? 1.742 : 1.156, z0 === 117 ? 0.135 : 0)
  const n = Math.ceil(len / 4.9)
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * len
    q.box(x, 0.791, 0, 0.325, 0.472, 0.201, cherry, SOFT)
    q.cube(x, 0.804, 0, 0.216, 0xffc86c, LIGHT)
    if (i % 2 === 0) q.light(x, 1.172, 0, 5.66, 1.369)
  }
}
export function piers(p: Part) {
  // Leave openings in both faces of every intersection. The shore end is
  // protected by higher rails until the continuous seabed starts below.
  pier(p.at(-18, 0, 127), 4.5, 20)
  pier(p.at(-25.125, 0, 129, R), 4.597, 9.75)
  guard(p, -15.826, 117, -15.826, 137, true)
  guard(p, -20.174, 117, -20.174, 126.747, true)
  guard(p, -20.174, 131.248, -20.174, 137)
  for (const z of [126.757, 131.243]) guard(p, -30, z, -20.174, z)
  for (const z of [124.616, 135.249]) lamp(p.at(-15.924, 0, z))
  pier(p.at(23, 0, 150), 6, 66)
  for (const z of [141, 180]) {
    pier(p.at(40.5, 0, z, R), 6, 29)
    for (const side of [-1, 1]) {
      guard(p, 25.93, z + side * 2.928, 55, z + side * 2.928)
      for (const x of [29.141, 41.04, 52.376]) lamp(p.at(x, 0, z + side * 2.851), side > 0 ? cherry : teal)
    }
  }
  pier(p.at(27.7, 0, 156, R), 4.42, 3.4)
  for (const z of [153.861, 158.139]) guard(p, 25.93, z, 29.4, z)
  guard(p, 20.077, 117, 20.077, 125, true)
  guard(p, 20.077, 125, 20.077, 169.748)
  guard(p, 20.077, 174.251, 20.077, 182.928)
  guard(p, 20.077, 182.928, 25.93, 182.928)
  for (const [a, b] of [
    [117, 138.07],
    [143.93, 153.861],
    [158.139, 177.07],
  ])
    guard(p, 25.93, a, 25.93, b, a === 117)
  for (const z of [122.34, 132.71, 148.633, 164.73, 175.467]) {
    for (const k of [-1, 1]) lamp(p.at(23 + k * 2.899, 0, z))
    festoon(p.at(20.105, 3.63, z), 5.79, 11, 0.495, true)
  }
}

// The lantern room uses one feathered cone for the rotating light. The
// opposite end fades to zero before the viewer reaches its rim.
function beam(m: Motion, p: Part) {
  const geo = new T.CylinderGeometry(0.293, 3.46, 24, 16, 1, true)
  geo.translate(0, -12, 0).rotateX(-R)
  const material = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(0xffdc90) }, power: { value: 0.11 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `varying float fade;
     void main(){
       fade=1.-smoothstep(1.,24.,position.z);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
     }`,
    fragmentShader: `varying float fade;
     uniform vec3 tint; uniform float power;
     void main(){ gl_FragColor=vec4(tint,fade*power); }`,
  })
  material.forceSinglePass = true
  const ray = new T.Mesh(geo, material)
  ray.position.set(p.x, p.y, p.z)
  m.scene.add(ray)
  m.updates.push((s) => {
    ray.visible = s.day < 0.93
    ray.rotation.y = s.slow ? 0.47 : s.t * 0.397 + smooth(0, 4, s.age('tideLens')) * Math.PI * 2
    material.uniforms.tint.value.set(s.count('tideLens') && !(s.count('tideLens') % 2) ? 0x86dcff : 0xffdc90)
    material.uniforms.power.value = (1 - s.day) * (s.age('tideLens') < 7 ? 0.133 : 0.08)
  })
}
export function lighthouse(m: Motion, world: Part) {
  const p = world.at(-36, 0, 129)
  pier(p, 12, 12)
  for (const z of [-5.925, 5.925]) guard(p, -5.924, z, 5.924, z)
  guard(p, -5.924, -5.924, -5.924, 5.924)
  for (const k of [-1, 1]) guard(p, 5.924, k * 2.237, 5.924, k * 5.924)
  for (let i = 0; i < 4; i++) {
    const q = p.at(0, 0, 0, i * R).at(0, 0, 5.037)
    if (i === 1) door(q, 10.27, 4, 3.311, cream, 3.519)
    else q.solid(0, 2, 0, 10.27, 4, 0.253, cream)
    if (i === 1) {
      for (const k of [-1, 1]) {
        lifeRing(q.at(k * 3.632, 1.843, 0.259), 0.701)
        q.solid(k * 2.66, 3.723, 0.683, 0.144, 0.159, 1.246, teal)
        pendant(q.at(k * 2.66, 3.658, 1.193), 0.169, 0xff6a58)
      }
    }
    q.solid(0, 6, 0, 10.27, 4, 0.253, cherry)
    q.solid(0, 10, 0, 10.27, 4, 0.253, cream)
    for (const y of [3.968, 8.034, 11.794]) {
      q.solid(0, y, 0.081, 10.58, 0.218, 0.517, teal, WOOD)
      q.box(0, y + 0.092, 0.335, 10.57, 0.068, 0.062, 0xffc477, LIGHT)
    }
    for (const k of [-1, 1]) {
      q.box(4.888 * k, 6, 0.191, 0.123, 11.888, 0.091, brass)
      for (const y of [4.843, 6.051, 7.259]) q.glyph(star, k * 3.422, y, 0.172, 0.093, 0.106, 0xffc476, LIGHT)
    }
    for (const y of [2.226, 6.014, 10.043]) {
      if (i === 1 && y < 4) continue
      pane(q.at(0, y, 0.171), 1.795, 2.221)
    }
    q.light(0, 2.491, -0.996, 6.591, 1.816)
    q.light(0, 6.173, -0.851, 5.856, 1.687)
    q.light(0, 9.773, -1.297, 6.143, 1.749)
    const deck = q.at(0, 12, 0.642)
    railing(deck, 11.424, cherry, true)
    pendant(q.at(0, 11.761, 0.895), 0.736, 0xff774d)
    q.box(0, 11.816, 0.497, 0.161, 0.213, 0.944, brass)
  }
  // Three flights turn around the open well. The last one emerges through
  // a real slit in the gallery floor, so the path can be retraced.
  flight(p.at(-3.617, 0, 3.16), 20, 6.131, 2.229, 0.2, 1)
  p.solid(-3.619, 3.846, -3.908, 2.342, 0.308, 1.897, oak, WOOD)
  flight(p.at(-2.449, 4, -3.617, -R), 20, 5.209, 2.271, 0.2, 1)
  p.solid(3.775, 7.842, -3.613, 2.136, 0.316, 2.402, oak, WOOD)
  flight(p.at(3.663, 8, -2.416, Math.PI), 20, 5.435, 2.182, 0.2, 1)
  p.solid(-1.621, 11.836, 0, 8.281, 0.328, 11.528, teal, WOOD)
  p.solid(5.272, 11.836, 0, 0.981, 0.328, 11.528, teal, WOOD)
  p.solid(3.648, 11.836, 4.404, 2.289, 0.328, 2.772, teal, WOOD)
  p.solid(3.648, 11.836, -4.518, 2.289, 0.328, 2.492, teal, WOOD)
  railing(p.at(2.522, 12, -0.129, R), 6.272)
  railing(p.at(3.661, 12, -3.253), 2.291)
  for (const y of [3.906, 8.011, 11.586]) {
    for (const k of [-1, 1]) pendant(p.at(k * 1.36, y, -1.293), 0.482, 0xffcb6c)
    p.solid(0, y, -1.293, 3.118, 0.154, 0.192, brass)
  }
  const desk = p.at(0.653, 0, 2.238)
  desk.solid(0, 0.532, 0, 2.681, 1.064, 1.133, oak, WOOD)
  desk.solid(0, 1.069, 0, 2.805, 0.158, 1.188, cream)
  lantern(desk.at(-1.072, 1.159, 0), 0.733)
  for (const k of [-1, 1]) {
    desk.box(k * 0.309, 1.197, 0, 0.611, 0.131, 0.823, cherry, SOFT)
    desk.box(k * 0.309, 1.27, 0, 0.576, 0.073, 0.776, cream)
    for (let j = -2; j <= 2; j++) desk.box(k * 0.305, 1.311, j * 0.137, 0.416, 0.013, 0.027, midnight)
  }
  tideAction(desk, 'tideLog', 0, 1.31, 0)
  nearbyMotion(
    m,
    36,
    desk.at(0, 1.326, 0),
    (q) => {
      for (const k of [-1, 1]) q.box(k * 0.345, 0.412, 0, 0.684, 0.837, 0.068, cream, SOFT)
      for (let i = -4; i <= 4; i++)
        q.cube(i * 0.135, 0.372 + 0.137 * Math.sin(0.791 * i), -0.045, 0.059, teal)
      q.glyph(star, -0.483, 0.564, -0.08, 0.056, 0.042, 0xff805f, LIGHT)
    },
    (o, s) => {
      const age = s.age('tideLog')
      o.visible = age < 9
      o.rotation.x = s.slow ? 0 : (1 - smooth(0, 0.76, age)) * 1.431
    }
  )
  const lens = p.at(-0.55, 12, 0)
  lens.solid(0, 0.345, 0, 3.78, 0.69, 3.783, cherry)
  lens.solid(0, 0.743, 0, 3.937, 0.192, 3.928, brass)
  lens.solid(0, 1.949, 0, 2.461, 2.296, 2.484, 0xffde99, LIGHT)
  for (let i = 0; i < 8; i++) {
    const q = lens.at(0, 0, 0, (i * Math.PI) / 4)
    q.solid(0, 1.981, 1.889, 0.162, 2.501, 0.174, teal, BEAM)
    q.solid(0, 1.961, 1.379, 0.732, 1.991, 0.159, 0xffb74a, LIGHT)
  }
  for (let i = 0; i < 6; i++) {
    const w = 4.966 - i * 0.807
    lens.solid(0, 3.251 + i * 0.351, 0, w, 0.358, w, i % 2 ? cherry : teal)
    lens.box(0, 3.424 + i * 0.351, 0, w + 0.051, 0.095, w + 0.051, snow, SNOW)
  }
  lens.glyph(star, 0, 5.838, 0, 0.238, 0.194, gold, LIGHT)
  lens.block(0, 0, 1.741, 0.202, 6.731, 5.013)
  lens.glow(0, 1.881, 0, 8.731, 0.635, 0xffcf71)
  lens.light(0, 1.861, 0, 9.537, 2.948)
  lens.solid(0, 1.014, -2.098, 1.089, 0.187, 0.517, brass)
  lens.cube(0, 1.196, -2.097, 0.278, 0xffdb82, LIGHT)
  tideAction(lens, 'tideLens', 0, 1.291, -2.171)
  beam(m, lens.at(0, 2.207, 0))
}

// Fixed sailing ship. A narrow companionway on the starboard side leads
// from the bow to the wheel above the walk-in cabin.
export function ship(m: Motion, world: Part) {
  const p = world.at(35, 0, 156)
  for (let i = 0; i < 23; i++) {
    const z = 9.5 - i,
      half = 5.6 - 0.091 * Math.max(0, i - 15) ** 2
    p.box(0, -0.238, z, 2 * half, 0.476, 1, i % 2 ? 0xb9754b : 0xc48a57, WOOD)
    p.block(0, z, 2 * half, 1.002, 0, -0.476)
    for (let j = 0; j < 4; j++) {
      const width = half * (2 - j * 0.354)
      p.solid(0, -0.81 - j * 0.756, z, width, 0.771, 1, j === 1 ? 0xc74845 : 0x75414a, WOOD)
    }
    for (const k of [-1, 1]) {
      const x = k * (half - 0.114)
      if (k < 0 && Math.abs(z) < 2.2) continue
      p.solid(x, 0.56, z, 0.234, 1.12, 1.011, teal)
      p.box(x, 1.141, z, 0.276, 0.094, 1.032, cream)
      if (i % 2 === 0) {
        p.cube(x, 1.279, z, 0.207, 0xffc673, LIGHT)
        p.light(x, 1.274, z, 4.66, 1.249)
      }
      if (i < 16 && i % 3 === 0) {
        const port = p.at(k * 4.667, -1.624, z, k * R)
        port.solid(0, 0, 0, 0.729, 0.719, 0.227, brass)
        port.box(0, 0, 0.119, 0.477, 0.469, 0.084, 0xffc37b, LIGHT)
        port.glow(0, 0, 0.189, 1.611, 0.39)
      }
    }
  }
  guard(p, -5.483, 9.912, 5.483, 9.912)
  guard(p, -1.103, -12.91, 1.103, -12.91)
  const cabin = p.at(-0.643, 0, 5.914)
  door(cabin.at(0, 0, -3.312, Math.PI), 8.174, 4.2, 2.966, cream, 3.227)
  cabin.solid(0, 2.1, 3.312, 8.18, 4.2, 0.238, cream)
  for (const k of [-1, 1]) {
    const wall = cabin.at(k * 3.957, 0, 0, k * R)
    wall.solid(0, 2.1, 0, 6.591, 4.2, 0.253, cream)
    for (const i of [-1, 1]) {
      pane(wall.at(i * 1.539, 2.041, 0.196), 1.981, 2.094)
      pane(wall.at(i * 1.539, 2.041, -0.196, Math.PI), 1.981, 2.094)
    }
    pane(cabin.at(k * 2.736, 2.064, -3.502, Math.PI), 1.714, 2.032)
    pendant(cabin.at(k * 2.352, 3.887, -0.491), 0.357)
  }
  bench(cabin.at(-2.971, 0, 0.848, R), 'Ship')
  const desk = cabin.at(0.733, 0, 1.959, Math.PI)
  desk.solid(0, 0.481, 0, 4.241, 0.962, 1.287, oak, WOOD)
  desk.solid(0, 0.983, 0, 4.45, 0.133, 1.413, brass)
  for (const k of [-1, 1]) lantern(desk.at(k * 1.927, 1.071, 0), 0.674)
  desk.box(0, 1.069, 0, 1.967, 0.052, 1.216, cream)
  for (let i = 0; i < 8; i++) desk.cube(i * 0.214 - 0.884, 1.115, 0.27 * Math.sin(i * 0.821), 0.077, cherry)
  const bottle = desk.at(0.923, 1.106, 0)
  bottle.solid(0, 0.296, 0, 0.424, 0.592, 0.414, 0x7ce6e2, LIGHT)
  bottle.solid(0, 0.697, 0, 0.194, 0.244, 0.207, 0x5aa798)
  bottle.cube(0, 0.873, 0, 0.209, oak)
  bottle.box(0, 0.329, 0.206, 0.313, 0.27, 0.064, cream)
  bottle.glow(0, 0.23, 0, 1.46, 0.297, 0x77e6ce)
  tideAction(bottle, 'tideBottle', 0, 0.488, 0.21)
  // A relief chart on the cabin wall doubles as the bottle's backdrop.
  const chart = cabin.at(0, 2.561, 3.132, Math.PI)
  chart.solid(0, 0, 0, 3.852, 2.118, 0.16, brass)
  chart.box(0, 0, 0.081, 3.702, 1.961, 0.068, midnight)
  for (let j = -8; j <= 8; j++) {
    const r = chart.at(j * 0.201, 0, 0)
    const h = 0.19 + 0.168 * Math.cos(j * 0.818)
    r.box(0, -0.902 + h * 0.5, 0.136, 0.209, h, 0.062, j % 2 ? 0x409ebb : teal)
    if (j % 4 === 0) r.cube(0, 0.591 + 0.237 * Math.cos(j), 0.164, 0.091, cream, LIGHT)
  }
  for (let i = 0; i < 6; i++) {
    chart.box(0, -0.495 + i * 0.071, 0.178, 0.983 + 0.157 * i, 0.076, 0.072, cherry)
    chart.box(0.269 - i * 0.032, 0.032 + i * 0.122, 0.182, 0.487 - 0.073 * i, 0.126, 0.079, cream)
    chart.box(-0.33 + i * 0.038, 0.083 + i * 0.131, 0.182, 0.521 - 0.071 * i, 0.139, 0.075, 0xffac5b)
  }
  chart.box(0, 0.362, 0.179, 0.08, 0.963, 0.087, brass)
  for (const k of [-1, 1]) lifeRing(chart.at(k * 2.938, 0, 0.125), 0.534)
  nearbyMotion(
    m,
    36,
    bottle.at(0, 0.976, 0),
    (q) => {
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3
        q.glyph(
          star,
          0.441 * Math.sin(a),
          0.418 + 0.317 * Math.cos(a),
          0.238 * Math.cos(a),
          0.049,
          0.074,
          i % 2 ? gold : cream,
          LIGHT
        )
      }
    },
    (o, s) => {
      const age = s.age('tideBottle')
      o.visible = age < 12
      if (o.visible) {
        o.scale.setScalar(s.slow ? 1 : 0.013 + 0.987 * smooth(0, 0.637, age))
        o.rotation.y = p.angle + (s.slow ? 0 : age)
        o.position.y = bottle.y + 0.94 + (s.slow ? 0 : 0.183 * Math.sin(age * 3))
      }
    }
  )
  p.solid(0, 4.061, 5.991, 10.791, 0.278, 7.18, oak, WOOD)
  flight(p.at(4.433, 0, -4.822, Math.PI), 21, 7.231, 1.833, 0.2, 1)
  for (const k of [-1, 1]) railing(p.at(k * 5.29, 4.2, 5.987, R), 7.165, cherry)
  railing(p.at(0, 4.2, 9.486), 10.641, cherry)
  railing(p.at(-0.901, 4.2, 2.476), 8.87, cherry)
  const wheel = p.at(-0.374, 4.2, 4.568)
  wheel.solid(0, 0.646, 0, 0.573, 1.292, 0.544, teal)
  wheel.solid(0, 1.322, 0, 0.338, 0.336, 0.951, brass)
  wheel.block(0, 0.38, 1.694, 0.186, 2.249, 0.393)
  tideAction(wheel, 'tideHelm', 0, 1.339, 0.464)
  nearbyMotion(
    m,
    42,
    wheel.at(0, 1.341, 0.394),
    (q) => {
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12,
          x = Math.cos(a),
          y = Math.sin(a)
        q.cube(x * 0.713, y * 0.713, 0, 0.191, walnut)
        if (i % 3 === 0) {
          q.bar(0, 0, 0, x * 0.893, y * 0.893, 0, 0.107, brass)
          q.cube(x * 0.932, y * 0.932, 0, 0.15, cream, LIGHT)
        }
      }
      q.glyph(star, 0, 0, 0.123, 0.071, 0.154, gold, LIGHT)
    },
    (o, s) => {
      o.rotation.z = s.slow
        ? (Math.PI * s.count('tideHelm')) / 8
        : Math.PI * 2 * smooth(0, 2.591, s.age('tideHelm'))
    }
  )
  for (const k of [-1, 1]) lamp(p.at(k * 4.961, 4.201, 8.749), cherry)
  const mast = p.at(-0.255, 0, -5.89)
  mast.solid(0, 6.912, 0, 0.463, 13.824, 0.449, walnut, BEAM)
  for (const j of [2.965, 7.539, 11.786]) {
    mast.solid(0, j, 0, 8.244, 0.237, 0.244, oak, WOOD)
    festoon(mast.at(-4.063, j - 0.175, 0), 8.126, 13, 0.5, true)
  }
  for (const k of [-1, 1]) {
    mast.light(k * 2.576, 4.375, -0.626, 7.115, 1.916)
    mast.light(k * 2.578, 8.811, 0.796, 6.845, 2.198)
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 11; i++) {
      const t = (i + 0.5) / 11,
        w = 7.506 - 0.87 * t - j * 0.956
      mast.solid(
        0,
        3.136 + 4.491 * j + i * 0.371,
        -0.215 - 0.619 * Math.sin(t * Math.PI),
        w,
        0.384,
        0.147,
        i === 0 || i === 10 ? brass : j ? cream : cherry,
        SOFT
      )
    }
  year(mast.at(0, 5.124, -0.975, Math.PI), 0.18)
  year(mast.at(0, 5.124, 0.047), 0.18)
  for (const k of [-1, 1]) mast.glyph(star, k * 1.363, 9.439, -0.991, 0.274, 0.154, 0xff9347, LIGHT)
  mast.cube(0, 13.927, 0, 0.371, gold, LIGHT)
  mast.glow(0, 13.961, 0, 2.611, 0.441)
  m.moving(
    mast.at(0, 12.976, 0),
    (q) => {
      for (let i = 0; i < 8; i++)
        q.box(0.324 + i * 0.346, 0, 0.156 * Math.sin(i), 0.352, 1.325 - 0.131 * i, 0.192, 0xe5425f, LIGHT)
      q.glyph(star, 0.787, 0, -0.242, 0.101, 0.057, cream, LIGHT)
    },
    (o, s) => {
      const age = s.age('tideHelm')
      o.position.y =
        12.823 + (s.slow ? (age < 5 ? 0.871 : 0) : Math.sin(Math.PI * smooth(0, 5.581, age)) * 1.024)
      o.rotation.y = s.slow ? 0 : 0.287 * Math.sin(s.t * 1.632)
    }
  )
  m.moving(
    p.at(0, 1.568, 0),
    (q) => {
      for (let i = -14; i <= 14; i++)
        for (const k of [-1, 1]) q.cube(5.504 * k, 0, i * 0.621, 0.179, i % 2 ? 0xff8d66 : cream, LIGHT)
    },
    (o, s) => {
      o.visible = s.age('tideLens') < 23
    }
  )
}
