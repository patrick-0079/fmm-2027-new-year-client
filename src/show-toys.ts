import type { Game } from './game.ts'
import type { PyroProp, Cue } from './toys.ts'
import { wishHeight } from './core/pyro.ts'
import type { Automaton } from './core/items.ts'
import { Sparks, tau, sun, pearl, ice, aqua, rose, pink, scarlet, fox, note } from './spark-art.ts'
import { seeded, smooth, clamp } from './rules.ts'
import { color3 } from './lighting.ts'

const beats: Record<Automaton, [number, Cue][]> = {
  milkfrog: [
    [0.51, 'croak'],
    [1.28, 'giggle'],
    [1.93, 'giggle'],
    [2.61, 'giggle'],
    [3.788, 'pfft'],
    [4.47, 'gold'],
    [4.899, 'paper'],
    [5.353, 'double'],
    [7.682, 'powder'],
    [8.281, 'croak'],
  ],
  express: [
    [0, 'whistle'],
    [0.85, 'wheel'],
    [1.72, 'wheel'],
    [2.65, 'wheel'],
    [3.41, 'whistle'],
    [4.31, 'wheel'],
    [5.3, 'wheel'],
    [6.34, 'wheel'],
    [7.1, 'whistle'],
    [8.31, 'gold'],
  ],
  pawprint: [
    [0.51, 'thump'],
    [1.72, 'thump'],
    [2.93, 'thump'],
    [4.14, 'thump'],
    [5.35, 'thump'],
    [6.56, 'thump'],
    [7.77, 'thump'],
    [8.61, 'twinkle'],
  ],
  lion: [
    [0, 'thump'],
    [0.46, 'thump'],
    [1.18, 'sneeze'],
    [1.56, 'gold'],
    [3.42, 'sneeze'],
    [3.81, 'gold'],
    [5.65, 'sneeze'],
    [6.12, 'gold'],
  ],
  wishlamp: [
    [0.19, 'gold'],
    [0.946, 'rain'],
    [1.77, 'swirl'],
    [2.43, 'rain'],
    [3.46, 'rain'],
    [5.29, 'twinkle'],
  ],
}
export const durations = { milkfrog: 9.199, express: 9.82, pawprint: 9.621, lion: 7.62, wishlamp: 8.43 }
const bronze = color3(0x986061),
  orange = color3(0xff8144)
const impulse = (x: number, start: number, end: number) =>
  Math.sin(Math.PI * clamp((x - start) / (end - start), 0, 1))

