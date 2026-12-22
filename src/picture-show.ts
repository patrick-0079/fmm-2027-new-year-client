import type { Picture } from './core/items.ts'
import {
  Sparks,
  tau,
  sun,
  pearl,
  rose,
  pink,
  amber,
  aqua,
  blue,
  ice,
  scarlet,
  violet,
  purple,
} from './spark-art.ts'
import { smooth, seeded, clamp } from './rules.ts'
import type { Cue } from './toys.ts'

export const lengths = {
  bluewhale: 8.66,
  medusa: 7.96,
  airmail: 7.482,
  lucky: 6.437,
  chime: 6.414,
  nebula: 6.86,
}
export const tones = {
  bluewhale: blue,
  medusa: aqua,
  airmail: pink,
  lucky: scarlet,
  chime: sun,
  nebula: violet,
}
export const voices: Record<Picture, [number, Cue][]> = {
  bluewhale: [
    [0, 'deep'],
    [3.261, 'swirl'],
    [5.813, 'bloom'],
  ],
  medusa: [
    [0, 'ice'],
    [2.168, 'twinkle'],
    [4.736, 'chord'],
  ],
  airmail: [
    [0, 'paper'],
    [2.069, 'swirl'],
    [4.781, 'twinkle'],
  ],
  chime: [
    [0.664, 'gong'],
    [2.382, 'gong'],
    [4.09, 'gong'],
  ],
  lucky: [
    [0, 'paper'],
    [1.317, 'twinkle'],
    [2.981, 'petals'],
    [3.859, 'chord'],
  ],
  nebula: [
    [0, 'swirl'],
    [1.676, 'deep'],
    [4.651, 'bloom'],
  ],
}

// Draw a cubic with a thin row of drifting sparks at its trailing edge.
function silk(
  b: Sparks,
  p: number[],
  z: number,
  ink: number[],
  w: number,
  a: number,
  n: number,
  t: number,
  dust = false
) {
  const m = Math.max(3, Math.round(b.density * n))
  for (let i = 0; i <= m; i++) {
    const u = i / m,
      v = 1 - u,
      h = u * u * u,
      r = v * v * v,
      m1 = 3 * u * v * v,
      m2 = 3 * u * u * v
    const x = p[0] * r + p[2] * m1 + p[4] * m2 + p[6] * h,
      y = p[1] * r + p[3] * m1 + p[5] * m2 + p[7] * h
    const pulse = 0.907 + 0.093 * Math.sin(t * 8 + u * 29)
    b.put(x, y, z, w * pulse, ink, a * pulse)
    if (dust && !b.reduced && i % 2 === 0) {
      const k = (u * 73.5 + t * 0.651) % 1
      b.put(
        x + 0.146 * k * Math.sin(i * 12),
        y - k * k * 0.815,
        z,
        0.117 * (1 - k * 0.529),
        i % 3 ? ink : pearl,
        a * (1 - k)
      )
    }
  }
}

