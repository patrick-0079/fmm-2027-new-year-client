import { hoopCrossing, hoopDepth } from './hoops.ts'
import { eyeHeight, type AvatarModel } from '../avatar-models.ts'
import { cameraLimit, collider, GRAVITY, JUMP, onMap, overlaps, type Box } from '../rules.ts'
import { isFuse, isDisplay, isRocket, isLauncher, type Supply, type Launcher } from './items.ts'
import { ballistics, platforms, fuseLayout, reach as rocketReach, shellHeight } from './pyro.ts'
import type { Point3 } from './seats.ts'
import { isStrand, hangingSite, strandHull, type Mount } from './hanging.ts'

export type Toy = Exclude<Supply, 'sparkler'> | 'snowball'
export type Flight = Readonly<{
  item: Toy
  pos: Point3
  velocity: Point3
  yaw: number
  seed: number
  mount?: Mount
}>
export type SnowTrace = (
  origin: Readonly<Point3>,
  direction: Readonly<Point3>,
  limit: number,
  radius: number,
  shooter: string | number | null
) => number | undefined
export type LaunchContext = {
  pos: Point3
  body: AvatarModel
  yaw: number
  third: boolean
  crouchBlend: number
  grounded: boolean
  motion?: Pick<Point3, 'x' | 'z'>
  inside: boolean
  away: boolean
  seated: boolean
  blocks: Box[]
  dynamic?: Box[]
  terrain: (x: number, z: number) => number
  aim?: { from: Point3; dir: Point3 }
  trace?: SnowTrace
}
export type LaunchIssue = 'seated' | 'indoor' | 'airborne' | 'blocked' | 'overhead' | 'clearance'
export function mountAt(g: LaunchContext, id: Toy) {
  if (!isStrand(id) || !g.aim) return
  const { x, y, z } = g.pos
  return hangingSite(
    id,
    g.aim,
    { x, y: y + eyeHeight(g.body, g.crouchBlend), z },
    g.body.radius,
    g.yaw,
    g.terrain,
    g.blocks,
    g.dynamic
  )
}
export function hits(blocks: Box[], x: number, y: number, z: number, r: number) {
  return blocks.find((b) => b.solid && b.lo < y + r && b.hi > y - r && overlaps(b, x, z, r))
}

const throwSpeed = 16.75,
  fall = 10.6

const plus = (p: Point3, v: Point3, t: number) => ({ x: p.x + v.x * t, y: p.y + v.y * t, z: p.z + v.z * t })
const dot = (a: Point3, b: Point3) => a.x * b.x + a.y * b.y + a.z * b.z
const scale = (v: Point3, t: number) => ({ x: v.x * t, y: v.y * t, z: v.z * t })

