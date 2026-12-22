import { type Part, gold, WOOD } from './blocks.ts'
import type { Fuse } from './inventory.ts'

import { fuseLayout } from './core/pyro.ts'
const drawLayout = (id: Fuse) => ({
  ...fuseLayout[id],
  counts: new Array<number>(fuseLayout[id].beats.length + 1).fill(0),
})
export const fuses = {
  crackers: drawLayout('crackers'),
  rosette: drawLayout('rosette'),
  thunder: drawLayout('thunder'),
}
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
