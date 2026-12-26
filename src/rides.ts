/** Seat pivots are in world space, at cushion height. No renderer or wall
 * clock needed to integrate a ride. The local camera remains independently
 * steerable throughout the trip. */
type Vec = { x: number; y: number; z: number }
type Input = { right: number; forward: number }
type Pin = [number, number, number]
export type RidePose = Vec & { heading: number; pitch: number; done: boolean; slope?: number; bank?: number }
export type GuestRide = Vec & { heading: number; id: string }

const PI = Math.PI,
  tau = 2 * PI
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
const pin = (x: number, y: number, z: number) => ({ x, y, z })
const pose = (v: Vec, heading: number, pitch = 0, done = false): RidePose => ({ ...v, heading, pitch, done })

// Boarding and safe disembarkation points on the unobstructed side of each
// platform. Travelling in reverse follows the same track and swaps the exits.
function dock(title: string, x: number, y: number, z: number, seconds: number, end?: Vec) {
  const start = pin(x, y, z)
  return { title, start, seconds, end: end ?? start }
}
const cableBottom = pin(76, 0, 72),
  cableTop = pin(106, 15, 42)
const cartStart = pin(85, 4, 46.5),
  cartEnd = pin(116, 0, 48)
const trainStart = pin(110, 0, 30),
  trainEnd = pin(89, 0, 72)
const liftStart = pin(116, 0, 30),
  liftEnd = pin(116, 15, 30)
export const rideDocks = {
  ridgeWheel: dock('登上星环摩天轮', 92.2, 0, 86, 44),
  ridgeCoaster: dock('乘坐山谷过山车', 103, 0, 80.1, 21),
  ridgeFox: dock('骑上粉狐狸', 60.4, 0, 77.7, 19),
  ridgeWhale: dock('骑上蓝鲸', 64, 0, 78.8, 19),
  ridgeLamb: dock('骑上绵羊', 67.6, 0, 77.7, 19),
  ridgeBumper: dock('驾驶星糖碰碰车', 84, 0, 93.3, Infinity),
  ridgeRaft: dock('坐上流光漂流艇', 101, 0, 93.6, 27),
  ridgeSled: dock('乘雪橇下山', 115, 15, 42, 6.3, pin(116, 0, 67)),
  ridgeCable: dock('乘缆车上山', cableBottom.x, cableBottom.y, cableBottom.z, 16, cableTop),
  ridgeCableBack: dock('乘缆车下山', cableTop.x, cableTop.y, cableTop.z, 16, cableBottom),
  ridgeCart: dock('坐矿车去地下星湖', cartStart.x, cartStart.y, cartStart.z, 10, cartEnd),
  ridgeCartBack: dock('坐矿车去旧矿场', cartEnd.x, cartEnd.y, cartEnd.z, 10, cartStart),
  ridgeTrain: dock('登上无名列车', trainStart.x, trainStart.y, trainStart.z, 18, trainEnd),
  ridgeTrainBack: dock('乘列车去遗忘车站', trainEnd.x, trainEnd.y, trainEnd.z, 18, trainStart),
  ridgeLift: dock('升到山顶', liftStart.x, liftStart.y, liftStart.z, 7, liftEnd),
  ridgeLiftBack: dock('下到遗忘车站', liftEnd.x, liftEnd.y, liftEnd.z, 7, liftStart),
  hillSki: dock('双板追风 · 穿越七道旗门', -73, 8.8, 1, 13.6, pin(-55, 0, 13.5)),
  skyShip: dock('乘浮鲸飞艇巡游', 108.9, 19, 166, 62),
  skyBoat: dock('乘金帆船绕岛', 66, 0, 178.3, 36),
  skyGlider: dock('驾驶飞鱼翼滑翔回船埠', 66.6, 19, 166, 26, pin(67.51, 0, 180)),
}
export type RideId = keyof typeof rideDocks
export const isRide = (id: string): id is RideId => Object.hasOwn(rideDocks, id)

