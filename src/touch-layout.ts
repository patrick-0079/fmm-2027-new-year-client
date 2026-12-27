import {
  arrange,
  readLayout,
  type Box,
  type PlacedKey,
  type TouchFrame,
  type TouchLayout,
} from './core/touch-layout.ts'
import { load, save } from './journal.ts'
import './touch-layout.css'

export type TouchScene = { id: string; title: string; frame: () => TouchFrame }
export type Layouts = Record<string, TouchLayout | undefined>

const storage = 'touch-layout.1'
export function savedLayouts(): Layouts {
  try {
    const layouts = JSON.parse(load(storage, '{}'))
    if (layouts && typeof layouts === 'object' && !Array.isArray(layouts)) return layouts
  } catch {
    // An invalid local preference should never block entering the garden.
  }
  return {}
}
export const saveLayouts = (layouts: Layouts) => save(storage, JSON.stringify(layouts))

function box(el: HTMLElement): Box {
  const { x, y, width, height } = el.getBoundingClientRect()
  return { x: Math.round(x), y: Math.round(y), w: Math.round(width), h: Math.round(height) }
}
export const touchArea = () => box(document.getElementById('touch-bounds')!)

export const gardenTouch: TouchScene = {
  id: 'garden',
  title: '花园',
  frame() {
    // Read the responsive game CSS at its native sizes. Even a hidden
    // interaction prompt must have its own place in the editor.
    const hud = document.getElementById('hud')!
    const touch = document.body.classList.contains('touch')
    hud.setAttribute('data-measure', '')
    if (!touch) document.body.classList.add('touch')
    const key = (id: string, name: string) => ({ id, name, ...box(document.getElementById(id)!) })
    try {
      return {
        area: touchArea(),
        reserved: [box(document.getElementById('belt')!)],
        keys: [
          { ...key('joystick', '摇杆'), stick: true },
          key('crouch', '蹲'),
          { ...key('jump', '跳跃'), icon: 'up' },
          key('use', '用'),
          key('action', '互动'),
        ],
      }
    } finally {
      hud.removeAttribute('data-measure')
      if (!touch) document.body.classList.remove('touch')
    }
  },
}

export function position(el: HTMLElement, rect: Box, opacity = 100) {
  el.style.setProperty('--pad-x', rect.x + 'px')
  el.style.setProperty('--pad-y', rect.y + 'px')
  el.style.setProperty('--pad-w', rect.w + 'px')
  el.style.setProperty('--pad-h', rect.h + 'px')
  el.style.setProperty('--pad-opacity', String(opacity / 100))
}

export function placeControls(
  scene: TouchScene,
  controls: Record<string, HTMLElement>,
  overlays: HTMLElement[] = []
) {
  function apply() {
    const saved = savedLayouts()[scene.id]
    let keys: PlacedKey[] | undefined
    if (saved) {
      const frame = scene.frame()
      const layout = readLayout(saved, frame.keys)
      // Keep a saved position intact when the camera briefly borrows it.
      for (const el of overlays) {
        const rect = box(el)
        if (rect.w && rect.h) frame.reserved.push(rect)
      }
      if (layout) keys = arrange(frame, layout)
    }
    for (const [id, element] of Object.entries(controls)) {
      const key = keys?.find((k) => k.id === id)
      element.toggleAttribute('data-positioned', !!key)
      if (key) position(element, key, key.opacity)
    }
  }
  apply()
  const observer = new ResizeObserver(apply)
  for (const el of overlays) observer.observe(el)
  window.addEventListener('resize', apply)
  return {
    apply,
    dispose() {
      observer.disconnect()
      window.removeEventListener('resize', apply)
    },
  }
}
