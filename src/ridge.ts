import { SNOW, type Part, R } from './blocks.ts'
import type { Motion } from './district.ts'
import { rideDocks } from './rides.ts'
import { vehicles } from './rides-art.ts'
import { mountain } from './ridge-mountain.ts'
import { mine } from './ridge-mine.ts'
import { tracks } from './ridge-track.ts'
import { park } from './ridge-park.ts'
import { ridgeLight } from './ridge-light.ts'
import { beacon, indigo, railing, stars } from './ridge-kit.ts'
export { bindRides } from './rides-art.ts'

function boundary(p: Part) {
  p.box(90, -0.33, 69, 68, 0.66, 98, 0xd7e1f9, SNOW)
  for (const [x1, x2, z] of [
    [56, 60, 20],
    [64, 124, 20],
    [56, 124, 118],
  ])
    railing(p.at((x1 + x2) / 2, 0, z), x2 - x1, 1.58, indigo)
  for (const [x, z1, z2] of [
    [124, 20, 118],
    [56, 20, 39],
    [56, 45, 83],
    [56, 89, 105],
    [56, 111, 118],
  ])
    railing(p.at(x, 0, (z1 + z2) / 2, R), z2 - z1, 1.58, indigo)
  for (const z of [42, 86, 108]) for (const side of [-1, 1]) beacon(p.at(56.5, 0, z + 3 * side))
}
export function ridge(m: Motion) {
  const p = m.b.root
  boundary(p)
  mountain(m)
  mine(m)
  tracks(m)
  park(m)
  for (const [id, { start, title }] of Object.entries(rideDocks)) {
    if (!id.startsWith('ridge')) continue
    const q = p.at(start.x, start.y, start.z)
    q.action(id, title, 0, 1, 0, 1.92)
    stars(q.at(0, 0.064, 0))
  }
  vehicles(m)
  ridgeLight(m)
}