export const wheel = { x: 95, y: 10.7, z: 86, radius: 9.6, buckets: 12 }
export const carousel = {
  x: 64,
  z: 73,
  radius: 3.49,
  animals: ['ridgeFox', 'ridgeWhale', 'ridgeLamb'] as const,
  count: 9,
}
export function orbit(id: 'ridgeWheel' | 'ridgeWhale', slot: number, seconds: number) {
  const isWheel = id === 'ridgeWheel'
  const size = isWheel ? wheel.buckets : carousel.count
  return tau * ((seconds % rideDocks[id].seconds) / rideDocks[id].seconds + slot / size)
}
export function wheelSeat(slot: number, seconds: number) {
  const a = orbit('ridgeWheel', slot, seconds)
  return pose(
    pin(wheel.x, wheel.y - wheel.radius * Math.cos(a), wheel.z + wheel.radius * Math.sin(a)),
    -PI / 2,
    -0.24
  )
}
export function carouselSeat(slot: number, seconds: number) {
  const a = orbit('ridgeWhale', slot, seconds)
  return pose(
    pin(
      carousel.x + carousel.radius * Math.sin(a),
      1.12 + 0.17 * Math.sin(3 * a + slot),
      carousel.z + carousel.radius * Math.cos(a)
    ),
    a + PI / 2
  )
}

// Non-uniform station spacing would give almost instant acceleration in the
// switchbacks. Integrate distance and potential along the curve once, then
// sample the resulting travel times by binary search for every passenger.
type TrackId =
  | 'ridgeCoaster'
  | 'ridgeCart'
  | 'ridgeSled'
  | 'ridgeTrain'
  | 'ridgeCable'
  | 'ridgeRaft'
  | 'ridgeLift'
  | 'hillSki'
  | 'skyBoat'
  | 'skyShip'
  | 'skyGlider'