function whale(b: Sparks, t: number, seed: number) {
  const f = smooth(0, 1.281, t),
    dive = smooth(5.912, 8.123, t)
  const sway = b.reduced ? 0 : Math.cos(2.63 * t)
  const y = -1.12 + f * 1.647 - 2.476 * dive + 0.119 * sway
  const x = 0.626 - 0.219 * t + 0.603 * dive
  const depth = 0.457 + 0.29 * (b.reduced ? 0 : Math.sin(2.51 * t))
  const gulp = smooth(2.699, 3.373, t) - smooth(3.806, 4.127, t)
  const belly = y - 0.847 - 0.296 * gulp
  const rise = y + 1.093 + 0.152 * gulp
  const tip = y - 0.629 + 0.469 * sway + 1.714 * dive
  const fade = (0.343 + 0.657 * f) * (1 - smooth(5.787, 7.321, t))
  if (fade > 0.001) {
    const arc = (p: number[], ink: number[], size: number, n: number, z = 0) =>
      silk(b, p, z, ink, size, fade, n, t, true)
    // Jaw, curved dorsal line, ribbed belly and two distinct tail flukes.
    arc([x - 3.434, rise, x - 1.819, rise + 1.36, x + 0.459, y + 0.78, x + 2.765, tip], blue, 0.367, 83)
    arc([x - 3.434, rise, x - 3.412, y + 0.859, x - 3.174, y + 0.812, x - 2.416, y + 0.443], ice, 0.269, 22)
    arc(
      [
        x - 2.416,
        y + 0.443,
        x - 2.915,
        y + 0.378,
        x - 3.385,
        y + 0.63 - 0.514 * gulp,
        x - 3.542,
        y + 0.579 - 0.674 * gulp,
      ],
      pink,
      0.28,
      22
    )
    arc(
      [
        x - 3.542,
        y + 0.579 - 0.674 * gulp,
        x - 2.593,
        belly - 0.174,
        x - 0.149,
        belly - 1.351,
        x + 2.765,
        tip - 0.267,
      ],
      ice,
      0.322,
      85
    )
    arc(
      [x - 2.416, y + 0.443, x - 0.878, y - 0.78, x + 0.125, belly - 0.262, x + 2.765, tip - 0.267],
      aqua,
      0.212,
      68
    )
    for (let j = 0; j < 8; j++) {
      const u = j * 0.237
      arc(
        [
          x - 3.236 + u,
          y + 0.447 - 0.613 * u - 0.396 * gulp,
          x - 2.842 + u,
          y - 0.044 - 0.413 * u,
          x - 2.388 + u,
          y - 0.714 - 0.294 * u,
          x - 1.966 + u,
          belly + 0.057 - 0.223 * u,
        ],
        j % 2 ? blue : ice,
        0.147,
        16,
        -0.092
      )
    }
    const tx = x + 2.765
    arc([tx, tip, tx - 0.106, tip + 0.77, tx + 0.343, tip + 1.332, tx + 1.011, tip + 1.42], aqua, 0.277, 27)
    arc(
      [tx + 1.011, tip + 1.42, tx + 0.895, tip + 0.83, tx + 0.69, tip + 0.173, tx + 0.191, tip - 0.048],
      blue,
      0.303,
      25
    )
    arc(
      [tx + 0.191, tip - 0.048, tx + 0.87, tip + 0.342, tx + 1.452, tip - 0.037, tx + 1.776, tip - 0.722],
      aqua,
      0.293,
      25
    )
    arc(
      [tx + 1.776, tip - 0.722, tx + 0.916, tip - 0.75, tx + 0.412, tip - 0.707, tx, tip - 0.267],
      ice,
      0.262,
      27
    )
    arc(
      [x - 0.387, y + 1.108, x + 0.242, rise + 1.111, x + 1.056, rise + 1.275, x + 1.636, rise + 0.939],
      blue,
      0.296,
      31,
      -depth
    )
    arc(
      [x + 1.636, rise + 0.939, x + 0.957, rise + 0.576, x + 0.826, y + 1.134, x + 0.139, y + 0.814],
      ice,
      0.251,
      31,
      -depth
    )
    arc(
      [x - 1.53, y - 0.457, x - 2.375, y - 0.889, x - 2.86, y - 1.723, x - 2.707, y - 2.017],
      blue,
      0.34,
      27,
      depth
    )
    arc(
      [x - 2.707, y - 2.017, x - 2.178, y - 1.711, x - 1.546, y - 1.521, x - 1.022, y - 0.452],
      aqua,
      0.261,
      31,
      depth
    )
    b.ring(x - 2.069, y + 0.884, depth, 0.131, 0.126, ice, 0.146, fade)
    b.put(x - 2.101, y + 0.917, depth, 0.293, pearl, fade)
    b.star(x - 1.433, y + 0.984, depth, 0.219, sun, fade)
    const rnd = seeded(seed)
    for (let i = 0; i < 212 * b.density; i++) {
      const u = rnd(),
        v = rnd()
      const px = x - 2.474 + 4.618 * u
      const h = y + 1.328 - 1.9 * u + (v - 0.561) * (1 - u) * 1.563
      b.put(px, h, rnd() - 0.428, 0.101 + 0.113 * rnd(), i % 7 ? blue : aqua, fade * (0.47 + 0.517 * rnd()))
    }
    const flash = smooth(2.441, 3.031, t) * (1 - smooth(3.288, 3.884, t))
    if (flash > 0.001) {
      const bolt = [
        x - 6.34,
        y + 2.781,
        x - 5.39,
        y + 2.016,
        x - 5.129,
        y + 2.201,
        x - 4.366,
        y + 1.124,
        x - 4.209,
        y + 1.49,
        x - 3.909,
        y + 0.782,
        x - 3.055,
        y + 0.583,
        x - 2.59,
        y + 0.535,
      ]
      b.path(bolt, 0, sun, 0.44, flash)
      b.path(bolt, 0.046, pearl, 0.209, flash)
      b.pop(x - 3.012, y + 0.584, 0.6, t - 3.028, 0.802, sun, seed, 49)
    }
    const flow = clamp((t - 3.3) / 2.24, 0, 1)
    if (flow > 0)
      for (let i = 0; i < 83 * b.density; i++) {
        const u = flow - i / (106 * b.density)
        if (u < 0) break
        b.put(
          x - 2.504 + 5.481 * u,
          y + 0.495 * (1 - u) + u * (tip - y) + 0.13 * Math.sin(45 * u) + 0.12 * Math.sin(17 * u),
          depth,
          0.279,
          i % 4 ? sun : pearl,
          (1 - i * 0.009) * (1 - smooth(5.286, 5.87, t))
        )
      }
  }
  // A blue wake opens below the calf. The gold splash follows the tail hit.
  const n = Math.ceil(175 * b.density)
  const splash = smooth(5.376, 5.966, t)
  for (let i = 0; i < n; i++) {
    const v = i / n
    const a = (t * 0.665 + v * 17) % 1
    const side = i % 2 ? 1 : -1
    const u = v * 9.782 - 4.891
    const h = (0.243 + 0.413 * Math.cos(u * 2 - 0.816 * t) + splash * 0.246) * a
    b.put(u, -2.495 + h, 0.867 * Math.sin(v * 14), 0.196, i % 4 ? blue : ice, (1 - a) * 0.946)
    if (t < 5.42) continue
    const r = (t - 5.42 - v * 0.71) / 2.114
    if (r < 0 || r > 1) continue
    const step = b.reduced ? 1 : 5
    for (let j = 0; j < step; j++) {
      const k = r - j * 0.022
      if (k < 0) continue
      b.put(
        1.744 + side * (1.09 + 2.499 * Math.sin(13 * v)) * k,
        -2.451 + (0.754 + 2.424 * (1 - v)) * 4 * k * (1 - k),
        Math.sin(i * 2.81) * k,
        0.19 - 0.018 * j,
        i % 4 ? (j ? aqua : ice) : sun,
        (1 - smooth(0.54, 0.99, r)) * (1 - j / step)
      )
    }
  }
}

