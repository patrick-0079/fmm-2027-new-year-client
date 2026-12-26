import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import {
  type Part,
  BEAM,
  CHECK,
  LIGHT,
  NEON,
  R,
  SOFT,
  WOOD,
  cream,
  gold,
  heart,
  oak,
  pink,
  pine,
  snow,
  star,
  walnut,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { balloon, lantern, parcel, planter } from './props.ts'
import {
  beacon,
  bow,
  candy,
  honey,
  indigo,
  mint,
  plaque,
  purple,
  railing,
  rope,
  ruby,
  silk,
  stars,
  stationArch,
  tau,
  visibleNear,
  teal,
  violet,
} from './ridge-kit.ts'
import { balloons } from './ridge-events.ts'
import { rink } from './rides.ts'
import { reflectedHero } from './rides-art.ts'
import { tint } from './lighting.ts'

// Sorted centre lines. A branch ends at the axis of the walk it joins.
type Lane = [axis: number, start: number, end: number, width: number, color: number]
const rows: Lane[] = [
  [42, 56.16, 76.72, 2.37, 0xc9a080],
  [61.86, 57, 73.91, 2.17, 0xb29175],
  [74.45, 81.33, 113.025, 2.18, 0x81b2c7],
  [85.1, 98, 124, 2.13, 0xaaa4d4],
  [86, 56, 93, 4.7, 0xd5968a],
  [92.04, 73.91, 95.02, 2.12, 0xb88dbe],
  [107.05, 56, 73.91, 2.72, 0x80b7ce],
]
const columns: Lane[] = [
  [73.91, 61.86, 115.91, 2.44, 0x80b7ce],
  [81.33, 64.73, 86, 2.18, 0x93adb6],
  [95.02, 92.04, 116, 2.17, 0xa79ed5],
]
const rim = 0.165
function tile(p: Part, l: number, r: number, t: number, b: number, color: number) {
  p.box(
    (l + r) / 2,
    0.009,
    (t + b) / 2,
    r - l - 0.028,
    0.052,
    b - t - 0.028,
    color,
    color === honey ? LIGHT : 0
  )
}
function crossing(p: Part, [z, west, east, d, color]: Lane, [x, north, south, w]: Lane) {
  let l = x - w / 2,
    r = x + w / 2,
    t = z - d / 2,
    b = z + d / 2
  // Trim the second border to the first at elbows. Open arms get no curb.
  if (x === west) {
    tile(p, l, l + rim, t, b, cream)
    l += rim
  } else if (x === east) {
    tile(p, r - rim, r, t, b, cream)
    r -= rim
  }
  if (z === north) {
    tile(p, l, r, t, t + rim, cream)
    t += rim
  } else if (z === south) {
    tile(p, l, r, b - rim, b, cream)
    b -= rim
  }
  // Cut the four-pointed brass star into the paving itself. No decals.
  const s = Math.min(w, d) * 0.093
  tile(p, l, r, t, z - 2.5 * s, tint(color, 1.14))
  tile(p, l, r, z + 2.5 * s, b, tint(color, 1.14))
  for (let i = -2; i <= 2; i++) {
    const reach = s * (i === 0 ? 2.5 : 1.5 - Math.abs(i) * 0.5)
    const a = z + (i - 0.5) * s,
      end = a + s
    tile(p, l, x - reach, a, end, color)
    tile(p, x - reach, x + reach, a, end, honey)
    tile(p, x + reach, r, a, end, color)
  }
}
function pave(p: Part, road: Lane, others: Lane[], horizontal: boolean) {
  const [axis, start, end, width, color] = road
  const lane = horizontal ? p.at(0, 0, axis, R) : p.at(axis, 0, 0)
  const half = width / 2
  let cursor = start
  function stretch(to: number) {
    if (to <= cursor) return
    const n = Math.max(1, Math.round((to - cursor) * 0.79))
    const step = (to - cursor) / n
    for (let i = 0; i < n; i++) {
      const a = cursor + i * step,
        b = a + step
      const border = i % 4 ? cream : honey
      tile(lane, -half, -half + rim, a, b, border)
      tile(lane, -half + rim, half - rim, a, b, tint(color, i % 2 ? 1.14 : 1.25))
      tile(lane, half - rim, half, a, b, border)
    }
  }
  // Both streets stop at the edge of each junction. Only one builds it.
  for (const other of others) {
    const [at, from, to, w] = other
    if (at < start || at > end || axis < from || axis > to) continue
    stretch(at - w / 2)
    if (horizontal) crossing(p, road, other)
    cursor = at + w / 2
  }
  stretch(end)
}
function lanes(p: Part) {
  if (!p.world.skipGeometry) {
    for (const row of rows) pave(p, row, columns, true)
    for (const column of columns) pave(p, column, rows, false)
  }
  for (const [x, z] of [
    [64.6, 82.68],
    [64.6, 89.3],
    [74.53, 82.86],
    [74.53, 89.1],
    [88, 82.53],
    [88, 89.38],
    [71, 89.56],
    [72.48, 106.74],
    [75.58, 113],
    [93.32, 116],
    [97, 91],
    [120.95, 114],
    [65.28, 63.7],
    [81, 64.84],
  ])
    beacon(p.at(x, 0, z), 2.71)
}

function boxOffice(m: Motion) {
  const gate = m.b.root.at(58.72, 0, 86, -R)
  stationArch(m, gate, '星轨游乐园', 7.56, ruby, 4.94)
  for (const side of [-1, 1]) {
    const q = gate.at(3.79 * side, 0, 0)
    q.solid(0, 1.36, 0, 0.859, 2.72, 0.834, indigo)
    q.box(0, 2.68, 0, 0.931, 0.225, 0.923, honey, NEON)
    q.box(0, 3.71, 0, 0.59, 2, 0.61, pink)
    q.solid(0, 4.81, 0, 1.164, 0.236, 1.183, gold)
    for (let j = 0; j < 5; j++) {
      const w = 1.83 - j * 0.336
      q.box(0, 5.091 + j * 0.278, 0, w, 0.31, w, j % 2 ? cream : ruby, SOFT)
    }
    q.box(0, 6.98, 0, 0.094, 1.66, 0.096, gold)
    q.box(side * 0.485, 7.49, 0, 1.034, 0.66, 0.106, side > 0 ? teal : ruby)
    q.glyph(star, side * 0.485, 7.51, 0.077, 0.071, 0.051, honey, LIGHT)
    q.glyph(heart, 0, 1.56, 0.461, 0.114, 0.079, pink, LIGHT)
  }
  rope(gate.at(0, 4.76, 0.05), 6.82, 0.907, true)
  for (const side of [-1, 1]) {
    silk(gate.at(side * 2.638, 3.716, 0.08), 1.13, 0.469)
    bow(gate.at(side * 3.787, 2.794, 0.572), 1.47)
  }
  // Suspended light swags do not obstruct the launch pads on the long avenue.
  for (const x of [65.11, 74.45, 87.83]) {
    const q = m.b.root.at(x, 0, 86, R)
    for (const side of [-1, 1]) q.solid(side * 3.08, 1.98, 0, 0.1, 3.96, 0.116, teal, BEAM)
    rope(q.at(0, 3.958, 0), 6.26, 0.826, true)
    for (const side of [-1, 1]) silk(q.at(side * 2.29, 2.931, 0), 0.718, 0.439)
  }
  const p = m.b.root.at(62.57, 0, 82.02)
  p.solid(0, 0.625, 0, 3.84, 1.25, 1.85, teal, WOOD)
  p.box(0, 1.27, 0, 4.18, 0.139, 2.07, cream)
  p.solid(0, 2.31, -0.819, 3.7, 2.14, 0.136, teal)
  for (const side of [-1, 1]) {
    p.solid(1.81 * side, 2.23, 0.89, 0.195, 1.992, 0.194, walnut, BEAM)
    lantern(p.at(1.438 * side, 1.33, 0.654), 0.676)
    bow(p.at(1.816 * side, 2.723, 1.049), 0.719)
  }
  p.block(0, 0.024, 4.243, 2.24, 3.478, 3.26)
  for (let j = -5; j <= 5; j++) {
    p.box(j * 0.387, 3.361, 0, 0.382, 0.208, 2.24, j % 2 ? cream : ruby)
    p.box(j * 0.387, 3.104, 1.043, 0.382, 0.334, 0.179, j % 2 ? cream : ruby)
  }
  plaque(m, p.at(0, 3.57, 1.27), '星星票亭', 2.635, ruby)
  p.action('ridgeTicket', '领取星星票', 0, 1.55, 1.037, 2.37)
  p.solid(0, 1.564, 0.47, 0.781, 0.47, 0.679, indigo)
  p.box(0, 1.634, 0.885, 0.439, 0.093, 0.273, honey, LIGHT)
  // A little fox attendant stamps the ticket, then waves it over the counter.
  p.box(0, 1.967, -0.19, 0.714, 0.856, 0.544, pink, SOFT)
  p.box(0, 2.06, 0.088, 0.62, 0.224, 0.092, cream, SOFT)
  p.cube(0, 2.105, 0.122, 0.109, indigo)
  for (const s of [-1, 1]) {
    p.cube(s * 0.201, 2.234, 0.108, 0.084, indigo)
    p.cube(s * 0.254, 2.439, -0.148, 0.197, pink, SOFT)
  }
  m.moving(
    p.at(0.56, 1.629, 0.342),
    (q) => {
      q.box(0, 0, 0, 0.25, 0.24, 0.481, pink)
      q.box(0, 0.25, 0.27, 0.48, 0.36, 0.063, honey, LIGHT)
      q.glyph(star, 0, 0.254, 0.32, 0.039, 0.051, ruby)
    },
    (mesh, s) => {
      if (!visibleNear(mesh, s, 36)) return
      const age = s.age('ridgeTicket')
      const progress = age < 3 ? Math.sin((age * Math.PI) / 3) : 0
      mesh.position.y = 1.629 + 0.702 * progress
      mesh.rotation.z = s.slow ? 0 : progress * Math.sin(age * 8) * 0.43
    }
  )
  planter(p.at(-1.42, 0, 1.1), 0.84)
}

function shooting(m: Motion) {
  const p = m.b.root.at(76, 0, 76.4)
  p.solid(0, 1.97, -0.86, 10.51, 3.94, 0.217, indigo)
  p.box(0, 0.393, -0.039, 10.391, 0.78, 0.84, ruby, CHECK)
  p.block(0, 0, 10.44, 0.94, 0.792)
  p.box(0, 0.818, 0, 10.54, 0.12, 0.98, cream)
  for (const side of [-1, 1]) {
    p.solid(5.131 * side, 1.958, 0, 0.187, 3.914, 0.982, teal, BEAM)
    p.light(4.15 * side, 2.47, 0.69, 5.66, 3.76)
  }
  p.block(0, 0.024, 10.83, 2.44, 4.078, 3.544)
  for (let j = -9; j <= 9; j++) p.box(j * 0.57, 3.81, 0.024, 0.569, 0.526, 2.44, j % 2 ? ruby : cream)
  plaque(m, p.at(0, 4.087, 1.336), '星糖射击', 2.93)
  p.action('ridgeRange', '取雪球 · 重开星糖射击', 0, 1, 4.6, 1.88)
  p.light(0, 2.51, 1.26, 5.62, 3.39)
  stars(p.at(0, 0.08, 4.6), 1.01)
  for (const side of [-1, 1]) {
    p.solid(1.41 * side, 0.478, 4.64, 0.73, 0.956, 0.74, pine, WOOD)
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) p.cube(1.41 * side + 0.143 * dx, 1.05, 4.64 + 0.138 * dz, 0.244, snow, SOFT)
    p.cube(1.41 * side, 1.227, 4.64, 0.24, snow, SOFT)
  }
  for (let i = 0; i < balloons.length; i++) {
    const id = balloons[i]
    const q = p.at(i * 2 - 4, i % 2 ? 2.35 : 1.65, 0)
    q.block(0, 0, 0.88, 0.74, 0.525, -0.525, false).impact = id
    m.moving(
      q,
      (r) => balloon(r, candy[i], 1.24, i % 2 ? 0.98 : 0.34),
      (mesh, s) => {
        if (!visibleNear(mesh, s, 48)) return
        mesh.visible = !s.count(id)
        mesh.rotation.z = s.slow ? 0 : 0.052 * Math.sin(s.t * 2 + i)
      }
    )
    m.moving(
      q,
      (r) => {
        r.box(0, 0, 0, 0.457, 0.457, 0.426, candy[i], NEON)
        r.box(0, 0, 0, 0.163, 0.47, 0.436, cream)
        for (const side of [-1, 1]) r.cube(side * 0.397, 0, 0, 0.261, candy[i], LIGHT)
      },
      (mesh, s) => {
        if (!visibleNear(mesh, s, 48)) return
        mesh.visible = !!s.count(id)
        const age = Math.min(s.age(id), 1)
        mesh.position.y = q.y + (s.slow ? 0 : Math.sin(age * Math.PI) * 0.52)
        mesh.rotation.z = s.slow ? 0 : age * tau
      }
    )
  }
  m.moving(
    p,
    (q) => {
      for (let i = 0; i < 54; i++)
        q.cube(
          q.rnd() * 9.49 - 4.74,
          2.51 + q.rnd() * 2.81,
          0.6 + q.rnd() * 1.39,
          0.096 + q.rnd() * 0.072,
          candy[i % 5],
          LIGHT
        )
    },
    (mesh, s) => {
      const age = s.age('ridgePerfect')
      mesh.visible = age < 2.94
      mesh.position.y = mesh.visible && !s.slow ? 0.947 * age - 0.68 * age * age : 0
    }
  )
}

