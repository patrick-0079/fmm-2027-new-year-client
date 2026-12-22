import { color3 } from './lighting.ts'
import { smooth, seeded } from './rules.ts'

export const tau = Math.PI * 2
export const sun = color3(0xffbe42),
  pearl = color3(0xfff2bc),
  amber = color3(0xff7026),
  scarlet = color3(0xff3934),
  rose = color3(0xff4986),
  pink = color3(0xff9dc8),
  ice = color3(0xc4f5ff),
  aqua = color3(0x41e8ff),
  mint = color3(0x46ffc9),
  blue = color3(0x488cff),
  violet = color3(0xb270ff),
  purple = color3(0xdb55eb)
export const candy = [rose, sun, aqua, violet, mint, pearl]
export type Dot = (
  x: number,
  y: number,
  z: number,
  size: number,
  col: number[],
  alpha: number,
  style?: number
) => void

// A right-handed local frame fixed at ignition. The artwork stays in world
// space and retains its parallax from other viewing angles.
export class Sparks {
  c: number
  s: number
  u: number
  v: number
  x: number
  y: number
  z: number
  dot: Dot
  scale: number
  density: number
  opacity: number
  reduced: boolean
  constructor(
    dot: Dot,
    x: number,
    y: number,
    z: number,
    yaw: number,
    pitch: number,
    scale: number,
    density: number,
    reduced: boolean,
    opacity = 1
  ) {
    this.dot = dot
    this.x = x
    this.y = y
    this.z = z
    this.c = Math.cos(yaw)
    this.s = Math.sin(yaw)
    this.u = Math.cos(pitch)
    this.v = Math.sin(pitch)
    this.scale = scale
    this.density = density
    this.opacity = opacity
    this.reduced = reduced
  }
  put(x: number, y: number, z: number, size: number, col: number[], alpha = 1, style = 0) {
    const a = this.scale,
      depth = y * this.v + z * this.u
    this.dot(
      this.x + a * (x * this.c + depth * this.s),
      this.y + a * (y * this.u - z * this.v),
      this.z + a * (depth * this.c - x * this.s),
      size * a,
      col,
      alpha * this.opacity,
      style
    )
  }
  path(points: number[], z: number, col: number[], size: number, alpha = 1) {
    if (alpha < 0.01 || size < 0.0001) return
    for (let i = 2; i < points.length; i += 2) {
      const x = points[i - 2],
        y = points[i - 1]
      const dx = points[i] - x,
        dy = points[i + 1] - y
      const n = Math.max(1, Math.ceil((Math.hypot(dx, dy) * this.density) / (size * 0.267)))
      for (let j = 0; j < n; j++) this.put(x + (dx * j) / n, y + (dy * j) / n, z, size, col, alpha)
    }
    this.put(points[points.length - 2], points[points.length - 1], z, size, col, alpha)
  }
  ring(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    col: number[],
    size: number,
    alpha = 1,
    tilt = 0
  ) {
    if (alpha < 0.01 || size < 0.0001) return
    const n = Math.max(8, Math.ceil((11 * (rx + ry) * this.density) / size))
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n
      this.put(x + rx * Math.cos(a), y + ry * Math.sin(a), z + tilt * Math.sin(a), size, col, alpha)
    }
  }
  star(x: number, y: number, z: number, r: number, col: number[], alpha = 1) {
    if (alpha < 0.01) return
    const n = Math.max(1, Math.ceil(3 * this.density))
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI * 0.2,
        b = a + Math.PI * 0.2
      const d = i % 2 ? 0.429 : 1,
        e = i % 2 ? 1 : 0.429
      for (let j = 0; j < n; j++) {
        const k = j / n
        this.put(
          x + r * (d * Math.sin(a) * (1 - k) + e * Math.sin(b) * k),
          y + r * (d * Math.cos(a) * (1 - k) + e * Math.cos(b) * k),
          z,
          r * 0.938,
          col,
          alpha
        )
      }
    }
    this.put(x, y, z, r * 1.51, pearl, alpha * 0.8)
  }
  // A common radial impulse with gravity, drag and short sparkling tails.
  pop(
    x: number,
    y: number,
    z: number,
    t: number,
    r: number,
    ink: number[],
    seed: number,
    count = 60,
    duration = 1.12
  ) {
    if (t < 0 || t > duration) return
    const rng = seeded(seed)
    const n = Math.ceil(this.density * count),
      trails = this.reduced ? 1 : this.density > 0.61 ? 4 : 2
    const f = t / duration
    for (let j = 0; j < n; j++) {
      const a = j * 2.399963,
        h = (2 * (j + 0.5)) / n - 1
      const d = Math.sqrt(1 - h * h),
        cx = Math.cos(a) * d,
        cz = Math.sin(a) * d
      const speed = r * (0.623 + 0.43 * rng())
      const alpha = 1 - smooth(0.134 + 0.433 * rng(), 1, f)
      for (let k = 0; k < trails; k++) {
        const age = f - k * 0.024
        if (age < 0) break
        const s = speed * (1 - Math.exp(-5.3 * age))
        this.put(
          x + s * cx,
          y + h * s - age * age * r * 0.877,
          z + s * cz,
          (0.134 + 0.032 * r) * (1 - 0.167 * k),
          j % 5 ? ink : pearl,
          alpha * (1 - k / trails)
        )
      }
    }
  }
}
export function note(b: Sparks, x: number, y: number, z: number, r: number, ink: number[], alpha: number) {
  b.ring(x, y, z, r * 0.229, r * 0.158, ink, r * 0.455, alpha)
  b.put(x, y, z, r * 0.27, ink, alpha, 3)
  b.put(x - 0.073 * r, y - 0.04 * r, z, r * 0.449, pearl, alpha)
  b.path(
    [
      x + 0.124 * r,
      y,
      x + 0.124 * r,
      y + r * 0.955,
      x + 0.593 * r,
      y + r * 0.814,
      x + 0.664 * r,
      y + r * 0.643,
    ],
    z,
    ink,
    r * 0.61,
    alpha
  )
}
export function fox(b: Sparks, x: number, y: number, z: number, scale: number, alpha: number, t: number) {
  for (const s of [-1, 1]) {
    const u = s * scale
    b.path(
      [
        x,
        y + 0.657 * scale,
        x + 0.37 * u,
        y + 0.699 * scale,
        x + 0.91 * u,
        y + 1.084 * scale,
        x + 0.822 * u,
        y + 0.201 * scale,
        x + u,
        y - 0.012 * scale,
        x + 0.553 * u,
        y - 0.394 * scale,
        x,
        y - 0.534 * scale,
      ],
      z,
      amber,
      0.199 * scale,
      alpha
    )
    b.path(
      [x + 0.74 * u, y + 0.714 * scale, x + 0.55 * u, y + 0.601 * scale, x + 0.713 * u, y + 0.481 * scale],
      z,
      rose,
      0.163 * scale,
      alpha
    )
    b.path(
      [x + 0.894 * u, y, x + 0.328 * u, y - 0.175 * scale, x, y - 0.4 * scale],
      z,
      pearl,
      0.223 * scale,
      alpha
    )
    const blink = Math.sin(6 * t) > 0.9 ? 0.09 : 0.011
    b.path(
      [
        x + 0.247 * u,
        y + 0.098 * scale,
        x + 0.33 * u,
        y + (0.098 + blink) * scale,
        x + 0.421 * u,
        y + 0.098 * scale,
      ],
      z + 0.06,
      sun,
      0.294 * scale,
      alpha
    )
    b.put(x + 0.531 * u, y - 0.022 * scale, z + 0.072, 0.103 * scale, rose, alpha, 3)
  }
  b.put(x, y - 0.109 * scale, z + 0.087, 0.128 * scale, pink, alpha, 3)
}
