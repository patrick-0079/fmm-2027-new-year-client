import { clamp, smooth } from './rules.ts'
import { type Sparks, amber, aqua, ice, mint, pearl, pink, rose, sun, tau, violet } from './spark-art.ts'

const sides = [-1, 1]
type Act = (b: Sparks, t: number) => void

// The drawings live on a stage two units wide, with some depth for parallax.
// Time is in seconds. Strokes and bursts use the same particle tools as midnight.
function rabbit(b: Sparks, t: number) {
  const bounce = 0.174 * Math.abs(Math.sin(2.75 * t))
  const y = -0.236 + bounce
  b.ring(0, y, 0, 0.493, 0.362, pearl, 0.093)
  for (const s of sides) {
    const tip = s * (0.289 + 0.047 * Math.cos(3.21 * t))
    b.path(
      [
        0.341 * s,
        y + 0.245,
        tip + 0.108 * s,
        y + 0.76,
        tip + 0.066 * s,
        y + 0.875,
        tip - 0.066 * s,
        y + 0.872,
        0.131 * s,
        y + 0.641,
        0.158 * s,
        y + 0.351,
      ],
      0,
      pearl,
      0.083
    )
    b.path([tip, y + 0.749, 0.236 * s, y + 0.439], 0.024, pink, 0.102)
    b.put(s * 0.181, y + 0.032, 0.062, 0.189, amber)
    b.put(s * 0.166, y + 0.052, 0.066, 0.067, pearl)
    b.put(s * 0.311, y - 0.077, 0.051, 0.209, rose, 0.91, 1)
    b.path([0, y - 0.052, 0.048 * s, y - 0.111, 0.126 * s, y - 0.087], 0.08, rose, 0.074)
    b.ring(0.251 * s, y - 0.388, 0.021, 0.107, 0.068, pearl, 0.071)
  }
  b.put(0, y - 0.036, 0.086, 0.118, pink)
  b.ring(0, -0.802, -0.077, 0.532 - 0.584 * bounce, 0.057, mint, 0.067, 0.764)
  // Each flake falls at its own rate after the second hop.
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12 + 0.047 * Math.sin(i + t)
    const age = (t + 0.21 * i) % 2.52
    const r = 0.766 + 0.113 * Math.sin(i)
    const x = r * Math.cos(a),
      h = (0.953 + 0.037 * Math.cos(i)) * Math.sin(a) - age * age * 0.021
    const gain = 0.779 * smooth(0, 0.371, age) * (1 - smooth(2.08, 2.52, age))
    b.put(x, h, -0.107, 0.162, ice, gain)
    for (let j = 0; j < 6; j++) {
      const p = (j * tau) / 6 + 0.579 * age
      b.put(x + 0.051 * Math.cos(p), h + 0.051 * Math.sin(p), -0.101, 0.071, j % 2 ? aqua : ice, gain)
    }
  }
}

function whale(b: Sparks, t: number) {
  const y = -0.476 + 0.357 * smooth(0, 0.91, t) + 0.083 * Math.sin(2.2 * t)
  for (const s of sides) {
    const arch = 0.074 * Math.sin(2 * t + s * 0.523)
    // The flukes turn up first. The two ropes of gold fall afterwards.
    b.path(
      [
        0,
        y + 0.449,
        0.188 * s,
        y + 0.647,
        0.487 * s,
        y + 0.741,
        0.842 * s,
        y + 0.783 + arch,
        0.732 * s,
        y + 0.531,
        0.576 * s,
        y + 0.327,
        0.273 * s,
        y + 0.201,
        0.156 * s,
        y + 0.092,
        0.09 * s,
        y - 0.277,
      ],
      0,
      aqua,
      0.112
    )
    b.path(
      [0.862 * s, y + 0.786 + arch, 0.579 * s, y + 0.598, 0.297 * s, y + 0.534, 0.071 * s, y + 0.337],
      0.027,
      ice,
      0.076
    )
    b.path([0.504 * s, y + 0.521, 0.238 * s, y + 0.361, 0.138 * s, y + 0.199], 0.029, mint, 0.048, 0.801)
    const streams = b.density > 0.65 ? 12 : 7
    for (let j = 0; j < streams; j++) {
      const u = (j + 0.5) / streams
      const h = y + 0.187 + u * 0.416
      const start = 0.209 + u * 0.571
      for (let k = 0; k < 7; k++) {
        const age = ((t * 0.973 + j * 0.237) % 1.4) - k * 0.037
        if (age < 0) continue
        const x = start + Math.sin(j * 41) * age * 0.119 + 0.129 * age
        const v = h - age * age * 1.084
        b.put(
          s * x,
          v,
          0.056 * Math.sin(j * 6.17),
          0.091 - 0.008 * k,
          j % 4 ? sun : pearl,
          (1 - k * 0.118) * smooth(-0.941, -0.643, v)
        )
      }
    }
    for (let i = 0; i < 5; i++) {
      const r = (i + 0.42) / 5
      b.put(s * (0.266 + 0.553 * r), y + 0.738 + Math.sin(r * 2.66) * 0.107, 0.049, 0.101, pearl)
    }
  }
  b.ring(0, y - 0.303, -0.113, 0.576, 0.056, mint, 0.049, 0.812)
  b.star(0, y + 0.693, 0.099, 0.122, sun)
}

