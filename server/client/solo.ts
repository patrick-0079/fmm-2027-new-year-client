import '../portal/entry.js'
import keyboard from '../.engine/src/keyboard.css?raw'
import { startSolo } from '../.engine/src/solo-entry.ts'
import template from '../.engine/src/solo.html?raw'
import style from '../.engine/src/style.css?raw'
import inventory from '../.engine/src/backpack.css?raw'
import photos from '../.engine/src/photos.css?raw'

// Used by the public landing page and compiled into the authenticated client.
// The same solo game must start with no further downloads in either case.
export function playSolo() {
  for (const link of document.querySelectorAll('link[rel=stylesheet]')) link.remove()
  const css = document.createElement('style')
  css.textContent = [style, inventory, photos, keyboard].join('\n')
  document.head.append(css)
  document.title = '芙芙的跨年夜 · 单人游戏'
  document.body.className = ''
  document.body.innerHTML = template
  document.body.dataset.mode = 'solo'
  void startSolo()
  window.dispatchEvent(new Event('fmm:solo'))
}