function bumperArena(m: Motion) {
  const p = m.b.root
  const { left, right, back, front } = rink
  const cx = (left + right) / 2,
    cz = (front + back) / 2
  const w = right - left,
    d = front - back
  const q = p.at(cx, 0, cz)
  q.box(0, 0.032, 0, w, 0.119, d, indigo)
  for (let j = 0; j < 8; j++)
    for (let k = 0; k < 9; k++) {
      q.box(
        ((j - 3.5) * w) / 8,
        0.104,
        ((k - 4) * d) / 9,
        w / 8 - 0.044,
        0.035,
        d / 9 - 0.043,
        (j + k) % 2 ? teal : purple,
        CHECK
      )
    }
  for (const s of [-1, 1]) {
    railing(q.at((w / 2) * s, 0, 0, R), d, 1.68, indigo, mint)
    railing(q.at(0, 0, (d / 2) * s), w, 1.68, indigo, pink)
    for (const t of [-1, 1]) {
      const r = q.at((s * w) / 2, 0, (t * d) / 2)
      beacon(r, 4.05, honey)
      if (t > 0) rope(r.at(0, 4.14, -d / 2, R), d, 0.58, true)
      if (s > 0) rope(r.at(-w / 2, 4.14, 0), w, 0.71, true)
    }
    for (let j = 0; j < 10; j++) {
      q.box((w / 2) * s, 0.592, ((j - 4.5) * d) / 10, 0.36, 1.184, d / 10 - 0.044, j % 2 ? teal : ruby, SOFT)
      q.box(((j - 4.5) * w) / 10, 0.592, (d / 2) * s, w / 10 - 0.044, 1.184, 0.36, j % 2 ? teal : ruby, SOFT)
    }
  }
  plaque(m, p.at(80.56, 1.892, 94.71, Math.PI), '星糖碰碰车', 3.542, indigo)
}

