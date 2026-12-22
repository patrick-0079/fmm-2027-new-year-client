import { byId } from './input.ts'
import {
  dyes,
  dyeIds,
  eyes,
  faces,
  hairstyles,
  skinTones,
  suits,
  socks,
  wearParts,
  garmentNames,
  partLabels,
  pins,
  collars,
  charms,
  belts,
  isTrouser,
  optional,
  changeGarment,
  type Appearance,
  type WearPart,
  type WardrobePart,
  type Unlock,
  type OptionalStyle,
} from './wardrobe.ts'
import {
  dyeIcon,
  expressionIcon,
  eyeIcon,
  extraIcon,
  hairIcon,
  lockIcon,
  toneIcon,
  wearIcon,
} from './wardrobe-icons.ts'

export const keysOf = <T extends object>(v: T) => Object.keys(v) as (keyof T & string)[]

export function choice(
  root: HTMLElement,
  part: string,
  id: string,
  name: string,
  html: string,
  choose: () => void
) {
  const b = document.createElement('button')
  b.type = 'button'
  b.dataset.part = part
  b.dataset.choice = id
  b.title = name
  b.setAttribute('aria-label', name)
  b.innerHTML = html
  b.tabIndex = -1
  b.onclick = () => {
    b.focus({ preventScroll: true })
    choose()
  }
  root.append(b)
  return b
}

export function pressed(b: HTMLButtonElement, on: boolean) {
  b.setAttribute('aria-pressed', String(on))
  b.tabIndex = on ? 0 : -1
}
type WardrobeActions = {
  read: () => Appearance
  change: (look: Appearance) => void
  earned: ReadonlySet<Unlock>
  allows: (part: Exclude<keyof Appearance, 'designs'>, value: unknown) => boolean
  canEarn: (key: Unlock) => boolean
}
export function makeBeauty({ read, change, allows }: WardrobeActions) {
  const root = byId('closet-beauty')
  const paint: ((look: Appearance) => void)[] = []
  function row<K extends 'style' | 'hair' | 'face' | 'skin' | 'eyes'>(
    key: K,
    label: string,
    ids: Appearance[K][],
    title: (id: Appearance[K]) => string,
    icon: (id: Appearance[K]) => string
  ) {
    const group = document.createElement('div')
    group.className = 'wear-row'
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', label)
    group.innerHTML = '<div><strong>' + label + '</strong><small></small></div>'
    root.append(group)
    const buttons = ids.map((id) =>
      choice(group, key, id, label + ' · ' + title(id), '<i>' + icon(id) + '</i>', () =>
        change({ ...read(), [key]: id })
      )
    )
    let last = read().hair
    paint.push((look) => {
      group.querySelector('small')!.textContent = title(look[key])
      buttons.forEach((b, i) => {
        b.disabled = !allows(key, ids[i])
        b.hidden = b.disabled
        pressed(b, look[key] === ids[i])
        if (key === 'style' && last !== look.hair) b.querySelector('i')!.innerHTML = icon(ids[i])
      })
      last = look.hair
    })
  }
  row(
    'style',
    '发型',
    keysOf(hairstyles),
    (id) => hairstyles[id],
    (id) => hairIcon(id, read().hair)
  )
  row('hair', '发色', dyeIds, (id) => dyes[id][0], dyeIcon)
  row('face', '表情', keysOf(faces), (id) => faces[id], expressionIcon)
  row('eyes', '瞳色', keysOf(eyes), (id) => eyes[id][0], eyeIcon)
  row('skin', '肤色', keysOf(skinTones), (id) => skinTones[id][0], toneIcon)
  const note = document.createElement('p')
  note.textContent = '造型不改变体型。戴兜帽时，头发会自动收在帽檐下。'
  root.append(note)
  return () => paint.forEach((fn) => fn(read()))
}

