import { Wardrobe } from './closet.ts'
import { collectibles, isStamp, readCollection, type Collection, type Collected } from './core/collection.ts'
import { isSupply, describe, lanterns, trinkets } from './core/items.ts'
import { isPackLayout, type PackLayout } from './core/items.ts'
import { isJourneyItem, journeyOwned, type JourneyItem } from './core/journey-items.ts'
import { Passport } from './core/passport.ts'
import { type Profile, type Stock, validStock, readProfile } from './core/profile.ts'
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
  stamps = new Set<Collected<'stamps'>>()
  rewards = new Set<Collected<'rewards'>>()
  #stock: Stock = {}
  #journey = new Set<JourneyItem>()
  private unmount?: () => void
  get temporary() {
    return !!this.unmount
  }
  name(id: Item) {
    return this.wardrobe.permissions?.itemNames.get(id) ?? describe(id)[0]
  }
  allows(id: Item) {
    if (isJourneyItem(id)) return this.#journey.has(id)
    return this.wardrobe.permissions?.canItem(id) ?? true
  }
  quantity(id: Item) {
    return !this.allows(id) ? 0 : isSupply(id) ? (this.#stock[id] ?? Infinity) : Infinity
  }
  amount(id: Item) {
    const count = this.quantity(id)
    return Number.isFinite(count) ? String(count) : ''
  }
  readStock() {
    return { ...this.#stock }
  }
  setStock(value: Stock) {
    if (!validStock(value)) return false
    this.#stock = { ...value }
    return this.changed()
  }
  mount(data: Profile, materials: Set<string>) {
    const next = readProfile(data)
    if (!next || this.unmount) return
    const stored = this.wardrobe.state,
      earned = [...this.wardrobe.earned],
      stock = this.#stock,
      journey = this.#journey
    const slots = this.slots,
      selected = this.selected,
      seen = this.seen,
      stamps = this.stamps,
      rewards = this.rewards,
      previous = [...materials]
    const fresh = new Backpack()
    materials.clear()
    this.slots = fresh.slots
    this.selected = 0
    this.seen = fresh.seen
    this.stamps = fresh.stamps
    this.rewards = fresh.rewards
    this.#stock = next.stock
    this.#journey = fresh.#journey
    this.wardrobe.load({ ...next.dress, favorites: fresh.wardrobe.state.favorites }, next.unlocks, next)
    this.slots = this.slots.map((id) => (id && !next.canItem(id) ? null : id))
    for (const id of next.items ?? []) this.add(id)
    this.restoreCollection(next.collection, materials)
    if (next.collection.journey?.length) {
      const passport = new Passport()
      passport.restore({ version: 1, marks: next.collection.journey })
      this.syncJourney(passport)
    }
    if (data.pack) this.arrange(data.pack)
    this.changed()
    const restore = () => {
      if (this.unmount !== restore) return
      this.unmount = undefined
      this.#stock = stock
      this.#journey = journey
      this.slots = slots
      this.selected = selected
      this.seen = seen
      this.stamps = stamps
      this.rewards = rewards
      materials.clear()
      for (const piece of previous) materials.add(piece)
      this.wardrobe.load(stored, earned)
      this.changed()
    }
    this.unmount = restore
    return restore
  }
  hold(hand: Slot) {
    if (hand === this.hand) return true
    if (hand !== null) {
      if (!this.slots.includes(hand)) return false
      this.equip(hand)
    } else {
      const free = this.slots.indexOf(null)
      if (free < 0) return false
      if (free < BELT) this.select(free)
      else this.swap(free, this.selected)
    }
    return this.hand === hand
  }

  constructor(raw = '', materials = new Set<string>(), passport?: Passport) {
    let data: Partial<{
      slots: unknown[]
      selected: number
      wardrobe: unknown
      seen: Secret[]
      stamps: string[]
      rewards: Collected<'rewards'>[]
    }> = {}
    try {
      const saved = JSON.parse(raw)
      if (saved && typeof saved === 'object') data = saved
    } catch {
      /* First walk or a damaged record. */
    }
    if (Array.isArray(data.seen)) for (const k of data.seen) if (secrets.includes(k)) this.seen.add(k)
    if (Array.isArray(data.stamps)) for (const k of data.stamps) if (isStamp(k)) this.stamps.add(k)
    if (Array.isArray(data.rewards))
      for (const k of data.rewards) if (collectibles.rewards.includes(k)) this.rewards.add(k)
    const whole = materials.has('stone') && materials.has('ribbon') && materials.has('silver')
    this.wardrobe = new Wardrobe(data.wardrobe, this.seen.has('choir'))
    const owned = new Set<Item>(['camera', ...boxes, 'snowball', ...lanterns, ...trinkets])
    if (passport) {
      this.#journey = journeyOwned(passport)
      for (const id of this.#journey) owned.add(id)
    }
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
  layout(): PackLayout {
    return { slots: this.slots.slice(), selected: this.selected }
  }
  // Apply a private arrangement to the items we actually own. Old snapshots
  // may still have loose bell pieces or lack a recently earned souvenir.
  arrange(layout: unknown) {
    if (!isPackLayout(layout)) return false
    const unplaced = new Set(this.slots.filter((id): id is Item => id !== null))
    const slots = layout.slots.map((id) => (id && unplaced.delete(id) ? id : null))
    for (const id of unplaced) {
      let index = id === 'moonbell' && !slots[8] ? 8 : slots.indexOf(null, BELT)
      if (index < 0) index = slots.indexOf(null)
      if (index < 0) return false
      slots[index] = id
    }
    if (this.selected !== layout.selected || slots.some((id, i) => this.slots[i] !== id)) {
      this.slots = slots
      this.selected = layout.selected
      this.changed()
    }
    return true
  }
  syncJourney(passport: Passport) {
    const owned = journeyOwned(passport)
    for (const id of this.#journey) {
      if (owned.has(id)) continue
      const index = this.slots.indexOf(id)
      if (index >= 0) {
        this.slots[index] = null
        this.changed()
      }
    }
    this.#journey = owned
    for (const id of owned) this.add(id)
  }
  encode() {
    return JSON.stringify({
      slots: this.slots,
      selected: this.selected,
      wardrobe: this.wardrobe.encode(),
      seen: [...this.seen],
      stamps: [...this.stamps],
      rewards: [...this.rewards],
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
    if (!isItem(id) || !this.allows(id) || this.slots.includes(id)) return false
    let index = id === 'moonbell' && !this.slots[8] ? 8 : this.slots.indexOf(null, BELT)
    if (index === -1) index = this.slots.indexOf(null)
    if (index < 0) return false
    this.slots[index] = id
    return this.changed()
  }
  readCollection(materials: ReadonlySet<string>): Collection {
    return {
      pieces: collectibles.pieces.filter((k) => materials.has(k)),
      stamps: [...this.stamps],
      secrets: [...this.seen],
      rewards: [...this.rewards],
    }
  }
  // Merge only. Repeated or delayed personal snapshots must not erase newer
  // discoveries or replay first-pickup sounds, unlock notices or equip actions.
  restoreCollection(value: Partial<Collection>, materials: Set<string>) {
    const progress = readCollection(value)
    if (!progress) return false
    for (const id of progress.pieces)
      if (!materials.has(id)) {
        materials.add(id)
        this.collect(
          id,
          collectibles.pieces.every((k) => materials.has(k))
        )
      }
    for (const key of progress.stamps) this.stamp(key)
    for (const key of progress.secrets) this.reveal(key)
    for (const key of progress.rewards) this.reward(key)
    return true
  }
  stamp(key: Collected<'stamps'>) {
    if (this.stamps.has(key)) return false
    this.stamps.add(key)
    return this.changed()
  }
  reward(key: Collected<'rewards'>) {
    if (this.rewards.has(key)) return false
    this.rewards.add(key)
    if (key === 'clip' || key === 'crown') this.wardrobe.unlock(key)
    else this.add(key)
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
