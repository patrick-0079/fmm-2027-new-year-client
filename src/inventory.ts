import { Wardrobe } from './closet.ts'
import { boxes, type Item, type Slot, isItem, SLOT_COUNT, BELT, secrets, type Secret } from './core/items.ts'
export * from './core/items.ts'

export class Backpack {
  slots: Slot[] = new Array(SLOT_COUNT).fill(null)
  selected = 0
  readonly wardrobe: Wardrobe
  private changes = 0
  get revision() {
    return this.changes + this.wardrobe.revision
  }
  seen = new Set<Secret>()

  constructor(raw = '', materials = new Set<string>()) {
    let data: Partial<{
      slots: unknown[]
      selected: number
      wardrobe: unknown
      seen: Secret[]
    }> = {}
    try {
      const saved = JSON.parse(raw)
      if (saved && typeof saved === 'object') data = saved
    } catch {
      /* First walk or a damaged record. */
    }
    if (Array.isArray(data.seen)) for (const k of data.seen) if (secrets.includes(k)) this.seen.add(k)
    const whole = materials.has('stone') && materials.has('ribbon') && materials.has('silver')
    this.wardrobe = new Wardrobe(data.wardrobe, this.seen.has('choir'))
    const owned = new Set<Item>(['camera', ...boxes, 'snowball', 'lantern'])
    if (whole) owned.add('moonbell')
    else for (const k of ['stone', 'ribbon', 'silver'] as const) if (materials.has(k)) owned.add(k)
    if (this.seen.has('echo')) owned.add('shell')
    if (Array.isArray(data.slots)) {
      for (let i = 0; i < SLOT_COUNT; i++) {
        const id = data.slots[i]
        if (!isItem(id) || this.slots.includes(id)) continue
        if (owned.has(id) || ['flowers', 'helium'].includes(id)) this.slots[i] = id
      }
    } else {
      this.slots.splice(
        0,
        9,
        null,
        'sakura',
        'comet',
        'fountain',
        'crackers',
        'sparkler',
        'lantern',
        'snowball',
        whole ? 'moonbell' : null
      )
    }
    for (const id of owned) this.add(id)
    if (
      data.selected !== undefined &&
      Number.isInteger(data.selected) &&
      data.selected >= 0 &&
      data.selected < BELT
    )
      this.selected = data.selected
  }
  get hand() {
    return this.slots[this.selected]
  }
  encode() {
    return JSON.stringify({
      slots: this.slots,
      selected: this.selected,
      wardrobe: this.wardrobe.encode(),
      seen: [...this.seen],
    })
  }
  private changed() {
    this.changes++
    return true
  }
  select(i: number) {
    if (!Number.isInteger(i)) return false
    i = ((i % BELT) + BELT) % BELT
    if (i === this.selected) return false
    this.selected = i
    return this.changed()
  }
  swap(a: number, b: number) {
    if (a === b || ![a, b].every((i) => Number.isInteger(i) && i >= 0 && i < SLOT_COUNT)) return false
    ;[this.slots[a], this.slots[b]] = [this.slots[b], this.slots[a]]
    return this.changed()
  }
  add(id: Item) {
    if (!isItem(id) || this.slots.includes(id)) return false
    let index = id === 'moonbell' && !this.slots[8] ? 8 : this.slots.indexOf(null, BELT)
    if (index === -1) index = this.slots.indexOf(null)
    if (index < 0) return false
    this.slots[index] = id
    return this.changed()
  }
  collect(id: Item, complete: boolean) {
    if (!complete) return this.add(id)
    for (const key of ['stone', 'silver', 'ribbon'] as const) {
      const slot = this.slots.indexOf(key)
      if (slot >= 0) this.slots[slot] = null
    }
    return this.add('moonbell')
  }
  reveal(secret: Secret) {
    if (this.seen.has(secret)) return false
    this.seen.add(secret)
    if (secret === 'choir') this.wardrobe.unlock('tide')
    if (secret === 'echo') this.add('shell')
    return this.changed()
  }
  equip(id: Item) {
    const source = this.slots.indexOf(id)
    if (source < 0) return false
    if (source < BELT) return this.select(source)
    // Leave slot nine available for an uncrafted moonbell.
    const empty = this.slots.slice(0, BELT - 1).indexOf(null)
    const target = empty < 0 ? this.selected : empty
    this.swap(source, target)
    this.select(target)
    return true
  }
}
