import type { Zone } from '../rules.ts'
import { Timeline, Transaction, type SceneRead, type Change } from './timeline.ts'
import { buds, litBuds } from './trials.ts'
import { targets } from './hoops.ts'
export { buds, litBuds, targets }
import { isSeat } from './seats.ts'
import { bayActivities } from '../bay-plan.ts'
import { valleyActivities } from '../valley-plan.ts'
import { tideActivities } from '../tide-plan.ts'
import { skyActivities } from '../sky-plan.ts'
import { bloomActivities } from '../bloom-plan.ts'
import { ridgeScope, ridgeDecide, ridgeRelated } from '../ridge-events.ts'
import { isDreamAction } from '../dream-layout.ts'
import { isKeepsake } from '../keepsake-plan.ts'

export const pitches = [392, 440, 493.88, 587.33, 659.255]
export const pads = ['tone1', 'tone2', 'tone3', 'tone4', 'tone5']

export const workshops = {
  baker: ['oven', '栗子烤炉', '烤一盘面包'],
  florist: ['arrange', '冬日花台', '搭配一束花'],
  craft: ['trailGuide', '雪夜踏星', '查看踏星路线'],
  post: ['imprint', '纪念戳台', '压印纪念戳'],
  tailor: ['loom', '织花机', '换一匹花布'],
  pyro: ['capsule', '扭蛋机', '转动扭蛋机'],
  books: ['popup', '立体书', '翻一页立体书'],
  radio: ['vinyl', '黑胶唱机', '换一张唱片'],
} as const
export type ShopId = keyof typeof workshops
export const stamps = [
  ['flower', '初雪花园'],
  ['fox', '粉狐狸'],
  ['firework', '跨年夜空'],
  ['moon', '月光花海'],
] as const
export const bakeTime = 2.65
export const recordTime = 5.1
export const activityIds = new Set<string>([
  ...Object.values(workshops).map((v) => v[0]),
  ...buds.map((b) => b.id),
  'projector',
  'photoLights',
  'skyLantern',
  'drum',
  'wheel',
  'lotus',
  'constellation',
])
export function stampFor(s: SceneRead) {
  const n = s.count('imprint')
  return n ? (n - 1) % stamps.length : undefined
}
export type SceneIntent = ({ type: 'interact' } | { type: 'impact' } | { type: 'align' }) &
  Readonly<{
    zone: Zone
    target: string
  }>
export type Outcome = 'ok' | 'wait' | 'hit' | 'miss' | 'win' | 'repeat'
export type SceneEvent = SceneIntent &
  Readonly<{
    at: number
    changes: readonly Change[]
    outcome: Outcome
  }>
const localOnly = new Set([
  'tv',
  'letter',
  'guide',
  'bunny',
  'cake',
  'memory',
  'diary',
  'bookcase',
  'cinema',
  'rabbit',
  'bear',
  'gardener',
  'postman',
  'books',
  'radio',
  'pyro',
  'echo',
  'camp',
  'wreath',
  'firefly',
  'imprint',
  'fortune',
  'ribbon',
  'stone',
  'silver',
])
const shared = new Set([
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
  'sparks',
  'balloons',
  'florist',
  'gift',
  'craft',
  'post',
  'range',
  'musicbox',
  'cocoa',
  'windmill',
  'telescope',
  ...pads,
  ...targets,
  ...activityIds,
])
export function actionScope(id: string) {
  if (isKeepsake(id)) return 'personal'
  if (id === 'bayBook' || id === 'bayMine' || isDreamAction(id) || Object.hasOwn(bloomActivities, id))
    return 'personal'
  if (Object.hasOwn(bayActivities, id) || Object.hasOwn(valleyActivities, id)) return 'scene'
  if (Object.hasOwn(tideActivities, id) || Object.hasOwn(skyActivities, id)) return 'scene'
  if (id.startsWith('ridge')) return isSeat(id) ? 'seat' : (ridgeScope(id) ?? 'unknown')
  if (isSeat(id)) return 'seat'
  if (id === 'wardrobe' || id === 'tailor') return 'wardrobe'
  if (localOnly.has(id) || id.startsWith('jelly') || id.startsWith('lamb')) return 'personal'
  if (shared.has(id)) return 'scene'
  return 'unknown'
}

// Authority-side decision. Never consult a camera, UI preference, RNG or DOM.
export function decideScene(base: Timeline, intent: SceneIntent, at = Math.round(base.t * 1000)): SceneEvent {
  const id = intent.target
  const tx = new Transaction(base, at)
  const finish = (outcome: Outcome = 'ok'): SceneEvent => ({ ...intent, at, outcome, changes: tx.finish() })
  if (intent.zone === 'ridge') {
    const result = ridgeDecide(tx, id)
    if (result) return finish(result)
  }
  if (id === 'oven' && tx.count(id) % 2 && tx.age(id) < bakeTime) return finish('wait')
  const bud = buds.find((b) => b.id === id)
  if (intent.type === 'align') {
    if (!bud || tx.count(bud.key)) return finish('repeat')
    tx.tick(bud.key)
    if (litBuds(tx) < buds.length) return finish('hit')
    tx.tick('bloom')
    return finish('win')
  }
  tx.tick(id)
  if (id === 'lotus') tx.write('lotusFlow', tx.count('wheel') % 2)
  if (id === 'range') for (const k of [...targets, 'hoopsWin']) tx.write(k, null)
  if (targets.includes(id)) {
    if (tx.count(id) > 1) return finish('repeat')
    if (targets.every((key) => tx.count(key) > 0)) {
      tx.tick('hoopsWin')
      return finish('win')
    }
    return finish('hit')
  }
  if (bud && litBuds(tx) === buds.length) {
    for (const b of buds) tx.write(b.key, null)
    tx.write('bloom', null)
  }
  if (id === 'constellation' && litBuds(tx) === buds.length) {
    tx.tick('bloom')
    return finish('win')
  }
  if (id === 'drum' && tx.count(id) % 4 === 0) {
    tx.tick('drumWin')
    return finish('win')
  }
  return finish()
}

// Allow corrected counts without allowing one interaction to overwrite
// unrelated switches, unlocks or other games in the same district.
export function relatedChange(m: SceneIntent, key: string) {
  const id = m.target
  if (m.zone === 'ridge') return ridgeRelated(id, key)
  const bud = buds.find((b) => b.id === id)
  if (m.type === 'align') return !!bud && (key === bud.key || key === 'bloom')
  if (key === id) return true
  if (id === 'drum') return key === 'drumWin'
  if (id === 'lotus') return key === 'lotusFlow'
  if (id === 'range') return targets.includes(key) || key === 'hoopsWin'
  if (targets.includes(id)) return key === 'hoopsWin'
  if (id === 'constellation') return key === 'bloom'
  return !!bud && (key === 'bloom' || buds.some((b) => key === b.key))
}
