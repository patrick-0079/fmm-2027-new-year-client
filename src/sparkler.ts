import { Vector3, type Object3D } from 'three'
import { gold, cream, star, BEAM, type Part } from './blocks.ts'
import { color3 } from './lighting.ts'
import { smooth, seeded } from './rules.ts'
import type { Details } from './effects.ts'

const head = 0.551,
  end = 0.183,
  segments = 20
const coating = (remaining: number) => Math.min(1, Math.max(0, remaining / 15.6))
export const spentSegments = (remaining: number) => Math.round(segments * (1 - coating(remaining)))
const fire = color3(0xff9638),
  sun = color3(0xffd361),
  white = color3(0xfffbe3),
  rose = color3(0xff8079)
export function sparklerRod(p: Part, spent = false) {
  p.box(0, 0.207, 0, 0.017, 0.722, 0.018, spent ? 0x6e596c : 0xb19b96, BEAM)
  p.box(0, -0.013, 0, 0.045, 0.281, 0.043, 0xe24255)
  for (const y of [-0.142, 0.094, 0.116]) p.box(0, y, 0, 0.05, 0.016, 0.048, gold)
  p.glyph(star, 0, 0.149, 0, 0.021, 0.041, gold)
  for (const s of [-1, 1]) p.cube(0, 0.149, 0.023 * s, 0.043, cream)
  if (!spent) p.box(0, (head + end) / 2, 0, 0.027, head - end, 0.029, 0xe8c48c)
  else
    for (let i = 0; i < segments; i++) {
      const length = (head - end) / segments
      p.box(0, end + (i + 0.5) * length, 0, 0.027, length, 0.029, 0xe8c48c)
    }
}
const random = seeded(513791)
const seeds = Array.from({ length: 257 }, () => {
  const a = random() * Math.PI * 2,
    vertical = 2 * random() - 1
  const speed = 0.41 + random() ** 2 * 1.794
  const r = Math.sqrt(1 - vertical * vertical) * speed
  return {
    x: Math.cos(a) * r,
    y: vertical * speed + 0.246,
    z: Math.sin(a) * r,
    life: 0.112 + random() * 0.457,
    fork: random() > 0.785,
    size: 0.039 + 0.047 * random(),
    spin: random() * 6.28,
  }
})

// Samples are taken on the actual animated wand. Birth positions interpolate
// in world space, so a quick wrist movement writes a continuous light trail.
export class SparklerTrail {
  private path = Array.from({ length: 64 }, () => ({ at: -10, p: new Vector3() }))
  private head = 0
  private source?: Object3D
  private cursor = new Vector3()
  private lerp = new Vector3()
  clear() {
    this.source = undefined
    for (const q of this.path) q.at = -10
  }
  shift(x: number, z: number) {
    for (const q of this.path) {
      q.p.x += x
      q.p.z += z
    }
  }
  draw(
    out: Details,
    wand: Object3D,
    remaining: number,
    scale: number,
    reduced: boolean,
    low: boolean,
    remote = false
  ) {
    const t = 16 - remaining
    const p = wand.localToWorld(this.cursor.set(0, end + (head - end) * coating(remaining), 0))
    const last = this.path[this.head]
    if (this.source !== wand || last.at > t || t - last.at > 0.18 || last.p.distanceToSquared(p) > 1.17)
      this.clear()
    this.source = wand
    if (last.at < t - 0.006) this.head = (this.head + 1) % 64
    const cur = this.path[this.head]
    cur.at = t
    cur.p.copy(p)
    const flare = reduced
      ? 0
      : (0.47 + 0.53 * Math.sin(22 * t + Math.cos(47 * t))) * (0.5 + 0.5 * Math.sin(7 * t))
    const heat = Math.min(0.45 + 0.55 * smooth(0, 0.265, t), smooth(0, 0.619, remaining))
    const size = (1 + 0.39 * flare) * heat * scale
    out.dot(p.x, p.y, p.z, 0.418 * size, sun, 0.43, 4)
    out.dot(p.x, p.y, p.z, 0.269 * size, white, 0.99)
    const rate = remote ? 51 : reduced ? 34 : low ? 109 : 184
    const total = Math.floor(t * rate)
    let index = this.head
    for (let i = total; i >= 0 && total - i <= Math.ceil(0.61 * rate); i--) {
      const born = i / rate
      let newer = this.path[index],
        older = this.path[(index + 63) % 64]
      while (older.at > born && older.at < newer.at) {
        index = (index + 63) % 64
        newer = older
        older = this.path[(index + 63) % 64]
      }
      if (older.at < 0 || older.at >= newer.at || born < older.at) break
      const start = this.lerp.lerpVectors(older.p, newer.p, (born - older.at) / (newer.at - older.at))
      const a = t - born
      if (a < 0.275 && !reduced) {
        out.dot(
          start.x,
          start.y - 0.226 * a * a,
          start.z,
          0.113 * scale * (1 - 1.9 * a),
          a < 0.118 ? white : fire,
          heat * (1 - a / 0.275)
        )
      }
      const v = seeds[i % seeds.length]
      if (a > v.life) continue
      const fraction = a / v.life
      const opacity = (1 - smooth(0.535, 1, fraction)) * smooth(0, 0.71, 16 - born)
      const k =
        scale * (reduced ? 0.49 : 1) * (0.82 + 0.241 * Math.sin(born * 17) + 0.33 * Math.exp(-5 * born))
      const count = remote || reduced ? 1 : low ? 3 : 6
      for (let j = 0; j < count; j++) {
        const b = a - j * 0.008
        if (b < 0) break
        const r = (k * b) / (1 + 1.087 * b)
        const x = start.x + r * v.x,
          y = start.y + r * v.y - 2.71 * b * b * k,
          z = start.z + r * v.z
        const col = fraction < 0.206 ? white : fraction > 0.714 ? (i % 6 ? fire : rose) : sun
        const strength = 1 - (0.83 * j) / count
        out.dot(x, y, z, v.size * scale * strength, col, opacity * strength)
        if (!j && v.fork && fraction > 0.681 && !reduced && !remote) {
          const d = (fraction - 0.681) * 0.219 * scale
          for (let m = 0; m < 3; m++) {
            const angle = v.spin + 2.094 * m
            out.dot(
              x + d * Math.cos(angle),
              y + d * Math.sin(angle),
              z + d * 0.16,
              0.064 * scale,
              white,
              opacity
            )
          }
        }
      }
    }
    return { p, intensity: (0.774 + 0.281 * flare) * heat }
  }
}
