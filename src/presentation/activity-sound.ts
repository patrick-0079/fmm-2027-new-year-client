import type { Synth } from '../synth.ts'
import type { SceneRead as State } from '../core/timeline.ts'
import { activityIds, buds } from '../core/scene-events.ts'
export const records = [
  [392, 493.88, 587.33, 784, 739.99, 587.33, 523.25, 659.25, 587.33, 493.88, 440, 392],
  [440, 659.25, 880, 739.99, 659.25, 554.37, 493.88, 440, 554.37, 659.25, 493.88, 440],
  [659.25, 587.33, 493.88, 392, 329.63, 293.66, 392, 493.88, 440, 329.63, 293.66, 261.63],
]

export function activitySound(s: Synth, id: string, state: State) {
  if (!activityIds.has(id)) return false
  const n = state.count(id)
  if (id === 'drum') {
    const tone = [94, 132, 109, 155][n % 4]
    s.note(tone, 0.72, 0.119, 0, 54)
    s.brush(282, 0.274, 0.172, 0, 0, 1.4, 0.027)
    if (n % 4 === 0)
      for (let i = 0; i < 4; i++) s.note([659, 784, 988, 1319][i], 0.79, 0.038, 0.145 + i * 0.144)
  } else if (id === 'imprint' || id === 'loom' || id === 'oven' || id === 'capsule') {
    const press = id === 'imprint'
    s.brush(press ? 1108 : 724, 0.304, 0.127, 0.01, 0, 0.58, 0.065)
    s.note(press ? 238 : 324, 0.129, 0.047, 0.143, 127)
    if (id === 'capsule' || id === 'loom')
      for (let i = 0; i < 4; i++) s.rustle(935 + 125 * i, 0.085, 0.065, 0.121 * i, (i - 1.5) * 0.255)
    if ((id === 'oven' && n % 2 === 0) || id === 'imprint') s.note(988, 0.582, 0.033, 0.337)
  } else if (id === 'skyLantern' || id === 'wheel' || id === 'lotus') {
    s.brush(618, 1.041, 0.134, 0.005, 0, 0.686, 0.221)
    for (let i = 0; i < 5; i++)
      s.note((id === 'wheel' ? 145 : 322) + i * 54, 0.185, 0.028, 0.116 * i, 512 + i * 96, (i - 2) * 0.164)
  } else if (id === 'vinyl' || id === 'popup') {
    s.rustle(1834, 0.378, 0.106)
    s.note(361, 0.197, 0.022, 0.112, 177)
  } else {
    const first = buds.findIndex((b) => b.id === id)
    const length = state.age('bloom') < 0.065 ? 8 : 3
    for (let i = 0; i < length; i++) {
      const hz = [523.25, 659.25, 783.99, 987.77, 1174.66][(i + Math.max(first, 0)) % 5]
      s.note(hz, 1.52, 0.032, i * 0.162, hz, Math.sin(i * 1.423) * 0.428, 'fx', 0.054)
    }
  }
  return true
}
