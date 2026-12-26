import { type Supply, type Item, type PackLayout, isSupply, boxes, lanterns, trinkets } from './items.ts'
import { type Dress, type GameCommand, readCommand, validTime } from './events.ts'
import { sameForm } from '../avatar-models.ts'
import { readCollection, type Collection } from './collection.ts'
import {
  isSuit,
  wearParts,
  allowed,
  optional,
  sameAppearance,
  readLook,
  dyes,
  eyes,
  faces,
  hairstyles,
  skinTones,
  socks,
  collars,
  pins,
  belts,
  charms,
  type Appearance,
  type Suit,
  type Unlock,
} from '../wardrobe.ts'

// These values are delivered to the owner only. There is no implicit decrement,
// generation of receipts or assumption about how a host persists them.
export type Stock = Readonly<Partial<Record<Supply, number>>>
export const sharedItems = [...boxes, 'snowball', ...lanterns, ...trinkets, 'flowers', 'helium'] as const
export type SharedItem = (typeof sharedItems)[number]
export type Part = Exclude<keyof Appearance, 'designs'>
export type Parts = { readonly [K in Part]?: readonly Appearance[K][] }
export type SpecialSet = Readonly<{ name: string; look: Appearance }>
export type Profile = Readonly<{
  dress: Dress
  stock?: Stock
  suits?: readonly Suit[]
  unlocks?: readonly Unlock[]
  earnable?: readonly Unlock[]
  collection?: Partial<Collection>
  pack?: PackLayout | null
  parts?: Parts
  fixedForm?: boolean
  items?: readonly SharedItem[]
  itemNames?: Partial<Record<SharedItem, string>>
  presets?: Partial<Record<Suit, SpecialSet>>
}>
export const sharedItem = (id: unknown): id is SharedItem => (sharedItems as readonly unknown[]).includes(id)
export function validStock(s: Stock) {
  return (
    !!s &&
    typeof s === 'object' &&
    !Array.isArray(s) &&
    Object.entries(s).every(([k, v]) => isSupply(k) && validTime(v))
  )
}
const values = {
  style: hairstyles,
  hair: dyes,
  face: faces,
  eyes,
  skin: skinTones,
  pin: pins,
  neck: collars,
  charm: charms,
  socks: { ...socks, none: true },
  belt: belts,
}
// Profiles are an explicitly issued set of grants. Reject unknown parts rather
// than turning an invalid or locked special set into the default outfit.
function canonical(look: Appearance, normal: Appearance) {
  return (
    !!look?.designs &&
    typeof look.designs === 'object' &&
    !Array.isArray(look.designs) &&
    Object.keys(look.designs).length === Object.keys(normal.designs).length &&
    Object.keys(normal.designs).every((key) => {
      const part = look.designs[key as keyof Appearance['designs']]
      return part?.pixels && typeof part.pixels === 'object'
    }) &&
    sameAppearance(look, normal)
  )
}
function validChoice(key: string, value: unknown) {
  if (key === 'crown') return typeof value === 'boolean'
  if (typeof value !== 'string') return false
  if ((wearParts as readonly string[]).includes(key))
    return isSuit(value) || (value === 'none' && optional(key as (typeof wearParts)[number]))
  return Object.hasOwn(values, key) && Object.hasOwn(values[key as keyof typeof values], value)
}
export const stationItem = (target: string) =>
  target === 'florist'
    ? 'flowers'
    : target === 'sparks'
      ? 'sparkler'
      : target === 'balloons'
        ? 'helium'
        : target === 'range' || target === 'ridgeRange'
          ? 'snowball'
          : undefined
