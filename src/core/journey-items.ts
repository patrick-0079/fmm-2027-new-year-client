import { keepsakeItems, type KeepsakeId } from '../keepsake-plan.ts'
import { keepsakeUse } from '../souvenirs.ts'
import { chapters, type Passport, type Trinket } from './passport.ts'

// Use the same keys as the stamps. A crafted kite and an ordinary kite, or
// the hare toy and the rabbit lantern, must never share an inventory slot.
type Prize = `craft.${Trinket}`
export type JourneyItem = KeepsakeId | Prize | 'parade' | 'bookTaken'
type Description = readonly [string, string, string]
const descriptions: [JourneyItem, Description][] = []
const toys = new Map<string, Trinket>()
for (const { id, name } of keepsakeItems) {
  const kind = id.endsWith('3') ? '奇异烟花' : '纪念品'
  descriptions.push([id, [name, kind + ' · ' + keepsakeUse(id), id]])
}
for (const { id, reward, description } of chapters) {
  const key: Prize = `craft.${id}`
  descriptions.push([key, [reward, '合成玩具 · ' + description, key]])
  toys.set(key, id)
}
descriptions.push(
  ['parade', ['星鲸巡游', '七章纪念 · 邀请一头星鲸绕你游上一圈。屋子里也能看见掌心大小的巡游。', 'parade']],
  ['bookTaken', ['雪国立体书', '从书签那页继续读。再用一次合上书，回到出发地。', 'bookTaken']]
)
export const journeyObjects = Object.fromEntries(descriptions) as Record<JourneyItem, Description>
export const journeyItems: readonly JourneyItem[] = descriptions.map(([key]) => key)
export const isJourneyItem = (id: unknown): id is JourneyItem =>
  typeof id === 'string' && Object.hasOwn(journeyObjects, id)
export const travelToy = (id: unknown) => (typeof id === 'string' ? toys.get(id) : undefined)

// Layouts only arrange items. Ownership is always derived from the current
// passport, including when old saves contain stamps but no inventory entries.
export function journeyOwned(pass: Passport) {
  const owned = new Set<JourneyItem>()
  for (const { id } of keepsakeItems) if (pass.collected.has(id)) owned.add(id)
  for (const { id } of chapters) if (pass.unlocked(id)) owned.add(`craft.${id}`)
  if (pass.complete) owned.add('parade')
  if (pass.bookmark().taken) owned.add('bookTaken')
  return owned
}