function rails(points: Pin[], loop = false, gravity = 0) {
  const last = points.length - (loop ? 0 : 1)
  const get = (i: number) =>
    points[loop ? (i + points.length) % points.length : clamp(i, 0, points.length - 1)]
  const high = Math.max(...points.map((p) => p[1]))
  const nodes = [{ ...pin(...points[0]), t: 0 }]
  let time = 0
  for (let j = 0; j < last; j++) {
    const p = get(j - 1),
      a = get(j),
      b = get(j + 1),
      n = get(j + 2)
    const steps = Math.max(10, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 7))
    for (let k = 1; k <= steps; k++) {
      const u = k / steps
      const interpolate = (i: number) =>
        a[i] +
        u * u * (3 - 2 * u) * (b[i] - a[i]) +
        0.45 * u * (1 - u) * ((1 - u) * (b[i] - p[i]) - u * (n[i] - a[i]))
      const x = interpolate(0),
        y = interpolate(1),
        z = interpolate(2)
      const prev = nodes[nodes.length - 1]
      const ds = Math.hypot(x - prev.x, y - prev.y, z - prev.z)
      time += ds / Math.sqrt(1 + gravity * Math.max(0, high - y))
      nodes.push({ x, y, z, t: time })
    }
  }
  function at(f: number) {
    const t = time * (loop ? f - Math.floor(f) : clamp(f))
    let lo = 0,
      hi = nodes.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (nodes[mid].t < t) lo = mid
      else hi = mid
    }
    const p = nodes[lo],
      q = nodes[hi]
    const s = (t - p.t) / (q.t - p.t)
    return pin(p.x + (q.x - p.x) * s, p.y + (q.y - p.y) * s, p.z + (q.z - p.z) * s)
  }
  return at
}
const tracks: Record<TrackId, (fraction: number) => Vec> = {
  skyBoat: rails(
    [
      [66, 0.98, 174.18],
      [85, 0.98, 174.5],
      [102, 0.98, 188],
      [116, 0.98, 185],
      [118, 0.98, 158],
      [114, 0.98, 132],
      [100, 0.98, 126],
      [86, 0.98, 128],
      [78, 0.98, 145],
      [65, 0.98, 160],
      [62, 0.98, 169],
    ],
    true
  ),
  skyShip: rails(
    [
      [114.34, 20.18, 166],
      [115, 22.54, 148],
      [104, 29.18, 128],
      [83, 32.78, 123],
      [59, 33.81, 126],
      [42, 32.32, 113],
      [36, 30.27, 88],
      [42, 31.47, 51],
      [31, 32.43, 30],
      [7, 31.71, 30],
      [-21, 31.72, 52],
      [-31, 30.15, 91],
      [-19, 29.62, 118],
      [18, 28.22, 139],
      [46, 28.98, 165],
      [71, 30.3, 185],
      [93, 28.11, 191],
      [109, 23.38, 182],
    ],
    true
  ),
  skyGlider: rails(
    [
      [62.6, 20, 166],
      [58.5, 20.84, 169.63],
      [58.3, 22, 179],
      [66, 24.33, 187],
      [94, 21.48, 193],
      [111, 18, 185],
      [118.7, 14.78, 164],
      [117, 13.56, 139],
      [111, 12.45, 126],
      [96, 11.91, 126],
      [89, 10.64, 143],
      [94, 8.78, 161],
      [86, 6.41, 177],
      [77, 3.57, 180],
      [71.36, 0.96, 180],
    ],
    false,
    0.043
  ),
  hillSki: rails([
    [-73, 9.53, 1],
    [-73, 9.49, 2.2],
    [-72.57, 7.81, 5.21],
    [-70.62, 7.29, 7.51],
    [-67.48, 6.79, 7.84],
    [-62.21, 4.16, 5.75],
    [-59.11, 3.72, 6.03],
    [-56.81, 3.21, 8.34],
    [-56, 0.73, 11.7],
  ]),
  ridgeCoaster: rails(
    [
      [103, 1.26, 78],
      [109, 1.45, 78],
      [116, 5.6, 74],
      [121, 8, 64],
      [120.7, 4, 58],
      [118, 3.37, 57.8],
      [113, 3.72, 57.8],
      [109, 3.9, 57.8],
      [103, 4.2, 57.8],
      [95, 5, 62],
      [87, 8.4, 68],
      [83, 15.5, 79],
      [82, 14, 92],
      [89, 7.1, 103],
      [103, 11.8, 111],
      [117, 7.8, 104],
      [114, 12.7, 89],
      [107, 8.7, 85],
      [100, 3.5, 84],
      [98.8, 1.46, 80],
    ],
    true,
    0.26
  ),
  ridgeCart: rails(
    [
      [85, 5.13, 48.7],
      [89, 5.13, 48.7],
      [91, 5.13, 49],
      [95, 3.13, 50.1],
      [100, 3.13, 51.1],
      [105, 3.13, 49.7],
      [109, 1.13, 49.7],
      [113, 1.13, 50.2],
      [116, 1.13, 50.2],
    ],
    false,
    0.36
  ),
  ridgeTrain: rails([
    [110, 1.1, 28],
    [102, 1.1, 28],
    [91, 1.1, 28],
    [84, 1.1, 30.5],
    [82, 1.1, 36],
    [82, 1.1, 49],
    [82, 1.1, 55],
    [84, 1.1, 60],
    [87, 1.1, 65],
    [87, 1.1, 72],
  ]),
  ridgeCable: rails([
    [78, 1, 72],
    [79.6, 4.95, 70.4],
    [87, 16.3, 63],
    [96, 18.85, 54],
    [104, 17.82, 46],
    [108, 16, 42],
  ]),
  ridgeSled: rails(
    [
      [117, 15.69, 42],
      [117, 15.7, 45.2],
      [117.4, 14.5, 47],
      [118.7, 11.7, 51.3],
      [117.7, 9.95, 55.5],
      [116.7, 7.52, 57.8],
      [117.1, 3.6, 61.3],
      [116, 0.67, 64.8],
      [116, 0.64, 65.6],
    ],
    false,
    0.42
  ),
  ridgeRaft: rails(
    [
      [101, 0.72, 96],
      [105, 0.72, 96],
      [109.8, 0.72, 94.2],
      [117, 0.72, 94.2],
      [120, 0.72, 98],
      [119, 0.72, 102],
      [114, 0.72, 104.1],
      [113, 0.72, 107],
      [118.3, 0.72, 111],
      [114.5, 0.72, 114],
      [104, 0.72, 114],
      [99.8, 0.72, 111],
      [101, 0.72, 107.5],
      [106, 0.72, 105.6],
      [105, 0.72, 101.4],
      [100, 0.72, 101],
      [98, 0.72, 98],
    ],
    true
  ),
  ridgeLift: (f) => pin(118, 0.72 + 15 * f, 30),
}
export function trackPose(id: TrackId, fraction: number, reverse = false) {
  const point = tracks[id],
    turn = reverse ? -1 : 1
  const p = point(fraction)
  if (id === 'ridgeLift') return pose(p, -PI / 2, 0)
  const a = point(fraction - 0.002 * turn),
    b = point(fraction + 0.002 * turn)
  const dx = b.x - a.x,
    dz = b.z - a.z
  return pose(p, Math.atan2(dx, dz), Math.atan2(b.y - a.y, Math.hypot(dx, dz)))
}
export function trackId(id: RideId) {
  return (id.endsWith('Back') ? id.slice(0, -4) : id) as TrackId
}