// Trace at camera depth, then solve the low arc from the actual hand.
function aimVelocity(g: LaunchContext, origin: Point3, launcher?: Launcher) {
  const { from: camera, dir } = g.aim!
  const shot = launcher && ballistics[launcher]
  const straight = scale(dir, shot?.speed ?? throwSpeed)
  const from = plus(camera, dir, Math.max(0, dot(plus(origin, camera, -1), dir)))
  const range = shot?.range ?? 11.5
  let reach = cameraLimit(from.x, from.y, from.z, dir.x, dir.y, dir.z, range, g.blocks, 'aim')
  for (let t = 0.11; t < reach; t += 0.11)
    if (from.y + t * dir.y <= g.terrain(from.x + t * dir.x, from.z + t * dir.z)) {
      reach = t
      break
    }
  if (!g.away) reach = hoopDepth(from, dir, reach)
  const contact = g.trace?.(from, dir, reach, 0, null)
  if (contact !== undefined && contact >= 0) reach = Math.min(reach, contact)
  const delta = plus(plus(from, dir, reach), origin, -1)
  const distance2 = dot(delta, delta)
  if (reach < 0.11 || distance2 < 0.025 || dot(delta, dir) <= 0.07) return straight
  if (shot && launcher !== 'snap') return scale(delta, shot.speed / Math.sqrt(distance2))
  const k = throwSpeed * throwSpeed - fall * delta.y
  const t = Math.sqrt((2 * distance2) / (k + Math.sqrt(Math.max(0, k * k - fall * fall * distance2))))
  const velocity = scale(delta, 1 / t)
  velocity.y += fall * t * 0.5
  return velocity
}
function dimensions(id: Toy) {
  const rocket = isRocket(id)
  const fuse = isFuse(id) ? fuseLayout[id] : undefined
  const footprint = fuse?.bounds[0]
  const platform = isDisplay(id) ? platforms[id] : undefined
  const span = footprint
    ? footprint.w + Math.abs(footprint.x)
    : (platform?.w ?? (id === 'wheel' ? 0.414 : id === 'fountain' ? 0.206 : 0.18))
  const depth = footprint ? footprint.d + Math.abs(footprint.z) : (platform?.d ?? span)
  const clear = fuse?.clear ?? platform?.clear ?? (id === 'fountain' ? 3.38 : 2.94)
  const row = id === 'crackers' || id === 'thunder' || id === 'bamboo' || id === 'rattler'
  const high = fuse?.height ?? platform?.height ?? (rocket ? 0.987 : id === 'wheel' ? 0.56 : 0.493)

  return { span, depth, clear, row, high }
}
export function planFlight(g: LaunchContext, id: Toy, seed: number): Flight | LaunchIssue {
  if (g.seated) return 'seated'
  const site = mountAt(g, id)
  if (site) {
    if (!site.clear) return 'clearance'
    if (!g.grounded) return 'airborne'
    const { pos, yaw, mount } = site
    return { item: id, pos, yaw, mount, seed, velocity: { x: 0, y: 0, z: 0 } }
  }
  if (id !== 'snowball' && id !== 'confetti' && g.inside) return 'indoor'
  const { pos: p, body: shape, blocks, third } = g,
    s = Math.sin(g.yaw),
    c = Math.cos(g.yaw)
  let yaw = g.yaw
  const pos = { x: 0, y: 0, z: 0 }
  if (id === 'snowball' || isLauncher(id)) {
    if (!g.aim) return 'blocked'
    Object.assign(pos, { x: p.x, y: p.y + eyeHeight(shape, g.crouchBlend) - 0.03, z: p.z })
    let side = 0
    if (third)
      for (let i = 1; i <= 6; i++) {
        const d = i * 0.072 * shape.width
        if (hits(blocks, p.x + d * c, pos.y, p.z - d * s, 0.109)) break
        side = d
      }
    pos.x += side * c
    pos.z -= side * s

    return { item: id, pos, velocity: aimVelocity(g, pos, isLauncher(id) ? id : undefined), seed, yaw }
  }
  // Ground fireworks have a landing site independent of the thrower's
  // vertical position. Limit the drop to a normal jump, never a roof or cliff.
  const base = g.grounded ? p.y : g.terrain(p.x, p.z)
  if (!g.grounded && (p.y - base > (JUMP * JUMP) / (2 * GRAVITY) + 0.12 || base - p.y > 0.43))
    return 'airborne'
  const rocket = isRocket(id),
    reach = rocket ? rocketReach : 3.26
  const { span, depth, clear, row } = dimensions(id)
  const vx = g.motion?.x ?? 0,
    vz = g.motion?.z ?? 0
  const forward = -vx * s - vz * c,
    lateral = vx * c - vz * s
  const speed = Math.hypot(forward, lateral)
  const moving = speed > 0.2
  const flexible = moving || !g.grounded
  const footprint = Math.hypot(span, depth)
  const shoulder = row ? 1.233 : 1.318
  const offset = moving ? Math.max(shoulder, footprint + shape.radius + 0.13) : shoulder
  const side = moving && lateral > 0.08 ? -offset : offset
  // A string of lanterns can cover every point at one distance. Try both
  // sides and a slightly longer or shorter throw. Cull once for all paths
  // and vertical clearances.
  const adjustment = 1.15
  const range = Math.hypot(reach + adjustment, offset) + footprint + 0.3
  const nearby = blocks.filter((b) => b.solid && overlaps(b, p.x, p.z, range))
  let overhead = false
  const place = (distance: number, side: number, turned = false) => {
    yaw = g.yaw + (turned ? Math.PI / 2 : side && row ? 1.423 : 0)
    const ax = Math.cos(yaw),
      az = Math.sin(yaw)
    // Project the rotated footprint onto the normal to the run line.
    // Both sides of the comparison are scaled by the player's speed.
    if (moving && distance * forward + side * lateral > 0) {
      const extent = span * Math.abs(vz * ax + vx * az) + depth * Math.abs(vx * ax - vz * az)
      if (Math.abs(side * forward - distance * lateral) < speed * (shape.radius + 0.08) + extent) return false
    }
    const x = p.x - distance * s + c * side,
      z = p.z - distance * c - s * side,
      y = g.terrain(x, z)
    if ((!g.away && !onMap(x, z)) || Math.abs(base - y) > 0.43) return false
    // Keep even the longest alternate throw from skipping thin obstacles.
    const steps = Math.max(18, Math.ceil(Math.hypot(distance, side, p.y + shape.shoulder - y - 0.25) / 0.18))
    for (let j = 1; j < steps; j++) {
      const k = j / steps
      if (
        hits(
          nearby,
          p.x + (x - p.x) * k,
          p.y + shape.shoulder + (y - p.y - shape.shoulder + 0.25) * k,
          p.z + (z - p.z) * k,
          0.113
        )
      )
        return false
    }
    const nx = Math.max(1, Math.ceil((span - 0.108) / 0.099))
    const nz = Math.max(1, Math.ceil((depth - 0.108) / 0.099))
    const near = nearby.filter(
      (b) => b.hi > y + 0.046 && b.lo < y + clear && overlaps(b, x, z, footprint + 0.2)
    )
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        const u = ((i / nx) * 2 - 1) * (span - 0.106),
          v = ((j / nz) * 2 - 1) * (depth - 0.106)
        const a = x + ax * u + az * v,
          b = z - az * u + ax * v
        if (
          (!g.away && !onMap(a, b)) ||
          Math.abs(g.terrain(a, b) - y) > 0.107 ||
          near.some((block) => overlaps(block, a, b, 0.153))
        )
          return false
      }
    // A roof above one shoulder may still leave the other side open.
    if (
      rocket &&
      nearby.some(
        (b) => b.hi > y + 0.046 && b.lo < y + 0.013 + shellHeight(1) + 3.26 && overlaps(b, x, z, 0.202)
      )
    ) {
      overhead = true
      return false
    }
    Object.assign(pos, { x, y: y + 0.013, z })
    return true
  }
  const flank = (third && !rocket) || forward > 0.2
  const tryRange = (d: number) => {
    if (!flank && place(d, 0)) return true
    if ((flank || flexible) && place(d, side)) return true
    if (flexible && place(d, -side)) return true
    if (flank && place(d, 0)) return true
    // A wide display can fit lengthwise between the path and the rail.
    const turn = !row && span > depth * 2
    const tight = Math.sign(side) * ((turn ? depth : footprint) + shape.radius + 0.12)
    return moving && Math.abs(tight) < offset - 0.1 && (place(d, tight, turn) || place(d, -tight, turn))
  }
  if (!tryRange(reach) && !(flexible && (tryRange(reach + adjustment) || tryRange(reach - adjustment))))
    return overhead ? 'overhead' : 'blocked'

  return { item: id, pos, velocity: { x: 0, y: 0, z: 0 }, yaw, seed }
}