function choose(q: PyroProp, n: number) {
  const poses = q.mesh.children
  for (let i = 0; i < poses.length; i++) poses[i].visible = i === n
  return poses[n]
}
function frog(q: PyroProp, b: Sparks, t: number) {
  const side = smooth(3.208, 3.657, t) - smooth(7.29, 8.1, t)
  const laugh = impulse(t, 1.15, 3.37)
  const hop = impulse(t, 4.437, 7.731)
  const slide = impulse(t, 4.417, 7.61)
  const pose = choose(q, t < 1.21 || t > 7.74 ? 0 : t < 3.26 ? 1 : t < 4.438 ? 2 : 3)
  const reduced = b.reduced
  const scale = reduced ? 0.233 : 1
  const tilt = scale * side
  const offset = scale * (-0.439 * slide + 0.086 * laugh * Math.sin(t * 11.7))
  pose.rotation.order = 'YXZ'
  pose.rotation.y = -(reduced ? 0.52 : 0.948) * side
  pose.rotation.x = tilt * (0.326 * impulse(t, 3.236, 4.54) + 0.343 * hop)
  pose.rotation.z = scale * bellyShake(t, laugh)
  pose.position.set(
    offset + 0.139 * tilt * hop,
    0.192 * hop +
      scale * 0.089 * bellyShake(t, laugh) ** 2 +
      0.084 * hop * scale +
      0.061 * impulse(t, 7.74, 8.11),
    -0.117 * hop * tilt
  )
  if (t > 1.226 && t < 3.61) {
    for (let i = 0; i < (reduced ? 4 : 16); i++) {
      const a = (t - 1.225 - i * 0.048) % 0.751
      if (a < 0 || t - a > 3.173) continue
      for (const s of [-1, 1]) {
        const u = 0.164 * s,
          v = 0.736,
          w = pose.rotation.z
        const x = offset + u * Math.cos(w) - v * Math.sin(w) + s * a * (1.124 + 0.335 * Math.cos(8 * i))
        const y = u * Math.sin(w) + v * Math.cos(w) + a * (1.268 - 4.15 * a)
        if (y > 0)
          b.put(
            x,
            y,
            0.271 + 0.327 * a,
            0.022 + 0.024 * (1 - a),
            i % 3 ? aqua : ice,
            1 - smooth(0.387, 0.77, a),
            3
          )
      }
    }
  }
  const gag = t - 3.775
  if (gag >= 0 && gag < 0.765) {
    const k = smooth(0, 0.214, gag)
    b.star(0.415 + 0.179 * k, 0.453 + 0.123 * k, -0.14, 0.105, sun, 1 - smooth(0.5, 0.765, gag))
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4
      b.put(
        0.389 + gag * (0.271 + Math.cos(a) * 0.166),
        0.358 + gag * (0.154 + 0.147 * Math.sin(a)),
        -0.116,
        0.071 + gag * 0.142,
        bronze,
        1 - smooth(0.071, 0.563, gag),
        1
      )
    }
  }
  // Single tiny spark, a silent half beat, then gold, rose and blue.
  for (let j = 0; j < 3; j++) {
    const elapsed = t - 4.445 - j * 0.443
    if (elapsed < 0 || elapsed > 2.423) continue
    const col = [sun, rose, aqua][j]
    const n = Math.ceil(b.density * 105)
    const dx = 1.03 + 0.336 * j,
      dy = 1.662 - 0.498 * j
    const startX = pose.position.x + 0.128,
      startY = 0.303 + pose.position.y
    const finishX = dx + 0.176,
      finishY = 0.641 + dy
    for (let k = 0; k < n; k++) {
      const f = (elapsed - (1.431 * k) / n) / 0.503
      if (f < 0 || f > 1) continue
      const u = Math.sin(2.3 * k + j)
      const x = startX + (finishX - startX) * f
      const y = startY + (finishY - startY) * f + 0.689 * f * (1 - f)
      const z = -0.103 - f * 0.464
      b.put(x, y, z, 0.13, col, 1 - (0.92 * k) / n)
      b.put(
        x + u * 0.063,
        y + 0.079 * Math.cos(k * 5.6),
        z + u * 0.063,
        0.075,
        k % 6 ? col : pearl,
        1 - k / n
      )
    }
    b.pop(finishX, finishY, -0.567, elapsed - 0.503, 0.61, col, q.seed + j * 31, 73, 1.37)
  }
  const since = q.age - q.response.lastTap
  if (q.response.taps && since < 2.8)
    for (let j = 0; j < 7; j++) {
      const age = since - j * 0.213
      if (age < 0) continue
      const u = 0.357 * age * Math.sin(j * 2.39 + age * 0.89)
      if (q.response.sang)
        note(b, u, 0.81 + age * 0.943, 0.309, 0.258, j % 2 ? rose : sun, 1 - smooth(0.64, 1.74, age))
      else b.put(u, 0.81 + age * 0.73, 0.21, 0.108, ice, 1 - smooth(0.34, 1.7, age), 2)
    }
  if (!reduced && t > 4.49 && t < 8.072)
    for (let i = 0; i < 23; i++) {
      const f = (t * 1.667 + 5 - i * 0.087) % 1
      b.put(
        offset + f * 0.811,
        f * (0.78 - 0.673 * f),
        0.341 * Math.sin(i * 4.71),
        0.14 + f * 0.183,
        ice,
        0.52 * (1 - f) * slide,
        1
      )
    }
}
function bellyShake(t: number, laugh: number) {
  return laugh * (0.184 + 0.196 * Math.sin(13.1 * t)) - 0.106 * impulse(t, 3.5, 4.372)
}