function medusa(b: Sparks, t: number) {
  for (let j = 0; j < 3; j++) {
    const age = t - j * 0.482
    if (age < 0) break
    const pulse = b.reduced ? 0 : Math.sin(3.934 * age + j)
    const f = smooth(0, 0.644, age)
    const alpha = f * (1 - smooth(5.448, 7.01, age))
    const radius = f * (j === 0 ? 1.721 : j === 1 ? 0.94 : 0.751)
    const x = (j === 0 ? 0.041 : j === 1 ? -3.05 : 3.367) * f + 0.57 * Math.sin(0.826 * age + j) - 0.147 * age
    const y = (j === 0 ? -0.781 : j === 1 ? -0.244 : -1.352) + 0.378 * age + 0.147 * pulse
    const r = radius * (1 + 0.103 * pulse),
      h = radius * (0.953 - 0.068 * pulse)
    const col = j === 1 ? violet : aqua,
      glow = j === 1 ? ice : rose
    // Hemispherical bell with luminous ribs, a scalloped rim and a rose inside.
    const steps = Math.ceil((j ? 16 : 28) * b.density)
    const ribs = b.density < 0.46 ? 6 : 12
    for (let k = 0; k < ribs; k++) {
      const a = (k * tau) / ribs
      for (let i = 1; i <= steps; i++) {
        const u = (i / steps) * Math.PI * 0.5,
          w = Math.sin(u)
        b.put(
          x + r * Math.cos(a) * w,
          y + h * Math.cos(u) + 0.136 * w * Math.sin(4 * a),
          r * w * Math.sin(a),
          j ? 0.123 : 0.176,
          k % 3 ? col : ice,
          alpha * (0.509 + 0.491 * w)
        )
      }
    }
    b.ring(x, y, 0, r, r * 0.108, ice, 0.173, alpha, r)
    b.ring(x, y + 0.163 * h, 0, 0.911 * r, r * 0.151, col, 0.105, alpha, 0.89 * r)
    const m = Math.ceil((j ? 74 : 122) * b.density)
    for (let i = 0; i < m; i++) {
      const a = (tau * i) / m,
        rad = 0.41 + 0.261 * Math.cos(7 * a + age * 0.773)
      b.put(x + r * rad * Math.cos(a), y + r * 0.244 * Math.sin(a), r * rad * Math.sin(a), 0.184, glow, alpha)
    }
    b.put(x, y, 0, 0.896, pearl, alpha)
    const strands = j ? 7 : 11
    const length = Math.ceil((j ? 19 : 31) * b.density)
    for (let i = 0; i < strands; i++) {
      const a = (i * tau) / strands
      for (let k = 0; k <= length; k++) {
        const v = k / length
        const wave = b.reduced ? 0 : Math.sin(age * 3.56 - v * 5.317 + i) * v
        const u = x + r * ((0.511 + 0.224 * v) * Math.sin(a) + 0.204 * wave - 0.368 * v * v)
        const tip = y - h * v * (1.36 + 0.474 * Math.sin(a * 4)) * (0.93 - 0.077 * pulse)
        const z = r * 0.58 * Math.cos(a) + 0.177 * wave
        b.put(
          u,
          tip,
          z,
          k === length ? 0.276 : j ? 0.113 : 0.147,
          k === length ? sun : i % 3 ? pink : col,
          alpha
        )
        if (k === length && !j && i % 3 === 0) b.star(u, tip, z, 0.092, pearl, alpha)
      }
    }
  }
}

