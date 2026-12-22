import { stride } from '../rules.ts'
import type { SnowTrace } from './flight.ts'
import type { PrepareMovement } from './movement.ts'
import type { Report } from './hooks.ts'

// Physics callbacks run in the frame loop. Disable a failing callback once
// and finish the current substep with the normal local rules.
export function safeContacts(fn: PrepareMovement, fail: Report): PrepareMovement {
  let step: typeof stride | undefined
  const wrapped: typeof stride = (p, dx, dz, grounded, crouching, blocks, terrain, away, shape) => {
    if (step) {
      const { x, y, z } = p
      try {
        const floor = step(p, dx, dz, grounded, crouching, blocks, terrain, away, shape)
        if (Number.isFinite(floor) && Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.y))
          return floor
        throw Error('Invalid contact response')
      } catch (error) {
        p.x = x
        p.y = y
        p.z = z
        step = undefined
        fail(error)
      }
    }
    return stride(p, dx, dz, grounded, crouching, blocks, terrain, away, shape)
  }
  return (position, grounded, crouching, blocks, terrain, dt) => {
    try {
      const { x, y, z } = position
      step = fn({ x, y, z }, grounded, crouching, blocks, terrain, dt)
      if (step !== undefined && typeof step !== 'function') throw Error('Invalid contact step')
      if (step) return wrapped
    } catch (error) {
      fail(error)
    }
  }
}

export function safeTrace(fn: SnowTrace, fail: Report): SnowTrace {
  let enabled = true
  return (from, dir, limit, radius, shooter) => {
    if (!enabled) return
    try {
      const t = fn(from, dir, limit, radius, shooter)
      if (t === undefined || (Number.isFinite(t) && t >= 0 && t <= limit)) return t
      throw Error('Invalid trace distance')
    } catch (error) {
      enabled = false
      fail(error)
    }
  }
}
