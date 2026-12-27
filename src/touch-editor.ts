import {
  arrange,
  nearest,
  readLayout,
  relative,
  sized,
  type PlacedKey,
  type TouchFrame,
} from './core/touch-layout.ts'
import {
  gardenTouch,
  placeControls,
  position,
  savedLayouts,
  saveLayouts,
  type Layouts,
  type TouchScene,
} from './touch-layout.ts'
import { paint } from './icons.ts'
import { bindPress } from './press.ts'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

export function setupTouchEditor(extra: TouchScene[] = [], close: () => void) {
  const scenes = [gardenTouch, ...extra]
  const garden = placeControls(
    gardenTouch,
    {
      joystick: get('joystick'),
      jump: get('jump'),
      crouch: get('crouch'),
      use: get('use'),
      action: get('action'),
    },
    [
      get('camera-bar'),
      get('camera-guide'),
      get('last-shot'),
      document.querySelector<HTMLElement>('.focus-mark')!,
    ]
  )
  const tabs = get('layout-scenes')
  const keys = get('layout-keys')
  const belt = get('layout-belt')
  const hint = get('layout-hint')
  const size = get<HTMLInputElement>('layout-size')
  const fade = get<HTMLInputElement>('layout-fade')
  const save = get<HTMLButtonElement>('layout-save')
  let drafts: Layouts = {}
  let scene = gardenTouch
  let frame: TouchFrame
  let shown: PlacedKey[] = []
  let selected = 0
  let drag: { pointer: number; origin: PlacedKey; x: number; y: number } | undefined
  const message = '拖动按钮调整位置，点选后调整大小和透明度'

  function draw() {
    const key = shown[selected]
    if (!key) return
    for (const [i, el] of Array.from(keys.children).entries()) {
      const k = shown[i]
      position(el as HTMLElement, k, k.opacity)
      el.setAttribute('aria-pressed', String(i === selected))
    }
    get('layout-selected').textContent = key.name
    for (const [slider, value] of [
      [size, key.size],
      [fade, 100 - key.opacity],
    ] as const) {
      slider.value = String(value)
      slider.nextElementSibling!.textContent = value + '%'
    }
  }

  function remember() {
    drafts[scene.id] = relative(frame.area, shown)
  }

  function move(next: PlacedKey) {
    const other = shown.filter((_, i) => i !== selected)
    const placed = nearest(frame.area, next, [...frame.reserved, ...other])
    if (placed) shown[selected] = placed
    hint.textContent = !placed
      ? '空间不足，请先移开其他按钮'
      : placed.x !== next.x || placed.y !== next.y
        ? '已避开其他按钮和屏幕边缘'
        : message
    draw()
    return !!placed
  }

  function cancelDrag() {
    if (!drag) return
    shown[selected] = drag.origin
    drag = undefined
    draw()
  }

  function preview(key: PlacedKey, index: number) {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.pad = key.id
    button.setAttribute('aria-label', key.name)
    if (key.stick) button.className = 'layout-stick'
    if (key.icon) {
      const icon = document.createElement('i')
      paint(icon, key.icon)
      button.append(icon)
    } else button.textContent = key.name
    const select = () => {
      if (drag) return
      selected = index
      draw()
    }
    button.onfocus = select
    button.onclick = select
    button.onpointerdown = (e) => {
      if (drag || e.button !== 0) return
      e.preventDefault()
      select()
      button.setPointerCapture(e.pointerId)
      drag = { pointer: e.pointerId, origin: shown[index], x: e.clientX, y: e.clientY }
    }
    button.onpointermove = (e) => {
      if (!drag || e.pointerId !== drag.pointer) return
      const { origin, x, y } = drag
      move({ ...origin, x: Math.round(origin.x + e.clientX - x), y: Math.round(origin.y + e.clientY - y) })
    }
    button.onpointerup = (e) => {
      if (e.pointerId !== drag?.pointer) return
      if (shown[index] !== drag.origin) remember()
      drag = undefined
    }
    button.onlostpointercapture = button.onpointercancel = (e) => {
      if (e.pointerId === drag?.pointer) cancelDrag()
    }
    button.onkeydown = (e) => {
      if (drag || !e.key.startsWith('Arrow')) return
      e.preventDefault()
      const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
      const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
      const k = shown[index]
      if (move({ ...k, x: k.x + dx * 2, y: k.y + dy * 2 })) remember()
    }
    return button
  }

  function refresh() {
    cancelDrag()
    for (const tab of tabs.children)
      tab.setAttribute('aria-pressed', String((tab as HTMLElement).dataset.scene === scene.id))
    frame = scene.frame()
    const layout = readLayout(drafts[scene.id], frame.keys)
    shown = arrange(frame, layout) ?? []
    save.disabled = fade.disabled = size.disabled = !shown.length
    keys.replaceChildren(...shown.map(preview))
    belt.hidden = !frame.reserved.length
    if (!belt.hidden) position(belt, frame.reserved[0])
    hint.textContent = shown.length ? message : '可用空间太小，请旋转屏幕或放大窗口'
    draw()
  }

  for (const s of scenes) {
    const tab = document.createElement('button')
    tab.type = 'button'
    tab.dataset.scene = s.id
    tab.textContent = s.title
    bindPress(tab, () => {
      if (drag || scene === s) return
      scene = s
      selected = 0
      refresh()
    })
    tabs.append(tab)
  }
  size.oninput = () => {
    if (drag) return draw()
    const key = shown[selected]
    const next = size.valueAsNumber
    const { w, h } = sized(frame.keys[selected], next)
    const x = Math.round(key.x + (key.w - w) / 2)
    const y = Math.round(key.y + (key.h - h) / 2)
    if (move({ ...key, w, h, x, y, size: next })) remember()
  }
  fade.oninput = () => {
    if (drag) return draw()
    shown[selected].opacity = 100 - fade.valueAsNumber
    draw()
    remember()
  }
  bindPress(get('layout-reset'), () => {
    if (drag) return
    delete drafts[scene.id]
    refresh()
    hint.textContent = '已恢复' + scene.title + '默认布局，点保存生效'
  })
  bindPress(get('layout-mirror'), () => {
    if (drag || !shown.length) return
    const layout = relative(frame.area, shown)
    for (const item of Object.values(layout)) item.x = 1 - item.x
    drafts[scene.id] = layout
    refresh()
  })
  bindPress(get('layout-cancel'), close)
  bindPress(save, () => {
    if (drag) return
    if (!saveLayouts(drafts)) {
      hint.textContent = '无法保存，请检查设备存储空间后重试'
      return
    }
    garden.apply()
    close()
  })
  return {
    start() {
      scene = gardenTouch
      selected = 0
      drafts = savedLayouts()
      refresh()
      window.addEventListener('resize', refresh)
      window.addEventListener('blur', cancelDrag)
    },
    stop() {
      window.removeEventListener('resize', refresh)
      window.removeEventListener('blur', cancelDrag)
      drag = undefined
      drafts = {}
      keys.replaceChildren()
    },
  }
}
