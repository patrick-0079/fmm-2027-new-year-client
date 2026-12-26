import { secrets } from './items.ts'
import { journeyMarks } from './passport.ts'

// Stable keys only. This is one owner's private progress, separate from the
// room timeline and its public actor snapshots. Repeated entries are harmless.
export const collectibles = {
  pieces: ['ribbon', 'silver', 'stone'],
  stamps: [
    'fox',
    'balloons',
    'sparks',
    'post',
    'bell',
    'baker',
    'water',
    'apple',
    'tree',
    'wreath',
    'camp',
    'moon',
  ],
  secrets,
  rewards: ['flowers', 'helium', 'clip', 'crown'],
  journey: journeyMarks,
} as const
type Category = keyof typeof collectibles
export type Collected<K extends Category> = (typeof collectibles)[K][number]
export type Collection = { readonly [K in Exclude<Category, 'journey'>]: readonly Collected<K>[] } & {
  readonly journey?: readonly string[]
}
export type Find = { [K in Category]: { type: 'collection'; category: K; id: Collected<K> } }[Category]
export const isPiece = (key: string): key is Collected<'pieces'> =>
  (collectibles.pieces as readonly string[]).includes(key)
export const isStamp = (key: string): key is Collected<'stamps'> =>
  (collectibles.stamps as readonly string[]).includes(key)
export function readCollection(input: Partial<Collection>): Collection | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const out: Partial<Record<Category, string[]>> = { pieces: [], stamps: [], secrets: [], rewards: [] }
  for (const [key, ids] of Object.entries(input)) {
    if (!Object.hasOwn(collectibles, key) || !Array.isArray(ids)) return
    const category = key as Category
    const valid: readonly string[] = collectibles[category]
    if (ids.length > 128 || !ids.every((id) => valid.includes(id))) return
    out[category] = [...new Set<string>(ids)]
  }
  return out as Collection
}
