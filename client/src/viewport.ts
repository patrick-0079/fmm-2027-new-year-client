import { deviceNotice } from '../../src/rules.ts'
import './viewport.css'

// Cover the game without changing a server seat, activity or game clock.
export function screenNotice(suspend: () => undefined | (() => void)) {
  const notice = document.createElement('dialog')
  notice.id = 'screen-shape'
  notice.setAttribute('aria-labelledby', 'shape-title')
  notice.setAttribute('aria-describedby', 'shape-detail')
  notice.innerHTML = `<div class="shape-picture" aria-hidden="true">
   <svg viewBox="0 0 102 84" fill="none" stroke-linejoin="round" stroke-linecap="round">
    <g class="shape-device"><rect x="15" y="24" width="72" height="43" rx="8" fill="#282346" stroke="#ffdea0" stroke-width="3.2"/>
    <path d="M22 32H75V59H22Z" fill="#595386"/><path fill="#b9e6ec" d="M22 52h9v-5h6v-6h6v6h6v5h8v-5h6v-6h5v-5h7v23H22Z"/>
    <path fill="#ffc6cb" d="M49 36h4v-4h5v4h4v4h-4v4h-5v-4h-4Z"/><path d="M81 43v5" stroke="#ffdea0" stroke-width="3"/></g>
    <g stroke="#ffce74" stroke-width="3"><path d="M25 18Q47 -1 75 15M72 6l4 10-11 1"/><path d="M5 52h6M8 49v6M91 32h7m-3-4v8"/></g>
   </svg></div>
   <h2 id="shape-title"></h2><p id="shape-detail"></p>
   <button type="button">继续使用当前窗口</button>`
  document.body.append(notice)
  const title = notice.querySelector('h2')!,
    detail = notice.querySelector('p')!,
    ok = notice.querySelector('button')!
  let dismissed = '',
    release: (() => void) | undefined
  function close() {
    if (notice.open) notice.close()
    release?.()
    release = undefined
  }
  function refresh() {
    // A landscape keyboard can leave only a narrow strip of the page. Opening a
    // modal there steals input focus and starts a resize / focus loop.
    // A touch-capable laptop can still have a mouse as its primary pointer.
    const keyboard =
      matchMedia('(pointer: coarse)').matches &&
      innerWidth > innerHeight &&
      (document.activeElement?.matches('input:not([type=checkbox]), textarea, [contenteditable=true]') ||
        (document.body.classList.contains('at-door') &&
          innerHeight < 0.8 * Math.min(screen.height, screen.width)))
    const kind = keyboard
      ? ''
      : innerWidth <= innerHeight
        ? 'portrait'
        : deviceNotice(innerWidth, innerHeight, false, false)
    if (kind !== dismissed) dismissed = ''
    if (!kind || kind === dismissed) {
      close()
      return
    }
    const upright = kind === 'portrait'
    const titleText = upright ? '请横屏游玩' : kind === 'wide' ? '窗口偏宽' : '窗口偏窄'
    const body = upright
      ? '请旋转设备或拉宽窗口\n画面会自动恢复'
      : (kind === 'wide' ? '请增加窗口高度' : '请拉宽窗口') + '，建议使用 16 ∶ 9 的画面比例。'
    notice.dataset.shape = kind
    title.textContent = titleText
    detail.textContent = body
    ok.hidden = upright
    if (!notice.open) {
      release = suspend()
      document.dispatchEvent(new Event('fmm-screen-notice'))
      if (document.pointerLockElement) document.exitPointerLock()
      notice.showModal()
    }
  }
  ok.onclick = () => {
    dismissed = notice.dataset.shape!
    close()
  }
  notice.oncancel = (e) => e.preventDefault()
  window.addEventListener(
    'keydown',
    (e) => {
      if (!notice.open || document.querySelector('#arc-vote[open]')) return
      // Leave browser shortcuts, rotation and the focused notice button available.
      e.stopImmediatePropagation()
    },
    true
  )
  window.addEventListener('resize', refresh)
  refresh()
}