export type Grants = NonNullable<ReturnType<typeof readProfile>>
export function readProfile(p: Profile) {
  if (
    !p?.dress?.form ||
    !p.dress.look ||
    (p.stock !== undefined && !validStock(p.stock)) ||
    (p.suits !== undefined && (!Array.isArray(p.suits) || !p.suits.every(isSuit))) ||
    (p.items !== undefined && (!Array.isArray(p.items) || !p.items.every(sharedItem))) ||
    (p.fixedForm !== undefined && typeof p.fixedForm !== 'boolean') ||
    [p.unlocks, p.earnable].some(
      (ids) =>
        ids !== undefined &&
        (!Array.isArray(ids) || !ids.every((v) => v === 'tide' || v === 'clip' || v === 'crown'))
    )
  )
    return
  const collection = readCollection(p.collection === undefined ? {} : p.collection)
  if (!collection) return
  const earnable = new Set(p.earnable)
  const command = readCommand({ type: 'dress', dress: p.dress })
  if (
    command?.type !== 'dress' ||
    !sameForm(p.dress.form, command.dress.form) ||
    !canonical(p.dress.look, command.dress.look)
  )
    return
  const dress = command.dress
  const unlocks = new Set<Unlock>(p.unlocks)
  if (p.unlocks === undefined) {
    if (dress.look.pin === 'clip') unlocks.add('clip')
    if (dress.look.crown) unlocks.add('crown')
    if (
      (p.suits?.includes('tide') && !earnable.has('tide')) ||
      wearParts.some((part) => dress.look[part] === 'tide')
    )
      unlocks.add('tide')
  }
  const earn = (key: Unlock) => {
    if (!earnable.has(key)) return false
    unlocks.add(key)
    return true
  }
  if (collection.secrets.includes('choir')) earn('tide')
  for (const key of collection.rewards) if (key === 'clip' || key === 'crown') earn(key)
  const suits = p.suits && new Set(p.suits)
  const items = p.items && new Set(p.items)
  const itemNames = new Map<Item, string>()
  if (p.itemNames !== undefined) {
    if (!p.itemNames || typeof p.itemNames !== 'object' || Array.isArray(p.itemNames)) return
    for (const [id, name] of Object.entries(p.itemNames)) {
      if (
        !sharedItem(id) ||
        (items && !items.has(id)) ||
        typeof name !== 'string' ||
        !name.trim() ||
        name.length > 28
      )
        return
      itemNames.set(id, name.trim())
    }
  }
  const parts = new Map<string, Set<unknown>>()
  if (p.parts !== undefined) {
    if (!p.parts || typeof p.parts !== 'object' || Array.isArray(p.parts)) return
    for (const [key, choices] of Object.entries(p.parts)) {
      if (
        !Array.isArray(choices) ||
        !choices.length ||
        choices.length > 128 ||
        !choices.every((id) => validChoice(key, id))
      )
        return
      parts.set(key, new Set(choices))
    }
  }
  const canPart = (key: Part, value: unknown) => {
    if (parts.has(key) && !parts.get(key)!.has(value)) return false
    if ((wearParts as readonly string[]).includes(key) && isSuit(value) && suits && !suits.has(value))
      return false
    return true
  }
  const canLook = (look: Appearance) =>
    allowed(look, unlocks) &&
    wearParts.every((k) => canPart(k, look[k])) &&
    [...parts.keys()].every((k) => canPart(k as Part, look[k as Part]))
  if (!canLook(dress.look)) return
  const presets = new Map<Suit, SpecialSet>()
  if (p.presets !== undefined) {
    if (!p.presets || typeof p.presets !== 'object' || Array.isArray(p.presets)) return
    for (const [key, preset] of Object.entries(p.presets)) {
      if (
        !isSuit(key) ||
        !preset?.look ||
        typeof preset.name !== 'string' ||
        !preset.name.trim() ||
        preset.name.length > 40 ||
        (suits && !suits.has(key))
      )
        return
      const look = readLook(preset.look, unlocks)
      if (!canonical(preset.look, look) || !canLook(look)) return
      presets.set(key, { name: preset.name.trim(), look })
    }
  }
  const fixed = !!p.fixedForm
  const canItem = (item: Item) => !items || !sharedItem(item) || items.has(item)
  const canDress = (d: Dress) =>
    d.badge === dress.badge && (!fixed || sameForm(dress.form, d.form)) && canLook(d.look)
  return {
    dress,
    stock: { ...p.stock },
    collection,
    earn,
    earnable,
    suits,
    items,
    itemNames,
    unlocks: [...unlocks],
    fixed,
    presets,
    canItem,
    canPart,
    canLook,
    canDress,
  }
}

// A host can apply the same capability checks to a validated local intent.
// The current stock is supplied by the host, never inferred from an effect.
export function permitted(grants: Grants, m: GameCommand, stock: Stock = grants.stock) {
  if (m.type === 'dress') return grants.canDress(m.dress)
  if (m.type === 'held') return m.item === null || grants.canItem(m.item)
  const item =
    m.type === 'launch'
      ? m.flight.item
      : m.type === 'use'
        ? m.item
        : m.type === 'interact'
          ? stationItem(m.target)
          : undefined
  return !item || (grants.canItem(item) && (!isSupply(item) || stock[item] !== 0))
}