export const rink = { left: 76.5, right: 92, back: 95, front: 113, radius: 1, seat: 0.82 }
export const skiGates = [-1, 1, 0, -1, 1, -1, 1].map((side, i) => ({ side, at: 0.147 + 0.116 * i }))
export const skiSuspension = 0.34
export class SkiRun {
  score = 0
  attempted = 0
  total = skiGates.length
  time = 0
  best = 0
  fastest = Infinity
  finished = false
  fraction = 0
  lateral = 0
  speed = 0
  signals: number[] = []
  get next() {
    const gate = skiGates[this.attempted]
    return gate ? ['左门', '中门', '右门'][gate.side + 1] : '冲线'
  }
  reset(slot: number) {
    this.time = this.score = this.attempted = this.fraction = 0
    this.finished = false
    this.lateral = [0, -1.23, 1.23, 0][slot % 4]
    this.speed = 0
    this.signals.length = 0
  }
  step(dt: number, input: Input) {
    const forward = clamp(input.forward, -1, 1),
      right = clamp(input.right, -1, 1)
    const duration = rideDocks.hillSki.seconds
    // Thin timing gates are crossed analytically even on slow touch devices.
    // Integrate the steering response at each crossing before awarding it.
    const rate = (1 + 0.36 * forward) / duration
    let remaining = Math.min(dt, (1 - this.fraction) / rate)
    while (remaining > 1e-10) {
      const g = skiGates[this.attempted]
      const step = Math.min(remaining, 1 / 80)
      const end = Math.min(1, this.fraction + step * rate)
      const crossing = g && end >= g.at
      const h = crossing ? (g.at - this.fraction) / rate : step
      this.speed += (right * 3.79 - this.speed) * (1 - Math.exp(-7.5 * h))
      this.lateral = clamp(this.lateral + this.speed * h, -1.23, 1.23)
      this.time += h
      remaining -= h
      this.fraction = crossing ? g.at : end
      if (crossing) {
        const held = Math.abs(this.lateral - g.side * 1.08) <= 0.76
        this.signals.push(held ? 1 : -1)
        if (held) this.score++
        this.attempted++
      }
    }
    if (this.fraction >= 1 - 1e-8 && !this.finished) {
      this.finished = true
      this.fraction = 1
      if (this.score >= this.best) {
        this.fastest = this.score === this.best ? Math.min(this.time, this.fastest) : this.time
        this.best = this.score
      }
    }
    const p = trackPose('hillSki', this.fraction)
    p.y += skiSuspension
    p.x -= this.lateral * Math.cos(p.heading)
    p.z += this.lateral * Math.sin(p.heading)
    p.slope = p.pitch
    p.pitch = -0.55
    p.done = this.finished
    return p
  }
}
// Single-player sparring partners. Everyone sees the same deterministic
// paths. In multiplayer the contact solver also accepts other drivers.
export function autoCar(i: number, time: number) {
  const a = i ? -time * 0.73 : time * 0.86
  const x = i ? 87.8 : 80.7
  let heading = Math.atan2(2.74 * Math.cos(a), -5.12 * Math.sin(a))
  if (i) heading += PI
  return pose(pin(x + 2.74 * Math.sin(a), rink.seat, 104 + 5.12 * Math.cos(a)), heading)
}

