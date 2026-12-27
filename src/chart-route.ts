import type { Hull } from './avatar-models.ts'
import {
  type Box,
  type LandZone,
  BRIDGE,
  fitsHull,
  heightAt,
  onMap,
  RISER,
  samePage,
  support,
  stride,
  zoneAt,
} from './rules.ts'
import { atticDeck, cellarEnd, millTop } from './valley-plan.ts'
import { bubbleStep, deskTop, dreamChapter, dreamX, dreamZ, folds, treeStairs } from './dream-layout.ts'
import type { Site } from './chart-sites.ts'
import type { Spot } from './chart-navigation.ts'

// Most stair treads are wider than 25 cm. The shortest indoor treads may
// span two risers per grid edge, so validate those edges in four substeps.
const step = 0.25
const moves = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
]
const key = (i: number, j: number, y: number) => i + 4096 * (j + 4096 * Math.round(y))
type Node = Spot & {
  i: number
  j: number
  cost: number
  priority: number
  parent?: Node
}
export type Floor = Pick<Site, 'x' | 'z' | 'y'>
export type Near = (x: number, z: number) => Box[] | undefined

const reach = 1.42
function targetGap(p: Spot, end: Floor) {
  return Math.hypot(end.x - p.x, end.z - p.z, 2 * ((end.y ?? p.y) - p.y))
}

// A small binary heap, local to one active request. Cells are discovered once.
// A floor index prevents the lamp river from joining the surface above it.
export class WalkSearch {
  readonly start: Spot
  readonly end: Floor
  readonly body: Hull
  private near: Near
  private queue: Node[] = []
  private seen = new Set<number>()
  private closest?: Node
  private lastImprovement = 0
  private gap = Infinity
  expanded = 0
  done = false
  path?: Spot[]
  constructor(start: Spot, end: Floor, body: Hull, near: Near) {
    this.start = { x: start.x, y: start.y, z: start.z }
    this.end = end
    this.body = body
    this.near = near
    if (!samePage(start, end) || !onMap(start.x, start.z) || !onMap(end.x, end.z)) this.done = true
    else this.push({ ...this.start, i: 0, j: 0, cost: 0, priority: 0 })
  }
  private push(p: Node) {
    this.seen.add(key(p.i, p.j, p.y))
    const q = this.queue
    let i = q.length
    while (i) {
      const j = (i - 1) >> 1
      if (q[j].priority <= p.priority) break
      q[i] = q[j]
      i = j
    }
    q[i] = p
  }
  private take() {
    const q = this.queue
    const first = q[0],
      tail = q.pop()!
    if (q.length) {
      let i = 0
      while (2 * i + 1 < q.length) {
        let j = 2 * i + 1
        if (j + 1 < q.length && q[j + 1].priority < q[j].priority) j++
        if (q[j].priority >= tail.priority) break
        q[i] = q[j]
        i = j
      }
      q[i] = tail
    }
    return first
  }
  private visit(p: Node) {
    const { end, body, start } = this
    for (const [di, dj] of moves) {
      const i = p.i + di,
        j = p.j + dj
      if (this.seen.has(key(i, j, p.y))) continue
      const x = start.x + i * step,
        z = start.z + j * step
      if (!onMap(x, z)) continue
      const blocks = this.near(x, z)
      if (!blocks) continue
      let y = support(x, z, p.y, heightAt(x, z), blocks, RISER * 2, body.radius)
      if (
        Math.abs(y - p.y) > RISER * 2 + 0.001 ||
        this.seen.has(key(i, j, y)) ||
        !fitsHull(x, z, y, blocks, body)
      )
        continue
      // A diagonal must not cut across a post, nor may two treads on
      // opposite banks be joined across a missing patch of ground.
      if ((di && dj) || y !== p.y || p.y !== 0) {
        const test = { x: p.x, y: p.y, z: p.z }
        let n = 0
        for (; n < 4; n++) {
          const floor = stride(
            test,
            (di * step) / 4,
            (dj * step) / 4,
            true,
            false,
            blocks,
            heightAt,
            false,
            body
          )
          if (Math.abs(test.y - floor) > 0.002) break
        }
        if (n < 4 || Math.abs(test.x - x) + Math.abs(test.z - z) > 0.002) continue
        y = test.y
      }
      const cost = p.cost + (di && dj ? Math.SQRT2 : 1) * step + Math.abs(y - p.y) * 0.2
      const u = Math.abs(end.x - x),
        v = Math.abs(end.z - z)
      const guess = Math.max(u, v) + 0.4142 * Math.min(u, v) + Math.abs((end.y ?? y) - y) * 2
      this.push({ i, j, x, y, z, cost, priority: cost + guess * 1.75, parent: p })
    }
  }
  private finish() {
    this.done = true
    const route: Spot[] = []
    if (this.closest && this.gap <= 2.7) {
      for (let p: Node | undefined = this.closest; p; p = p.parent) route.push({ x: p.x, y: p.y, z: p.z })
      this.path = route.reverse()
    }
    this.closest = undefined
    this.queue.length = 0
    this.seen.clear()
  }
  // Stop at the first playable distance. Some named landmarks are solid
  // props, so keep a slightly wider fallback if their centre is inaccessible.
  advance(budget = 1.35) {
    if (this.done) return
    const until = performance.now() + budget
    do {
      const p = this.take()
      this.expanded++
      const gap = targetGap(p, this.end)
      if (gap < this.gap) {
        this.closest = p
        this.gap = gap
        this.lastImprovement = this.expanded
      }
      if (
        gap <= reach ||
        (this.gap <= 2.7 && this.expanded - this.lastImprovement > 225) ||
        this.expanded >= 22000
      )
        return this.finish()
      this.visit(p)
      if (!this.queue.length) return this.finish()
    } while (performance.now() < until)
  }
}

