import { ceiling, clamp, GRAVITY, JUMP, stride, type Box } from '../rules.ts'
import type { Hull } from '../avatar-models.ts'
import type { Point3 } from './seats.ts'
export type Controls = {
  forward: number
  right: number
  lookX: number
  lookY: number
  sprint: boolean
  crouch: boolean
  jump: boolean
}
export const neutral = (): Controls => ({
  forward: 0,
  right: 0,
  lookX: 0,
  lookY: 0,
  sprint: false,
  crouch: false,
  jump: false,
})

type Terrain = (x: number, z: number) => number
export type PrepareMovement = (
  position: Point3,
  grounded: boolean,
  crouching: boolean,
  blocks: Box[],
  terrain: Terrain,
  dt: number
) => typeof stride | undefined
export type Motor = {
  pos: Point3
  velocity: { x: number; y: number }
  vy: number
  speed: number
  heading: number
  grounded: boolean
  crouching: boolean
  jumpBuffer: number
  grace: number
  seated: unknown
  terrain: Terrain
  away: boolean
}
export const shouldStand = (input: Controls) => input.jump || Math.hypot(input.right, input.forward) > 0.025

// A single contact preparation per tick, followed by bounded substeps.
// No camera, renderer, input bindings or network objects are required.
export function movePlayer(
  body: Motor,
  shape: Hull,
  input: Controls,
  dt: number,
  b: Box[],
  direction: number,
  yaw: number,
  first: boolean,
  prepare?: PrepareMovement
) {
  const p = body.pos
  const length = Math.hypot(input.right, input.forward),
    limit = Math.max(1, length)
  const mx = Math.sin(direction),
    mz = Math.cos(direction)
  const vx = (input.right * mz - input.forward * mx) / limit
  const vz = (-input.right * mx - input.forward * mz) / limit

  body.crouching =
    !body.seated && (!!input.crouch || ceiling(p.x, p.z, p.y, b, shape.radius) < p.y + shape.height - 0.0001)
  const speed = body.crouching ? 1.68 : input.sprint ? 6.1 : 3.69
  const height = body.crouching ? shape.crouch : shape.height
  body.jumpBuffer = input.jump ? 0.104 : Math.max(0, body.jumpBuffer - dt)
  body.grace = body.grounded ? 0.077 : Math.max(0, body.grace - dt)
  let actual = 0
  if (!body.seated) {
    if (body.grace > 0 && body.jumpBuffer > 0) {
      body.vy = JUMP
      body.grounded = false
      body.jumpBuffer = body.grace = 0
    }
    const advance = prepare?.(p, body.grounded, body.crouching, b, body.terrain, dt) ?? stride
    const prevX = p.x,
      prevZ = p.z
    const steps = Math.max(
      1,
      Math.ceil(dt * Math.max(80, Math.hypot(body.velocity.x, body.velocity.y) / 0.072))
    )
    for (let j = 0; j < steps; j++) {
      const d = dt / steps
      const acc = body.grounded ? (length > 0.03 ? 37.2 : 56) : 13.34
      const ax = vx * speed - body.velocity.x,
        az = vz * speed - body.velocity.y
      const k = Math.min(1, (acc * d) / Math.max(0.0001, Math.hypot(ax, az)))
      body.velocity.x += ax * k
      body.velocity.y += az * k
      const px = p.x,
        pz = p.z
      const groundY = advance(
        p,
        body.velocity.x * d,
        body.velocity.y * d,
        body.grounded,
        body.crouching,
        b,
        body.terrain,
        body.away,
        shape
      )
      // Keep the tangential velocity at a wall. Releasing a key no longer
      // pushes against the obstacle, even after a sprint or a long frame.
      if (d > 0) {
        body.velocity.x = clamp((p.x - px) / d, -speed, speed)
        body.velocity.y = clamp((p.z - pz) / d, -speed, speed)
      }
      const cap = body.vy > 0 ? ceiling(p.x, p.z, p.y, b, shape.radius) - height : Infinity
      body.vy -= GRAVITY * d
      p.y += body.vy * d
      if (p.y > cap) {
        p.y = cap
        body.vy = 0
      }
      if (p.y <= groundY || (body.grounded && p.y - groundY < 0.24)) {
        p.y = groundY
        body.vy = 0
        body.grounded = true
      } else body.grounded = false
    }
    actual = Math.hypot(p.x - prevX, p.z - prevZ) / Math.max(0.0001, dt)
    if (length > 0.02) {
      const target = Math.atan2(vx, vz)
      body.heading +=
        Math.atan2(Math.sin(target - body.heading), Math.cos(target - body.heading)) *
        (1 - Math.exp(-18 * dt))
    } else if (first) body.heading = yaw + Math.PI
  }
  body.speed += (actual - body.speed) * (1 - Math.exp(-18 * dt))
}
