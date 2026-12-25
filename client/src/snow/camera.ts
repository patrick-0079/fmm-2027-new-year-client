import type { PerspectiveCamera } from 'three'
import { rink } from './layout.ts'
import type { Point } from './protocol.ts'

// Enough for all four near-plane corners at 2.4:1 plus the trim on a deck.
const clearance = 0.17
const reach = 5.16
const shoulder = 0.73

// Distance to the first intersection along a unit-length direction. Sweep
// the complete shoulder offset, including the ground and the outer rail.
function cameraLimit(from: Point, dx: number, dy: number, dz: number, length: number) {
  const ix = 1 / (dx || 1e-9)
  const iy = 1 / (dy || 1e-9)
  const iz = 1 / (dz || 1e-9)
  let limit = Math.min(
    length,
    (rink.halfWidth - 0.32 - Math.sign(ix) * from.x) * Math.abs(ix),
    (rink.halfDepth - clearance - Math.sign(iz) * from.z) * Math.abs(iz),
    dy < 0 ? (clearance - from.y) * iy : length
  )
  for (const group of [rink.blocks, rink.platforms]) {
    for (const [x, z, w, d, h] of group) {
      const u = from.x - x,
        v = from.z - z,
        y = from.y - h - clearance
      const a = w / 2 + clearance,
        b = d / 2 + clearance
      if (
        Math.abs(u) > a + Math.max(0, -Math.sign(u) * dx) * limit + 0.8 ||
        Math.abs(v) > b + Math.max(0, -Math.sign(v) * dz) * limit + 0.8 ||
        y + Math.min(0, dy * limit) > 0.8
      )
        continue
      const x1 = (-a - u) * ix,
        x2 = (a - u) * ix
      const z1 = (-b - v) * iz,
        z2 = (b - v) * iz
      const near = Math.max(0, Math.min(x1, x2), Math.min(z1, z2), dy < 0 ? -y * iy : 0)
      const far = Math.min(Math.max(x1, x2), Math.max(z1, z2), dy >= 0 ? -y * iy : length)
      if (near <= far) limit = Math.min(limit, near)

      // A hard ray alone can jump several metres as it grazes a corner.
      // Start retracting just before that point. This tapered margin can
      // only shorten the exact hit above, never move the eye through cover.
      const approach = Math.max(
        0,
        Math.min(0.2, Math.max(0, Math.abs(u) - a)) * -Math.sign(u) * dx,
        Math.min(0.2, Math.max(0, Math.abs(v) - b)) * -Math.sign(v) * dz,
        Math.min(0.2, Math.max(0, y)) * -dy
      )
      for (let s = 0.06; s < limit; s += 0.06) {
        const gap = Math.max(Math.abs(u + dx * s) - a, Math.abs(v + dz * s) - b, y + dy * s)
        const margin = Math.min(0.8, 0.14 + approach * 4 + s * 0.32)
        if (gap < margin) limit = Math.min(limit, s + ((length - s) * Math.max(0, gap)) / margin)
      }
    }
  }
  return Math.max(0, limit)
}

export class SnowCamera {
  private distance = Infinity
  private focus = 0
  private hidden = false
  reset() {
    this.distance = Infinity
    this.focus = 0
    this.hidden = false
  }
  follow(
    camera: PerspectiveCamera,
    from: Point,
    yaw: number,
    look: number,
    depth: number,
    first: boolean,
    dt: number
  ) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw)
    const back = reach * Math.cos(look)
    const x = -s * back + shoulder * c
    const y = 1.16 - Math.sin(look) * reach
    const z = c * back + shoulder * s
    const length = Math.hypot(x, y, z)
    const limit = first ? 0 : cameraLimit(from, x / length, y / length, z / length, length)
    // Retract as far as required immediately. On release, damp only the
    // distance along the current ray so turns never sweep across a wall.
    if (limit <= this.distance) this.distance = limit
    else this.distance += Math.min(10 * dt, (limit - this.distance) * (1 - Math.exp(-8 * dt)))
    const fraction = Math.max(0, this.distance - 0.25) / (length - 0.25)
    camera.position.set(from.x + x * fraction, from.y + y * fraction, from.z + z * fraction)

    // Only damp changes in convergence depth. Yaw and pitch follow the
    // player's input immediately, even when a target enters the reticle.
    const inverse = 1 / (depth + reach)
    this.focus += (inverse - this.focus) * (this.focus ? 1 - Math.exp(-14 * dt) : 1)
    const d = 1 / this.focus - reach
    camera.lookAt(from.x + s * d, from.y + Math.tan(look) * d, from.z - c * d)
    camera.updateMatrixWorld()
    // Do not change the lens or the user's V setting when squeezed. Keep
    // separate thresholds so tiny position corrections cannot flash the rig.
    this.hidden = this.distance < (this.hidden ? 1.95 : 1.55)
    return this.hidden
  }
}
