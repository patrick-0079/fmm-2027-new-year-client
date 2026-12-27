import { gameKeys } from './keyboard.ts'
import { command, textInput } from './bindings.ts'
import { neutral } from './game.ts'
import { bindPress } from './press.ts'
import { getHost } from './host.ts'
import { clamp } from './rules.ts'

export const byId = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E
export function bindControls(
  canvas: HTMLCanvasElement,
  panel: HTMLDialogElement,
  run: (code: string) => void,
  tip: (msg: string, duration?: number) => void,
  camera: () => boolean
) {
  const held = new Set<string>()
  const stick = byId('joystick'),
    knob = byId('knob'),
    jumpButton = byId('jump')
  const axis = { x: 0, y: 0 }
  let sneak = false,
    freeLook = false,
    needAnchor = false,
    pending = false,
    quiet = false,
    restore = false,
    unlocking = false,
    lastWheel = 0
  const aiming = () => (!unlocking && document.pointerLockElement === canvas) || freeLook
  let overlay = false
  const menu = () => panel.open || overlay || document.getElementById('debug')?.hidden === false
  // The browser does not expose its gesture preference. Warn on a risky
  // hold or drag, including relative motion while the pointer is locked.
  let warned = getHost()?.native === true
  let right: { x: number; y: number; timer: number } | undefined
  function endRight() {
    if (right) clearTimeout(right.timer)
    right = undefined
  }
  function warnGesture() {
    if (!right) return
    endRight()
    if (panel.open || document.hidden) return
    warned = true
    tip('右键拖动可能触发浏览器手势，甚至关闭标签页。请点按右键，或按 Q 使用道具。', 6800)
  }
  const sight = () => document.body.classList.toggle('aiming', aiming())
  function unlock() {
    pending = freeLook = false
    if (!unlocking && document.pointerLockElement === canvas) {
      unlocking = true
      document.exitPointerLock()
    }
    sight()
  }
  function fallback() {
    if (!pending || menu() || document.hidden || document.pointerLockElement) return
    pending = false
    freeLook = true
    sight()
    if (!quiet) tip('未能锁定鼠标。按 ~ 释放，也可以拖动画面或用方向键')
  }
  function lock(fromPointer = false, silent = false) {
    if (menu() || document.hidden || aiming() || pending) return
    if (unlocking) {
      restore = true
      return
    }
    quiet = silent
    pending = true
    needAnchor = !fromPointer
    if (!canvas.requestPointerLock) {
      fallback()
      return
    }
    try {
      canvas.requestPointerLock()?.catch(fallback)
    } catch {
      fallback()
    }
  }
  let dx = 0,
    dy = 0,
    jump = false
  let stickId = -1,
    lookId = -1,
    px = 0,
    py = 0,
    drag = 0
  const hasTouch = () => matchMedia('(pointer: coarse)').matches
  function touch(active: boolean) {
    document.body.classList.toggle('touch', active)
    stick.hidden = jumpButton.hidden = !active
  }
  touch(hasTouch())
  // A keyboard shortcut may have hidden movement controls. A tap on a HUD
  // button should restore them without requiring a second tap on the world.
  // Wait for click so changing the layout cannot move a target mid-press.
  window.addEventListener(
    'click',
    (event) => {
      if (stick.hidden && event instanceof PointerEvent && event.pointerType === 'touch') touch(true)
    },
    true
  )
  window.addEventListener(
    'keydown',
    (e) => {
      // An IME or a physical keyboard used to edit a field is not a switch
      // away from the on-screen movement controls.
      if (!textInput(e) && !e.ctrlKey && !e.altKey && !e.metaKey && stickId === -1 && !stick.hidden)
        touch(false)
    },
    true
  )
  function clearMotion() {
    endRight()
    sneak = false
    held.clear()
    axis.x = axis.y = dx = dy = 0
    jump = false
    stickId = lookId = -1
    knob.style.transform = ''
  }
  function release() {
    restore = false
    clearMotion()
    unlock()
  }
  // Keep the original intent across nested pages. Only a return to the
  // world from a user action can reacquire the pointer, never tab focus.
  function suspend() {
    restore ||= aiming() || pending
    clearMotion()
    unlock()
  }
  function resume() {
    if (!restore || menu() || unlocking) return
    restore = false
    if (!document.hidden && document.hasFocus() && !document.body.classList.contains('touch'))
      lock(false, true)
  }
  const motions = [
    'KeyW',
    'KeyS',
    'KeyA',
    'KeyD',
    'ShiftLeft',
    'ShiftRight',
    'ControlLeft',
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Space',
  ]
  window.addEventListener('keydown', (e) => {
    if (
      overlay ||
      e.defaultPrevented ||
      e.metaKey ||
      e.altKey ||
      e.isComposing ||
      e.keyCode === 229 ||
      !byId('boot').hidden
    )
      return
    if (panel.open || textInput(e)) return
    const code = command(e, camera() ? 'camera' : 'play')
    // Only combine a held crouch key with motion. Leave Ctrl shortcuts in forms alone.
    if (e.ctrlKey && code !== 'ControlLeft' && (!held.has('ControlLeft') || !motions.includes(code))) return
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
    if (code === 'Space' && e.target instanceof HTMLButtonElement) return
    if (motions.includes(code)) {
      e.preventDefault()
      if (e.repeat && !held.has(code)) return
      if (code === 'Space' && !e.repeat) jump = true
      held.add(code)
    }
    if (gameKeys.has(code)) {
      if (e.repeat) {
        e.preventDefault()
        return
      }
      if (code === 'Backquote') {
        e.preventDefault()
        if (aiming() || pending) release()
        else {
          canvas.focus({ preventScroll: true })
          lock()
        }
        return
      }
      if (code === 'KeyC') {
        e.preventDefault()
        sneak = !sneak
        return
      }
      e.preventDefault()
      run(code)
    }
  })
  window.addEventListener('keyup', (e) => held.delete(command(e, camera() ? 'camera' : 'play')))
  // A modal outside our own menus can take focus while a key or pointer
  // is still held. Don't keep walking or looking behind the dialog.
  window.addEventListener('focusin', (e) => {
    if (!menu() && e.target instanceof Element && e.target.closest('dialog:modal')) release()
  })
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', release)
  document.addEventListener('pointerlockchange', () => {
    lookId = -1
    dx = dy = 0
    const active = document.pointerLockElement === canvas
    if (!active && unlocking) {
      unlocking = false
      resume()
    }
    if (active) {
      const requested = pending || freeLook
      pending = freeLook = false
      if (!requested || menu() || document.hidden) unlock()
      else if (!quiet)
        tip(camera() ? '左键 / Q 拍照 · 滚轮变焦 · ~ 释放鼠标' : '左键 / E 互动 · 右键 / Q 使用 · ~ 释放鼠标')
    }
    sight()
  })
  document.addEventListener('pointerlockerror', fallback)
  document.addEventListener('mouseup', (e) => {
    if (e.button === 2) endRight()
  })
  canvas.addEventListener('pointercancel', endRight)
  document.addEventListener('mousemove', (e) => {
    if (right) {
      if (!(e.buttons & 2)) endRight()
      else {
        const locked = document.pointerLockElement === canvas
        if (locked) {
          right.x += e.movementX
          right.y += e.movementY
        }
        const distance = locked
          ? Math.hypot(right.x, right.y)
          : Math.hypot(e.clientX - right.x, e.clientY - right.y)
        if (distance >= 8) warnGesture()
      }
    }
    if (!aiming() || panel.open) return
    // Without pointer lock some embedded browsers omit movementX/Y.
    // A keyboard lock has no initial mouse position. Wait for the first
    // absolute coordinate instead of turning the camera from (0, 0).
    if (freeLook) {
      if (!needAnchor) {
        dx += e.clientX - px
        dy += e.clientY - py
      }
      needAnchor = false
      px = e.clientX
      py = e.clientY
    } else {
      dx += e.movementX || 0
      dy += e.movementY || 0
    }
  })
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('mousedown', (e) => {
    if (
      panel.open ||
      overlay ||
      e.button === 1 ||
      (e as MouseEvent & { sourceCapabilities?: { firesTouchEvents: boolean } }).sourceCapabilities
        ?.firesTouchEvents
    )
      return
    canvas.focus({ preventScroll: true })
    if (e.button === 2) {
      e.preventDefault()
      if (!warned && !right) {
        const locked = document.pointerLockElement === canvas
        right = {
          x: locked ? 0 : e.clientX,
          y: locked ? 0 : e.clientY,
          timer: window.setTimeout(warnGesture, 350),
        }
      }
      run('Use')
    } else if (e.button === 0 && aiming()) run('MousePrimary')
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (panel.open || overlay || e.ctrlKey || !e.deltaY) return
      e.preventDefault()
      if (performance.now() - lastWheel < 75) return
      lastWheel = performance.now()
      run(e.deltaY > 0 ? 'Next' : 'Prev')
    },
    { passive: false }
  )
  canvas.addEventListener('pointerdown', (e) => {
    if (panel.open || overlay || aiming() || lookId !== -1 || e.button !== 0) return
    if (e.pointerType === 'mouse' && stickId === -1) touch(false)
    if (e.pointerType !== 'mouse') {
      touch(true)
      if (stick.hasAttribute('data-positioned')) {
        const rect = stick.getBoundingClientRect()
        // Leave a little space for a thumb that just missed the stick,
        // including after the player moved it to the other side.
        if (
          Math.hypot(e.clientX - rect.x - rect.width / 2, e.clientY - rect.y - rect.height / 2) <
          rect.width / 2 + 10
        )
          return
      } else if (e.clientX < innerWidth * 0.37 && e.clientY > innerHeight * 0.51) return
    }
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(e.pointerId)
    lookId = e.pointerId
    px = e.clientX
    py = e.clientY
    drag = 0
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId || aiming()) return
    const x = e.clientX - px,
      y = e.clientY - py,
      factor = e.pointerType === 'mouse' ? 1 : 1.62
    dx += x * factor
    dy += y * factor
    drag += Math.abs(x) + Math.abs(y)
    px = e.clientX
    py = e.clientY
  })
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== lookId) return
    lookId = -1
    if (e.pointerType === 'mouse' && e.button === 0 && drag < 4) {
      px = e.clientX
      py = e.clientY
      run('MousePrimary')
      lock(true)
    } else if (e.pointerType === 'touch' && drag < 5) run('MousePrimary')
  })
  canvas.addEventListener('lostpointercapture', (e) => {
    if (e.pointerId === lookId) lookId = -1
  })
  function joystick(e: PointerEvent) {
    const r = stick.getBoundingClientRect()
    const x = e.clientX - (r.x + r.width / 2),
      y = e.clientY - (r.y + r.height / 2)
    const radius = stick.hasAttribute('data-positioned') ? r.width * 0.31 : 43
    const scale = Math.max(radius, Math.hypot(x, y))
    axis.x = x / scale
    axis.y = y / scale
    const travel = stick.hasAttribute('data-positioned') ? radius : 42
    knob.style.transform = 'translate(' + axis.x * travel + 'px,' + axis.y * travel + 'px)'
  }
  stick.addEventListener('pointerdown', (e) => {
    if (stickId !== -1) return
    stickId = e.pointerId
    stick.setPointerCapture(e.pointerId)
    joystick(e)
  })
  stick.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) joystick(e)
  })
  function releaseStick(e: PointerEvent) {
    if (e.pointerId === stickId) {
      axis.x = axis.y = 0
      knob.style.transform = ''
      stickId = -1
    }
  }
  stick.addEventListener('pointerup', releaseStick)
  stick.addEventListener('pointercancel', releaseStick)
  stick.addEventListener('lostpointercapture', releaseStick)
  jumpButton.addEventListener('pointerdown', () => {
    jump = true
  })
  bindPress(byId('crouch'), () => {
    sneak = !sneak
  })
  bindPress(byId('use'), () => run('Use'))
  return {
    release,
    overlay(paused: boolean) {
      if (paused === overlay) return
      overlay = paused
      if (paused) suspend()
      else resume()
    },
    clearMotion,
    suspend,
    resume,
    lock,
    aiming,
    read(dt: number, sensitivity: number) {
      if (panel.open || overlay) return neutral()
      const k = (code: string) => Number(held.has(code))
      const input = {
        forward: clamp(k('KeyW') - k('KeyS') - axis.y, -1, 1),
        right: clamp(k('KeyD') - k('KeyA') + axis.x, -1, 1),
        crouch: sneak || held.has('ControlLeft'),
        lookX: dx * sensitivity * 0.00283 + (k('ArrowRight') - k('ArrowLeft')) * 1.971 * dt,
        lookY: dy * sensitivity * 0.00252 + (k('ArrowDown') - k('ArrowUp')) * 1.59 * dt,
        sprint: held.has('ShiftLeft') || held.has('ShiftRight') || Math.hypot(axis.x, axis.y) > 0.958,
        jump,
      }
      jump = false
      dx = dy = 0
      return input
    },
  }
}
