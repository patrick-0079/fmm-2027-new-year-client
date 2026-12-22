import { clamp } from '../rules.ts'
import { validPose, type Pose } from './events.ts'

// Rendering cache only. These timestamps and samples are supplied by the
// embedding application. The game does not prescribe a packet or tick rate.
const wrap = (yaw: number) => Math.atan2(Math.sin(yaw), Math.cos(yaw))
type Sample = { at: number; pose: Pose }
export class Track {
  private frames: Sample[] = []
  readonly point = { x: 0, y: 0, z: 0, yaw: 0, crouch: 0, speed: 0, grounded: true }
  private snap = true
  get length() {
    return this.frames.length
  }
  shift(offset: number) {
    for (const frame of this.frames) frame.at += offset
  }
  translate(dx: number, dz: number) {
    if (!dx && !dz) return
    this.point.x += dx
    this.point.z += dz
    for (const frame of this.frames) {
      const p = frame.pose
      frame.pose = { ...p, x: p.x + dx, z: p.z + dz }
    }
  }
  reset() {
    this.frames.length = 0
    this.snap = true
    this.point.speed = 0
  }
  add(p: Pose, at: number) {
    if (!validPose(p) || !Number.isFinite(at)) return false
    const last = this.frames.at(-1)
    if (last) {
      if (at <= last.at) return false
      if (at - last.at > 800 || Math.hypot(p.x - last.pose.x, p.y - last.pose.y, p.z - last.pose.z) > 5.5) {
        this.frames.length = 0
        this.snap = true
      }
    }
    if (this.frames.length >= 12) this.frames.shift()
    this.frames.push({ at, pose: { ...p } })
    return true
  }
  sample(now: number, dt: number) {
    const q = this.point,
      list = this.frames
    if (!list.length) return
    while (list.length > 2 && list[1].at <= now) list.shift()
    const a = list[0],
      b = list[1] ?? a,
      from = a.pose,
      to = b.pose
    const span = Math.max(1, b.at - a.at)
    const dx = to.x - from.x,
      dz = to.z - from.z
    const blend = clamp((now - a.at) / span, 0, 1)
    // Extrapolate no farther than 9 cm / 10 ms at full sprint, for at most
    // 80 ms. Freeze at the contact plane on a jump or landing.
    const age = now - b.at
    // Pose observers go quiet at rest. Converge on the last real sample
    // rather than pinning an avatar to its extrapolated position forever.
    const tail = clamp(age, 0, 80) * clamp((195 - age) / 115, 0, 1)
    const k = blend + Math.min(tail / span, (tail * 0.009) / Math.max(0.001, Math.hypot(dx, dz)))
    const x = from.x + dx * k,
      z = from.z + dz * k
    const smoothing = this.snap ? 1 : 1 - Math.exp(-45 * dt)
    q.x += (x - q.x) * smoothing
    q.z += (z - q.z) * smoothing
    q.y += (from.y + (to.y - from.y) * blend - q.y) * smoothing
    q.yaw += wrap(from.yaw + wrap(to.yaw - from.yaw) * blend - q.yaw) * smoothing
    q.crouch += (Number(to.crouching) - q.crouch) * smoothing
    q.speed +=
      ((now - b.at > 105 ? 0 : Math.min(6.3, (Math.hypot(dx, dz) * 1000) / span)) - q.speed) *
      (1 - Math.exp(-16 * dt))
    q.grounded = (blend < 0.5 ? from : to).grounded
    this.snap = false
    return q
  }
}