const extras = ['head', 'pin', 'neck', 'back', 'charm', 'crown'] as const
const styles = ['top', 'bottom', 'shoes', 'socks', 'belt'] as const
type Option = { id: string; name: string; icon: string; locked?: Unlock }
const isGarment = (part: WardrobePart): part is WearPart => (wearParts as readonly string[]).includes(part)
function catalog(part: WardrobePart) {
  const entries: Option[] = []
  function add(id: string, name: string, icon = extraIcon(id), locked?: Unlock) {
    entries.push({ id, name, icon, locked })
  }
  if (isGarment(part)) {
    if (optional(part)) add('none', part === 'shoes' ? '不穿鞋' : '不佩戴')
    for (const id of suits) {
      if (id === 'berry' && part === 'back') continue
      add(id, garmentNames[id][part], wearIcon(part, id), id === 'tide' ? 'tide' : undefined)
    }
  } else if (part === 'socks') {
    add('none', '不穿袜子')
    for (const id of keysOf(socks)) add(id, socks[id][0])
  } else if (part === 'crown') {
    add('none', '不佩戴')
    add('wreath', '七色花环', extraIcon('wreath'), 'crown')
  } else
    for (const [id, name] of Object.entries({ pin: pins, neck: collars, charm: charms, belt: belts }[part]))
      add(id, name, extraIcon(id), id === 'clip' ? 'clip' : undefined)
  return entries
}
const hints = {
  tide: '在花海中听水母合唱',
  clip: '打开小屋礼盒，或到星饰工坊领取',
  crown: '在花海寻找七色花丛',
}
export function makeRack(extra: boolean, { read, change, earned, allows, canEarn }: WardrobeActions) {
  const root = byId(extra ? 'closet-extras' : 'closet-styles')
  root.innerHTML =
    '<div class="categories" role="group" aria-label="穿戴部位"></div><div class="rack"><div class="clothes-options"></div><p></p></div>'
  const categories = root.querySelector<HTMLElement>('.categories')!
  const groups = root.querySelector<HTMLElement>('.clothes-options')!
  const rows = extra ? extras : styles
  let current: WardrobePart = rows[0]
  const list = new Map<
    WardrobePart,
    { tab: HTMLButtonElement; group: HTMLElement; items: Option[]; buttons: HTMLButtonElement[] }
  >()
  for (const part of rows) {
    const label = partLabels[part]
    const tab = choice(
      categories,
      'category',
      part,
      label,
      '<span>' + label + '</span><small></small>',
      () => {
        current = part
        change(read())
      }
    )
    const items = catalog(part)
    const group = document.createElement('div')
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', label)
    group.className = 'rack-grid'
    groups.append(group)
    const buttons = items.map(({ id, name, icon }) => {
      const b = choice(
        group,
        part,
        id,
        label + ' · ' + name,
        '<i>' + icon + '</i><span>' + name + '</span>',
        () => {
          const look = read()
          if (isGarment(part)) change(changeGarment(look, part, id as OptionalStyle))
          else if (part === 'crown') change({ ...look, crown: id === 'wreath' })
          else change({ ...look, [part]: id })
        }
      )
      return b
    })
    list.set(part, { tab, group, items, buttons })
  }
  // Entire accessory categories with only an empty choice should disappear.
  // In solo play, locked rewards are still obtainable and retain their hint.
  function available() {
    let first: WardrobePart | undefined
    for (const [part, { tab, items }] of list) {
      tab.hidden = !items.some(
        ({ id, locked }) =>
          id !== 'none' &&
          (!locked || earned.has(locked) || canEarn(locked)) &&
          allows(part, part === 'crown' ? true : id)
      )
      if (!tab.hidden) first ??= part
    }
    if (first && list.get(current)?.tab.hidden) current = first
    return !!first
  }
  function refresh() {
    const look = read()
    const note = root.querySelector('p')!
    note.textContent = extra
      ? '配饰可以分别摘下，不影响碰撞范围。'
      : '上衣和裤裙必选。定制页可以改色、选花纹、画图案。'
    if (current === 'socks' && isTrouser(look.bottom) && look.shoes !== 'none')
      note.textContent = '长裤和鞋子会盖住袜子。试穿裙装或脱下鞋子可查看袜色。'
    for (const [part, { group, tab, items, buttons }] of list) {
      group.hidden = part !== current
      pressed(tab, part === current)
      const value = part === 'crown' ? (look.crown ? 'wreath' : 'none') : look[part]
      tab.querySelector('small')!.textContent = items.find((i) => i.id === value)?.name ?? ''
      if (group.hidden) continue
      buttons.forEach((b, i) => {
        const { id, name, locked, icon } = items[i]
        pressed(b, value === id)
        const denied = !allows(part, part === 'crown' ? id === 'wreath' : id)
        const blocked = denied || !!(locked && !earned.has(locked))
        const hidden = denied || !!(blocked && locked && !canEarn(locked))
        if (b.disabled !== blocked || b.hidden !== hidden) {
          b.hidden = hidden
          b.disabled = blocked
          b.querySelector('i')!.innerHTML = blocked ? lockIcon : icon
          b.title =
            partLabels[part] + ' · ' + name + (blocked && locked && !b.hidden ? ' · ' + hints[locked] : '')
          b.setAttribute('aria-label', b.title)
        }
        if (blocked && locked && !b.hidden) note.textContent = name + ' · ' + hints[locked]
      })
    }
  }
  return {
    refresh,
    available,
    get part() {
      return current
    },
  }
}
