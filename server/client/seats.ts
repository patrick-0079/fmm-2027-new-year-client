import type { Action } from '../.engine/src/blocks.ts'
import { furniture } from '../.engine/src/furniture.ts'
import { inHouse } from '../.engine/src/rules.ts'
import type { Presence } from './types.ts'

type Point = { x: number; y: number; z: number }
export type Seat = Action & { key: string; heading: number }

// The blanket has 3.18 usable units along its open edge. The sofa has three
// cushions 1 unit apart, the outdoor benches are 2.2 wide. Narrow chairs and
// each of the ten cinema cushions already have individual anchors.
export function slotsFor(action: Action): Seat[] {
  const { angle, id } = action
  const bed = id === 'bed'
  const offsets = bed
    ? [-1.02, 0, 1.02]
    : id === 'benchSofa'
      ? [-1, 0, 1]
      : id === 'benchDesk' || id.startsWith('benchTea') || id.startsWith('seat')
        ? [0]
        : [-0.52, 0.52]
  const heading = angle + (bed ? Math.PI / 2 : id.startsWith('seat') ? Math.PI : 0)
  return offsets.map((d, index) => ({
    ...action,
    x: action.x + d * (bed ? Math.sin(angle) : Math.cos(angle)),
    z: action.z + d * (bed ? Math.cos(angle) : -Math.sin(angle)),
    key: id + '/' + index,
    heading,
  }))
}

export const groups = furniture.map((anchor) => ({ anchor, slots: slotsFor(anchor) }))
const byKey = new Map(groups.flatMap((group) => group.slots.map((seat) => [seat.key, group] as const)))
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
function reachable(group: (typeof groups)[number], p: Point) {
  const a = group.anchor
  return (
    a.y - p.y >= -0.62 &&
    a.y - p.y <= 2.47 &&
    inHouse(a.x, a.z) === inHouse(p.x, p.z) &&
    group.slots.some((s) => distance(s, p) <= a.range + 0.015)
  )
}

// Every browser receives the same ordered presence messages, including its
// own. Locally resolve contenders by the relay order, never by device clocks.
// An occupant keeps the same slot when the person next to them stands up.
export class Seats {
  private claims = new Map<number, NonNullable<Presence>>()
  private occupants = new Map<string, number>()
  private taken = new Map<number, Seat>()
  reset(players: { id: number; presence: Presence }[]) {
    this.claims.clear()
    for (const p of players) if (p.presence) this.claims.set(p.id, p.presence)
    this.resolve()
  }
  update(id: number, entry: Presence) {
    if (entry) this.claims.set(id, entry)
    else this.claims.delete(id)
    this.resolve()
  }
  private resolve() {
    this.occupants.clear()
    this.taken.clear()
    const ordered = [...this.claims].sort(([id, a], [other, b]) => a.order - b.order || id - other)
    for (const [id, request] of ordered) {
      const group = byKey.get(request.value)
      if (!group || this.occupants.has(request.value) || !reachable(group, request)) continue
      const slot = group.slots.find((s) => s.key === request.value)!
      this.occupants.set(slot.key, id)
      this.taken.set(id, slot)
    }
  }
  get(id: number) {
    return this.taken.get(id)
  }
  choose(key: string, p: Point) {
    const group = byKey.get(key)
    if (!group || !reachable(group, p)) return
    return this.choice(group, p)
  }
  private choice(group: (typeof groups)[number], p: Point) {
    const empty = group.slots.filter((s) => !this.occupants.has(s.key))
    empty.sort((a, b) => distance(a, p) - distance(b, p))
    const total = group.slots.length
    return { slot: empty[0] as Seat | undefined, anchor: group.anchor, used: total - empty.length, total }
  }
  near(p: Point, yaw: number) {
    let best = Infinity,
      selected
    for (const group of groups) {
      if (!reachable(group, p)) continue
      for (const s of group.slots) {
        const d = distance(s, p)
        const dot = (-(s.x - p.x) * Math.sin(yaw) - (s.z - p.z) * Math.cos(yaw)) / Math.max(0.1, d)
        const score = d - 0.38 * dot + (this.occupants.has(s.key) ? 0.1 : 0)
        if (score < best) {
          best = score
          selected = group
        }
      }
    }
    if (selected) return this.choice(selected, p)
  }
}
