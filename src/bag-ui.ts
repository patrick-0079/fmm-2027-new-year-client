import * as T from 'three'
import { player } from './actors.ts'
import { byId } from './input.ts'
import { paint, paintItem } from './icons.ts'
import { save } from './journal.ts'
import type { Game } from './game.ts'
import { BELT, SLOT_COUNT, describe, isSupply, isSuit, outfits, type Item, type Suit } from './inventory.ts'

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
  return (s: Suit) => {
    suit = s
    byId('wearing').textContent = (s === g.pack.suit ? '已穿戴 · ' : '试穿 · ') + outfits[s].name
    redraw()
  }
}

export function bagUI(g: Game, activate: (id: Item) => void) {
  const pack = g.pack,
    belt = byId('belt'),
    bag = byId('backpack')
  const move = byId<HTMLButtonElement>('move-slot'),
    use = byId<HTMLButtonElement>('use-slot')
  let index = pack.selected,
    last = -1,
    free = false,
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
      b.onclick = (e) => {
        if (suppressClick) return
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
        if (e.button !== 0 || !pack.slots[i] || drag) return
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
    const amount = isSupply(id) ? (g.freePyro ? '∞' : pack.stock[id]) : null
    const title = id ? describe(id)[0] + (amount === null ? '' : ' × ' + amount) : '空格'
    b.title = (i < BELT ? i + 1 + ' · ' : '') + title + (equipped ? ' · 已穿戴' : '')
    b.setAttribute('aria-label', b.title)
    b.setAttribute('aria-pressed', String(i === pack.selected))
    b.classList.toggle('equipped', equipped)
    b.classList.toggle('out', amount === 0)
    b.querySelector('b')!.textContent = amount === null ? '' : String(amount)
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
    if (last === pack.revision && free === g.freePyro) return
    free = g.freePyro
    if (last !== pack.revision) save('inventory', pack.encode())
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
    buttons.forEach((b, i) => b.classList.toggle('picked', index === i))
    if (id) paintItem(mark, id)
    else paint(mark, 'bag')
    const empty = isSupply(id) && !g.freePyro && pack.stock[id] === 0
    byId('item-name').textContent = id
      ? describe(id)[0] + (isSupply(id) ? ' × ' + (g.freePyro ? '∞' : pack.stock[id]) : '')
      : '空格'
    byId('item-info').textContent = empty
      ? '可以去小镇的焰火铺或花园烟花摊补满。'
      : id
        ? describe(id)[1]
        : '把物品拖到这里，或点选一件衣服试穿。'
    use.textContent = isSuit(id)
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
    use.disabled = !id || id === pack.suit || empty
    move.textContent = index < BELT ? '放回背包' : '放入快捷栏'
    move.disabled = !id
    preview ??= fittingRoom(g)
    preview(isSuit(id) ? id : pack.suit)
  }
  function open(outfit = false) {
    index = outfit ? pack.slots.indexOf(pack.suit) : pack.selected
    buttons.forEach(paintSlot)
    inspect()
  }
  function apply(i: number) {
    const id = pack.slots[i]
    if (!id) return
    index = i
    if (isSupply(id) && !g.freePyro && !pack.stock[id]) {
      inspect()
      return
    }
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
  move.onclick = quick
  use.onclick = () => apply(index)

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
  byId('panel').addEventListener('keydown', (e) => {
    if (bag.hidden || e.altKey || e.ctrlKey || e.metaKey) return
    if (/^Digit[1-9]$/.test(e.code)) {
      e.preventDefault()
      const target = buttons.find((b) => b.matches(':hover')) ?? buttons[index]
      transfer(Number(target.dataset.slot), Number(e.code.slice(-1)) - 1)
    }
    if (e.code === 'KeyR') {
      e.preventDefault()
      apply(index)
    }
  })
  sync()
  return { sync, select, open }
}