// A hand-authored five-by-five maze. Edges open toward the next room;
// only the last mirror is intact visually but allows a player to walk through.
const mazeDoors = [
  'ES',
  'E',
  'S',
  'ES',
  'S',
  'S',
  'ES',
  'E',
  'S',
  'S',
  'E',
  'S',
  'ES',
  '',
  'S',
  'ES',
  'E',
  'S',
  'ES',
  '',
  'E',
  '',
  'E',
  'E',
  '',
]
type MirrorFace = { x: number; z: number; angle: number; width: number }

function mirrors(m: Motion) {
  const p = m.b.root
  const panels: MirrorFace[] = []
  const wall = (x: number, z: number, width: number, angle = 0, secret = false) => {
    const q = p.at(x, 0, z, angle)
    if (!secret) q.block(0, 0, width, 0.162, 3.58, 0)
    q.solid(0, 0.094, 0, width, 0.188, 0.172, indigo)
    q.solid(0, 3.25, 0, width, 0.591, 0.175, indigo)
    for (const side of [-1, 1]) {
      q.box(side * (width / 2 - 0.07), 1.734, 0, 0.146, 3.466, 0.184, teal)
      q.box(side * (width / 2 - 0.067), 1.634, 0, 0.05, 2.736, 0.211, side === 1 ? mint : violet, NEON)
    }
    if (!secret) {
      q.box(0, 1.64, 0, width - 0.205, 2.665, 0.122, 0x609fb0)
      for (const s of [-1, 1]) {
        panels.push({
          x: x + s * 0.081 * Math.sin(angle),
          z: z + s * 0.081 * Math.cos(angle),
          angle: s > 0 ? angle : angle + Math.PI,
          width: width - 0.24,
        })
        for (let j = 0; j < 7; j++)
          q.box(-0.64 + j * 0.15, 0.826 + j * 0.21, 0.068 * s, 0.283, 0.184, 0.018, 0xa8c8df)
      }
    } else {
      m.moving(
        q,
        (r) => {
          r.box(0, 1.64, 0, width - 0.207, 2.682, 0.132, 0x609fb0)
          r.glyph(star, 0, 1.494, -0.093, 0.147, 0.074, honey, LIGHT)
        },
        (mesh, s) => {
          const distance = Math.hypot(x - s.x, z - s.z)
          const open = s.age('ridgeMirror') < 7 || distance < 1.22
          mesh.position.y += ((open ? 2.99 : 0) - mesh.position.y) * (s.slow ? 1 : 1 - Math.exp(-8.8 * s.dt))
          mesh.visible = mesh.position.y < 2.69
        }
      )
      q.action('ridgeMirror', '推开星星背后的出口', 0, 1.1, -0.69, 1.16)
    }
  }
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 5; i++) {
      const x = 60.3 + i * 2.6,
        z = 93.66 + j * 2.48
      const doors = mazeDoors[i + 5 * j]
      if (i === 0) wall(59, z, 2.48, R)
      if (j === 0 && i > 0) wall(x, 92.42, 2.6)
      if (!doors.includes('E')) wall(x + 1.3, z, 2.48, R, j === 4 && i === 4)
      if (!doors.includes('S')) wall(x, z + 1.24, 2.6)
      p.box(x, 0.033, z, 2.58, 0.066, 2.461, (i + j) % 2 ? 0x477898 : 0x485680)
      const odd = (i + j) % 2 === 0
      p.box(x, 3.24, z, 0.476, 0.17, 0.498, odd ? mint : honey, NEON)
      p.light(x, 2.65, z, 5.17, 2.59)
      if (odd) p.glow(x, 3.11, z, 1.65, 0.276, mint)
      else p.box(x, 0.077, z, 0.29, 0.018, 0.29, 0x82c8c1, LIGHT, Math.PI / 4)
    }
  p.solid(65.5, 3.554, 98.62, 13.4, 0.256, 12.782, teal)
  p.box(65.5, 3.72, 98.62, 13.49, 0.109, 12.86, snow)
  plaque(m, p.at(65.5, 3.51, 92.148, Math.PI), '月镜迷宫', 3.77)
  rope(p.at(65.5, 3.32, 92.18), 13.4, 0.47, true)
  for (const x of [59.18, 61.44, 69.45, 71.91]) silk(p.at(x, 2.49, 92.09), 0.726, 0.539)

  // Only the closest facing panel needs a live reflection. The remaining
  // panes keep their frosted finish. Sharing one target also prevents
  // recursive mirror-to-mirror rendering and works on 8-bit WebGL devices.
  const mirror = new Reflector(new T.PlaneGeometry(1, 2.59), {
    textureWidth: 384,
    textureHeight: 288,
    color: 0xb9d2eb,
    multisample: 0,
    clipBias: 0.003,
  })
  const target = mirror.getRenderTarget()
  target.texture.type = T.UnsignedByteType
  mirror.geometry.addEventListener('dispose', () => target.dispose())
  const renderReflection = mirror.onBeforeRender
  mirror.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    const actor = reflectedHero(m)
    const previous = actor?.visible
    // The main camera hides the body in first person. A mirror still
    // shows the outfit, without also reflecting the camera's proxy hand.
    if (actor) actor.visible = true
    const hidden = camera.children.filter((child) => child.visible && child instanceof T.Mesh)
    for (const item of hidden) item.visible = false
    try {
      renderReflection.call(this, renderer, scene, camera, geometry, material, group)
    } finally {
      if (actor) actor.visible = previous ?? false
      for (const item of hidden) item.visible = true
    }
  }
  mirror.visible = false
  m.scene.add(mirror)
  const gaze = new T.Vector3()
  m.updates.push((s) => {
    mirror.visible = false
    if (s.x < 58.5 || s.x > 72.22 || s.z < 92.12 || s.z > 105.23) return
    const camera = m.scene.parent?.children.find((item) => item instanceof T.PerspectiveCamera)
    if (!camera) return
    camera.getWorldDirection(gaze)
    let min = 12
    for (const { x, z, angle, width } of panels) {
      const dx = camera.position.x - x,
        dz = camera.position.z - z
      const sn = Math.sin(angle),
        cs = Math.cos(angle)
      const depth = dx * sn + dz * cs
      const facing = -gaze.x * sn - gaze.z * cs
      if (depth < 0.02 || facing < 0.15) continue
      const d = depth / facing
      const local = (dx + d * gaze.x) * cs - (dz + d * gaze.z) * sn
      if (Math.abs(local) > width * 0.55) continue
      if (d >= min) continue
      min = d
      mirror.visible = true
      mirror.position.set(x, 1.64, z)
      mirror.scale.x = width
      mirror.rotation.y = angle
    }
  })
}