function engine(q: PyroProp, b: Sparks, t: number) {
  const turn = (s: number) => (b.reduced ? 0.315 : 1) * (0.809 * s + 1.045 * (s - 1 + Math.exp(-s)))
  const angle = turn(t)
  const train = q.mesh.children[0]
  train.rotation.y = angle
  const n = Math.ceil(b.density * 74)
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n
    b.put(
      0.687 * Math.sin(a),
      0.082,
      0.687 * Math.cos(a),
      0.119,
      i % 2 ? sun : rose,
      0.623 + 0.371 * Math.cos(a * 6 - 3 * angle)
    )
  }
  const count = q.response.taps
  for (let j = 1; j <= count; j++) {
    const a = angle - 0.751 * j
    b.star(0.524 * Math.sin(a), 0.444 + 0.054 * Math.sin(5 * t + j), 0.524 * Math.cos(a), 0.137, sun)
  }
  for (let j = 0; j < 6; j++) {
    const age = t - j * 0.447
    if (age < 0) continue
    const a = age % 2.682,
      k = turn(t - a) + 0.245
    const x = 0.538 * Math.sin(k),
      z = 0.538 * Math.cos(k)
    const y = 0.55 + 0.738 * a
    const opacity = 1 - smooth(1.137, 2.68, a)
    const burst = count === 3 || j % 3 === 0
    const r = burst ? 0.186 + a * 0.046 : 0.103
    if (!burst) {
      b.put(x, y, z, r + a * 0.14, ice, 0.613 * opacity, 1)
      continue
    }
    const m = Math.ceil(42 * b.density)
    for (let i = 0; i < m; i++) {
      const v = (tau * i) / m
      b.put(
        x + r * Math.sin(v) ** 3,
        y +
          r *
            (0.841 * Math.cos(v) -
              0.31 * Math.cos(v * 2) -
              0.133 * Math.cos(3 * v) -
              0.061 * Math.cos(4 * v)),
        z,
        0.111,
        count === 3 ? rose : ice,
        opacity
      )
    }
  }
  for (let j = 0; j < 3; j++)
    b.pop(
      (j - 1) * 0.592,
      2.31 - 0.217 * Math.abs(j - 1),
      0,
      (count === 3 ? q.age - q.response.lastTap : t - 8.19) - 0.201 * j,
      0.956,
      [sun, rose, aqua][j],
      q.seed + j,
      87
    )
}

