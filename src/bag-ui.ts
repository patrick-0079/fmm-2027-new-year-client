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
  isJourneyItem,
  isLantern,
  isTrinket,
  isLauncher,
  journeyItems,
  travelToy,
  type Item,
  lanterns,
} from './inventory.ts'

function journeyKind(id: Item | null) {
  if (!isJourneyItem(id)) return ''
  if (id === 'parade') return '七章纪念'
  if (id === 'bookTaken') return '梦境之书'
  if (travelToy(id)) return '合成玩具'
  return id.endsWith('3') ? '奇异烟花' : '纪念品'
}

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
  const pages = document.createElement('div')
  pages.id = 'bag-pages'
  pages.setAttribute('role', 'group')
  pages.setAttribute('aria-label', '物品分类')
  pages.innerHTML = `
    <button type="button" id="bag-all" aria-controls="storage">全部</button>
    <button type="button" id="bag-journey" aria-controls="storage"><i></i>游园道具<small></small></button>`
  const capacity = byId('capacity')
  const heading = capacity.parentElement!
  heading.replaceChildren(pages, byId('bag-wardrobe'))
  const all = byId<HTMLButtonElement>('bag-all'),
    journey = byId<HTMLButtonElement>('bag-journey')
  all.append(capacity)
  paint(journey.querySelector('i')!, 'passport')
  const empty = document.createElement('div')
  empty.id = 'bag-empty'
  empty.hidden = true
  empty.innerHTML = '<i></i><span></span>'
  paint(empty.querySelector('i')!, 'passport')
  const choose = document.createElement('button')
  choose.id = 'choose-slot'
  choose.type = 'button'
  choose.title = '选择快捷栏或背包中的任意格子换位'
  move.after(choose)
  const stow = document.createElement('button')
  stow.id = 'stow-slot'
  stow.type = 'button'
  stow.textContent = '收起'
  stow.title = '收起跟随的玩具'
  stow.hidden = true
  use.after(stow)
  const tag = document.createElement('span')
  tag.id = 'bag-kind'
  byId('item-name').after(tag)
  bag.querySelector(':scope > .touch-guide')!.textContent = '上下滑动查看。点「换位置」后选择目标格。'
  let journeyOnly = false
  let visible: number[] = []
  all.onclick = () => browse(false)
  journey.onclick = () => browse(true)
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
        if (e.pointerType === 'mouse' && !drag) hoverWins = true
      })
      b.onclick = (e) => {
        if (suppressClick && e.detail !== 0) return
        hoverWins = false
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
  storage.append(empty)
  // Remember the last visible size across wardrobe visits. A changed row
  // height can put the selected item outside the grid at the same scrollTop.
  let gridWidth = 0,
    gridHeight = 0
  const gridResize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect
    if (!width || !height || (width === gridWidth && height === gridHeight)) return
    gridWidth = width
    gridHeight = height
    if (index < BELT || buttons[index].hidden) return
    // A two-line description can shrink the grid without clipping the row.
    // Calling scrollIntoView in that case would still scroll by the CSS
    // padding and make the selection jump as a wardrobe visit begins.
    const grid = storage.getBoundingClientRect()
    const selected = buttons[index].getBoundingClientRect()
    if (selected.top < grid.top - 0.5 || selected.bottom > grid.bottom + 0.5)
      buttons[index].scrollIntoView({ block: 'nearest' })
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
      (id === g.lampStyle && g.lamp) ||
      (id === 'flowers' && g.bouquet) ||
      (id === 'helium' && g.balloon >= 0) ||
      isCompanion(id)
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
      b.dataset.kind = journeyKind(id)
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
  let companion = g.passport.equipped
  function sync() {
    const flags =
      Number(g.lamp) |
      (Number(g.bouquet) << 1) |
      (Number(g.balloon >= 0) << 2) |
      (lanterns.indexOf(g.lampStyle) << 3)
    if (last === pack.revision && flags === equipped && companion === g.passport.equipped) return
    companion = g.passport.equipped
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
      filterStorage()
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
  // Filter the original buttons. Slot numbers, swaps and save data always refer
  // to the same physical grid, including while a player wears a toy.
  function filterStorage() {
    visible = []
    let count = 0,
      stored = 0
    for (const [i, id] of pack.slots.entries()) {
      const found = isJourneyItem(id)
      if (found) count++
      if (id) stored++
      if (i < BELT) continue
      const hide = journeyOnly && !found
      if (buttons[i].hidden !== hide) buttons[i].hidden = hide
      if (!hide) visible.push(i)
    }
    if (buttons[index].hidden) index = visible[0] ?? pack.selected
    all.setAttribute('aria-pressed', String(!journeyOnly))
    journey.setAttribute('aria-pressed', String(journeyOnly))
    capacity.textContent = stored + '/' + SLOT_COUNT
    journey.querySelector('small')!.textContent = count + '/' + journeyItems.length
    storage.setAttribute('aria-label', journeyOnly ? '游园道具' : '背包物品')
    empty.hidden = !!visible.length
    if (!empty.hidden)
      empty.querySelector('span')!.textContent = count
        ? '游园道具都在快捷栏里。选中后可以放回背包。'
        : '去小镇相册书屋捡起立体书，或跟着游园册的线索找藏品、合成玩具。'
  }
  function browse(filtered: boolean, target?: number) {
    cancelDrag()
    hold(-1)
    journeyOnly = filtered
    filterStorage()
    const first = visible[0] ?? pack.slots.findIndex(isJourneyItem)
    storage.scrollTop = 0
    point(target ?? (first < 0 ? pack.selected : first))
  }
  function focusItem(id: Item) {
    const target = pack.slots.indexOf(id)
    if (target < 0 || bag.hidden) return false
    browse(isJourneyItem(id), target)
    return true
  }
  function isCompanion(id: Item | null) {
    return !!g.passport.equipped && travelToy(id) === g.passport.equipped
  }
  function useLabel(id: Item | null) {
    if (id === 'bookTaken') return '翻书'
    if (id === 'parade') return '召唤'
    if (travelToy(id)) return isCompanion(id) ? '表演' : '佩戴并表演'
    if (journeyKind(id) === '奇异烟花') return '燃放'
    if (id === 'camera') return '拿起相机'
    if (isLauncher(id) || isTrinket(id) || isStrand(id) || id === 'moonbell') return '拿在手上'
    if (isLantern(id)) return !g.lamp ? '点灯' : g.lampStyle === id ? '熄灯' : '换灯'
    if (id === 'flowers') return g.bouquet ? '收起' : '抱起'
    if (id === 'shell') return '听潮'
    return '使用'
  }
  function inspect() {
    const id = pack.slots[index]
    const mark = byId('inspect').querySelector('i')!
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
    const kind = journeyKind(id)
    const wearing = isCompanion(id)
    tag.hidden = !kind
    tag.dataset.kind = kind
    tag.textContent = wearing ? '已佩戴' : kind
    stow.hidden = !wearing
    const description = id ? describe(id)[1] : ''
    byId('item-info').textContent = id
      ? playHints(kind ? description.replace(kind + ' · ', '') : description)
      : document.body.classList.contains('touch')
        ? '选中物品，再点这里放入。'
        : hints('把物品拖到这里。按 Y 打开衣橱换装。')
    byId('item-info').hidden = id === 'camera'
    use.querySelector('span')!.textContent = useLabel(id)
    const disableUse = !id || (!g.privateMeadow && pack.quantity(id) === 0)
    if (disableUse && document.activeElement === use) buttons[index].focus({ preventScroll: true })
    use.disabled = disableUse
    const full = !pack.slots.slice(0, BELT).includes(null)
    move.querySelector('span')!.textContent =
      index < BELT ? '放回背包' : full ? '换到第' + (pack.selected + 1) + '格' : '放入快捷栏'
    move.disabled = !id || (index < BELT && !pack.slots.includes(null, BELT))
    choose.disabled = heldSlot < 0 && !id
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
      journeyOnly = false
    }
    hoverWins = false
    buttons.forEach(paintSlot)
    filterStorage()
    inspect()
  }
  function apply(i: number) {
    const id = pack.slots[i]
    if (!id) return
    hold(-1)
    index = i
    // Journey actions equip their own item after checking whether it can be used.
    if (i < BELT && !isJourneyItem(id)) pack.select(i)
    activate(id)
    sync()
    if (!bag.hidden) inspect()
  }
  function transfer(from: number, to: number) {
    if (!pack.swap(from, to)) return
    if (journeyOnly && to >= BELT && !isJourneyItem(pack.slots[to])) journeyOnly = false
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
  choose.onclick = () => {
    if (heldSlot >= 0) return cancelHold()
    if (pack.slots[index]) {
      hold(index)
      buttons[index].focus({ preventScroll: true })
    }
  }
  stow.onclick = () => {
    if (!isCompanion(pack.slots[index])) return
    hold(-1)
    g.passport.equip(null)
    sync()
    point(index)
  }
  use.onclick = () => {
    apply(index)
  }

  let drag: { pointer: number; x: number; y: number; source: number } | undefined
  let suppressClick = false
  let edgeScroll = 0
  let highlighted: HTMLButtonElement | undefined
  const ghost = document.createElement('i')
  ghost.id = 'drag-item'
  ghost.hidden = true
  bag.append(ghost)
  function hovered(e: PointerEvent) {
    const b = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('button.slot')
    return b && bag.contains(b) ? b : undefined
  }
  function highlight(e: PointerEvent) {
    const target = hovered(e)
    if (target === highlighted) return
    highlighted?.classList.remove('target')
    highlighted = target
    highlighted?.classList.add('target')
  }
  // Keep the captured pointer over the grid edge to move across distant
  // rows. The quick-access strip remains fixed during the entire drag.
  function scrollDrag(e: PointerEvent) {
    cancelAnimationFrame(edgeScroll)
    const bounds = storage.getBoundingClientRect()
    if (
      e.clientX < bounds.left ||
      e.clientX > bounds.right ||
      e.clientY < bounds.top ||
      e.clientY > bounds.bottom
    )
      return
    const margin = Math.min(22, bounds.height / 5)
    const direction = e.clientY < bounds.top + margin ? -1 : e.clientY > bounds.bottom - margin ? 1 : 0
    if (!direction) return
    let last = performance.now()
    function step(now: number) {
      const before = storage.scrollTop
      storage.scrollTop += direction * Math.max(1, Math.min(12, (now - last) * 0.32))
      last = now
      if (before === storage.scrollTop) return
      highlight(e)
      edgeScroll = requestAnimationFrame(step)
    }
    edgeScroll = requestAnimationFrame(step)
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
    highlight(e)
    scrollDrag(e)
  }
  function stop() {
    // A captured pointer leaves focus on the source even after the roving
    // tab stop has moved. Resume keyboard navigation at the selected slot.
    if (!ghost.hidden && !bag.hidden) buttons[index].focus({ preventScroll: true })
    cancelAnimationFrame(edgeScroll)
    highlighted?.classList.remove('target')
    highlighted = undefined
    if (drag) buttons[drag.source].classList.remove('dragging')
    ghost.hidden = true
    drag = undefined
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
    if (i < 0 || i >= SLOT_COUNT || buttons[i].hidden) return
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
    bag.classList.toggle('placing', !!id)
    choose.setAttribute('aria-pressed', String(!!id))
    choose.textContent = id ? '取消换位' : '换位置'
    status.textContent = id
      ? '已拿起「' +
        pack.name(id) +
        (document.body.classList.contains('touch')
          ? '」 · 点快捷栏或背包格换位'
          : hints('」 · 空格放下，X 取消', 'backpack'))
      : ''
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
    const slotEvent = e.target === document.body || buttons.includes(e.target as HTMLButtonElement)
    if (code === 'KeyX') return cancelHold()
    if (code === 'KeyA' || code === 'KeyD') {
      portrait().rotate(code === 'KeyA' ? -1 : 1)
      return true
    }
    const page = code === 'PageUp' || code === 'PageDown'
    if (page || (slotEvent && (code.startsWith('Arrow') || code === 'Home' || code === 'End'))) {
      if (!drag) navigate(code)
      return true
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
  function navigate(code: string) {
    // The compact phone view uses shorter rows. The last row can also be
    // incomplete after filtering, so navigate the visible cells only.
    const columns = getComputedStyle(storage).gridTemplateColumns.split(' ').length
    const rows: number[][] = []
    for (let i = 0; i < visible.length; i += columns) rows.push(visible.slice(i, i + columns))
    const stored = rows.length
    for (let i = 0; i < BELT; i += columns)
      rows.push(Array.from({ length: Math.min(columns, BELT - i) }, (_, x) => x + i))
    const row = rows.findIndex((r) => r.includes(index))
    const line = rows[row],
      col = line.indexOf(index)
    const at = (r: number) => rows[r][Math.min(col, rows[r].length - 1)]
    if (code === 'Home') point(rows[0][0])
    else if (code === 'End') point(BELT - 1)
    else if (code === 'ArrowLeft') point(line[(col + line.length - 1) % line.length])
    else if (code === 'ArrowRight') point(line[(col + 1) % line.length])
    else if (code === 'ArrowUp') point(at((row + rows.length - 1) % rows.length))
    else if (code === 'ArrowDown') point(at((row + 1) % rows.length))
    else if (stored) {
      const step =
        stored === 1
          ? 1
          : Math.max(
              1,
              Math.floor(
                storage.clientHeight /
                  Math.max(1, buttons[visible[columns]].offsetTop - buttons[visible[0]].offsetTop)
              )
            )
      const next = (index < BELT ? 0 : row) + (code === 'PageDown' ? step : -step)
      point(at(Math.max(0, Math.min(stored - 1, next))))
    }
  }
  sync()
  return { sync, select, open, focusItem, keydown, cancelHold, cancelDrag }
}
