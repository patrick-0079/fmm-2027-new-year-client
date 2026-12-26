import { isPicture } from '../core/items.ts'
import { letterDelay } from '../greeting.ts'
import { greetings, greetingTime, bursts, charges, features, stations } from '../core/new-year.ts'
import { voices } from '../picture-show.ts'
import { smooth, samePage } from '../rules.ts'
import type { Cue } from '../toys.ts'

type Sound = { t: number; x: number; z: number; cue: Cue; range: number; gain: number }
function arrange() {
  const list: Sound[] = []
  for (const { x, z } of greetings) {
    for (let i = 0; i < 4; i++) {
      list.push({
        x,
        z,
        t: greetingTime + i * letterDelay,
        cue: i === 0 ? 'bloom' : i === 3 ? 'chord' : 'twinkle',
        range: 80,
        gain: 0.84,
      })
    }
  }
  for (const feature of features) {
    const { x, z, t, id } = feature
    if (t > 0.92) list.push({ t: t - 0.89, x, z, cue: 'lift', gain: 0.65, range: 67 })
    if (isPicture(id)) {
      for (const [delay, cue] of voices[id]) list.push({ t: t + delay, x, z, cue, gain: 1, range: 79 })
    } else
      list.push({
        t,
        x,
        z,
        cue: id === 'frost' ? 'ice' : id === 'sakura' ? 'petals' : 'bloom',
        gain: 0.95,
        range: 78,
      })
  }
  for (const { t, x, z, r } of bursts)
    list.push({ t, x, z, cue: 'bloom', range: 73, gain: 0.75 * Math.min(1, r / 8) })
  for (const {
    t,
    site: { x, z },
  } of charges)
    list.push({ t, x, z, cue: 'crackle', range: 15, gain: 0.43 })
  for (const { x, z, sprays } of stations) {
    for (const t of sprays) list.push({ t, x, z, cue: 'gold', range: 14, gain: 0.56 })
  }
  return list.sort((a, b) => a.t - b.t)
}
const cues = arrange()

// Select the strongest source of each cue as heard by this listener. Missed
// time after a tab switch must never be played back as a backlog of blasts.
export function midnightAudio() {
  const best = new Map<Cue, { dx: number; dz: number; gain: number }>()
  return (
    last: number,
    t: number,
    x: number,
    z: number,
    away: boolean,
    play: (cue: Cue, dx: number, dz: number, gain: number) => void
  ) => {
    const since = Number.isFinite(last) ? Math.max(t - 0.185, last) : t - 0.087
    let start = 0,
      end = cues.length
    while (start < end) {
      const mid = (start + end) >>> 1
      if (cues[mid].t <= since) start = mid + 1
      else end = mid
    }
    best.clear()
    const listener = { x, z }
    for (let i = start; i < cues.length && cues[i].t <= t; i++) {
      const q = cues[i]
      if (away && q.range < 20) continue
      if (!away && !samePage(listener, q)) continue
      const dx = q.x - (away ? 0 : x),
        dz = q.z - (away ? 0 : z)
      const gain = q.gain * (1 - smooth(q.range * 0.41, q.range, Math.hypot(dx, dz)))
      if (gain > (best.get(q.cue)?.gain ?? 0.047)) best.set(q.cue, { dx, dz, gain })
    }
    for (const [cue, { dx, dz, gain }] of best) play(cue, dx, dz, gain)
  }
}
