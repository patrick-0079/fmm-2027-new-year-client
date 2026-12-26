import { hints, keyName, keys, onBindings, playHints } from './bindings.ts'
import { aria } from './core/bindings.ts'
import type { Portrait } from './fitting.ts'
import { byId } from './input.ts'
import { bindPress } from './press.ts'
import { paint } from './icons.ts'
import { paintItem } from './item-icon.ts'
import { save } from './journal.ts'
import type { Game } from './game.ts'
import { isStrand } from './core/hanging.ts'
import {
  BELT,
  SLOT_COUNT,
  describe,
  isLantern,
  isTrinket,
  isLauncher,
  type Item,
  lanterns,
} from './inventory.ts'

export function bagUI(g: Game, activate: (id: Item) => void, portrait: Portrait) {
  const pack = g.pack,
    belt = byId('belt'),
    bag = byId('backpack')
  const move = byId<HTMLButtonElement>('move-slot'),
    use = byId<HTMLButtonElement>('use-slot')
  let heldSlot = -1,
    hoverWins = false
  let index = pack.selected,
    last = -1,
    timer = 0
  const buttons: HTMLButtonElement[] = []
  const storage = byId('storage')
  function make(parent: HTMLElement, i: number, bar = false) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'slot'
    b.dataset.slot = String(i)
    b.innerHTML = '<small></small><i></i><b></b>'
    if (i < BELT) {
      const refresh = () => {
        b.querySelector('small')!.textContent = keyName('Digit' + (i + 1))
      }
      refresh()
      onBindings(refresh)
    }
    parent.append(b)
    if (bar) {
      bindPress(b, () => {
        select(i)
        byId('world').focus({ preventScroll: true })
      })
      b.oncontextmenu = (e) => {
        e.preventDefault()
        select(i)
        if (pack.hand) activate(pack.hand)
      }
    } else {
      buttons[i] = b
      b.tabIndex = -1
      b.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') hoverWins = true
      })
      b.onclick = (e) => {
        if (suppressClick && e.detail !== 0) return
        if (heldSlot >= 0) return drop(i)
        if (e.shiftKey) {
          index = i
          quick()
          point(index)
          return
        }
        if (i !== index && !pack.slots[i] && pack.slots[index]) transfer(index, i)
        else {
          index = i
          inspect()
        }
      }
      b.ondblclick = () => {
        if (!suppressClick && pack.slots[i]) apply(i)
      }
      b.oncontextmenu = (e) => {
        e.preventDefault()
        apply(i)
      }
      b.onpointerdown = (e) => {
        if (drag || e.button !== 0) return
        // A drag owns its trailing click and dblclick until the next press.
        // A timer from the previous press can fire midway through this drag.
        suppressClick = false
        if (!pack.slots[i] || heldSlot >= 0 || (e.pointerType === 'touch' && i >= BELT)) return
        drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY, source: i }
        b.setPointerCapture(e.pointerId)
      }
    }
    return b
  }
  const bar = Array.from({ length: BELT }, (_, i) => make(belt, i, true))
  for (let i = 0; i < SLOT_COUNT; i++) make(byId(i < BELT ? 'hotbar' : 'storage'), i)
  // Remember the last visible size across wardrobe visits. A changed row
  // height can put the selected item outside the grid at the same scrollTop.
  let gridWidth = 0,
    gridHeight = 0
  const gridResize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect
    if (!width || !height || (width === gridWidth && height === gridHeight)) return
    gridWidth = width
    gridHeight = height
    if (index >= BELT) buttons[index].scrollIntoView({ block: 'nearest' })
  })
  gridResize.observe(storage)
  // Space is handled on keydown. A recently tapped button can still be
  // :active on keyup and synthesize a second click, dropping the item.
  bag.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && buttons.includes(e.target as HTMLButtonElement)) e.preventDefault()
  })
  function paintSlot(b: HTMLButtonElement, i: number) {
    const id = pack.slots[i]
    const equipped =
      (id === g.lampStyle && g.lamp) || (id === 'flowers' && g.bouquet) || (id === 'helium' && g.balloon >= 0)
    const title = id ? pack.name(id) + (pack.amount(id) ? ' × ' + pack.amount(id) : '') : '空格'
    b.title = (i < BELT ? keyName('Digit' + (i + 1)) + ' · ' : '') + title + (equipped ? ' · 已穿戴' : '')
    b.setAttribute(
      'aria-label',
      b.parentElement === belt
        ? b.title
        : (i < BELT ? '快捷栏 ' : '背包第 ' + (i - BELT + 1) + ' 格 · ') + b.title
    )
    if (b.parentElement === belt) b.setAttribute('aria-keyshortcuts', aria(keys.code('Digit' + (i + 1))))
    b.setAttribute('aria-pressed', String(i === pack.selected))
    b.classList.toggle('equipped', equipped)
    b.querySelector('b')!.textContent = id ? pack.amount(id) : ''
    const icon = b.querySelector('i')!
    if (b.dataset.item !== (id ?? '')) {
      b.dataset.item = id ?? ''
      if (id) paintItem(icon, id)
      else {
        icon.replaceChildren()
        icon.removeAttribute('data-icon')
      }
    }
  }
  onBindings(() => {
    bar.forEach(paintSlot)
    buttons.forEach(paintSlot)
    byId('doll').setAttribute('aria-label', hints('按 A、D 或拖动旋转角色预览', 'backpack'))
  })
  let equipped = 0
  function sync() {
    const flags =
      Number(g.lamp) |
      (Number(g.bouquet) << 1) |
      (Number(g.balloon >= 0) << 2) |
      (lanterns.indexOf(g.lampStyle) << 3)
    if (last === pack.revision && flags === equipped) return
    equipped = flags
    const saved = pack.temporary || last === pack.revision || save('inventory', pack.encode())
    last = pack.revision
    bar.forEach(paintSlot)
    document.body.classList.toggle(
      'throwing',
      pack.hand === 'snowball' || isLauncher(pack.hand) || isStrand(pack.hand)
    )
    if (!bag.hidden) {
      buttons.forEach(paintSlot)
      inspect()
    }
    return saved
  }
  function select(i: number) {
    pack.select(i)
    sync()
    const el = byId('hand-label')
    el.textContent = pack.hand ? pack.name(pack.hand) : '空手'
    el.hidden = false
    clearTimeout(timer)
    timer = window.setTimeout(() => (el.hidden = true), 1320)
  }
  function inspect() {
    const id = pack.slots[index]
    const mark = byId('inspect').querySelector('i')!
    byId('capacity').textContent = pack.slots.slice(BELT).filter(Boolean).length + ' / ' + (SLOT_COUNT - BELT)
    buttons.forEach((b, i) => {
      b.classList.toggle('picked', index === i)
      b.tabIndex = i === index ? 0 : -1
      b.setAttribute('aria-current', String(i === index))
    })
    if (id) paintItem(mark, id)
    else paint(mark, 'bag')
    byId('item-name').textContent = id
      ? pack.name(id) + (pack.amount(id) ? ' × ' + pack.amount(id) : '')
      : '空格'
    byId('item-info').textContent = id
      ? playHints(describe(id)[1])
      : document.body.classList.contains('touch')
        ? '选中物品，再点这里放入。'
        : hints('把物品拖到这里。按 Y 打开衣橱换装。')
    byId('item-info').hidden = id === 'camera'
    use.querySelector('span')!.textContent =
      id === 'camera'
        ? '拿起相机'
        : isLauncher(id) || isTrinket(id) || isStrand(id)
          ? '拿在手上'
          : isLantern(id)
            ? g.lamp && g.lampStyle === id
              ? '熄灯'
              : g.lamp
                ? '换灯'
                : '点灯'
            : id === 'flowers'
              ? g.bouquet
                ? '收起'
                : '抱起'
              : id === 'moonbell'
                ? '拿在手上'
                : id === 'shell'
                  ? '听潮'
                  : '使用'
    const disableUse = !id || (!g.privateMeadow && pack.quantity(id) === 0)
    if (disableUse && document.activeElement === use) buttons[index].focus({ preventScroll: true })
    use.disabled = disableUse
    move.querySelector('span')!.textContent = index < BELT ? '放回背包' : '放入快捷栏'
    move.disabled = !id
    byId('wearing').textContent = '已穿戴 · ' + pack.wardrobe.name(pack.wardrobe.look)
    portrait().show(pack.wardrobe.body, pack.wardrobe.look)
  }
  function open(returning: boolean) {
    hold(-1)
    // The wardrobe temporarily hides this same grid. Keep its scroll offset
    // and inspected slot, but never resume an unfinished item swap.
    if (!returning) {
      storage.scrollTop = 0
      index = pack.selected
    }
    hoverWins = false
    buttons.forEach(paintSlot)
    inspect()
  }
  function apply(i: number) {
    const id = pack.slots[i]
    if (!id) return
    index = i
    if (i < BELT) pack.select(i)
    activate(id)
    sync()
    if (!bag.hidden) inspect()
  }
  function transfer(from: number, to: number) {
    if (!pack.swap(from, to)) return
    index = to
    sync()
  }
  function quick() {
    if (!pack.slots[index]) return
    if (index < BELT) {
      transfer(index, pack.slots.indexOf(null, BELT))
      if (index >= BELT) buttons[index].scrollIntoView({ block: 'nearest' })
    } else {
      const free = pack.slots.slice(0, BELT).indexOf(null)
      transfer(index, free < 0 ? pack.selected : free)
    }
  }
  move.onclick = () => {
    hold(-1)
    quick()
  }
  use.onclick = () => {
    hold(-1)
    apply(index)
  }

  let drag: { pointer: number; x: number; y: number; source: number } | undefined
  let suppressClick = false
  const ghost = document.createElement('i')
  ghost.id = 'drag-item'
  ghost.hidden = true
  bag.append(ghost)
  function hovered(e: PointerEvent) {
    const b = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('button.slot')
    return b && bag.contains(b) ? b : undefined
  }
  bag.onpointermove = (e) => {
    if (!drag || drag.pointer !== e.pointerId) return
    if (ghost.hidden && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return
    if (ghost.hidden) {
      suppressClick = true
      ghost.hidden = false
      buttons[drag.source].classList.add('dragging')
      paintItem(ghost, pack.slots[drag.source]!)
    }
    ghost.style.transform = 'translate(' + (e.clientX - 20) + 'px,' + (e.clientY - 20) + 'px)'
    const target = hovered(e)
    for (const b of buttons) b.classList.toggle('target', b === target)
  }
  function stop() {
    // A captured pointer leaves focus on the source even after the roving
    // tab stop has moved. Resume keyboard navigation at the selected slot.
    if (!ghost.hidden && !bag.hidden) buttons[index].focus({ preventScroll: true })
    ghost.hidden = true
    drag = undefined
    buttons.forEach((b) => b.classList.remove('target', 'dragging'))
  }
  function cancelDrag() {
    if (!drag) return false
    const source = buttons[drag.source]
    if (source.hasPointerCapture(drag.pointer)) source.releasePointerCapture(drag.pointer)
    stop()
    return true
  }
  bag.onpointerup = (e) => {
    if (!drag || drag.pointer !== e.pointerId) return
    const target = hovered(e)
    if (target && !ghost.hidden) transfer(drag.source, Number(target.dataset.slot))
    stop()
  }
  bag.onpointercancel = (e) => {
    if (drag?.pointer === e.pointerId) stop()
  }
  byId<HTMLDialogElement>('panel').addEventListener('close', () => {
    if (!byId<HTMLDialogElement>('panel').open) bag.hidden = true
    cancelDrag()
  })
  function point(i: number) {
    if (i < 0 || i >= SLOT_COUNT) return
    hoverWins = false
    index = i
    inspect()
    buttons[index].focus()
  }
  function hold(i: number) {
    heldSlot = i
    const id = pack.slots[i]
    const status = byId('bag-status')
    status.hidden = !id
    status.textContent = id ? '已拿起「' + pack.name(id) + hints('」 · 空格放下，X 取消', 'backpack') : ''
    byId('swap-help').textContent = id ? '确认换位' : '拿起 / 放下'
    buttons.forEach((b, j) => b.classList.toggle('carried', i === j))
  }
  function drop(target: number) {
    const from = heldSlot
    hold(-1)
    transfer(from, target)
    point(target)
  }
  function cancelHold() {
    if (cancelDrag()) return true
    if (heldSlot < 0) return false
    const original = heldSlot
    hold(-1)
    point(original)
    return true
  }
  function keydown(code: string, e: KeyboardEvent) {
    if (code === 'PageUp' || code === 'PageDown') {
      const row = buttons[BELT * 2].offsetTop - buttons[BELT].offsetTop
      const step = Math.max(1, Math.floor(storage.clientHeight / Math.max(1, row))) * BELT
      const next = (index < BELT ? BELT + index : index) + (code === 'PageDown' ? step : -step)
      point(Math.max(BELT + (index % BELT), Math.min(SLOT_COUNT - BELT + (index % BELT), next)))
      return true
    }
    const slotEvent = e.target === document.body || buttons.includes(e.target as HTMLButtonElement)
    if (code === 'KeyX') return cancelHold()
    if (code === 'KeyA' || code === 'KeyD') {
      portrait().rotate(code === 'KeyA' ? -1 : 1)
      return true
    }
    if (slotEvent) {
      const col = index % BELT
      // Storage is one list, followed by the fixed quick-access row.
      const vertical = (step: number) => (index + step * BELT + SLOT_COUNT) % SLOT_COUNT
      const movement: Record<string, number> = {
        ArrowLeft: index - col + ((col + BELT - 1) % BELT),
        ArrowRight: index - col + ((col + 1) % BELT),
        ArrowDown: vertical(1),
        ArrowUp: vertical(-1),
        Home: BELT,
        End: BELT - 1,
      }
      if (Object.hasOwn(movement, code)) {
        if (!drag) point(movement[code])
        return true
      }
    }
    if (!(
      /^Digit[1-9]$/.test(code) ||
      code === 'KeyQ' ||
      (slotEvent && code === 'Space') ||
      ((slotEvent || e.shiftKey) && code === 'Enter')
    ))
      return false
    if (e.repeat || drag) return true
    if (code.startsWith('Digit')) {
      const hovered = hoverWins ? buttons.findIndex((b) => b.matches(':hover')) : -1
      const target = Number(code.slice(-1)) - 1
      if (heldSlot >= 0) drop(target)
      else {
        transfer(hovered < 0 ? index : hovered, target)
        point(target)
      }
    } else if (heldSlot >= 0) {
      drop(index)
    } else if (code === 'Space') {
      if (pack.slots[index]) hold(index)
    } else if (code === 'Enter' && e.shiftKey) {
      quick()
      point(index)
    } else apply(index)
    return true
  }
  sync()
  return { sync, select, open, keydown, cancelHold, cancelDrag }
}
