import { fuses, type Fuse } from './items.ts'

// Every beat owns whole charges. The visible prefix, live hull and sparks
// all use the same coordinates, even for rows that detonate together.
type Charge = { x: number; z: number; angle: number }
function layout(id: Fuse) {
  const [count, delay, height, rx, rz, clear] = {
    crackers: [14, 0.151, 0.132, 0.094, 0.111, 2.94],
    rosette: [10, 0.184, 0.132, 0.115, 0.111, 2.94],
    thunder: [5, 0.577, 0.46, 0.176, 0.111, 3.65],
    rattler: [19, 0.119, 0.195, 0.101, 0.115, 2.7],
    plumfire: [6, 0.328, 0.152, 0.113, 0.113, 2.85],
    doublekick: [1, 0.72, 0.605, 0.153, 0.153, 8.45],
    bamboo: [6, 0.405, 0.653, 0.115, 0.12, 3.56],
    salute: [4, 0.526, 0.392, 0.129, 0.13, 5.9],
  }[id]
  const polar = (r: number, angle: number) => ({ x: r * Math.sin(angle), z: r * Math.cos(angle), angle })
  const beats = Array.from({ length: count }, (_, i): Charge[] => {
    switch (id) {
      case 'rosette':
        return [0, Math.PI].map((a) => polar(0.584, a + (Math.PI * i) / count))
      case 'plumfire':
        return i === 0
          ? [polar(0, 0)]
          : Array.from({ length: 5 }, (_, j) => polar(i * 0.128, Math.PI + Math.PI * 0.4 * j))
      case 'rattler':
        return [{ x: (i - 9) * 0.121, z: 0.265 * Math.sin(i * 0.56), angle: -0.93 * Math.cos(i * 0.56) }]
      case 'thunder':
        return [{ x: (i - 2) * 0.349, z: 0, angle: 0 }]
      case 'doublekick':
        return [polar(0, 0)]
      case 'bamboo':
        return [{ x: (i - 2.5) * 0.217, z: i % 2 ? 0.087 : -0.087, angle: 0 }]
      case 'salute':
        return Array.from({ length: 4 }, (_, j) => ({ x: (j - 1.5) * 0.238, z: (1.5 - i) * 0.238, angle: 0 }))
      case 'crackers':
        return [{ x: (i - 6.5) * 0.147, z: i % 2 ? 0.063 : -0.063, angle: i % 2 ? 0.39 : -0.39 }]
    }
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
      w: (right - left) / 2 + rx,
      d: (far - near) / 2 + rz,
    }
  })
  return { beats, bounds, height, delay, clear }
}
export const fuseLayout = Object.fromEntries(fuses.map((id) => [id, layout(id)])) as Record<
  Fuse,
  ReturnType<typeof layout>
>
export const doubleLift = 0.724
export const kickHeight = (t: number) => 0.263 + t * (9.58 - 3.38 * t)
export const wishHeight = (t: number) => {
  const a = Math.max(0, t - 0.98)
  return a * 1.912 * (1 - Math.exp(-a * 1.12))
}
export const platforms = {
  fan: { w: 0.564, d: 0.238, height: 0.597, clear: 4.25 },
  lotus: { w: 0.439, d: 0.439, height: 0.31, clear: 3.44 },
  waterfall: { w: 1.022, d: 0.194, height: 2.05, clear: 2.36 },
  pinwheel: { w: 0.61, d: 0.256, height: 1.476, clear: 2.63 },
  spiral: { w: 0.328, d: 0.328, height: 0.427, clear: 4.87 },
  milkfrog: { w: 0.426, d: 0.375, height: 0.973, clear: 3.14 },
  express: { w: 0.73, d: 0.73, height: 0.56, clear: 3.72 },
  pawprint: { w: 0.407, d: 0.356, height: 0.79, clear: 3.1 },
  lion: { w: 0.451, d: 0.434, height: 0.97, clear: 3.75 },
  wishlamp: { w: 0.335, d: 0.335, height: 0.9, clear: 16.5 },
} as const
export const reach = 3.96
export const shellHeight = (f: number) => 0.31 + f * (14.24 - 3.71 * f)
export const liftTime = 1.31
export const ballistics = {
  stardust: { speed: 19, range: 13.6 },
  meteor: { speed: 25, range: 22 },
  confetti: { speed: 13.6, range: 3.27 },
  mic: { speed: 21, range: 9 },
  foxwand: { speed: 24, range: 12.4 },
  tidefan: { speed: 20, range: 10.3 },
  skywriter: { speed: 36, range: 15 },
  snap: { speed: 17, range: 8.5 },
  treasure: { speed: 19, range: 7.6 },
} as const
