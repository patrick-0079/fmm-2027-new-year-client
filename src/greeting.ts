import { Sparks, pearl, ice, rose, sun, mint, amber, pink } from './spark-art.ts'
import { seeded, smooth } from './rules.ts'

// Four hand-plotted glyphs on a 16-unit grid. No browser font, canvas,
// billboard or camera tracking. Each spark has a fixed place in the sky.
const strokes = [
  // 新
  [
    [3, 0, 4, 1],
    [0.2, 2.35, 7.36, 2.35],
    [1.61, 3.74, 2.44, 5.76],
    [6.39, 3.74, 5.37, 5.76],
    [0, 6.15, 7.7, 6.15],
    [0.34, 8.93, 7.46, 8.93],
    [3.94, 6.27, 3.94, 14.31, 2.68, 14.31],
    [1.85, 10.7, 0.14, 13.11],
    [5.91, 10.67, 6.83, 11.99],
    [14.03, 0.87, 9.36, 2.41, 9.36, 9.84, 8.84, 12.27, 7.53, 14.33],
    [9.4, 6.26, 14.8, 6.26],
    [12.94, 6.24, 12.94, 14.52],
  ],
  // 年
  [
    [3.82, 0.13, 2.73, 2.91, 0.52, 5.42],
    [3, 2.4, 13.79, 2.4],
    [2.92, 6.17, 12.78, 6.17],
    [2.92, 6.17, 2.92, 10.42],
    [0.14, 10.42, 14.54, 10.42],
    [8.14, 2.56, 8.14, 14.67],
  ],
  // 快
  [
    [0.78, 3.94, 0.15, 7.48],
    [2.64, 0.04, 2.64, 14.62],
    [4.12, 3.82, 4.94, 5.37],
    [5.61, 3.07, 12.81, 3.07, 12.81, 7.48],
    [4.77, 7.76, 14.79, 7.76],
    [9.13, 0.23, 9.13, 6.12, 8.89, 8.74, 8, 11.34, 6.55, 13.17, 4.82, 14.45],
    [9.48, 7.82, 10.45, 10.12, 11.89, 12.31, 14.52, 14.36],
  ],
  // 乐
  [
    [13.28, 0.53, 8.2, 1.36, 2.64, 1.91, 1.63, 7.04, 14.12, 7.04],
    [7.78, 3.31, 7.78, 14.21, 5.55, 14.21],
    [4.24, 9.71, 2.62, 11.68, 0.63, 13.24],
    [10.91, 9.62, 12.71, 11.23, 14.32, 13.28],
  ],
]

const random = seeded(20270101)
const ink = [sun, ice, rose, mint]
const embers = strokes.map((glyph, g) =>
  glyph.flatMap((stroke, i) => {
    const dots = []
    for (let j = 2; j < stroke.length; j += 2) {
      const x = stroke[j - 2],
        y = stroke[j - 1]
      const u = stroke[j] - x,
        v = stroke[j + 1] - y,
        n = Math.ceil(Math.hypot(u, v) / 0.93)
      for (let k = 0; k <= (j === stroke.length - 2 ? n : n - 1); k++) {
        dots.push({
          x: (x + (u * k) / n - 7.32) * 0.151,
          y: (7.27 - y - (v * k) / n) * 0.163,
          depth: random() - 0.5,
          delay: ((i + k / n) * 0.496) / glyph.length,
          phase: random(),
          ink: ink[g],
        })
      }
    }
    return dots
  })
)

export const letterDelay = 0.596
export function greeting(b: Sparks, time: number) {
  for (let i = 0; i < 4; i++) {
    const t = time - letterDelay * i
    if (t < -0.831) break
    const cx = (i - 1.5) * 2.946
    if (t < 0) {
      for (let j = 0; j < (b.reduced ? 5 : 16); j++) {
        const age = 1 + (t - 0.013 * j) / 0.831
        if (age > 0) b.put(cx, 0.381 - 6.84 * (1 - age), 0, 0.417 - 0.018 * j, j % 3 ? ink[i] : pearl, age)
      }
      continue
    }
    b.pop(cx, 0.381, 0, t, 1.88, ink[i], 411 + i, 60, 0.973)
    for (const q of embers[i]) {
      const age = t - q.delay
      if (age < 0) continue
      const open = 1 - Math.exp(-age * 6.31)
      const sway = b.reduced ? 0 : Math.sin(q.phase * 10 + time * 6.45)
      const end = Math.max(0, time - 5.73 - i * 0.153 - q.phase * 0.507)
      const fade = 1 - smooth(0, 1.42, end)
      if (fade <= 0.008) continue
      const x = cx + q.x * open + 0.271 * q.depth * end
      const y = 0.381 + q.y * open - 0.073 * age - 1.437 * end * end
      b.put(x, y, 0.144 * q.depth, 0.512 + 0.067 * sway, q.ink, fade)
      if (!b.reduced) {
        b.put(x - 0.011, y + 0.027, 0.152 * q.depth, 0.294, pearl, (0.757 + 0.207 * sway) * fade)
        const f = (time * 0.919 + q.phase) % 1
        if (q.phase > 0.483)
          b.put(
            x + 0.183 * q.depth * f,
            y - 0.87 * f * f,
            0.217 * q.depth,
            0.219,
            q.phase > 0.65 ? sun : q.ink,
            (1 - f) * fade
          )
      }
    }
  }
  const fade = smooth(0.088, 1.19, time) * (1 - smooth(5.93, 7.47, time))
  for (const side of [-1, 1]) {
    const n = b.reduced ? 38 : 105
    for (let i = 0; i < n; i++) {
      const k = i / n
      if (k > smooth(0.42, 3.33, time)) break
      const height = -1.785 + 0.717 * k * k
      const pulse = Math.sin(12.57 * k - time * 3.83)
      b.put(
        side * (0.63 + k * 5.823),
        height,
        0.021,
        0.172 + 0.051 * pulse,
        i % 5 ? amber : pearl,
        fade * (0.67 + 0.284 * pulse)
      )
    }
    b.star(6.335 * side, 0.32, 0, 0.26, pearl, fade)
    b.star(5.704 * side, 1.38, 0, 0.141, sun, fade)
  }
  b.star(0, -1.768, 0, 0.325, pink, fade)
}
