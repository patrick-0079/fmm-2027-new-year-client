import { bodyFor, readForm, sameForm, type Form } from './avatar-models.ts'
import {
  allowed,
  canWear,
  ensemble,
  matchingSet,
  readLook,
  sameAppearance,
  type Appearance,
  type Suit,
  type Unlock,
} from './wardrobe.ts'

export const savedSlots = 4
const accessories = ['clip', 'crown'] as const
export type WardrobeState = Readonly<{
  form: Form
  look: Appearance
  favorites: ReadonlyArray<Appearance | null>
}>

export function sameState(a: WardrobeState, b: WardrobeState) {
  return (
    sameForm(a.form, b.form) &&
    sameAppearance(a.look, b.look) &&
    a.favorites.every((entry, i) => {
      const other = b.favorites[i]
      return entry === other || (!!entry && !!other && sameAppearance(entry, other))
    })
  )
}

export class Wardrobe {
  readonly earned = new Set<Unlock>()
  revision = 0
  private current: WardrobeState
  private profile
  constructor(raw: unknown, choir: boolean) {
    const saved = raw && typeof raw === 'object' ? (raw as Partial<WardrobeState> & { earned?: unknown }) : {}
    if (choir) this.earned.add('tide')
    if (Array.isArray(saved.earned)) {
      for (const key of accessories) if (saved.earned.includes(key)) this.earned.add(key)
    }
    const form = readForm(saved.form)
    const look = readLook(saved.look, this.earned)
    const favorites = Array.from({ length: savedSlots }, (_, i) => {
      const item = Array.isArray(saved.favorites) ? saved.favorites[i] : null
      return item && typeof item === 'object' && !Array.isArray(item) ? readLook(item, this.earned) : null
    })
    this.current = { form, look, favorites }
    this.profile = bodyFor(form)
  }
  get state() {
    return this.current
  }
  get look() {
    return this.current.look
  }
  get body() {
    return this.profile
  }
  get suit() {
    return matchingSet(this.look)
  }
  has(suit: Suit) {
    return canWear(suit, this.earned)
  }
  encode() {
    return { ...this.current, earned: accessories.filter((key) => this.earned.has(key)) }
  }
  unlock(key: Unlock) {
    if (this.earned.has(key)) return
    this.earned.add(key)
    this.revision++
  }
  toggle(key: 'clip' | 'crown') {
    this.unlock(key)
    const change =
      key === 'clip'
        ? { pin: this.look.pin === 'clip' ? ('none' as const) : ('clip' as const) }
        : { crown: !this.look.crown }
    return this.commit({ ...this.current, look: { ...this.look, ...change } })
  }
  wearSet(suit: Suit) {
    return this.commit({ ...this.current, look: ensemble(suit, this.look) })
  }
  // Only Game.tryDress can approve a changed hull at the player's position.
  commit(next: WardrobeState) {
    if (
      !allowed(next.look, this.earned) ||
      next.favorites.some((f) => f && !allowed(f, this.earned)) ||
      sameState(this.current, next)
    )
      return false
    const resize = !sameForm(this.current.form, next.form)
    const form = resize ? readForm(next.form) : this.current.form
    if (resize) this.profile = bodyFor(form)
    this.current = { form, look: next.look, favorites: next.favorites.slice(0, savedSlots) }
    this.revision++
    return true
  }
}