// Receivers rebuild the hull from the item, never from arbitrary wire geometry.
export function flightBounds({ item: id, pos, yaw, mount }: Flight): { solid?: Box; frame?: Box[] } {
  if (mount && isStrand(id)) return { solid: strandHull(id, pos, yaw) }
  if (id === 'snowball' || isLauncher(id)) return {}
  const { x, z } = pos,
    y = pos.y - 0.013,
    s = Math.sin(yaw),
    c = Math.cos(yaw)
  const { span, depth, high } = dimensions(id)
  if (isFuse(id)) {
    const b = fuseLayout[id].bounds[0]
    return {
      solid: collider(
        x + c * b.x + s * b.z,
        z - s * b.x + c * b.z,
        b.w * 2,
        b.d * 2,
        yaw,
        y,
        y + high,
        false
      ),
    }
  }
  let solid: Box, frame: Box[] | undefined
  if (id === 'waterfall') {
    // Leave the arch clear between the posts, below the spray bar.
    solid = collider(x, z, 2.04, 0.187, yaw, y + 1.756, y + high)
    frame = []
    for (const u of [-0.823, 0.823]) {
      const px = x + u * c,
        pz = z - u * s
      frame.push(
        collider(px, pz, 0.166, 0.159, yaw, y, y + 1.93),
        collider(px, pz, 0.36, 0.38, yaw, y, y + 0.144, false)
      )
    }
  } else if (id === 'pinwheel') {
    solid = collider(x + 0.11 * s, z + 0.11 * c, 1.056, 0.195, yaw, y + 0.38, y + 1.433)
    frame = [
      collider(x - 0.081 * s, z - 0.081 * c, 0.138, 0.134, yaw, y, y + 1.067),
      collider(x, z, 0.713, 0.414, yaw, y, y + 0.154, false),
    ]
  } else solid = collider(x, z, span * 2, depth * 2, yaw, y, y + high, false)

  return { solid, frame }
}

