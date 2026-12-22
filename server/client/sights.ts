import type { Game } from '../.engine/src/game.ts'
import type { GardenSound } from '../.engine/src/audio.ts'
import { inHouse, zoneAt } from '../.engine/src/rules.ts'
import { interact } from '../.engine/src/journal.ts'
import { get } from './bag.ts'

// Share momentary scenery effects. The solo journal, pickups, wardrobe
// rewards and refill stations never write to the online inventory.
const social = new Set([
  'bell',
  'fox',
  'apple',
  'water',
  'tree',
  'lily',
  'moon',
  'baker',
  'wish',
  'snow1',
  'snow2',
  'snow3',
])
const reading = new Set(['tv', 'bunny', 'cake', 'letter', 'memory', 'radio', 'books', 'cinema'])
type Gesture = { target: string; x: number; y: number; z: number }
export function sights(
  g: Game,
  audio: GardenSound,
  ui: { signal: (target: string) => boolean; tip: (text: string) => void }
) {
  const button = get('spot')
  const label = button.querySelector('b')!
  const seats = get('sit')
  const trigger = (id: string) => {
    const a = g.land.actions.find((a) => a.id === id)
    if (!a || !social.has(id)) return
    const zone = zoneAt(a.x, a.z)
    g.districts.get(zone)?.motion.trigger(id)
    if (id === 'fox') g.pet = 2.76
    if (g.zone === zone && g.pos.distanceToSquared({ x: a.x, y: a.y, z: a.z }) < 24 ** 2) {
      g.details.start(a, g.time)
      audio.action(id)
    }
  }
  // Snowballs are simulated on each client and do not cause another broadcast.
  g.toys.onHit = trigger
  function current() {
    if (!seats.hidden || g.seated) return
    const a = g.near()
    if (a && (social.has(a.id) || reading.has(a.id) || a.id === 'wardrobe' || a.id === 'tailor')) return a
  }
  function activate() {
    const a = current()
    if (!a) return
    if (a.id === 'wardrobe' || a.id === 'tailor') return get('bag').click()
    if (social.has(a.id)) return ui.signal(a.id)
    const lines = interact(g, a)
    if (lines) ui.tip(lines[1])
  }
  button.onclick = activate
  return {
    activate,
    refresh() {
      const a = current()
      button.hidden = !a
      if (a && a.title !== label.textContent) label.textContent = a.title
    },
    receive(gesture: Gesture, own: boolean) {
      const a = g.land.actions.find((a) => a.id === gesture.target)
      if (
        !a ||
        !social.has(a.id) ||
        Math.hypot(a.x - gesture.x, a.z - gesture.z) > a.range + 0.03 ||
        a.y - gesture.y < -0.65 ||
        a.y - gesture.y > 2.5 ||
        inHouse(a.x, a.z) !== inHouse(gesture.x, gesture.z)
      )
        return
      if (own) {
        const lines = interact(g, a)
        if (lines) ui.tip(lines[1])
        g.details.start(a, g.time)
        audio.action(a.id)
      } else trigger(a.id)
    },
  }
}
