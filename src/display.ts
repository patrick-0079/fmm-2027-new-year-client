import { byId } from './input.ts'
import { paint } from './icons.ts'

export function fullscreen(tip: (text: string) => void, resize: () => void) {
  const root = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void
  }
  const doc = document as Document & {
    webkitExitFullscreen?: () => Promise<void> | void
    webkitFullscreenElement?: Element
  }
  const full = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement)
  function update() {
    const active = full()
    for (const id of ['full', 'fullscreen']) {
      const b = byId(id)
      b.title = (active ? '退出全屏' : '进入全屏') + '（Z）'
      b.setAttribute('aria-label', b.title)
      b.setAttribute('aria-pressed', String(active))
      paint(b.querySelector('i')!, active ? 'shrink' : 'full')
    }
    byId('fullscreen').querySelector('span')!.textContent = active ? '退出全屏' : '全屏模式'
    requestAnimationFrame(resize)
  }
  document.addEventListener('fullscreenchange', update)
  document.addEventListener('webkitfullscreenchange', update)
  update()
  return async () => {
    try {
      if (full()) {
        if (doc.exitFullscreen) await doc.exitFullscreen()
        else await doc.webkitExitFullscreen?.()
      } else if (root.requestFullscreen) await root.requestFullscreen()
      else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen()
      else tip('当前窗口不支持全屏，可在电脑浏览器使用 F11')
    } catch {
      tip('浏览器未允许全屏，请在独立窗口打开游戏')
    }
  }
}