function lotus(b: Sparks, t: number) {
  for (let j = -3; j <= 3; j++) {
    const a = j * 0.494 * (0.22 + 0.78 * smooth(0, 0.87, t))
    const x = 0.773 * Math.sin(a),
      y = 0.754 * Math.cos(a)
    const u = 0.178 * Math.cos(a),
      v = -0.178 * Math.sin(a)
    const c = j % 2 ? rose : pink
    b.path(
      [
        0,
        -0.796,
        x * 0.44 + u,
        -0.796 + y * 0.44 + v,
        x * 0.811 + u * 0.61,
        -0.796 + y * 0.811 + v * 0.61,
        x,
        y - 0.796,
        x * 0.622 - u,
        -0.796 + y * 0.622 - v,
        x * 0.332 - u * 0.843,
        -0.796 + y * 0.332 - v * 0.843,
        0,
        -0.796,
      ],
      -0.02 * Math.abs(j),
      c,
      0.078
    )
    b.put(x, y - 0.796, 0.036, 0.111, pearl)
  }
  b.ring(0, -0.811, -0.103, 0.684, 0.087, mint, 0.058)
  // The body of the carp follows the tangent to its parabolic jump.
  const u = clamp((t - 0.24) / 3.09, 0, 1)
  const k = smooth(0.243, 0.707, t) * (1 - smooth(2.68, 3.53, t))
  const x = 1.067 * u - 0.549,
    y = 0.738 - 3.667 * (u - 0.5) ** 2
  const a = Math.atan2(-7.334 * (u - 0.5), 1.067)
  const c = Math.cos(a),
    s = Math.sin(a)
  const spot = (dx: number, dy: number, size: number, col: number[]) =>
    b.put(x + dx * c - dy * s, y + dx * s + dy * c, 0.181, size, col, k)
  const count = Math.ceil(39 * b.density)
  for (let i = 0; i < count; i++) {
    const r = (tau * i) / count
    spot(0.291 * Math.cos(r), 0.137 * Math.sin(r), 0.089, i % 5 ? sun : pearl)
  }
  const beat = 0.086 * Math.sin(t * 7.733)
  for (const side of sides)
    for (let i = 0; i <= 8; i++) {
      const r = i / 8
      spot(-0.263 - 0.165 * r, beat * r + 0.136 * side * r, 0.077, amber)
      spot(-0.419 + 0.079 * r, beat + 0.136 * side * (1 - r), 0.061, pearl)
      spot(-0.036 - 0.084 * r, side * (0.134 + 0.084 * r), 0.071, rose)
    }
  spot(0.159, 0.041, 0.106, rose)
  spot(0.161, 0.057, 0.053, pearl)
  spot(-0.043, 0.011, 0.171, amber)
  b.pop(0.637, -0.043, 0.149, t - 2.957, 0.221, ice, 23, 23, 0.85)
}