// Swept contact is pure simulation. A remote replay draws the impact but
// never issues an impact command. The authority can run this without WebGL.
export type Projectile = { pos: Point3; velocity: Point3; distance: number }
export type Contact = { impact?: string; player?: boolean }
export function fly(
  q: Projectile,
  id: Launcher | 'snowball',
  dt: number,
  terrain: (x: number, z: number) => number,
  hit: (at: Point3, r: number) => Box | undefined,
  trace?: SnowTrace,
  garden = false,
  shooter: string | number | null = null
): Contact | undefined {
  const { pos: p, velocity: v } = q
  const snow = id === 'snowball',
    radius = snow ? 0.105 : 0.058
  const { speed, range } = snow ? { speed: Math.hypot(v.x, v.y, v.z), range: Infinity } : ballistics[id]
  const travel = Math.min(Math.max(0, range - q.distance), dt * speed)
  const steps = Math.max(1, Math.ceil(travel / (snow ? 0.076 : 0.054)))
  const seconds = snow ? dt / steps : travel / steps / speed
  for (let i = 0; i < steps; i++) {
    if (snow || id === 'snap') v.y -= fall * seconds
    const length = Math.hypot(v.x, v.y, v.z)
    const step = length * seconds
    if (trace && step > 0) {
      const t = trace(p, scale(v, 1 / length), step, radius, shooter)
      if (t !== undefined && t >= 0 && t <= step) {
        Object.assign(p, plus(p, v, t / length))
        q.distance += t
        return { player: true }
      }
    }
    p.x += v.x * seconds
    p.y += v.y * seconds
    p.z += v.z * seconds
    q.distance += step
    const block = hit(p, radius)
    if (block || p.y <= terrain(p.x, p.z) + (snow ? 0.109 : 0.066)) {
      const back = snow ? seconds : Math.min(q.distance, step + 0.025) / speed
      p.x -= v.x * back
      p.y -= v.y * back
      p.z -= v.z * back
      return { impact: block?.impact }
    }
    if (garden) {
      const impact = hoopCrossing(p, v, seconds, radius, q.distance)
      if (impact) return { impact }
    }
    if (q.distance >= range - 0.0001) return {}
  }
}