export class Rides {
  clock = 0
  ski = new SkiRun()
  guests: readonly GuestRide[] = []
  active: RideId | null = null
  current: RidePose | undefined
  private elapsed = 0
  private slot = 0
  private offset = 0
  private car = pose(pin(84, rink.seat, 97), 0)
  private vx = 0
  private vz = 0
  private slide = 0
  private lastImpact = -1e5
  get jolt() {
    return Math.max(0, 1 - (this.elapsed - this.lastImpact) * 3.4)
  }
  start(id: string, slot = 0) {
    if (!isRide(id) || this.active) return false
    this.elapsed = this.slide = this.vx = this.vz = 0
    this.lastImpact = -1e5
    this.active = id
    this.offset = Math.max(0, Math.trunc(slot))
    if (id === 'hillSki') this.ski.reset(this.offset)
    const dock = rideDocks[id]
    if (id === 'ridgeWheel' || carousel.animals.some((animal) => animal === id)) {
      const ranked: { i: number; score: number }[] = []
      const wheelRide = id === 'ridgeWheel'
      for (let i = 0; i < (wheelRide ? wheel.buckets : carousel.count); i++) {
        if (!wheelRide && carousel.animals[i % 3] !== id) continue
        const s = wheelRide ? wheelSeat(i, this.clock) : carouselSeat(i, this.clock)
        const occupied = this.guests.some(
          (g) => g.id === id && Math.hypot(g.x - s.x, g.y - s.y, g.z - s.z) < 1.15
        )
        const score =
          Math.hypot(s.x - dock.start.x, s.y - dock.start.y, s.z - dock.start.z) + (occupied ? 100 : 0)
        ranked.push({ i, score })
      }
      ranked.sort((a, b) => a.score - b.score)
      const available = ranked.filter((r) => r.score < 100)
      this.slot = available[this.offset % available.length]?.i ?? ranked[0].i
    }
    if (id === 'ridgeBumper') {
      const points = [84, 81, 87, 78.5, 90].flatMap((x) => [97, 111].map((z) => pin(x, rink.seat, z)))
      const available = points.filter(
        (p) => !this.guests.some((g) => g.id === id && Math.hypot(g.x - p.x, g.z - p.z) < 2.1)
      )
      this.car = pose(available[this.offset % available.length] ?? points[0], 0)
    }
    this.update(0, { forward: 0, right: 0 }, 0)
    return true
  }
  stop() {
    if (!this.active) return
    const dock = rideDocks[this.active]
    const reached = this.active === 'hillSki' ? this.ski.fraction >= 0.5 : this.elapsed >= dock.seconds * 0.5
    const end = reached ? dock.end : dock.start
    this.active = null
    this.current = undefined
    return { ...end }
  }
  update(dt: number, input: Input, yaw: number, peers: readonly Vec[] = []): RidePose | undefined {
    const id = this.active
    if (!id) return
    const { seconds } = rideDocks[id]
    const delta = Math.max(0, dt)
    this.elapsed += delta
    if (id === 'hillSki') return (this.current = this.ski.step(delta, input))
    const f = clamp(this.elapsed / seconds)
    let s: RidePose
    if (id === 'ridgeBumper') {
      s = this.drive(Math.min(delta, 0.25), input, yaw, peers)
    } else if (id === 'ridgeWheel') {
      s = wheelSeat(this.slot, this.clock)
    } else if (id === 'ridgeFox' || id === 'ridgeWhale' || id === 'ridgeLamb') {
      s = carouselSeat(this.slot, this.clock)
    } else {
      // Short, smooth station starts without slowing the entire middle run.
      const ramp = 0.085
      const t =
        (f < ramp
          ? (0.5 * f * f) / ramp
          : f > 1 - ramp
            ? 1 - ramp - (0.5 * (1 - f) * (1 - f)) / ramp
            : f - 0.5 * ramp) /
        (1 - ramp)
      const back = id.endsWith('Back')
      // Launch dispatches on the same track stay separated even if the
      // booking acknowledgements arrived in a single multiplayer tick.
      const path = trackId(id)
      const stagger = path === 'ridgeLift' ? 0 : Math.min((this.offset * 0.72) / seconds, 0.23)
      const travelled = t + (1 - t) * stagger
      s = trackPose(path, back ? 1 - travelled : travelled, back)
      if (path === 'ridgeLift') {
        s.z += this.offset % 2 ? 0.43 : -0.43
        s.pitch = back ? -0.52 : 0.46
      }
      s.slope = s.pitch
      if (path === 'skyShip') {
        s.bank = 0.03 * Math.sin(this.elapsed * 1.21)
        s.pitch = -0.34
        s.y += 0.102 * Math.sin(this.elapsed * 1.63)
      }
      if (path === 'skyBoat') {
        s.bank = 0.065 * Math.sin(this.elapsed * 2.74)
        s.pitch = -0.117
        s.y += 0.101 * Math.sin(this.elapsed * 2.91)
      }
      if (path === 'skyGlider') {
        this.slide += (input.right * 1.62 - this.slide) * (1 - Math.exp(-3.8 * delta))
        const side = this.slide * Math.sin(Math.PI * f)
        s.x -= side * Math.cos(s.heading)
        s.z += side * Math.sin(s.heading)
        const turn = trackPose('skyGlider', travelled + 0.016).heading - s.heading
        s.bank = clamp(0.169 * side + 0.673 * Math.sin(turn), -0.47, 0.47)
        s.pitch = -0.28
      }
      if (path === 'ridgeCable') s.pitch = -0.24
      if (id === 'ridgeSled') {
        s.pitch = -0.76
        this.slide += (input.right * -0.54 - this.slide) * (1 - Math.exp(-5 * delta))
        s.x += this.slide * Math.sin(Math.PI * f)
      }
      if (id === 'ridgeRaft') s.y += 0.113 + 0.047 * Math.sin(this.elapsed * 3.4)
    }
    this.current = { ...s, done: f >= 1 }
    return this.current
  }
  private drive(dt: number, input: Input, yaw: number, peers: readonly Vec[]) {
    const p = this.car
    const co = Math.cos(yaw),
      si = Math.sin(yaw)
    const gain = 15 / Math.max(1, Math.hypot(input.right, input.forward))
    const ax = (input.right * co - input.forward * si) * gain
    const az = (-input.right * si - input.forward * co) * gain
    const steps = Math.ceil(dt * 90)
    const left = rink.left + rink.radius,
      right = rink.right - rink.radius,
      back = rink.back + rink.radius,
      front = rink.front - rink.radius
    const bots = [autoCar(0, this.clock), autoCar(1, this.clock)]
    const bump = (other: Vec) => {
      const dx = p.x - other.x,
        dz = p.z - other.z
      const distance = Math.hypot(dx, dz)
      if (distance >= 2 * rink.radius || other.y > 2 || other.y < -0.8) return
      const nx = distance > 1e-6 ? dx / distance : 1,
        nz = distance > 1e-6 ? dz / distance : 0
      const push = 2 * rink.radius - distance
      p.x += nx * push
      p.z += nz * push
      const vn = this.vx * nx + this.vz * nz
      if (vn < 0.02) {
        const impulse = 2.6 - 1.66 * vn
        this.vx += nx * impulse
        this.vz += nz * impulse
        this.lastImpact = this.elapsed
      }
    }
    for (let j = 0; j < steps; j++) {
      const h = dt / steps
      this.vx = (this.vx + h * ax) * Math.exp(-1.94 * h)
      this.vz = (this.vz + h * az) * Math.exp(-1.94 * h)
      p.x += this.vx * h
      p.z += this.vz * h
      for (const car of bots) bump(car)
      for (const car of peers) bump(car)
      if (p.x < left || p.x > right) {
        this.vx = (p.x < left ? 1 : -1) * Math.max(2.1, Math.abs(this.vx) * 0.78)
        this.lastImpact = this.elapsed
        p.x = clamp(p.x, left, right)
      }
      if (p.z < back || p.z > front) {
        this.vz = (p.z < back ? 1 : -1) * Math.max(2.1, Math.abs(this.vz) * 0.78)
        this.lastImpact = this.elapsed
        p.z = clamp(p.z, back, front)
      }
    }
    if (Math.hypot(this.vx, this.vz) > 0.28) {
      const a = Math.atan2(this.vx, this.vz) - p.heading
      p.heading += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-13 * dt))
    }
    return p
  }
}