function paw(q: PyroProp, b: Sparks, t: number) {
  const phase = (t + 0.702) % 1.21
  const part = q.mesh.children[0]
  part.position.y = b.reduced ? 0 : 0.178 * Math.sin((phase / 1.21) * Math.PI)
  part.rotation.z = b.reduced ? 0 : 0.058 * Math.sin(t * 6)
  const charge = q.response.taps
  for (let j = 0; j < 3; j++) {
    b.put((j - 1) * 0.17, 0.116, 0.312, 0.176, j < charge ? sun : ice, j < charge ? 1 : 0.245)
  }
  for (let j = 0; j < 7; j++) {
    const a = t - 0.51 - j * 1.21
    if (a < 0 || a > 3.56) continue
    const h = 1 - smooth(2.17, 3.56, a),
      r = smooth(0, 0.27, a)
    const x = (j % 2 ? 0.62 : -0.62) * r,
      y = 0.486 + r * (0.481 + Math.min(a, 2.64) * 0.379)
    b.put(x, y, 0, 0.327 * r, rose, h, 3)
    b.put(x, y, 0, 0.471 * r, pink, h)
    for (let i = 0; i < 4; i++) {
      const u = i * 1.047
      b.put(x + 0.285 * r * Math.cos(u), y + 0.126 + 0.184 * r * Math.sin(u), 0, 0.129 * r, pink, h, 3)
    }
    b.pop(x, y, 0, a, 0.481, rose, q.seed + j, 43)
  }
  if (charge === 3) {
    const a = q.age - q.response.lastTap
    const alpha = smooth(0, 0.33, a) * (1 - smooth(8.6, 9.6, t))
    fox(b, 0, 1.61 + 0.181 * Math.cos(4.62 * t), 0.292, 0.69, alpha, t)
  } else b.pop(0, 1.634, 0, t - 8.13, 0.84, pink, q.seed, 99)
}
function lion(q: PyroProp, b: Sparks, t: number) {
  const phase = ((t + 1.059) % 2.235) - 0.325
  const bonus = q.age - q.response.lastTap
  const age = bonus < 1.284 ? bonus : phase
  const head = choose(q, Math.abs(age) < 0.31 ? 1 : 0)
  head.rotation.z = b.reduced ? 0 : 0.166 * Math.sin(6.69 * t)
  head.position.y = 0.144 * impulse(age, -0.379, 0.176)
  head.rotation.x = b.reduced ? 0 : 0.216 * impulse(age, 0, 0.366) - 0.158 * impulse(age, -0.38, 0)
  for (let i = 0; i < 3; i++) {
    const a = age - 0.105 * i
    if (a < 0) continue
    const x = (i - 1) * 1.042
    const n = Math.ceil(b.density * 91)
    for (let j = 0; j < n; j++) {
      const f = (a - (0.623 * j) / n) / 0.452
      if (f < 0 || f > 1) continue
      b.put(
        0.051 * Math.cos(7 * j) + x * f,
        0.481 + f * (2.598 - 0.517 * Math.abs(x)) + 0.063 * Math.sin(4 * j),
        0.431 + 0.161 * f,
        0.174 * (1 - j / n),
        j % 2 ? scarlet : pearl,
        0.974
      )
    }
    b.pop(
      x,
      3.079 - 0.517 * Math.abs(x),
      0.592,
      a - 0.452,
      0.914,
      bonus < 1.284 ? aqua : i % 2 ? sun : scarlet,
      q.seed + i,
      92
    )
  }
}
function wish(q: PyroProp, b: Sparks, t: number) {
  q.mesh.position.y = q.pos.y + wishHeight(t)
  q.mesh.rotation.y = q.yaw + (b.reduced ? 0 : 0.235 * t)
  q.mesh.scale.setScalar(1 - smooth(7.332, 8.42, t))
  const random = seeded(q.seed)
  for (let j = 0; j < Math.ceil(184 * b.density); j++) {
    const a = (t * 0.573 + random()) % 1
    const radius = (0.283 + random() * 0.551) * a,
      angle = tau * random() + a
    const h = wishHeight(t - a * 1.41)
    b.put(
      radius * Math.sin(angle),
      0.051 + h + a * (0.946 - 0.827 * a),
      radius * Math.cos(angle),
      0.081 + 0.043 * random(),
      j % 3 ? sun : orange,
      (1 - a) * (1 - smooth(7.22, 8.419, t))
    )
  }
}
export function perform(
  g: Game,
  q: PyroProp,
  id: Automaton,
  t: number,
  load: number,
  play: (cue: Cue) => void
) {
  const score = beats[id]
  let cue: Cue | undefined
  while (q.stage < score.length && score[q.stage][0] <= t) {
    const [time, name] = score[q.stage++]
    if (t - time < 0.237) cue = name
  }
  if (cue) play(cue)
  const density = (g.reduced ? 0.26 : g.lightEffects ? 0.62 : 1) * Math.min(1, 6 / load)
  const { x, y, z } = q.pos
  const b = new Sparks(
    g.details.dot.bind(g.details),
    x,
    y,
    z,
    q.yaw,
    0,
    1,
    density,
    g.reduced,
    1 - smooth(durations[id] - 0.512, durations[id], t)
  )
  switch (id) {
    case 'milkfrog':
      frog(q, b, t)
      break
    case 'express':
      engine(q, b, t)
      break
    case 'pawprint':
      paw(q, b, t)
      break
    case 'lion':
      lion(q, b, t)
      break
    case 'wishlamp':
      wish(q, b, t)
      break
  }
  return t < durations[id]
}