function plane(
  b: Sparks,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  col: number[],
  alpha: number,
  hero = false
) {
  const u = Math.cos(t) * r,
    v = Math.sin(t) * r
  const p = (dx: number, dy: number) => [x + dx * u - dy * v, y + dx * v + dy * u]
  const nose = p(1.449, 0),
    tip = p(-1, -0.617),
    wing = p(-0.412, 0.032),
    top = p(-1, 0.741)
  const w = hero ? 0.234 : 0.149
  b.path([...nose, ...top, ...wing, ...tip, ...nose], z, col, w, alpha)
  b.path([...wing, ...nose], z + 0.057, pearl, w * 0.74, alpha)
  if (hero) {
    b.path([...p(-0.771, -0.412), ...p(-0.531, -0.629), ...p(-0.173, -0.341)], z, ice, 0.119, alpha)
    const n = 158 * b.density
    for (let i = 0; i < n; i++) {
      const s = i / n
      const [a, h] = p(-0.646 + s * 1.92, Math.sin(i * 47.91) * (1 - s) * 0.393)
      b.put(a, h, z, 0.137, i % 4 ? rose : pearl, alpha * 0.797)
    }
  }
}
function airmail(b: Sparks, t: number, seed: number) {
  const age = clamp(t, 0, 7.5)
  function at(f: number) {
    const trail = clamp(f / 3.294, 0, 1)
    const turn = trail * tau + 0.24
    const leave = Math.max(0, f - 3.294)
    return {
      x: Math.sin(turn) * 2.687 - 1.525 + leave * 1.287,
      y: -1.507 + 0.399 * f - 0.922 * Math.cos(turn) + 0.179 * leave,
      z: 1.63 * Math.sin(turn - 0.8) - 0.303 * leave,
    }
  }
  const n = Math.ceil(278 * b.density)
  const rng = seeded(seed)
  const fade = 1 - smooth(5.794, 7.481, age)
  for (let j = 0; j < n; j++) {
    const k = j / n
    const born = age - k * 3.271
    if (born < 0) break
    const q = at(born)
    b.put(q.x, q.y, q.z, 0.197, rose, (1 - k) * fade)
    b.put(
      q.x + (rng() - 0.5) * 0.44,
      q.y - k * k * 0.85 + rng() * 0.29,
      q.z + 0.246 * rng(),
      0.124,
      j % 5 ? pink : sun,
      (1 - k) * fade
    )
  }
  const p = at(age),
    prev = at(age - 0.017)
  const a = Math.atan2(p.y - prev.y, p.x - prev.x)
  plane(b, p.x, p.y, p.z, 0.276 + smooth(1.128, 3.629, t) * 0.925, a, rose, fade, true)
  for (let i = 0; i < 16; i++) {
    const f = age - 2.284 - i * 0.092
    if (f < 0) continue
    const r = smooth(0, 1.396, f)
    const y = 2.331 * Math.sin(i * 7.33) * r - 0.542 + 0.431 * f
    const x = -4.79 + f * (1.073 + 0.411 * Math.sin(5.854 * i))
    plane(
      b,
      x,
      y,
      -1.663 + 0.654 * Math.cos(i),
      0.191 + 0.156 * r,
      0.253 + 0.132 * Math.sin(f),
      sun,
      r * fade
    )
    for (let j = 0; j < 13 * b.density; j++)
      b.put(x - j * 0.092, y - j * 0.027, 0, 0.117, sun, (1 - j / 13) * fade * 0.734)
  }
}