const dipper = [
  [-0.852, 0.371],
  [-0.61, 0.312],
  [-0.287, 0.06],
  [0.009, 0.033],
  [0.519, 0.132],
  [0.433, -0.371],
  [0.077, -0.371],
  [0.009, 0.033],
]
function chart(b: Sparks, t: number) {
  // A graduated celestial dial slowly turns behind the Big Dipper.
  b.ring(0, 0, -0.211, 0.881, 0.776, violet, 0.071, 0.52, 0.136)
  const count = b.density > 0.65 ? 60 : 30
  for (let i = 0; i < count; i++) {
    const a = (i * tau) / count + t * 0.143
    const big = i % (count / 10) === 0
    b.put(0.957 * Math.cos(a), 0.84 * Math.sin(a), -0.141, big ? 0.103 : 0.044, big ? sun : ice, 0.812)
  }
  for (let i = 0; i < dipper.length - 1; i++) {
    const [x, y] = dipper[i],
      [u, v] = dipper[i + 1]
    const travel = t * 3.29 - i
    const k = clamp(travel, 0, 1)
    const alpha = smooth(-0.116, 0.174, travel)
    b.path([x, y, x + (u - x) * k, y + (v - y) * k], 0.009, aqua, 0.063, alpha * 0.847)
    b.star(x, y, 0.036, i % 2 ? 0.099 : 0.121, i % 2 ? pearl : sun, alpha)
    b.put(x, y, 0.022, 0.332, sun, 0.231 * alpha, 4)
    if (travel > 0 && travel < 1.4)
      for (let j = 0; j < 14; j++) {
        const r = travel - j * 0.029
        if (r < 0 || r > 1) continue
        b.put(x + (u - x) * r, y + (v - y) * r, 0.062, 0.161 - j * 0.007, pearl, 1 - j * 0.061)
      }
  }
  for (const s of sides) {
    const x = 0.532 * s,
      y = 0.531 * s
    b.star(x, y, -0.079, 0.059 + 0.018 * Math.sin(t * 2.36 + s), pink)
    b.pop(x, y, -0.036, t - 2.541 - s * 0.317, 0.217, violet, 62 + s, 32, 0.95)
  }
}

function ghosts(b: Sparks, t: number) {
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.614 + 0.048 * Math.cos(t * 2.61 + i)
    const y = 0.141 - 0.353 * Math.abs(i) + 0.096 * Math.sin(t * 3.343 + i) + 0.165 * smooth(1, 2, t)
    const r = i ? 0.192 : 0.29
    const color = i < 0 ? pink : i > 0 ? mint : ice
    const n = Math.ceil(38 * b.density)
    for (let j = 0; j < n; j++) {
      const a = (Math.PI * j) / n
      b.put(x + r * Math.cos(a), y + r * Math.sin(a), 0, 0.083, color)
      const u = (2 * j) / n - 1
      b.put(x + u * r, y - r * (0.838 + 0.157 * Math.cos(u * Math.PI * 3 + t * 4)), 0, 0.086, color)
    }
    const blink = Math.cos(t * 4 + i * 1.85) > 0.926
    for (const s of sides) {
      b.path([x + r * s, y, x + r * s, y - r * 0.804], 0.016, color, 0.084)
      const ex = x + 0.36 * s * r
      b.path(
        [ex - 0.029, y + 0.071 * r, ex, y + (blink ? 0.071 : 0.361) * r, ex + 0.029, y + 0.071 * r],
        0.062,
        sun,
        0.098
      )
      b.put(x + s * r * 0.676, y - 0.043, 0.051, 0.104, rose)
      b.put(x + 1.162 * s * r, y + r * 0.09 * Math.sin(4.312 * t + s), 0.016, 0.12, pearl)
    }
    b.ring(x, y - 0.254 * r, 0.047, 0.123 * r, 0.124 * r, rose, 0.077)
    b.put(x, y + r + 0.072, 0.042, 0.151, rose)
    b.put(x - 0.011, y + r + 0.086, 0.059, 0.053, pearl)
    for (let j = 0; j < 9; j++) {
      const u = (j + t * 4.116) % 9
      b.put(x + 0.063 * Math.sin(i + u), y - r - 0.062 * u, -0.047, 0.064, color, (1 - u / 9) * 0.686)
    }
  }
}

