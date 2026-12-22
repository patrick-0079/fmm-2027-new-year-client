import * as T from 'three'
import { player } from './actors.ts'
import { byId } from './input.ts'
import { paint, paintItem } from './icons.ts'
import { save } from './journal.ts'
import type { Game } from './game.ts'
import { BELT, SLOT_COUNT, describe, isSuit, outfits, type Item, type Suit } from './inventory.ts'

// A portrait costs no extra WebGL context and is only redrawn for changes in
// the fitting room. Use the game model and a fixed, neutral daytime key light.
function fittingRoom(g: Game) {
  const c = byId<HTMLCanvasElement>('doll')
  const ctx = c.getContext('2d')!
  const frame = ctx.createImageData(c.width, c.height)
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1.019, 1.019, 1.333, -1.333, 0.1, 12)
  camera.position.set(0, 1.673, 5.45)
  camera.lookAt(0, 1.092, 0)
  const figure = player(scene, camera, {
    ...g.u,
    uDay: { value: 1 },
    uDusk: { value: 0 },
    uWand: { value: new T.Vector4() },
    uLantern: { value: new T.Vector4() },
    uFlash: { value: new T.Vector3() },
    uQuality: { value: 0 },
    uMeadow: { value: 0 },
  })
  const target = new T.WebGLRenderTarget(c.width, c.height, { depthBuffer: true })
  const pixels = new Uint8Array(frame.data.buffer)
  const clear = new T.Color()
  let angle = -0.427
  let suit: Suit = g.pack.suit
  let queued = false
  const redraw = () => {
    if (queued) return
    queued = true
    requestAnimationFrame(() => {
      queued = false
      const r = g.renderer
      if (!c.isConnected || byId('backpack').hidden || r.getContext().isContextLost()) return
      figure.dress(suit)
      figure.root.rotation.y = angle
      figure.update(0, 0, 0, false, false, false, 1, -1, false, 0, true)
      figure.wreath.visible = g.wreath
      figure.starClip.visible = g.hairStar
      figure.flowers.visible = g.bouquet
      const oldTarget = r.getRenderTarget(),
        alpha = r.getClearAlpha()
      r.getClearColor(clear)
      r.setRenderTarget(target)
      r.setClearColor(0, 0)
      try {
        r.render(scene, camera)
        r.readRenderTargetPixels(target, 0, 0, c.width, c.height, pixels)
      } finally {
        r.setRenderTarget(oldTarget)
        r.setClearColor(clear, alpha)
      }
      ctx.putImageData(frame, 0, 0)
    })
  }
  let x = 0
  c.onpointerdown = (e) => {
    c.setPointerCapture(e.pointerId)
    x = e.clientX
  }
  c.onpointermove = (e) => {
    if (!c.hasPointerCapture(e.pointerId)) return
    angle += (e.clientX - x) * 0.023
    x = e.clientX
    redraw()
  }
  return {
    rotate(direction: number) {
      angle += (direction * Math.PI) / 12
      redraw()
    },
    show(s: Suit) {
      suit = s
      byId('wearing').textContent = (s === g.pack.suit ? '已穿戴 · ' : '试穿 · ') + outfits[s].name
      redraw()
    },
  }
}