function haunted(m: Motion) {
  const p = m.b.root.at(65.5, 0, 112.82)
  p.solid(0, 2.02, 4.156, 13, 4.041, 0.243, indigo)
  p.solid(0, 4.139, 0, 13.3, 0.304, 8.59, indigo, WOOD)
  p.box(0, 0.035, 0, 12.76, 0.076, 8.2, 0x795479, WOOD)
  p.box(0, 0.089, -0.389, 2.314, 0.071, 7.577, ruby, CHECK)
  for (const s of [-1, 1]) {
    p.solid(s * 6.375, 2.01, 0, 0.251, 4.02, 8.31, purple, WOOD)
    p.solid(s * 3.916, 2, -4.051, 5.133, 4.01, 0.249, purple, WOOD)
    p.box(3.94 * s, 1.931, -4.217, 2.067, 2.02, 0.159, 0xffaf52, LIGHT)
    p.box(3.94 * s, 1.942, -4.335, 2.24, 0.147, 0.134, indigo)
    p.box(3.94 * s, 1.931, -4.335, 0.141, 2.19, 0.134, indigo)
    p.solid(4.7 * s, 4.85, -1.836, 3.1, 1.28, 3.14, indigo)
    for (let j = 0; j < 7; j++) {
      const w = 3.73 - j * 0.51
      p.solid(4.7 * s, 5.611 + j * 0.386, -1.836, w, 0.389, w, j % 2 ? indigo : purple)
    }
    p.glyph(star, 4.7 * s, 8.62, -1.836, 0.16, 0.16, honey, LIGHT)
    p.light(3.85 * s, 2.137, -1.73, 6.55, 3.92)
    p.light(3.49 * s, 2.521, 2.66, 6.68, 3.83)
    silk(p.at(s * 1.968, 2.651, -4.584), 0.878, 1.121)
    silk(p.at(s * 3.761, 3.227, 2.77), 0.846, 0.462, 0xd881dc)
    bow(p.at(s * 3.94, 2.981, -4.394, Math.PI), 1.342)
    for (let i = 0; i < 4; i++) {
      const q = p.at(s * 5.88, 0, -2.7 + i * 1.76)
      q.solid(0, 1.18, 0, 0.698, 2.36, 1.72, walnut, WOOD)
      for (let j = 0; j < 4; j++) {
        q.box(-s * 0.362, 0.41 + j * 0.515, 0, 0.136, 0.393, 1.57, candy[(j + i) % 5], SOFT)
        q.box(-s * 0.447, 0.389 + j * 0.515, 0, 0.117, 0.082, 0.26, gold)
      }
    }
  }
  for (let i = 0; i < 4; i++) p.solid(0, 4.19 + i * 0.23, 0, 13.64 - 2 * i, 0.242, 8.72 - 1.41 * i, indigo)
  plaque(m, p.at(0, 3.644, -4.332, Math.PI), '布丁幽灵宅', 3.74, purple)
  p.light(0, 3, 0, 5.942, 3.43)
  rope(p.at(0, 3.69, 3.73), 11.47, 0.42, true)
  for (const x of [-4.55, 0, 4.55]) p.glyph(star, x, 2.679, 3.77, 0.151, 0.119, honey, NEON)
  const lever = p.at(-0.99, 0, 2.54)
  lever.solid(0, 0.45, 0, 0.626, 0.912, 0.63, walnut, WOOD)
  lever.box(0, 0.919, 0, 0.61, 0.16, 0.619, gold)
  lever.cube(0, 1.108, 0, 0.231, honey, LIGHT)
  lever.action('ridgeGhost', '按下沙发旁的布丁铃', 0, 1.1, -0.36, 2.17)
  p.block(0.87, 2.924, 2.76, 0.992, 1.235, 0)
  p.block(3.83, 1.56, 1.36, 1.41, 0.949, 0)
  m.moving(
    p.at(0.865, 0, 2.911),
    (q) => {
      q.box(0, 0.412, 0, 2.72, 0.59, 0.943, ruby, SOFT)
      q.box(0, 0.825, 0.471, 2.733, 0.853, 0.219, pink, CHECK)
      for (const side of [-1, 1]) {
        q.box(side * 1.248, 0.837, 0, 0.235, 0.314, 1.08, pink)
        q.box(side * 0.559, 0.834, 0.13, 0.535, 0.431, 0.426, honey, SOFT)
      }
    },
    (mesh, s) => {
      if (!visibleNear(mesh, s, 32)) return
      const age = s.age('ridgeGhost')
      const f = age < 6 ? Math.sin((Math.PI * age) / 6) : 0
      mesh.position.y = s.slow ? f * 0.21 : f * (1 + 0.361 * Math.sin(5 * age))
      mesh.rotation.z = s.slow ? 0 : f * 0.23 * Math.sin(7 * age)
    }
  )
  m.moving(
    p.at(3.83, 0, 1.56),
    (q) => {
      q.box(0, 0.654, 0, 1.45, 0.189, 1.364, oak, WOOD)
      for (const s of [-1, 1]) q.box(0.506 * s, 0.313, 0, 0.21, 0.63, 0.94, pine, WOOD)
      q.box(0, 0.897, 0, 0.321, 0.324, 0.34, cream)
      q.cube(0, 1.074, 0, 0.114, ruby)
    },
    (mesh, s) => {
      if (!visibleNear(mesh, s, 32)) return
      const age = s.age('ridgeGhost')
      const f = age < 6 ? Math.sin((Math.PI * age) / 6) : 0
      mesh.position.y = s.slow ? f * 0.21 : f * (1.12 - 0.26 * Math.sin(5 * age))
      mesh.rotation.y = s.slow ? 0 : (Math.min(6, age) * tau) / 3
    }
  )
  for (let i = 0; i < 3; i++)
    m.moving(
      p,
      (q) => {
        const color = [cream, 0x99f8ec, 0xf5bdff][i]
        q.box(0, 0, 0, 0.89, 0.88, 0.71, color, NEON)
        q.box(0, 0.446, 0, 0.679, 0.205, 0.556, color, NEON)
        for (let j = -1; j <= 1; j++) q.cube(0.311 * j, -0.439, 0, 0.259, color, NEON)
        for (const side of [-1, 1]) {
          q.box(side * 0.192, 0.046, 0.367, 0.099, 0.187, 0.036, indigo)
          q.box(side * 0.289, -0.085, 0.367, 0.151, 0.043, 0.038, ruby)
          q.cube(side * 0.481, -0.156, 0, 0.215, color, LIGHT)
        }
        q.box(0, -0.138, 0.377, 0.127, 0.072, 0.061, indigo)
        q.box(0, 0.614, 0, 0.614, 0.226, 0.467, 0xffbe42)
        q.box(0, 0.757, 0, 0.453, 0.071, 0.382, walnut)
        q.cube(0, 0.846, 0, 0.128, ruby)
      },
      (mesh, s) => {
        if (!visibleNear(mesh, s, 32)) return
        const age = s.age('ridgeGhost')
        const a = (i * tau) / 3 + (s.slow ? 0 : s.t * 0.83)
        const f = age < 6 ? Math.sin((Math.PI * age) / 6) : 0
        const x = 3.51 * Math.cos(a),
          z = 1.83 * Math.sin(a)
        mesh.position.set(p.x + x, 1.948 + (s.slow ? 0 : 0.44 * Math.sin(a * 2) + f * 0.53), p.z + z)
        mesh.rotation.y = Math.atan2(s.x - mesh.position.x, s.z - mesh.position.z)
      }
    )
  lantern(p.at(-1.95, 0, -3.41))
  parcel(p.at(4, 0, -2.63), 0.973, pink)
}

export function park(m: Motion) {
  lanes(m.b.root)
  boxOffice(m)
  shooting(m)
  bumperArena(m)
  mirrors(m)
  haunted(m)
}