const reef = [
  [
    [0, -0.779],
    [0, -0.2],
    [-0.121, 0.111],
    [-0.146, 0.351],
    [0, 0.683],
  ],
  [
    [0, -0.331],
    [-0.465, -0.186],
    [-0.648, 0.064],
    [-0.69, 0.431],
  ],
  [
    [-0.465, -0.186],
    [-0.711, -0.254],
    [-0.88, -0.054],
  ],
  [
    [-0.121, 0.111],
    [-0.359, 0.237],
    [-0.393, 0.543],
  ],
  [
    [-0.121, 0.111],
    [0.171, 0.233],
    [0.339, 0.529],
  ],
  [
    [0, -0.422],
    [0.456, -0.28],
    [0.771, 0.033],
    [0.812, 0.327],
  ],
  [
    [0.456, -0.28],
    [0.493, 0.066],
    [0.59, 0.159],
  ],
  [
    [0.456, -0.28],
    [0.688, -0.441],
    [0.849, -0.359],
  ],
]
function coral(b: Sparks, t: number) {
  for (const [i, branch] of reef.entries()) {
    const k = clamp((t - i * 0.119) * 1.26, 0, 1)
    if (!k) continue
    for (let j = 1; j < branch.length; j++) {
      const [x, y] = branch[j - 1],
        [u, v] = branch[j]
      const r = clamp(k * (branch.length - 1) - j + 1, 0, 1)
      if (!r) break
      b.path([x, y, x + (u - x) * r, y + (v - y) * r], 0.015 * i, i % 3 ? rose : amber, 0.119 - j * 0.009)
    }
    const [x, y] = branch[branch.length - 1]
    const glow = smooth(0.76, 1, k)
    b.star(x, y, 0.137, 0.089, mint, glow)
    const age = (t - i * 0.119 - 0.779) % 1.63
    if (age < 0) continue
    const r = 0.081 + 0.049 * Math.sin(age * 1.945)
    const dx = x + 0.049 * Math.sin(i + age * 2.717),
      h = y + (0.346 - 0.178 * Math.max(0, y)) * age
    const gain = smooth(0, 0.279, age) * (1 - smooth(1.063, 1.628, age))
    b.ring(dx, h, 0.177, r, r, ice, 0.063, gain)
    b.put(dx - 0.034, h + 0.037, 0.189, 0.071, pearl, gain)
  }
  b.ring(0, -0.746, -0.116, 0.663, 0.117, aqua, 0.09, 0.774, 0.067)
  b.ring(0, -0.761, -0.064, 0.462, 0.082, ice, 0.082, 0.812, 0.059)
}

function pearlSpiral(b: Sparks, t: number) {
  const radius = 0.224 + 0.022 * Math.cos(t * 3.212)
  b.ring(0, 0, 0, radius, radius, pearl, 0.108)
  b.put(0, 0, 0, 0.746, pink, 0.551, 4)
  b.put(-0.083, 0.094, 0.069, 0.192, ice)
  const count = Math.ceil(120 * b.density)
  for (let arm = 0; arm < 3; arm++) {
    const color = [aqua, pink, violet][arm]
    const grow = smooth(0, 1.512, t - arm * 0.11)
    for (let i = 0; i <= count * grow; i++) {
      const u = i / count
      const a = (arm * tau) / 3 + u * 5.29 - t * 0.662
      const r = 0.244 + 0.686 * u
      const x = r * Math.cos(a),
        y = r * Math.sin(a),
        z = 0.221 * Math.cos(t * 2 + u * tau)
      const wave = 0.5 + 0.5 * Math.cos(u * 11.484 - t * 3.96)
      b.put(x, y, z, 0.073 + 0.036 * wave, color, 0.679 + 0.241 * wave)
      if (i % 11 === 0) b.put(x * 1.109, y * 1.109, z, 0.117, pearl, 0.785)
      if (i === Math.floor(count * grow)) {
        b.star(x, y, z + 0.034, 0.096, sun)
        b.pop(x, y, z, t - 2.369 - arm * 0.239, 0.151, color, 131 + arm, 21, 0.892)
      }
    }
  }
}

export const fables: Record<string, { title: string; act: Act; color: number[] }> = {
  keepsakeHare3: { title: '雪灯兔', act: rabbit, color: pink },
  keepsakeKite3: { title: '鲸尾星瀑', act: whale, color: aqua },
  keepsakeFish3: { title: '莲花跃鲤', act: lotus, color: rose },
  keepsakeComet3: { title: '北斗星图', act: chart, color: ice },
  keepsakeWheel3: { title: '飞天小幽灵', act: ghosts, color: violet },
  keepsakeJelly3: { title: '珊瑚绽放', act: coral, color: amber },
  keepsakeWhale3: { title: '螺旋珍珠', act: pearlSpiral, color: mint },
}
