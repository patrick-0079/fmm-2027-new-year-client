import { strands, hangable, type Strand, type Mount } from './core/hanging.ts'
import { type Part, gold, cream, WOOD, star, LIGHT } from './blocks.ts'
import { fuses as ids, type Fuse, type Volley } from './inventory.ts'

import { fuseLayout } from './core/pyro.ts'
const drawLayout = (id: Fuse) => ({
  ...fuseLayout[id],
  counts: new Array<number>(fuseLayout[id].beats.length + 1).fill(0),
})
export const fuses = Object.fromEntries(ids.map((id) => [id, drawLayout(id)])) as Record<
  Fuse,
  ReturnType<typeof drawLayout>
>

const colors = [0xcf233a, 0x217f9d, 0xf14943, 0x93296b]
function tube(p: Part, w: number, h: number, c: number, band: number = gold) {
  p.box(0, h * 0.5, 0, w, h, w, c)
  for (const v of [0.12, 0.81]) p.box(0, h * v, 0, w * 1.058, 0.042, w * 1.058, band)
  p.box(0, h, 0, w * 0.683, 0.011, w * 0.683, 0x5c263d)
  p.box(0, h + 0.023, 0, 0.023, 0.052, 0.022, cream)
}
export function kickCasing(p: Part) {
  tube(p, 0.196, 0.526, 0xea223b)
  for (let j = 0; j < 4; j++) {
    const face = p.at(0, 0.249, 0, (j * Math.PI) / 2)
    face.glyph(star, 0, 0, 0.103, 0.022, 0.018, gold)
    face.box(0, -0.124, 0.103, 0.195, 0.019, 0.021, cream)
  }
}
export function pocketVolley(p: Part, id: Volley) {
  switch (id) {
    case 'doublekick':
      kickCasing(p.at(0, -0.086, 0))
      break
    case 'bamboo':
      for (let j = -1; j <= 1; j++) {
        const f = p.at(j * 0.122, -0.104, j === 0 ? 0.046 : 0)
        tube(f, 0.118, 0.474 + j * 0.071, j === 0 ? 0x379b69 : 0x71b34e, 0xffd359)
        f.box(0, 0.203, 0, 0.126, 0.08, 0.125, 0xe83b38)
      }
      break
    case 'salute':
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          tube(p.at(i * 0.117, -0.07, j * 0.117), 0.101, 0.311 - 0.064 * j, colors[1 + i + (j === 0 ? 1 : 0)])
      p.box(0, 0.044, 0, 0.361, 0.115, 0.362, 0xae1b37)
      p.glyph(star, 0, 0.043, 0.189, 0.019, 0.021, gold, LIGHT)
      break
    case 'plumfire':
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 0.4
        for (let j = 1; j < 3; j++) {
          const q = p.at(0.083 * j * Math.sin(a), 0.142 + 0.083 * j * Math.cos(a), 0)
          q.box(0, 0, 0, 0.097, 0.096, 0.17, j === 1 ? 0xcf203e : 0xff5985)
          q.box(0, 0, 0.089, 0.07, 0.069, 0.019, j === 1 ? gold : cream)
        }
      }
      p.cube(0, 0.142, 0.042, 0.127, gold)
      break
    case 'rattler':
      for (let j = 0; j < 10; j++) {
        const f = p.at(0.097 * Math.sin(j * 0.693), j * 0.062 - 0.136, 0)
        f.box(0, 0, 0, 0.152, 0.061, 0.076, j % 3 ? 0xed3d2e : gold)
        f.box(0, 0, 0.04, 0.029, 0.057, 0.014, 0xffd880)
      }
      snakeHead(p.at(0.012, 0.46, 0))
      break
  }
}
function snakeHead(p: Part) {
  p.box(0, 0, 0, 0.161, 0.107, 0.152, 0xd42a38)
  for (const side of [-1, 1]) {
    p.cube(side * 0.051, 0.017, 0.07, 0.054, cream)
    p.cube(side * 0.054, 0.017, 0.097, 0.029, 0x431633)
    p.box(side * 0.06, 0.061, -0.012, 0.042, 0.065, 0.044, gold)
  }
  p.box(0, -0.031, 0.069, 0.128, 0.033, 0.057, gold)
}
export function buildFuse(p: Part, id: Fuse) {
  const { beats, counts } = fuses[id]
  // Reverse order makes every surviving fuse a prefix of the original
  // instance buffers. No rescaling, repositioning or per-pop GPU uploads.
  for (let i = beats.length - 1; i >= 0; i--) {
    for (const { x, z, angle } of beats[i]) {
      const q = p.at(x, 0, z, angle)
      const scarlet = i % 2 ? 0xe52736 : 0xd41e3d
      if (id === 'doublekick') {
        q.box(0, 0.024, 0, 0.303, 0.048, 0.302, 0x883546, WOOD)
        kickCasing(q.at(0, 0.028, 0))
      } else if (id === 'bamboo') {
        const h = 0.294 + i * 0.06
        tube(q, 0.188, h, i % 2 ? 0x329367 : 0x5dba62)
        q.box(0, h * 0.497, 0, 0.199, 0.077, 0.196, 0xd52a35)
        q.cube(0, h * 0.5, 0.104, 0.048, gold)
      } else if (id === 'salute') {
        q.box(0, 0.038, 0, 0.237, 0.076, 0.237, 0x881d35, WOOD)
        tube(q.at(0, 0.04, 0), 0.177, 0.281, colors[i])
      } else if (id === 'plumfire') {
        q.box(0, 0.061, 0, 0.094, 0.116, 0.143, i === 0 ? gold : i % 2 ? 0xe52146 : 0xff6381)
        q.box(0, 0.099, 0, 0.098, 0.03, 0.146, gold)
        q.cube(0, 0.12, 0, 0.05, cream)
      } else if (id === 'rattler') {
        q.box(0, 0.041, 0, 0.181, 0.029, 0.045, gold)
        q.box(0, 0.068, 0, 0.097, 0.121, 0.162, i % 2 ? scarlet : 0xff5627)
        for (const k of [-1, 1]) q.box(0, 0.068, 0.061 * k, 0.104, 0.124, 0.026, gold)
        if (i === beats.length - 1) snakeHead(q.at(0, 0.104, 0))
      } else if (id === 'thunder') {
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

export const hangCounts = Object.fromEntries(
  hangable.map((id) => [id, new Array<number>(strands[id].beats.length + 1).fill(0)])
) as Record<Strand, number[]>

export function buildHanging(p: Part, id: Strand, mount: Mount) {
  const plan = strands[id]
  const counts = hangCounts[id]
  const round = id === 'rosette' || id === 'plumfire'
  p.box(
    0,
    -0.024,
    mount === 'wall' ? -0.064 : 0,
    0.088,
    0.048,
    mount === 'wall' ? 0.148 : 0.078,
    0x814531,
    WOOD
  )
  p.box(0, -0.112, 0, 0.028, 0.184, 0.028, gold)
  p.box(0, -0.152, 0, 0.181, 0.135, 0.11, 0xb11b34)
  p.glyph(star, 0, -0.152, 0.061, 0.018, 0.015, gold, LIGHT)
  if (round) {
    p.box(0, -0.421, 0, 0.034, 0.516, 0.021, gold)
    p.box(0, -0.721, 0, 0.156, 0.163, 0.072, gold)
  }
  for (let i = plan.beats.length - 1; i >= 0; i--) {
    for (const { x, y } of plan.beats[i]) {
      const f = p.at(x, y, 0)
      if (!round) {
        p.box(id === 'rattler' ? x - Math.sign(x) * 0.073 : 0, y + 0.037, 0, 0.05, 0.137, 0.039, 0xb62b2c)
        p.box(x, y + 0.05, 0, 0.167, 0.021, 0.027, gold)
      } else p.box(x, y, 0, 0.139, 0.069, 0.043, gold, WOOD, Math.atan2(x, y + 0.71))
      f.box(0, 0, 0, 0.105, 0.165, 0.113, i % 3 ? 0xf3363a : 0xc71c31)
      for (const k of [-1, 1]) f.box(0, 0.06 * k, 0, 0.11, 0.022, 0.116, gold)
      f.box(0, 0, 0.06, 0.036, 0.051, 0.015, cream)
    }
    counts[i] = p.world.bricks.length
  }
}