function chime(b: Sparks, t: number) {
  const tilt = (b.reduced ? 0.036 : 0.342) * Math.sin(((t - 0.234) * Math.PI) / 1.718)
  const c = Math.cos(tilt),
    s = Math.sin(tilt)
  const r = smooth(-0.097, 0.593, t),
    fade = 1 - smooth(5.08, 6.38, t)
  for (let j = 0; j < 3; j++) {
    const age = t - 0.664 - 1.713 * j
    if (age < 0 || age > 2.818) continue
    const d = 2.036 + age * 1.663
    for (let k = 0; k < 3; k++)
      b.ring(
        0,
        -0.742 - 0.245 * k,
        0,
        d - 0.242 * k,
        d * 0.173,
        [sun, amber, pearl][k],
        0.214,
        (1 - smooth(0.318, 2.392, age)) * fade,
        d - 0.242 * k
      )
    b.pop(0, -1.043, 0, age, 2.522, sun, j + 47, 98, 1.635)
  }
  const put = (x: number, y: number, z: number, w: number, color: number[]) =>
    b.put((x * c - y * s) * r, 2.436 + (x * s + y * c) * r, z * r, w, color, fade * r)
  b.ring(0, 2.687, 0, 0.343, 0.411, sun, 0.259, r * fade)
  for (let j = 0; j < 27; j++) {
    const v = j / 26
    const width =
      (0.409 + 1.03 * Math.pow(Math.sin((v * Math.PI) / 2), 0.511)) * (1 + 0.278 * smooth(0.725, 0.947, v))
    const rim = j === 26 || j === 24 || j === 21 || j === 4 || j === 1
    const n = Math.max(6, Math.ceil((rim ? 103 : 28) * b.density))
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n
      put(
        width * Math.cos(a),
        -v * 3.474 + 0.146 * v * Math.sin(a),
        width * Math.sin(a),
        rim ? 0.234 : 0.159,
        rim ? pearl : i % 3 ? sun : amber
      )
    }
  }
  const n = Math.ceil(64 * b.density)
  const swing = Math.sin(((t + 0.192) * Math.PI) / 1.713)
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n
    put(0.279 * Math.cos(a) + swing * 0.859, -3.484 + 0.271 * Math.sin(a), 0, 0.192, sun)
    put(
      0.65 * Math.sin(a) ** 3,
      -1.893 + 0.553 * (0.8125 * Math.cos(a) - 0.311 * Math.cos(2 * a) - 0.133 * Math.cos(3 * a)),
      1.37,
      0.273,
      rose
    )
  }
}

