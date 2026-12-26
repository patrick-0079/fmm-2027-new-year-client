import { seeded, SHOW, smooth } from './rules.ts'
import { color3 } from './lighting.ts'
import { gold, pink, lilac, mint, ice } from './core/new-year.ts'

const palette = [gold, pink, lilac, mint, ice, 0xffe7ad, 0xff6848].map(color3)
const tau = Math.PI * 2
type Spark = (x: number, y: number, z: number, tint: number[], size: number, gain: number) => void

// Distant salvos share the sky's compass bearings. The camera translates
// with the sky, but never rotates it. Buildings and mountains still occlude
// the sparks. Nearby launch sites and the large pictures stay in world space.
const tiers = [
  { lanes: 18, elevation: 0.223, radius: 9.5 },
  { lanes: 14, elevation: 0.684, radius: 11.5 },
  { lanes: 9, elevation: 1.12, radius: 13 },
  { lanes: 2, elevation: 1.466, radius: 11 },
]

export function skyFireworks(t: number, low: boolean, reduced: boolean, emit: Spark, gain = 1) {
  if (t < 0 || t >= SHOW || gain <= 0) return
  const end = 1 - smooth(SHOW - 0.87, SHOW, t)
  const finale = smooth(51.2, 55, t)
  const n = reduced ? 16 : low ? 22 : 38
  const tail = reduced ? 1 : low ? 2 : 3
  let lane = 0
  for (const { lanes, elevation, radius } of tiers) {
    for (let i = 0; i < lanes; i++, lane++) {
      // Analytic timing lets a late arrival, a restored tab and another
      // player see the same volley without replaying any missed frames.
      const period = 2.45 + (lane % 5) * 0.137
      const phase = (lane * 0.618034) % 1
      // Let the next shell open before the older trails disappear.
      const latest = Math.floor(t / period + phase)
      for (let wave = latest; wave >= latest - 1; wave--) {
        const age = t - (wave - phase) * period
        const f = age / period
        if (f >= 1.16) break
        const rng = seeded((lane + 1) * 190093 + wave * 7517)
        const angle = (tau * (i + 0.126 * (rng() - 0.5))) / lanes + elevation * 0.93
        const pitch = elevation + (rng() - 0.5) * 0.066
        const reach = 103 + rng() * 7
        const range = Math.cos(pitch) * reach
        const x = Math.sin(angle) * range
        const y = Math.sin(pitch) * reach
        const z = -Math.cos(angle) * range
        const scale = radius * (0.82 + rng() * 0.27 + 0.19 * finale)
        const tone = palette[t - age >= 53 && lane % 3 ? 0 : Math.floor(rng() * palette.length)]
        const light = gain * end * (reduced ? 0.54 : 0.78) * (1 - smooth(0.72, 1.16, f))
        if (!reduced && f < 0.19) emit(x, y, z, palette[5], 0.84 * (1 - f * 4), light)
        for (let k = 0; k < n; k++) {
          const vy = (2 * k + 1) / n - 1
          const span = Math.sqrt(1 - vy * vy)
          const a = k * 2.399963 + wave
          const vx = Math.cos(a) * span
          const vz = Math.sin(a) * span
          const speed = 0.76 + 0.28 * rng()
          const size = (0.22 + 0.17 * rng()) * (reduced ? 1 : 0.9 + 0.1 * Math.sin(13 * age + k))
          const color = k % 6 === 0 ? palette[5] : tone
          for (let j = 0; j < tail; j++) {
            const s = age - j * 0.094
            if (s < 0) break
            const r = scale * speed * (1 - Math.exp(-s * 2.05))
            emit(
              x + r * vx,
              y + r * vy - 0.92 * s * s,
              z + r * vz,
              color,
              size * (1 - 0.22 * j),
              light * (1 - 0.34 * j)
            )
          }
        }
      }
    }
  }
}
