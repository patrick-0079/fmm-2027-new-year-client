import { type Part, BEAM, LIGHT, NEON, SNOW, SOFT, WOOD, cream, pine, star, walnut } from './blocks.ts'
import type { Motion } from './district.ts'
import { rideDocks, skiGates, skiSuspension, trackPose } from './rides.ts'
import { passengers } from './rides-art.ts'
import { beacon, honey, indigo, mint, plaque, ruby, sky, stars, teal } from './ridge-kit.ts'

function skiPair(p: Part) {
  // A suspended bucket over two narrow, curved racing skis. The low
  // outriggers lean with steering while the passenger can turn to look.
  for (const side of [-1, 1]) {
    const x = side * 0.307
    p.box(x, -0.616 - skiSuspension, 0, 0.137, 0.084, 2.038, indigo)
    p.box(x, -0.561 - skiSuspension, 0, 0.137, 0.052, 1.993, side > 0 ? teal : ruby)
    for (let j = 0; j < 4; j++)
      p.box(x, -0.572 - skiSuspension + j * 0.061, 1.039 + j * 0.055, 0.147, 0.096, 0.136, honey, NEON)
    p.box(x, -0.392 - skiSuspension / 2, 0, 0.082, 0.461 + skiSuspension, 0.41, indigo)
    p.box(x, -0.193, 0.563, 0.141, 0.42, 0.212, teal)
    p.cube(x, 0.031, 0.573, 0.157, honey)
    p.box(side * 0.439, 0.096, -0.111, 0.119, 0.36, 0.762, ruby)
    p.box(side * 0.529, 0.149, 0.239, 0.32, 0.088, 0.125, cream)
  }
  p.box(0, -0.117, -0.058, 0.894, 0.245, 0.838, ruby, SOFT)
  p.box(0, 0.239, -0.412, 0.938, 0.678, 0.19, ruby, SOFT)
  p.box(0, 0.613, -0.412, 0.721, 0.144, 0.161, cream)
  p.glyph(star, 0, 0.235, -0.522, 0.065, 0.04, honey, LIGHT)
}

function run(m: Motion, p: Part) {
  const dock = rideDocks.hillSki
  const start = p.at(dock.start.x, dock.start.y, dock.start.z)
  start.action('hillSki', dock.title, 0, 1, 0, 2.07)
  stars(start.at(0, 0.104, 0))
  for (const side of [-1, 1]) {
    const post = start.at(side * 2.158, 0, 0.298)
    post.solid(0, 1.764, 0, 0.172, 3.528, 0.177, teal, BEAM)
    post.box(0, 2.478, 0, 0.186, 0.536, 0.192, mint, NEON)
  }
  plaque(m, start.at(0, 3.488, 0.291, Math.PI), '追风雪道', 3.438, teal)
  // The visible strips carry their own contact volumes. At sharp corners,
  // the outer edge uses twice the depth so the ski slope has no open seam.
  const n = 158
  for (let i = 5; i < n; i++) {
    const v = trackPose('hillSki', (i + 0.5) / n)
    const q = p.at(v.x, v.y - 0.692, v.z, v.heading)
    q.solid(0, -0.151, 0, 4.434, 0.272, 0.351, i % 5 ? 0xcde7fe : 0xdbefff, SNOW)
    for (const s of [-1, 1]) {
      q.box(s * 2.126, 0.058, 0, 0.199, 0.178, 0.362, i % 12 < 6 ? ruby : cream, SOFT)
      q.box(s * 1.496, 0, 0, 0.061, 0.064, 0.322, sky, NEON)
      if (i % 10 === 0) {
        const h = v.y - 0.921
        if (h > 0.4) q.solid(s * 1.99, -0.233 - h / 2, 0, 0.197, h, 0.204, pine, BEAM)
        q.box(s * 2.064, 0.427, 0, 0.099, 0.81, 0.097, indigo, BEAM)
        q.cube(s * 2.064, 0.893, 0, 0.194, honey, LIGHT)
        q.glow(s * 2.064, 0.916, 0, 1.15, 0.43)
      }
    }
    if (i % 10 === 0) {
      q.solid(0, -0.39, 0, 4.352, 0.228, 0.236, walnut, WOOD)
      q.light(0, 1.1, 0, 4.5, 1.75)
    }
  }
  for (const [i, gate] of skiGates.entries()) {
    const v = trackPose('hillSki', gate.at)
    const q = p.at(v.x, v.y - 0.67, v.z, v.heading).at(-gate.side * 1.08, 0, 0)
    const color = gate.side < 0 ? ruby : gate.side > 0 ? teal : indigo
    q.box(0, 0.063, 0, 1.53, 0.048, 0.24, honey, NEON)
    for (const s of [-1, 1]) {
      const r = q.at(s * 0.855, 0, 0)
      r.box(0, 0.738, 0, 0.07, 1.62, 0.069, indigo)
      r.box(0, 1.105, 0, 0.092, 0.283, 0.09, cream)
      r.box(s * 0.191, 1.364, 0, 0.434, 0.32, 0.073, color, SOFT)
      r.cube(s * 0.126, 1.368, 0, 0.116, honey, NEON)
      r.cube(0, 1.569, 0, 0.115, honey, LIGHT)
    }
    m.moving(
      q,
      (r) => {
        r.glyph(star, 0, 1.16, 0, 0.081, 0.079, honey, LIGHT)
      },
      (mesh, s) => {
        const race = passengers(m)?.ski
        const result = race?.signals[i] ?? 0
        mesh.visible = !result || race?.finished === true
        mesh.position.y = q.y + (!s.slow ? 0.067 * Math.sin(s.t * 4 + i) : 0)
      }
    )
  }
  const finish = p.at(-56, 0, 11.84, 0.24)
  for (const side of [-1, 1]) beacon(finish.at(side * 2.24, 0, 0), 2.9)
  plaque(m, finish.at(0, 3.813, 0, Math.PI), '冲线', 2.34, ruby)
  // The finish board retains the latest result until a new run starts.
  for (let j = 0; j < 7; j++) {
    const post = finish.at((j - 3) * 0.413, 3.236, 0)
    post.box(0, 0, 0, 0.417, 0.443, 0.136, indigo)
    m.moving(
      post,
      (q) => q.glyph(star, 0, 0, 0, 0.052, 0.189, honey, NEON),
      (mesh) => {
        mesh.visible = (passengers(m)?.ski.score ?? 0) > j
      }
    )
  }
}

export function skiCourse(m: Motion, p: Part) {
  run(m, p)
  const start = rideDocks.hillSki.start
  const base = p.at(start.x, start.y + 0.73 + skiSuspension, start.z)
  for (let index = 0; index < 4; index++)
    m.moving(base, skiPair, (mesh) => {
      const rides = passengers(m)
      const local = rides?.active === 'hillSki' ? rides.current : undefined
      const guests = rides?.guests.filter((v) => v.id === 'hillSki')
      const guest = guests?.[local ? index - 1 : index]
      const rider = local && index === 0 ? local : guest
      mesh.visible = !!rider || index === 0
      if (!mesh.visible) return
      if (!rider) {
        mesh.position.set(base.x, base.y, base.z)
        mesh.rotation.set(0, 0, 0)
        return
      }
      const pitch = index === 0 && local ? (local.slope ?? 0) : 0
      const lean = index === 0 && local ? 0.037 * rides!.ski.speed : 0
      mesh.position.set(rider.x + 35, rider.y, rider.z)
      mesh.rotation.set(-pitch, rider.heading, lean, 'YXZ')
    })
}