function lucky(b: Sparks, t: number, seed: number) {
  const tilt = 0.114 * Math.sin(6 * t) * (b.reduced ? 0.035 : 1) + Math.PI * smooth(1.764, 2.937, t)
  const c = Math.cos(tilt),
    s = Math.sin(tilt)
  const r = smooth(0, 0.61, t)
  const rise = 1.001 * smooth(1.72, 2.607, t)
  const alpha = 1 - smooth(4.28, 5.535, t)
  const dot = (u: number, v: number, z: number, w: number, ink: number[]) =>
    b.put(r * (u * c - v * s), r * (v * c + u * s) + rise, z, w, ink, r * alpha)
  const n = Math.ceil(49 * b.density)
  for (let i = 0; i <= n; i++) {
    const f = i / n,
      v = (f - 0.5) * 3.885,
      u = (f - 0.5) * 2.996
    for (const side of [-1, 1]) {
      dot(side * 1.498, v, 0, 0.279, scarlet)
      dot(1.386 * side, v * 0.92, 0, 0.143, sun)
      dot(u, side * 1.945, 0, 0.271, scarlet)
      dot(u, side * 1.796, 0, 0.144, amber)
    }
    if (!b.reduced)
      for (let j = 0; j < 8; j++)
        dot(u, -1.734 + 0.446 * j + Math.sin(13 * i + j) * 0.117, -0.068, 0.158, scarlet)
    dot(u, 0.59 + Math.abs(u) * 0.774, 0.091, 0.276, sun)
    dot(0.472 * Math.cos(tau * f), 0.612 + 0.466 * Math.sin(tau * f), 0.091, 0.255, pearl)
    dot(0.291 * Math.cos(tau * f), 0.612 + 0.291 * Math.sin(tau * f), 0.116, 0.314, sun)
  }
  const random = seeded(seed)
  for (let j = 0; j < 31; j++) {
    const a = t - (j === 0 ? 1.038 : 2.589 + random() * 1.509)
    if (a < 0 || a > 2.526) continue
    const x = j === 0 ? 0.077 : a * (random() - 0.5) * 6.47
    const y = j === 0 ? -1.81 - 2.77 * a * a : 2.227 + a * (1.14 + random() * 3.113) - 3.561 * a * a
    const z = 0.191 + Math.sin(j * 3.6) * a
    const fade = 1 - smooth(1.17, 2.087, a)
    const radius = j === 0 ? 0.327 : 0.161 + random() * 0.134
    const width = radius * (0.326 + 0.673 * Math.abs(Math.cos(j + a * 5)))
    b.ring(x, y, z, width, radius, sun, 0.173, fade)
    b.put(x, y, z, 0.136, pearl, fade, 3)
    for (let m = 1; m <= 6; m++)
      b.put(x - 0.037 * m * x, y + 0.084 * m * a, z, 0.119, amber, (1 - m / 7) * fade)
  }
}

function nebula(b: Sparks, t: number, seed: number) {
  if (t < 4.578) {
    const collapse = 1 - smooth(3.221, 4.319, t)
    const seedIn = smooth(0, 0.798, t)
    const n = Math.ceil(573 * b.density)
    const time = b.reduced ? 0.23 * t : t
    for (let j = 0; j < n; j++) {
      const a = (tau * j) / n + time
      const v = Math.cos(a) * 4.722 * collapse * seedIn
      const h = Math.sin(a) * 0.496 * collapse * seedIn
      b.put(
        v * 0.941 - h * 0.347,
        v * 0.347 + h * 0.941,
        2.337 * Math.sin(a),
        0.262,
        j % 4 ? amber : pearl,
        collapse
      )
      if (j % 2 === 0)
        b.put(v * 0.837 - h * 0.29, v * 0.297 + h * 0.796, 2.106 * Math.sin(a), 0.197, sun, collapse)
    }
    b.ring(0, 0, 0, 1.227 * collapse, 1.219 * collapse, purple, 0.373, seedIn * collapse)
    b.ring(0, 0, 0, 1.132 * collapse, 1.132 * collapse, pink, 0.186, seedIn * collapse)
    const m = Math.round(182 * b.density)
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < m; i++) {
        const u = i / m
        const r = collapse * seedIn * (1.26 + 3.66 * u * u)
        const a = (tau * j) / 8 - 0.72 * time + u * 3.539
        const px = r * Math.cos(a),
          py = r * Math.sin(a)
        b.put(
          px,
          py,
          1.17 * Math.sin(u * 3.44),
          0.067 + 0.087 * u,
          j % 3 ? (j % 2 ? blue : violet) : sun,
          (0.725 + 0.239 * Math.sin(u * 27 + time * 9)) * collapse
        )
        if (!b.reduced && i % 4 === 0)
          b.put(px + 0.075 * Math.cos(6 * i), py + 0.122 * Math.sin(4 * i), 0, 0.177, pearl, collapse)
      }
    if (t > 3.999) b.star(0, 0, 0, 0.136, pearl)
  }
  b.pop(0, 0, 0, t - 4.617, 4.451, sun, seed, 261, 2.143)
  b.pop(0, 0, 0, t - 4.912, 2.87, violet, seed + 1, 173, 1.678)
}
const drawings = { bluewhale: whale, medusa, airmail, lucky, chime, nebula }
export function picture(b: Sparks, id: Picture, t: number, seed: number) {
  if (t < 0 || t > lengths[id]) return
  b.opacity *= 1 - smooth(lengths[id] - 0.514, lengths[id], t)
  // The first small shockwave separates the ascent from the slow reveal.
  b.pop(0, 0, 0, t, 2.188, tones[id], seed, 92, 1.032)
  drawings[id](b, t, seed)
}
