import { bodyFor, readForm, sameForm, type Form } from './avatar-models.ts'
import {
  allowed,
  canWear,
  ensemble,
  matchingSet,
  matchingPreset,
  lookName,
  readLook,
  sameAppearance,
  wearParts,
  type Appearance,
  type Suit,
  type Unlock,
} from './wardrobe.ts'
import type { Grants, Part } from './core/profile.ts'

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
  private grants?: Grants
  get fixed() {
    return this.grants?.fixed ?? false
  }
  get restricted() {
    return !!this.grants
  }
  get permissions() {
    return this.grants
  }
  get badge() {
    return this.grants?.dress.badge
  }
  worn(state = this.current) {
    return { form: state.form, look: state.look, badge: this.badge }
  }
  match(look: Appearance) {
    if (this.grants)
      for (const [id, entry] of this.grants.presets) if (sameAppearance(entry.look, look)) return id
    const id = matchingPreset(look)
    return id && this.special(id) ? null : id
  }
  name(look: Appearance) {
    const id = this.match(look)
    return (id && this.special(id)?.name) || lookName(look)
  }
  special(suit: Suit) {
    return this.grants?.presets.get(suit)
  }
  // A uniform can be changed independently of a role's fixed face or hair.
  outfit(suit: Suit, current = this.look, keepHair = false): Appearance {
    const set = this.special(suit)
    if (set) return set.look
    const choice = ensemble(suit, current, keepHair)
    if (!this.grants) return choice
    const next = { ...choice }
    for (const key of Object.keys(choice) as (keyof Appearance)[]) {
      if (key !== 'designs' && !this.allows(key, choice[key])) Object.assign(next, { [key]: current[key] })
    }
    return Object.freeze(next)
  }
  allows(key: Part, value: unknown) {
    return this.grants?.canPart(key, value) ?? true
  }
  propose?: (next: WardrobeState, applied?: () => void) => boolean
  wearProblem?: () => string
  warning(next: WardrobeState) {
    if (!this.wearProblem || (sameForm(this.current.form, next.form) && sameAppearance(this.look, next.look)))
      return ''
    return this.wearProblem()
  }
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
  canMatch(id: Suit) {
    return (
      this.has(id) &&
      wearParts.every((key) => this.allows(key, key === 'back' && id === 'berry' ? 'none' : id))
    )
  }
  has(suit: Suit) {
    return (!this.grants?.suits || this.grants.suits.has(suit)) && canWear(suit, this.earned)
  }
  permits(look: Appearance) {
    return this.grants?.canLook(look) ?? allowed(look, this.earned)
  }
  // Swap data in place. The portrait and textile editor retain the same
  // Wardrobe and earned set while the host is supplying an account profile.
  load(state: WardrobeState, earned: readonly Unlock[], grants?: Grants) {
    this.earned.clear()
    for (const id of earned) this.earned.add(id)
    this.grants = grants
    this.current = state
    this.profile = bodyFor(state.form)
    this.revision++
  }
  encode() {
    return { ...this.current, earned: accessories.filter((key) => this.earned.has(key)) }
  }
  unlock(key: Unlock) {
    if (this.earned.has(key)) return
    if (this.grants && !this.grants.earn(key)) return
    this.earned.add(key)
    this.revision++
  }
  canEarn(key: Unlock) {
    return !this.grants || this.grants.earnable.has(key)
  }
  toggle(key: 'clip' | 'crown', applied?: () => void) {
    this.unlock(key)
    const change =
      key === 'clip'
        ? { pin: this.look.pin === 'clip' ? ('none' as const) : ('clip' as const) }
        : { crown: !this.look.crown }
    return this.commit({ ...this.current, look: { ...this.look, ...change } }, false, applied)
  }
  wearSet(suit: Suit) {
    if (!this.has(suit)) return false
    return this.commit({ ...this.current, look: this.outfit(suit) })
  }
  // Only Game.tryDress can approve a changed hull at the player's position.
  commit(next: WardrobeState, confirmed = false, applied?: () => void) {
    if (
      (this.fixed && !sameForm(this.current.form, next.form)) ||
      !this.permits(next.look) ||
      next.favorites.some((f) => f && !this.permits(f)) ||
      sameState(this.current, next)
    )
      return false
    const resize = !sameForm(this.current.form, next.form)
    if (!confirmed && this.propose && (resize || !sameAppearance(this.look, next.look))) {
      if (this.wearProblem?.()) return false
      // Favorites are private. Never send them with a request to change clothes.
      const saved = { ...this.current, favorites: next.favorites.slice(0, savedSlots) }
      if (!sameState(this.current, saved)) {
        this.current = saved
        this.revision++
      }
      return this.propose(next, applied)
    }
    const form = resize ? readForm(next.form) : this.current.form
    if (resize) this.profile = bodyFor(form)
    this.current = { form, look: next.look, favorites: next.favorites.slice(0, savedSlots) }
    this.revision++
    applied?.()
    return true
  }
}
