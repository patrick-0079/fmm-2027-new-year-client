import { type Part, gold, WOOD } from './blocks.ts'
import type { Fuse } from './inventory.ts'

// A beat may light one or two charges. Their local coordinates are shared
// by the mesh, the flash, falling paper, and the shrinking collision bounds.
type Charge = { x: number; z: number; angle: number }
function layout(id: Fuse) {
  const ring = id === 'rosette'
  const tall = id === 'thunder'
  const count = tall ? 5 : ring ? 10 : 14
  const beats = Array.from({ length: count }, (_, i): Charge[] => {
    if (ring)
      return [0, Math.PI].map((offset) => {
        const angle = offset + (Math.PI * i) / count
        return { x: 0.584 * Math.sin(angle), z: 0.584 * Math.cos(angle), angle }
      })
    if (tall) return [{ x: (i - 2) * 0.349, z: 0, angle: 0 }]
    return [{ x: (i - 6.5) * 0.147, z: i % 2 ? 0.063 : -0.063, angle: i % 2 ? 0.39 : -0.39 }]
  })
  const bounds = beats.map((_, i) => {
    const live = beats.slice(i).flat()
    const xs = live.map((k) => k.x),
      zs = live.map((k) => k.z)
    const left = Math.min(...xs),
      right = Math.max(...xs),
      near = Math.min(...zs),
      far = Math.max(...zs)
    return {
      x: (left + right) / 2,
      z: (near + far) / 2,
      w: (right - left) / 2 + (tall ? 0.176 : ring ? 0.115 : 0.094),
      d: (far - near) / 2 + 0.111,
    }
  })
  return {
    beats,
    bounds,
    counts: new Array<number>(count + 1).fill(0),
    height: tall ? 0.46 : 0.132,
    delay: tall ? 0.577 : ring ? 0.184 : 0.151,
  }
}
export const fuses = { crackers: layout('crackers'), rosette: layout('rosette'), thunder: layout('thunder') }

export function buildFuse(p: Part, id: Fuse) {
  const { beats, counts } = fuses[id]
  // Reverse order makes every surviving fuse a prefix of the original
  // instance buffers. No rescaling, repositioning or per-pop GPU uploads.
  for (let i = beats.length - 1; i >= 0; i--) {
    for (const { x, z, angle } of beats[i]) {
      const q = p.at(x, 0, z, angle)
      const scarlet = i % 2 ? 0xe52736 : 0xd41e3d
      if (id === 'thunder') {
        q.box(0, 0.039, 0, 0.349, 0.036, 0.027, 0xb84227, WOOD)
        q.box(0, 0.024, 0, 0.219, 0.047, 0.216, 0x842840, WOOD)
        q.box(0, 0.21, 0, 0.16, 0.356, 0.158, scarlet)
        for (const h of [0.089, 0.192, 0.33]) q.box(0, h, 0, 0.168, 0.03, 0.168, gold)
        q.box(0, 0.39, 0, 0.108, 0.015, 0.109, 0x682c44)
        q.box(0, 0.413, 0, 0.029, 0.055, 0.021, 0xe0b777)
      } else {
        if (id === 'rosette') q.box(0, 0.036, -0.034, 0.184, 0.038, 0.034, 0xee8936, WOOD)
        else p.box(x, 0.033, 0, 0.147, 0.039, 0.041, 0xc03226, WOOD)
        q.box(0, 0.061, 0, 0.108, 0.104, 0.184, scarlet)
        for (const k of [-1, 1]) q.box(0, 0.063, k * 0.063, 0.114, 0.11, 0.023, gold)
        if (id === 'rosette') q.box(0, 0.061, 0.097, 0.067, 0.07, 0.016, 0xf78735)
      }
    }
    counts[i] = p.world.bricks.length
  }
}
