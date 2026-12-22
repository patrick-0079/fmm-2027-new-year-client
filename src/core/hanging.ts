import { collider, overlaps, type Box } from '../rules.ts'
import type { Point3 } from './seats.ts'
import { fuseLayout } from './pyro.ts'

export const hangable = ['crackers', 'rattler', 'rosette', 'plumfire'] as const
export type Strand = (typeof hangable)[number]
export type Mount = 'wall' | 'ceiling'
export const isStrand = (id: unknown): id is Strand => (hangable as readonly unknown[]).includes(id)
export const isMount = (mode: unknown): mode is Mount => mode === 'wall' || mode === 'ceiling'

// The top is fixed. The flame travels up the rope from the free end.
// Each array entry contains only complete charges, never a squashed mesh.
function strand(id: Strand) {
  const round = id === 'rosette' || id === 'plumfire'
  const plan = fuseLayout[id]
  const length = round ? 1.26 : id === 'rattler' ? 1.82 : 1.56
  const width = round ? 1.093 : id === 'rattler' ? 0.486 : 0.334
  const beats = plan.beats.map((row, i) =>
    row.map((q) => {
      const j = plan.beats.length - 1 - i
      const x = round
        ? q.x * 0.735
        : (j % 2 ? -0.073 : 0.073) + (id === 'rattler' ? 0.075 * Math.sin(j * 0.595) : 0)
      const y = round ? q.z * 0.735 - 0.71 : -0.287 - ((length - 0.388) * j) / (plan.beats.length - 1)
      return { x, y }
    })
  )
  const bottom = beats.map(
    (_, i) =>
      Math.min(
        ...beats
          .slice(i)
          .flat()
          .map((q) => q.y)
      ) - 0.091
  )
  return { length, width, depth: 0.197, beats, bottom }
}
export const strands = Object.fromEntries(hangable.map((id) => [id, strand(id)])) as Record<
  Strand,
  ReturnType<typeof strand>
>
export function strandHull(id: Strand, pos: Point3, yaw: number, beat = 0) {
  const g = strands[id]
  return collider(pos.x, pos.z, g.width, g.depth, yaw, pos.y + g.bottom[beat], pos.y, false)
}

type Ray = { from: Point3; dir: Point3 }
// Ray and normal in the collider's own frame. Rotated walls, posts, soffits
// and the underside of steps follow exactly the same rule.
function intersection({ from, dir }: Ray, b: Box, limit: number) {
  const dx = from.x - b.x,
    dz = from.z - b.z
  if (!b.solid || Math.abs(dx) > limit + b.w + b.d || Math.abs(dz) > limit + b.w + b.d) return
  const x = dx * b.c - dz * b.s,
    z = dz * b.c + dx * b.s
  const u = 1 / (dir.x * b.c - dir.z * b.s || 1e-12),
    v = 1 / (dir.x * b.s + dir.z * b.c || 1e-12),
    w = 1 / (dir.y || 1e-12)
  const tx1 = (-b.w - x) * u,
    tx2 = (b.w - x) * u,
    tz1 = (-b.d - z) * v,
    tz2 = (b.d - z) * v,
    ty1 = (b.lo - from.y) * w,
    ty2 = (b.hi - from.y) * w
  const ax = Math.min(tx1, tx2),
    az = Math.min(tz1, tz2),
    ay = Math.min(ty1, ty2)
  const near = Math.max(ax, az, ay)
  if (
    near > limit ||
    near > Math.min(Math.max(tx1, tx2), Math.max(tz1, tz2), Math.max(ty1, ty2)) ||
    near < 0.001
  )
    return
  if (near === ay)
    return { distance: near, side: dir.y > 0 ? ('ceiling' as const) : ('top' as const), yaw: 0 }
  const yaw = Math.atan2(b.s, b.c) + (near === ax ? (u > 0 ? -1 : 1) * Math.PI * 0.5 : v > 0 ? Math.PI : 0)
  return { distance: near, side: 'wall' as const, yaw }
}

function intersectBoxes(a: Box, b: Box) {
  if (!b.solid || b.hi <= a.lo - 0.016 || b.lo >= a.hi + 0.004) return false
  const x = b.x - a.x,
    z = b.z - a.z
  const c = Math.abs(a.c * b.c + a.s * b.s),
    s = Math.abs(a.s * b.c - a.c * b.s)
  return (
    Math.abs(x * a.c - z * a.s) < a.w + b.w * c + b.d * s + 0.009 &&
    Math.abs(x * a.s + z * a.c) < a.d + b.w * s + b.d * c + 0.009 &&
    Math.abs(x * b.c - z * b.s) < b.w + a.w * c + a.d * s + 0.009 &&
    Math.abs(x * b.s + z * b.c) < b.d + a.w * s + a.d * c + 0.009
  )
}
export type HangingSite = { pos: Point3; yaw: number; mount: Mount; clear: boolean; occupied?: boolean }
export function hangingSite(
  id: Strand,
  aim: Ray,
  eye: Point3,
  bodyRadius: number,
  yaw: number,
  terrain: (x: number, z: number) => number,
  blocks: Box[],
  dynamic: Box[] = []
): HangingSite | undefined {
  const { from, dir } = aim
  const start = Math.max(0, (eye.x - from.x) * dir.x + (eye.y - from.y) * dir.y + (eye.z - from.z) * dir.z)
  let limit = start + 4.85
  let hit: ReturnType<typeof intersection>, support: Box | undefined
  for (const b of blocks) {
    const h = intersection(aim, b, limit)
    if (!h) continue
    hit = h
    limit = h.distance
    support = b
  }
  if (!hit || hit.side === 'top' || !support) return
  const wall = hit.side === 'wall'
  const face = wall ? hit.yaw : yaw
  const c = Math.cos(face),
    s = Math.sin(face)
  const pos = {
    x: from.x + dir.x * limit + (wall ? 0.128 * s : 0),
    y: from.y + dir.y * limit - (wall ? 0 : 0.012),
    z: from.z + dir.z * limit + (wall ? 0.128 * c : 0),
  }
  const reach = Math.hypot(pos.x - eye.x, pos.y - eye.y, pos.z - eye.z)
  if (reach > 4.9 || limit < start - 0.184) return
  const hull = strandHull(id, pos, face)
  const place = { pos, yaw: face, mount: hit.side, clear: false }
  if (dynamic.includes(support)) return { ...place, occupied: true }
  if (overlaps(hull, eye.x, eye.z, bodyRadius + 0.036) && hull.lo < eye.y + 0.36 && hull.hi > eye.y - 1.96)
    return place
  // The third-person camera may see around a corner that the hand cannot.
  const reachRay = {
    from: eye,
    dir: { x: (pos.x - eye.x) / reach, y: (pos.y - eye.y) / reach, z: (pos.z - eye.z) / reach },
  }
  for (const b of blocks) {
    if (intersectBoxes(hull, b) || intersection(reachRay, b, reach - 0.042)) return place
  }
  for (const f of [-1, 0, 1]) {
    if (terrain(pos.x + c * hull.w * f, pos.z - s * hull.w * f) > hull.lo - 0.037) return place
  }
  place.clear = true
  return place
}