// Route through the real crossings first. Searching in one district at a
// time avoids exploring a whole riverbank in the wrong direction.
const gates: [LandZone, LandZone, number, number][] = [
  ['garden', 'hill', -20, 5],
  ['garden', 'courage', 18.4, BRIDGE],
  ['garden', 'town', 0, 17],
  ['hill', 'town', -34, 18.5],
  ['courage', 'town', 34, 18.5],
  ['courage', 'ridge', 62, 18.5],
  ['town', 'ridge', 56, 42],
  ['town', 'ridge', 56, 86],
  ['town', 'ridge', 56, 108],
  ['town', 'tide', -18, 118],
  ['town', 'tide', 23, 118],
]
const distance = (a: Floor, b: Floor) => Math.hypot(a.x - b.x, a.z - b.z)

function crossings(start: Floor, end: Floor) {
  let cost = Infinity
  let best: Floor[] = []
  const goal = zoneAt(end.x, end.z)
  const visited = new Set<LandZone>()
  function explore(from: LandZone, point: Floor, legs: Floor[], length: number) {
    if (length >= cost) return
    if (from === goal) {
      const total = length + distance(point, end)
      if (total < cost) {
        cost = total
        best = legs
      }
      return
    }
    visited.add(from)
    for (const [a, b, x, z] of gates) {
      if (a !== from && b !== from) continue
      const next = a === from ? b : a
      if (visited.has(next)) continue
      const turn = { x, z }
      explore(next, turn, [...legs, turn], length + distance(point, turn) + 3)
    }
    visited.delete(from)
  }
  explore(zoneAt(start.x, start.z), start, [], 0)
  return best
}

