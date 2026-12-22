import type { Game } from '../.engine/src/game.ts'
import { get } from './bag.ts'

// Only copy the drawn WebGL canvas, never the DOM, player list or login details.
// A shared device must not expose another account's gallery.
export function photo(
  canvas: HTMLCanvasElement,
  g: Game,
  tip: (text: string) => void,
  shutter: () => void,
  pause: (yes: boolean) => void,
  signal: AbortSignal
) {
  const dialog = get<HTMLDialogElement>('photo')
  const preview = get<HTMLImageElement>('previewPhoto')
  const save = get<HTMLAnchorElement>('savePhoto')
  const toggle = get('selfie')
  let handle = ''
  let busy = false
  let request = 0
  function clear() {
    if (handle) URL.revokeObjectURL(handle)
    handle = ''
    preview.removeAttribute('src')
    save.removeAttribute('href')
  }
  function release() {
    clear()
    if (signal.aborted || get('hud').hidden) return
    pause(false)
    canvas.focus({ preventScroll: true })
  }
  get('closePhoto').onclick = () => dialog.close()
  dialog.addEventListener('close', release, { signal })
  function setSelfie(yes: boolean) {
    g.selfie = yes
    toggle.setAttribute('aria-pressed', String(yes))
    toggle.querySelector('span')!.textContent = yes ? '退出自拍' : '自拍'
    if (yes) g.distance = 2.82
  }
  function reset() {
    if (g.selfie) setSelfie(false)
    request++
    busy = false
    g.takingPhoto = false
    if (dialog.open) dialog.close()
    clear()
  }
  signal.addEventListener('abort', reset, { once: true })
  return {
    reset,
    get open() {
      return dialog.open
    },
    selfie() {
      if (g.pack.hand === 'camera') setSelfie(!g.selfie)
    },
    shoot() {
      if (g.pack.hand === 'camera' && !busy && !dialog.open) g.takingPhoto = true
    },
    finishFrame(now: number) {
      if (!g.takingPhoto) return
      g.takingPhoto = false
      if (g.selfie && (!g.hero.root.visible || g.distance < 1.463)) return tip('离墙稍远一点，再试试自拍吧')
      shutter()
      busy = true
      const at = ++request
      const done = (blob: Blob | null) => {
        if (at !== request) return
        request++
        busy = false
        window.clearTimeout(timeout)
        if (!blob?.size) return tip('照片未能保存，请再试一次。')
        if (document.querySelector('dialog[open]')) return tip('请关闭面板后再拍照')
        handle = URL.createObjectURL(blob)
        preview.src = save.href = handle
        save.download = '跨年合影-' + new Date(now).toISOString().replace(/[:.]/g, '-') + '.png'
        pause(true)
        dialog.showModal()
      }
      const timeout = window.setTimeout(() => done(null), 8000)
      try {
        canvas.toBlob(done, 'image/png')
      } catch {
        done(null)
      }
    },
  }
}
