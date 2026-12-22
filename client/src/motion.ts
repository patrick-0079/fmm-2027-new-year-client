import * as T from 'three'
import { clamp } from '../.engine/src/rules.ts'
import type { Pose } from './types.ts'

const angle = (radians: number) => Math.atan2(Math.sin(radians), Math.cos(radians))

// The protocol's zero points down -Z. The rig faces +Z at rotation zero.
export const poseYaw = (facing: number) => +angle(facing - Math.PI).toFixed(5)

// Interpolate remote avatars only. Local physics and the camera run on
// the same frame as the player's inputs, even on a slow connection.
export function track(p: Pose, at: number) {
  const samples: { pose: Pose; at: number }[] = [{ pose: p, at }]
  const position = new T.Vector3(p.x, p.y, p.z)
  let crouch = Number(p.crouching),
    air = !p.grounded
  let age = 0
  const velocity = { x: 0, z: 0 }
  let heading = p.yaw + Math.PI,
    speed = 0
  return {
    position,
    velocity,
    get age() {
      return age
    },
    get latest() {
      return samples[samples.length - 1].pose
    },
    get air() {
      return air
    },
    get crouch() {
      return crouch
    },
    get speed() {
      return speed
    },
    get heading() {
      return heading
    },
    add(pose: Pose, at: number) {
      if (at < samples[samples.length - 1].at) return
      const last = samples[samples.length - 1]
      const elapsed = (at - last.at) / 1000
      const dx = pose.x - last.pose.x,
        dz = pose.z - last.pose.z
      const scale =
        elapsed >= 0.04 && elapsed <= 0.25 && dx * dx + dz * dz < 2.25
          ? 1 / Math.max(elapsed, Math.hypot(dx, dz) / 6.1)
          : 0
      velocity.x = dx * scale
      velocity.z = dz * scale
      samples.push({ pose, at })
      if (samples.length > 6) samples.shift()
    },
    update(now: number, dt: number) {
      age = Math.max(0, now - samples[samples.length - 1].at) / 1000
      const at = now - 110
      while (samples.length > 1 && samples[1].at <= at) samples.shift()
      const a = samples[0],
        b = samples[1] ?? a
      const k = clamp((at - a.at) / Math.max(1, b.at - a.at), 0, 1)
      crouch = Number(a.pose.crouching) * (1 - k) + Number(b.pose.crouching) * k
      air = !(k > 0.5 ? b : a).pose.grounded
      const x = a.pose.x + (b.pose.x - a.pose.x) * k
      const z = a.pose.z + (b.pose.z - a.pose.z) * k
      const dx = x - position.x,
        dz = z - position.z
      const moving = Math.hypot(dx, dz) / Math.max(dt, 0.001)
      // Body angle is independent of velocity (strafing, sliding, stopping,
      // and turning in place). Interpolate across the ±π seam on the short arc.
      const target = a.pose.yaw + Math.PI + angle(b.pose.yaw - a.pose.yaw) * k
      const ease = 1 - Math.exp(-18 * dt)
      heading += angle(target - heading)
      speed += (Math.min(moving, 6.1) - speed) * ease
      position.set(x, a.pose.y + (b.pose.y - a.pose.y) * k, z)
    },
  }
}
