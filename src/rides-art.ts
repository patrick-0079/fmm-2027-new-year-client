import {
  type Part,
  LIGHT,
  NEON,
  SOFT,
  BEAM,
  WOOD,
  R,
  cream,
  gold,
  heart,
  oak,
  pink,
  snow,
  star,
  walnut,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { carouselShell, panels } from './carousel-shell.ts'
import {
  type GuestRide,
  type Rides,
  autoCar,
  carousel,
  carouselSeat,
  orbit,
  rink,
  trackPose,
  wheel,
  wheelSeat,
} from './rides.ts'
import { candy, honey, indigo, mint, purple, ruby, sky, tau, teal } from './ridge-kit.ts'

const travelers = new WeakMap<Motion, Rides>()
const reflections = new WeakMap<Motion, import('three').Group>()
export const passengers = (m: Motion) => travelers.get(m)
export const reflectedHero = (m: Motion) => reflections.get(m)
export function bindRides(motion: Motion, rides: Rides, hero?: import('three').Group) {
  travelers.set(motion, rides)
  if (hero) reflections.set(motion, hero)
}

function cabin(p: Part, col: number, cable = false) {
  p.box(0, -0.49, 0, 1.42, 0.29, 1.47, col, SOFT)
  p.box(0, -0.635, 0, 1.2, 0.095, 1.24, indigo)
  p.box(0, -0.25, 0, 1.64, 0.24, 1.52, col)
  p.box(0, -0.08, -0.13, 1, 0.16, 0.74, cream, SOFT)
  p.box(0, 0.09, -0.6, 1.44, 0.61, 0.16, col)
  p.box(0, 0.09, 0.68, 1.55, 0.61, 0.12, col)
  p.box(0, 0.43, 0.68, 1.59, 0.099, 0.16, honey, NEON)
  p.glyph(star, 0, -0.08, 0.75, 0.084, 0.05, cream, LIGHT)
  for (const s of [-1, 1]) {
    p.box(s * 0.74, 0.06, 0, 0.12, 0.56, 1.39, col, SOFT)
    p.box(s * 0.74, 0.39, 0, 0.139, 0.085, 1.41, honey, NEON)
    for (const e of [-1, 1]) {
      p.box(s * 0.73, 1.08, e * 0.64, 0.084, 1.63, 0.081, cream)
      p.cube(s * 0.745, 1.58, e * 0.654, 0.128, honey, LIGHT)
    }
  }
  p.box(0, 1.92, 0, 1.76, 0.11, 1.69, honey, LIGHT)
  p.box(0, 2.05, 0, 1.71, 0.18, 1.61, col)
  p.box(0, 2.18, 0, 1.28, 0.119, 1.21, col)
  if (cable) {
    p.box(0, 2.52, 0, 0.12, 0.69, 0.12, indigo)
    p.box(0, 2.86, 0, 0.3, 0.18, 0.43, gold)
  }
}

function ferris(m: Motion) {
  const p = m.b.root.at(wheel.x, 0, wheel.z)
  // A real rotating, twin-rimmed truss with free-hanging, upright gondolas.
  for (const side of [-1, 1]) {
    const x = side * 1.96
    for (const z of [-5.4, 5.4]) {
      p.solid(x, 0.23, z, 1.26, 0.46, 1.23, indigo)
      p.bar(x, 0.51, z, x, wheel.y, 0, 0.39, indigo)
      p.bar(x + side * 0.162, 0.51, z, x + side * 0.162, wheel.y, 0, 0.14, sky, LIGHT)
      for (let i = 1; i < 7; i++) {
        const f = i / 7
        p.block(x, (1 - f) * z, 0.45, 1.09, wheel.y * f + 1, wheel.y * f - 0.88)
      }
      p.light(x, 1.32, z, 4.96, 2.57)
    }
    p.solid(x, 4.12, 0, 0.35, 0.35, 6.69, indigo)
  }
  p.solid(0, wheel.y, 0, 4.61, 0.86, 0.86, gold)
  for (const side of [-1, 1]) {
    const hub = p.at(side * 2.52, wheel.y, 0, side * R)
    hub.box(0, 0, 0, 2.15, 2.15, 0.38, indigo, SOFT)
    hub.glyph(star, 0, 0, 0.27, 0.42, 0.23, honey, LIGHT)
    hub.block(0, 0.27, 2.94, 0.23, 1.47, -1.47)
    hub.glow(0, 0, 0.48, 6.18, 0.76, honey)
  }
  for (const side of [-1, 1])
    m.moving(
      p.at(0, wheel.y, 0),
      (q) => {
        // Draw in the XZ plane, then turn the whole wheel upright. Its
        // diagonal spokes can now be single beams instead of chains of cubes.
        const spoke = (
          x: number,
          y0: number,
          z0: number,
          y1: number,
          z1: number,
          w: number,
          color: number
        ) => {
          const dy = y1 - y0,
            dz = z1 - z0
          q.box((y0 + y1) / 2, -x, (z0 + z1) / 2, Math.hypot(dy, dz), w, w, color, SOFT, Math.atan2(-dz, dy))
        }
        const n = 108
        const x = side * 1.16
        for (let j = 0; j < n; j++) {
          const a = (j * tau) / n,
            dy = -Math.cos(a),
            dz = Math.sin(a)
          q.box(dy * wheel.radius, -x, dz * wheel.radius, 0.57, 0.15, 0.57, indigo)
          q.cube(
            dy * wheel.radius,
            -x - side * 0.063,
            dz * wheel.radius,
            0.245,
            j % 3 ? honey : candy[j % candy.length],
            LIGHT
          )
          q.cube(dy * 8.8, -x, dz * 8.8, 0.33, purple)
        }
        for (let j = 0; j < wheel.buckets; j++) {
          const a = (j * tau) / wheel.buckets,
            b = a + Math.PI / wheel.buckets
          const y = -Math.cos(a) * wheel.radius,
            z = Math.sin(a) * wheel.radius
          spoke(x, 0, 0, y, z, 0.15, candy[j % 5])
          spoke(x, y, z, -Math.cos(b) * 6.4, Math.sin(b) * 6.4, 0.125, gold)
          for (let k = 1; k <= 8; k++)
            q.cube(-Math.cos(a) * k, -x - side * 0.081, Math.sin(a) * k, 0.142, k % 3 ? mint : honey, NEON)
          // Each rim carries its half of the axle up to the gondola.
          q.box(y, -side * 0.6, z, 0.133, 1.2, 0.133, cream)
        }
      },
      (mesh, s) => {
        // Keep the far truss in view. Only the local passenger sees through
        // the rim between their gondola and the third-person camera.
        const across = ((s.view?.x ?? wheel.x) - wheel.x) * side
        mesh.visible = across < 1 || passengers(m)?.active !== 'ridgeWheel'
        mesh.rotation.set(-orbit('ridgeWheel', 0, s.t), 0, R)
      }
    )
  for (let i = 0; i < wheel.buckets; i++)
    m.moving(
      p,
      (q) => cabin(q, candy[i % 5]),
      (mesh, s) => {
        const v = wheelSeat(i, s.t)
        mesh.position.set(v.x, v.y, v.z)
        mesh.rotation.y = v.heading
      }
    )
  m.moving(
    p.at(-1.38, wheel.y, 0),
    (q) => {
      for (let j = 0; j < 72; j++) {
        const a = (j * tau) / 72
        q.box(0, Math.sin(a) * 9.16, Math.cos(a) * 9.16, 0.29, 0.36, 0.36, j % 2 ? cream : mint, LIGHT)
      }
    },
    (mesh, s) => {
      const t = s.illumination - 9
      mesh.visible = t >= 0 && t < 5
      if (mesh.visible) {
        const scale = s.slow ? 1 : Math.min(1, t * 0.78)
        mesh.scale.setScalar(scale)
        mesh.rotation.x = s.slow ? 0 : t * 0.55
      }
    }
  )
}

function steed(q: Part, id: string) {
  const sheep = id === 'ridgeLamb',
    whale = id === 'ridgeWhale'
  const col = sheep ? cream : whale ? sky : pink
  q.box(0, -0.23, 0, 0.635, 0.45, 1.31, col, SOFT)
  q.box(0, -0.35, 0, 0.73, 0.26, 0.95, cream)
  q.box(0, -0.07, -0.08, 0.657, 0.145, 0.73, whale ? teal : ruby)
  q.box(0, 0.194, 0.657, 0.65, 0.61, 0.616, col, SOFT)
  q.box(0, 0.123, 0.959, 0.482, 0.242, 0.136, cream)
  q.cube(0, 0.183, 1.034, 0.107, indigo)
  for (const side of [-1, 1]) {
    q.cube(side * 0.21, 0.29, 0.966, 0.094, indigo)
    q.box(side * 0.27, 0.186, 0.968, 0.103, 0.046, 0.041, 0xf27389)
    if (whale) {
      q.box(side * 0.395, -0.29, 0.06, 0.32, 0.14, 0.52, col)
      q.box(side * 0.19, -0.054, -0.82, 0.32, 0.11, 0.24, col)
    } else {
      for (const end of [-1, 1]) {
        q.box(side * 0.209, -0.523, end * 0.402, 0.15, 0.29, 0.149, col, SOFT)
        q.box(side * 0.209, -0.682, end * 0.402, 0.16, 0.108, 0.158, walnut)
      }
      q.box(side * (sheep ? 0.39 : 0.226), sheep ? 0.295 : 0.584, 0.654, 0.171, 0.23, 0.156, col, SOFT)
      q.cube(side * (sheep ? 0.39 : 0.226), sheep ? 0.293 : 0.557, 0.72, 0.117, 0xe26283)
    }
    if (sheep) for (let j = 0; j < 5; j++) q.cube(side * 0.282, -0.191, j * 0.231 - 0.5, 0.259, snow, SOFT)
  }
  if (sheep) for (let j = -1; j <= 1; j++) q.cube(j * 0.2, 0.495, 0.699, 0.21, snow)
  else if (!whale) {
    q.box(0, -0.024, -0.745, 0.26, 0.47, 0.24, col)
    q.cube(0, 0.234, -0.745, 0.245, snow)
  } else q.cube(0, -0.145, -0.684, 0.239, col)
  q.box(0, 1.5, 0.505, 0.079, 3.12, 0.079, gold, BEAM)
  q.box(0, 0.482, 0.345, 0.79, 0.083, 0.078, indigo)
}
function merry(m: Motion) {
  const p = m.b.root.at(carousel.x, 0, carousel.z)
  m.surface(p, carouselShell)
  for (let i = 0; i < panels; i++) {
    const a = (i * tau) / panels
    const q = p.at(0, 0, 0, a)
    q.glyph(i % 2 ? star : heart, 0, 3.64, 5.325, 0.078, 0.053, honey, LIGHT)
    if (i % 6 === 0) {
      q.box(0, 1.92, 0.92, 0.105, 3.1, 0.094, gold, BEAM)
      q.glyph(i % 12 ? star : heart, 0, 2.23, 0.986, 0.087, 0.061, honey, LIGHT)
    }
    if (i % 4 === 0) {
      q.light(0, 3.51, 3.83, 4.23, 2.78)
      q.glow(0, 3.358, 5.18, 1.6, 0.4)
    }
  }
  for (let i = 0; i < 4; i++) p.at(0, 0, 0, (i * Math.PI) / 8).block(0, 0, 9.68, 1.95, 0.21)
  // Eight diameters cover the separate canopy mesh without affecting walking.
  for (let i = 0; i < 8; i++)
    p.at(0, 0, 0, (i * Math.PI) / 8).block(0, 0, 10.6, 2.13, 5.42, 3.375, true, false)
  p.solid(0, 1.91, 0, 1.72, 3.82, 1.72, teal)
  p.box(0, 0.322, 0, 1.87, 0.221, 1.87, gold)
  p.box(0, 3.589, 0, 1.88, 0.196, 1.88, gold)
  p.box(0, 5.8, 0, 0.15, 1.85, 0.15, gold)
  p.glyph(star, 0, 6.48, 0, 0.22, 0.27, honey, LIGHT)
  for (let i = 0; i < carousel.count; i++) {
    const id = carousel.animals[i % 3]
    m.moving(
      p,
      (q) => steed(q, id),
      (mesh, s) => {
        const v = carouselSeat(i, s.t)
        mesh.position.set(v.x, v.y, v.z)
        mesh.rotation.y = v.heading
      }
    )
  }
}

function car(q: Part, col: number) {
  q.box(0, -0.411, 0, 1.49, 0.381, 1.713, 0x292144, SOFT)
  q.box(0, -0.411, 0, 1.831, 0.381, 1.38, 0x292144, SOFT)
  q.box(0, -0.53, 0, 1.86, 0.094, 1.398, col, LIGHT)
  q.box(0, -0.18, 0, 1.41, 0.34, 1.562, col)
  q.box(0, -0.073, -0.12, 0.851, 0.146, 0.817, cream)
  q.box(0, 0.15, -0.661, 1.28, 0.512, 0.17, col)
  q.box(0, 0.034, 0.548, 1.37, 0.254, 0.492, col)
  q.box(0, 0.225, 0.444, 0.126, 0.453, 0.102, indigo)
  q.box(0, 0.435, 0.418, 0.552, 0.08, 0.058, walnut)
  for (const side of [-1, 1]) {
    q.box(side * 0.631, 0, -0.155, 0.18, 0.33, 1.069, col)
    q.box(side * 0.446, 0.027, 0.82, 0.29, 0.146, 0.056, honey, NEON)
  }
  q.box(-0.572, 0.793, -0.67, 0.071, 1.653, 0.075, cream)
  q.glyph(star, -0.572, 1.768, -0.67, 0.066, 0.09, honey, LIGHT)
}
function trolley(q: Part, train = false) {
  const col = train ? teal : ruby
  const half = train ? 1.49 : 1.02
  q.box(0, -0.348, 0, 1.38, 0.3, 2 * half, indigo)
  q.box(0, -0.11, -0.13, 0.85, 0.22, 0.62, cream)
  for (const s of [-1, 1]) {
    q.box(0, 0.048, s * (half - 0.078), 1.47, 0.64, 0.19, col)
    q.box(0, 0.387, s * (half - 0.078), 1.51, 0.064, 0.21, honey, NEON)
    q.box(s * 0.664, -0.019, 0, 0.159, 0.46, 2 * half, col)
    q.box(s * 0.664, 0.225, 0, 0.172, 0.061, 2 * half, gold)
    for (const end of [-1, 1]) {
      q.cube(s * 0.578, -0.557, end * half * 0.64, 0.301, indigo)
      q.cube(s * 0.457, -0.043, end * half, 0.196, honey, LIGHT)
      if (train) q.box(s * 0.664, 1.06, end * (half - 0.12), 0.092, 1.97, 0.119, cream)
    }
  }
  if (train) {
    q.box(0, 2.046, 0, 1.715, 0.13, 3.14, honey, LIGHT)
    q.box(0, 2.2, 0, 1.593, 0.207, 3.04, teal)
    q.box(0, 0.424, 1.186, 0.834, 0.476, 0.621, indigo)
    q.box(0, 0.851, 1.22, 0.287, 0.608, 0.336, indigo)
    q.box(0, 1.181, 1.22, 0.42, 0.095, 0.479, gold)
  } else q.box(0, 0.43, 0.45, 1.03, 0.088, 0.106, cream)
}
function boat(p: Part) {
  p.box(0, -0.361, 0, 1.91, 0.44, 1.98, teal)
  p.box(0, -0.083, 0, 0.96, 0.166, 0.87, cream)
  for (let i = 0; i < 12; i++) {
    const q = p.at(0, 0, 0, (i * tau) / 12)
    q.box(0, -0.19, 1.01, 0.651, 0.472, 0.42, i % 3 ? 0xe99842 : cream, SOFT)
    q.box(0, -0.093, 1.246, 0.681, 0.057, 0.027, honey, NEON)
    if (i % 3 === 0) q.box(0, 0.075, 1, 0.395, 0.091, 0.13, indigo)
  }
}
function sleigh(p: Part) {
  p.box(0, -0.14, 0, 1.13, 0.18, 1.93, oak, WOOD)
  p.box(0, -0.051, -0.17, 0.953, 0.104, 1.16, ruby, SOFT)
  for (const s of [-1, 1]) {
    p.box(s * 0.461, -0.501, 0, 0.159, 0.118, 2.21, gold)
    p.box(s * 0.461, -0.371, 1.032, 0.154, 0.297, 0.148, honey, LIGHT)
    p.box(s * 0.562, 0.015, -0.188, 0.107, 0.38, 1.321, ruby)
    for (const end of [-1, 1]) p.box(s * 0.454, -0.373, end * 0.72, 0.16, 0.285, 0.19, walnut, BEAM)
    p.cube(s * 0.564, 0.275, 0.472, 0.143, honey, LIGHT)
  }
  p.box(0, 0.122, -0.809, 1.124, 0.492, 0.171, ruby, WOOD)
}
function cage(p: Part) {
  p.box(0, -0.582, 0, 1.68, 0.21, 0.84, walnut, WOOD)
  p.box(0, -0.107, -0.125, 0.749, 0.209, 0.517, oak)
  for (const side of [-1, 1]) {
    p.box(side * 0.765, 0.686, 0, 0.092, 2.616, 0.097, indigo)
    p.cube(side * 0.765, 1.642, 0, 0.132, honey, NEON)
  }
  p.box(0, 1.977, 0, 1.83, 0.156, 0.846, teal)
  p.box(0, 2.082, 0, 1.83, 0.086, 0.846, honey, LIGHT)
}

export function vehicles(m: Motion) {
  ferris(m)
  merry(m)
  for (let i = 0; i < 2; i++)
    m.moving(
      m.b.root,
      (p) => car(p, i ? purple : teal),
      (mesh, s) => {
        const v = autoCar(i, s.t)
        mesh.position.set(v.x, rink.seat, v.z)
        mesh.rotation.y = v.heading
      }
    )
  trackedFleet(m, {
    ridgeCoaster: (p: Part) => trolley(p),
    ridgeTrain: (p: Part) => trolley(p, true),
    ridgeCart: (p: Part) => trolley(p),
    ridgeRaft: boat,
    ridgeLift: cage,
    ridgeSled: sleigh,
    ridgeCable: (p: Part) => cabin(p, teal, true),
    ridgeBumper: (p: Part) => car(p, ruby),
  })
}

type Vehicle = 'ridgeBumper' | Parameters<typeof trackPose>[0]
export function trackedFleet(m: Motion, fleet: Partial<Record<Vehicle, (p: Part) => void>>) {
  for (const [name, draw] of Object.entries(fleet)) {
    const id = name as keyof typeof fleet
    const depot = id === 'ridgeBumper' ? { x: 84, y: rink.seat, z: 97, heading: 0 } : trackPose(id, 0)
    // Allocate one model per type. Extra passengers share geometry, never
    // an unbounded model allocation per packet or a separate render pass.
    const extras: import('three').Mesh[] = []
    const near = (g: GuestRide) => g.id === id || g.id === id + 'Back'
    m.moving(m.b.root, draw, (mesh, s) => {
      const rides = travelers.get(m)
      const local =
        rides?.current && (rides.active === id || rides.active === id + 'Back') ? rides.current : undefined
      const riders = rides?.guests.filter(near) ?? []
      const main = local ?? riders.shift() ?? depot
      mesh.position.set(main.x, main.y, main.z)
      const slope = local?.slope ?? 0
      const tilt =
        id === 'ridgeCoaster' ? -0.77 * slope : id === 'ridgeSled' || id === 'skyGlider' ? -0.67 * slope : 0
      const bank = s.slow
        ? 0
        : local && id === 'ridgeBumper'
          ? Math.sin(s.t * 47) * 0.086 * rides!.jolt
          : (local?.bank ?? 0)
      mesh.rotation.set(tilt, main.heading, bank, 'YXZ')
      for (let i = 0; i < Math.min(20, riders.length); i++) {
        const guest = riders[i]
        if (!extras[i]) {
          extras[i] = mesh.clone()
          m.scene.add(extras[i])
        }
        const other = extras[i]
        other.visible = true
        other.position.set(guest.x, guest.y, guest.z)
        other.rotation.set(0, guest.heading, 0, 'YXZ')
      }
      for (let i = riders.length; i < extras.length; i++) extras[i].visible = false
    })
  }
}
