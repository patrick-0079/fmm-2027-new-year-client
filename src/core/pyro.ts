import type { Fuse } from './items.ts'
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
    height: tall ? 0.46 : 0.132,
    delay: tall ? 0.577 : ring ? 0.184 : 0.151,
  }
}
export const fuseLayout = {
  crackers: layout('crackers'),
  rosette: layout('rosette'),
  thunder: layout('thunder'),
}

export const platforms = {
  fan: { w: 0.564, d: 0.238, height: 0.597, clear: 4.25 },
  lotus: { w: 0.439, d: 0.439, height: 0.31, clear: 3.44 },
  waterfall: { w: 1.022, d: 0.194, height: 2.05, clear: 2.36 },
  pinwheel: { w: 0.61, d: 0.256, height: 1.476, clear: 2.63 },
  spiral: { w: 0.328, d: 0.328, height: 0.427, clear: 4.87 },
} as const
export const reach = 3.96
export const shellHeight = (f: number) => 0.31 + f * (17.2 - 4.1 * f)
export const liftTime = 1.31
export const ballistics = {
  stardust: { speed: 19, range: 13.6 },
  meteor: { speed: 25, range: 22 },
  confetti: { speed: 13.6, range: 3.27 },
} as const