// Entries to stacked rooms disambiguate the upper floor from a walkable
// surface at the same coordinates below. Every leg still checks live solids.
function itinerary(start: Spot, target: Site) {
  const end = { ...target, ...target.approach }
  const legs: Floor[] = []
  let prev: Floor = start
  function add(x: number, z: number, y?: number) {
    const point = { x, z, y }
    if (distance(prev, point) > 1.6) legs.push(point)
    prev = point
  }
  const from = zoneAt(start.x, start.z)
  const to = zoneAt(end.x, end.z)
  if (to === 'dream') {
    // A full turn around a trunk ends above its starting point. Use the
    // same arc as the physical stairs so neither the search nor the guide
    // can treat the two landings as neighbours.
    const page = dreamChapter(start.z)
    const high = end.y ?? 0
    const lo = Math.min(start.y, high),
      hi = Math.max(start.y, high)
    const via = (x: number, y: number, z: number) => {
      if (y >= lo - 0.24 && y <= hi + 0.24) legs.push({ x: dreamX + x, y, z: dreamZ[page] + z })
    }
    if (hi - lo > 1.3) {
      if (page === 1) {
        via(folds.x, 0, folds.start + 1)
        via(folds.x, deskTop, 0)
        if (hi > deskTop + 1) via(14, deskTop, -7)
      } else if (page === 2) {
        const { radius, count, step, z } = treeStairs
        via(-1, 0, z + radius)
        for (const i of [8, 19, 25, 31, 40, 51]) {
          const angle = ((i + 0.5) * 2 * Math.PI) / count
          via(Math.sin(angle) * radius, (i + 1) * step, z + Math.cos(angle) * radius)
        }
      } else
        for (const i of [4, 12, 20, 26]) {
          const p = bubbleStep(i)
          via(p.x, p.y, p.z)
        }
      if (start.y > high) legs.reverse()
    }
    return [...legs, end]
  }
  if (from === 'courage' && to !== 'courage' && start.x > 88.5 && start.y < 3) add(86, 8.8)
  if (from === 'tide' && start.y < -1.15 && (end.y ?? 0) > -1) {
    const west = start.x < -9
    if (start.y < -10.6) add(west ? -18 : -0.8, west ? 158 : 172, -12)
    add(west ? -18 : 20, west ? 137 : 172, 0)
  }
  if (from === 'tide' && to !== 'tide' && start.x < -28 && start.y >= 0) add(-18, 129, 0)
  const mine = to === 'ridge' && (end.y ?? 0) < 8 && end.x >= 78 && end.z >= 23 && end.z <= 55.5
  const bridges = crossings(prev, mine ? { x: 77, z: 43 } : end)
  for (const gate of bridges) {
    if (gate.x === 18.4 && prev.x > 52) add(52, 1)
    add(gate.x, gate.z)
  }
  const height = end.y ?? 0
  if (to === 'garden') {
    if (height >= atticDeck && start.y < atticDeck - 0.4) {
      if (start.y < 0.5 || from !== 'garden') add(-10.7, -19, 0)
      add(-11.36, -30.21, atticDeck)
    }
    if (height < -2 && start.y > -0.2) add(cellarEnd + 0.8, -41, 0)
  } else if (to === 'hill' && height >= millTop - 0.2 && (from !== 'hill' || start.y < 7)) {
    if (from !== 'hill' || start.y < 0.5) add(-49, -6.2, 0)
    add(-61.26, -14.4, millTop)
  } else if (to === 'courage') {
    if (prev.x < 52 !== end.x < 52) add(52, 1)
    if (height >= 6 && (from !== 'courage' || start.y < 0.5)) add(prev.x > 87 ? 96 : 76, 10.4, 0)
    if (prev.x < 86 !== end.x < 86 && height < 3 && (from !== 'courage' || start.y < 3)) add(86, 8.8)
    if (height < -6 && prev.y === undefined) add(end.z < -5 ? 92 : 101, end.z < -5 ? -22 : 13.24, 0)
    if (height < -6 && prev.z > 6 && prev.x > 95) add(101, -3.8, -8.4)
  } else if (to === 'town' && height > 4.3 && (from !== 'town' || start.y < 2)) {
    if (end.x < -15 && end.z > 45) {
      add(-34.52, 73, 0.04)
      add(-43.1, 75.2, 0.04)
      if (end.z < 56) add(-36, 61.73, 4.8)
    } else if (end.x > 7 && end.z > 63) add(16.5, 82.88, 0.056)
  } else if (mine && (from !== 'ridge' || prev.x < 75)) {
    add(77, 43, 4)
  } else if (to === 'ridge' && height >= 8.5 && (from !== 'ridge' || start.y < 8)) {
    const z = prev.z > 31 ? 53.5 : 25.8
    if (prev.x < 60.4) add(60.1, z, 0)
    add(79, z, 8.8)
    if (height > 13 && z > 50) add(104.8, 55.54, 8.8)
  } else if (to === 'tide') {
    if (end.x < -29 && height >= 0 && prev.x > -28) add(-18, 129, 0)
    if (end.x >= 55 && prev.x < 55) {
      add(23, end.z > 175 ? 180 : 141, 0)
      if (height > 5) add(56.48, 141, 0)
    }
  }
  return [...legs, end]
}

// Only one search can own a heap. The already verified prefix can be shown
// while a more distant leg is being calculated.
export class WalkingRoute {
  private legs: Floor[]
  private readonly destination: Floor
  private search?: WalkSearch
  private body: Hull
  private near: Near
  readonly points: Spot[]
  readonly target: Site
  first = 0
  done = false
  failed = false
  constructor(start: Spot, target: Site, body: Hull, near: Near) {
    this.target = target
    this.legs = itinerary(start, target)
    this.destination = this.legs.at(-1)!
    this.body = body
    this.near = near
    this.points = [{ ...start }]
  }
  advance(budget = 1.35) {
    if (this.done) return
    this.search ??= new WalkSearch(this.points.at(-1)!, this.legs[0], this.body, this.near)
    this.search.advance(budget)
    if (!this.search.done) return
    const leg = this.search.path
    this.search = undefined
    this.legs.shift()
    if (!leg) {
      this.failed = this.done = true
      this.points.length = 0
      return
    }
    for (let i = 1; i < leg.length; i++) this.points.push(leg[i])
    this.done = !this.legs.length
  }
  locate(walker: Spot) {
    if (!this.points.length) return
    // Include height: the player can be standing directly above a tunnel.
    let closest = Infinity
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i]
      const d = (p.x - walker.x) ** 2 + (p.z - walker.z) ** 2 + 2 * (p.y - walker.y) ** 2
      if (d <= closest) {
        closest = d
        this.first = i
      }
    }
    const left = this.points.length - this.first - 1
    if (!this.done && left < 6) return
    let remaining = Math.sqrt(closest)
    for (let i = this.first + 1; i < this.points.length; i++)
      remaining += distance(this.points[i], this.points[i - 1])
    // The path stops short of the actual destination. Keep the last waypoint
    // as a fallback for solid landmarks but never point back to it on arrival.
    const arrived = this.done && targetGap(walker, this.destination) <= reach
    return {
      off: !arrived && closest > 2.25 ** 2,
      aim: arrived ? this.destination : this.points[Math.min(this.first + 6, this.points.length - 1)],
      remaining: arrived ? 0 : remaining,
      near: arrived || (this.done && remaining <= 1.04),
    }
  }
}
