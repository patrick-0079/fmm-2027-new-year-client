import { getHost } from './host.ts'
import { titleFor } from './bindings.ts'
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
  const screen = getHost()?.screen
  const full = () => screen?.fullscreen() ?? !!(doc.fullscreenElement || doc.webkitFullscreenElement)
  function update() {
    const active = full()
    const b = byId('full')
    titleFor(b, active ? '退出全屏' : '进入全屏', 'KeyZ')
    b.setAttribute('aria-label', b.title)
    b.setAttribute('aria-pressed', String(active))
    paint(b.querySelector('i')!, active ? 'shrink' : 'full')
    requestAnimationFrame(resize)
  }
  screen?.changed(update)
  document.addEventListener('fullscreenchange', update)
  document.addEventListener('webkitfullscreenchange', update)
  update()
  return async () => {
    try {
      if (screen) return await screen.toggle()
      if (full()) {
        if (doc.exitFullscreen) await doc.exitFullscreen()
        else await doc.webkitExitFullscreen?.()
      } else if (root.requestFullscreen) await root.requestFullscreen()
      else if (root.webkitRequestFullscreen) await root.webkitRequestFullscreen()
      else tip('当前窗口不支持全屏，可在电脑浏览器使用 F11')
    } catch {
      tip(getHost()?.native ? '未能切换全屏，请重试' : '浏览器未允许全屏，请在独立窗口打开游戏')
    }
  }
}