export function bagUI(g: Game, activate: (id: Item) => void) {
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
  let preview: ReturnType<typeof fittingRoom> | undefined
  const buttons: HTMLButtonElement[] = []
  function make(parent: HTMLElement, i: number, bar = false) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'slot'
    b.dataset.slot = String(i)
    b.innerHTML = '<small>' + (i < BELT ? i + 1 : '') + '</small><i></i><b></b>'
    parent.append(b)
    if (bar) {
      b.onclick = () => {
        select(i)
        byId('world').focus({ preventScroll: true })
      }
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
        if (suppressClick) return
        if (heldSlot >= 0) return drop(i)
        if (e.shiftKey) {
          index = i
          quick()
          return
        }
        if (i !== index && !pack.slots[i] && pack.slots[index]) transfer(index, i)
        else {
          index = i
          inspect()
        }
      }
      b.ondblclick = () => {
        if (pack.slots[i]) apply(i)
      }
      b.oncontextmenu = (e) => {
        e.preventDefault()
        apply(i)
      }
      b.onpointerdown = (e) => {
        if (e.button !== 0 || !pack.slots[i] || drag || heldSlot >= 0) return
        suppressClick = false
        drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY, source: i }
        b.setPointerCapture(e.pointerId)
      }
    }
    return b
  }
  const bar = Array.from({ length: BELT }, (_, i) => make(belt, i, true))
  for (let i = 0; i < SLOT_COUNT; i++) make(byId(i < BELT ? 'hotbar' : 'storage'), i)
  function paintSlot(b: HTMLButtonElement, i: number) {
    const id = pack.slots[i]
    const equipped = id === pack.suit
    const title = id ? describe(id)[0] + ' × ∞' : '空格'
    b.title = (i < BELT ? i + 1 + ' · ' : '') + title + (equipped ? ' · 已穿戴' : '')
    b.setAttribute(
      'aria-label',
      b.parentElement === belt
        ? b.title
        : (i < BELT ? '快捷栏 ' : '背包第 ' + (i - BELT + 1) + ' 格 · ') + b.title
    )
    if (b.parentElement === belt) b.setAttribute('aria-keyshortcuts', String(i + 1))
    b.setAttribute('aria-pressed', String(i === pack.selected))
    b.classList.toggle('equipped', equipped)
    b.querySelector('b')!.textContent = id ? '∞' : ''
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
  function sync() {
    if (last === pack.revision) return
    save('inventory', pack.encode())
    last = pack.revision
    bar.forEach(paintSlot)
    document.body.classList.toggle('throwing', pack.hand === 'snowball')
    if (!bag.hidden) {
      buttons.forEach(paintSlot)
      inspect()
    }
  }
  function select(i: number) {
    pack.select(i)
    sync()
    const el = byId('hand-label')
    el.textContent = pack.hand ? describe(pack.hand)[0] : '空手'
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
    byId('item-name').textContent = id ? describe(id)[0] + ' × ∞' : '空格'
    byId('item-info').textContent = id ? describe(id)[1] : '把物品拖到这里，或点选一件衣服试穿。'
    use.querySelector('span')!.textContent =
      id === 'camera'
        ? '拿起相机'
        : isSuit(id)
          ? id === pack.suit
            ? '已穿戴'
            : '穿上'
          : id === 'lantern'
            ? g.lamp
              ? '熄灯'
              : '点灯'
            : id === 'clip' || id === 'crown'
              ? (id === 'clip' ? g.hairStar : g.wreath)
                ? '摘下'
                : '戴上'
              : id === 'flowers'
                ? g.bouquet
                  ? '收起'
                  : '抱起'
                : id === 'moonbell'
                  ? g.away
                    ? '返回'
                    : '摇铃'
                  : id === 'shell'
                    ? '听潮'
                    : '使用'
    const disableUse = !id || id === pack.suit
    if (disableUse && document.activeElement === use) buttons[index].focus({ preventScroll: true })
    use.disabled = disableUse
    move.querySelector('span')!.textContent = index < BELT ? '放回背包' : '放入快捷栏'
    move.disabled = !id
    preview ??= fittingRoom(g)
    preview.show(isSuit(id) ? id : pack.suit)
  }
  function open(outfit = false) {
    hold(-1)
    hoverWins = false
    index = outfit ? pack.slots.indexOf(pack.suit) : pack.selected
    buttons.forEach(paintSlot)
    inspect()
  }
  function apply(i: number) {
    const id = pack.slots[i]
    if (!id) return
    index = i
    if (!isSuit(id) && i < BELT) pack.select(i)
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
    if (index < BELT) transfer(index, pack.slots.indexOf(null, BELT))
    else {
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
    ghost.hidden = true
    drag = undefined
    buttons.forEach((b) => b.classList.remove('target', 'dragging'))
    window.setTimeout(() => (suppressClick = false), 0)
  }
  bag.onpointerup = (e) => {
    if (!drag || drag.pointer !== e.pointerId) return
    const target = hovered(e)
    if (target && !ghost.hidden) transfer(drag.source, Number(target.dataset.slot))
    stop()
  }
  bag.onpointercancel = stop
  byId<HTMLDialogElement>('panel').addEventListener('close', () => {
    if (!byId<HTMLDialogElement>('panel').open) bag.hidden = true
    stop()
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
    status.textContent = id ? '已拿起「' + describe(id)[0] + '」 · 空格放下，Esc 取消' : ''
    byId('swap-help').textContent = id ? '确认换位' : '拿起 / 放下'
    buttons.forEach((b, j) => b.classList.toggle('carried', i === j))
  }
  function drop(target: number) {
    const from = heldSlot
    hold(-1)
    transfer(from, target)
    point(target)
  }
  function keydown(code: string, e: KeyboardEvent) {
    const slotEvent = e.target === document.body || buttons.includes(e.target as HTMLButtonElement)
    if (heldSlot >= 0 && code === 'Escape') {
      const original = heldSlot
      hold(-1)
      point(original)
      return true
    }
    if (code === 'KeyA' || code === 'KeyD') {
      preview?.rotate(code === 'KeyA' ? -1 : 1)
      return true
    }
    if (slotEvent) {
      const col = index % BELT
      // Stored indices 0–8 form the last visual row. Wrap at each edge.
      const movement: Record<string, number> = {
        ArrowLeft: index - col + ((col + BELT - 1) % BELT),
        ArrowRight: index - col + ((col + 1) % BELT),
        ArrowDown: (index + BELT) % SLOT_COUNT,
        ArrowUp: (index - BELT + SLOT_COUNT) % SLOT_COUNT,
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
      code === 'KeyR' ||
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
  return { sync, select, open, keydown }
}
