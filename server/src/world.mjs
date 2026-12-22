import { starts } from '../.engine/src/starts.ts'
import { Failure } from './store.mjs'

export function spawn(people) {
  const available = (distance, frontOnly) =>
    starts.find(
      (p) =>
        (!frontOnly || p.z <= 11.09) &&
        people.every((q) => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 > distance ** 2)
    )
  const start = available(1.62, true) ?? available(1.2, true) ?? available(0.77, false)
  return { ...(start ?? starts[0]), grounded: true }
}

// Only validate the wire representation and safe ranges. The browser runs
// movement, collision, chair selection and projectile simulation.
const safe = (n, limit) => Number.isFinite(n) && Math.abs(n) <= limit
export function readPose({ x, y, z, yaw, crouching, grounded }) {
  if (
    !safe(x, 100) ||
    !safe(y, 40) ||
    !safe(z, 100) ||
    !safe(yaw, Math.PI + 0.00001) ||
    typeof crouching !== 'boolean' ||
    typeof grounded !== 'boolean'
  )
    throw new Failure(400, '位置参数不正确')
  return { x, y, z, yaw, crouching, grounded }
}
export function readShot(player, msg) {
  const { first = false, pitch = 0, flight } = msg
  if (typeof first !== 'boolean' || !safe(pitch, 1.375)) throw new Failure(400, '视角参数不正确')
  if (flight === undefined) return { first, pitch }
  const { pos, velocity, yaw } = flight ?? {}
  const vector = (v) => Array.isArray(v) && v.length === 3 && v.every((n) => safe(n, 128))
  if (
    !vector(pos) ||
    Math.hypot(pos[0] - player.x, pos[1] - player.y, pos[2] - player.z) > 5 ||
    !safe(yaw, 6) ||
    (msg.item === 'snowball' ? !vector(velocity) || Math.hypot(...velocity) > 48 : velocity !== undefined)
  )
    throw new Failure(400, '道具参数不正确')
  return { first, pitch, flight: { pos, velocity, yaw } }
}
