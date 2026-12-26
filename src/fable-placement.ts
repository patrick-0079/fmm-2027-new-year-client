import { type PerspectiveCamera, Vector3 } from 'three'
import type { Game } from './game.ts'
import { cameraLimit, clamp, overlaps, type Box } from './rules.ts'

// Test the whole volume occupied by the picture before committing to a spot.
// The smaller show uses a sphere so it can rest against a curved wall or
// beneath a stair landing without sending lights through the other side.
function clear(p: Vector3, r: number, blocks: Box[]) {
  return !blocks.some(
    (b) => (b.camera || b.solid) && b.lo < p.y + r && b.hi > p.y - r && overlaps(b, p.x, p.z, r)
  )
}
function ray(lens: PerspectiveCamera, v: Vector3, blocks: Box[]) {
  const { x, y, z } = lens.position
  const dir = v.clone().normalize(),
    reach = v.length()
  return cameraLimit(x, y, z, dir.x, dir.y, dir.z, reach, blocks, 'aim') >= reach - 0.001
}
export function projection(g: Game) {
  const lens = g.tripod.viewing ? g.tripod.lens : g.camera
  const eye = lens.position
  const slope = Math.tan((lens.fov * Math.PI) / 360) / lens.zoom
  const span = slope * Math.min(1, lens.aspect)
  const along = (x: number, y: number, depth: number) =>
    new Vector3(x * span, y * slope, -1).applyQuaternion(lens.quaternion).multiplyScalar(depth)
  const nearby = g
    .obstacles()
    .filter((b) => Math.abs(b.x - eye.x) < 33 + b.w + b.d && Math.abs(b.z - eye.z) < 33 + b.w + b.d)
  const dist = eye.distanceTo(g.pos)
  const open = !g.indoors && g.zone !== 'dream' && g.pos.y >= -0.35
  if (open) {
    // Aim a little above the reticle when walking, progressively nearer
    // its centre when the camera is already pointing up into the sky.
    const lift = clamp(0.379 - lens.rotation.x * 0.716, 0.057, 0.443)
    for (const distance of [24, 16, 10.5, 7]) {
      if (distance <= dist + 1.7) continue
      const v = along(0, lift, distance)
      const center = eye.clone().add(v)
      const size = Math.min(distance * span * 0.476, (center.y - g.pos.y - 0.34) / 1.21)
      if (size < 1.047 || !clear(center, size * 1.19, nearby) || !ray(lens, v, nearby)) continue
      const safe = [
        [-1, 0],
        [1, 0],
        [0, 1],
        [0, -0.854],
      ].every(([x, y]) =>
        ray(lens, new Vector3(x * size, y * size, 0).applyQuaternion(lens.quaternion).add(v), nearby)
      )
      if (safe) return { center, size, mini: false, lens }
    }
  }
  // No launch or flash indoors, under water or inside the book. Try the
  // player's side of the room first, then the nearest clear patch of air.
  for (const distance of [dist + 1.33, Math.max(1.174, dist * 0.674), 0.78, 0.42, 0.213, 0.109]) {
    const size = Math.min(0.903, span * distance * 0.312)
    for (const [x, y] of [
      [0.414, 0.366],
      [-0.414, 0.366],
      [0.349, -0.367],
      [-0.349, -0.367],
    ]) {
      const v = along(x, y, distance)
      const center = eye.clone().add(v)
      if (clear(center, size * 1.23, nearby) && ray(lens, v, nearby))
        return { center, size, mini: true, lens }
    }
  }
}
