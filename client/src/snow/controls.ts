import { command, isRebinding, textInput } from '../../../src/bindings.ts'
import { clamp, wrap } from './motion.ts'
const keys: Readonly<Record<string, number>> = {
  KeyW: 1,
  KeyS: 2,
  KeyA: 4,
  KeyD: 8,
  ShiftLeft: 16,
  ControlLeft: 32,
}
type Commands = {
  quit: () => void
  stats: (show: boolean) => void
  volume: () => void
  shot: () => void
  sensitivity: () => number
}

export class SnowControls {
  yaw = 0
  pitch = -0.02
  first = false
  private stop = new AbortController()
  private held = new Set<string>()
  private edges = 0
  private pad = 0
  private sneak = false
  private stickId = -1
  private aimId = -1
  private distance = 0
  private x = 0
  private y = 0
  private arena: HTMLElement
  private knob: HTMLElement
  private cb: Commands
  private paused = false
  private captured = false
  private restore = false
  private setAim(aiming: boolean) {
    this.arena.classList.toggle('ice-tracking', aiming)
  }
  private lock() {
    if (
      this.paused ||
      this.stop.signal.aborted ||
      document.hidden ||
      this.arena.classList.contains('ice-touch')
    )
      return
    this.setAim(true)
    if (document.pointerLockElement === this.arena) return
    try {
      // Browsers may deny a delayed lock (e.g. on reconnect). Keep the
      // cursor hidden and retry on the next click inside the game.
      this.arena.requestPointerLock?.()?.catch(() => {})
    } catch {
      /* pointer motion fallback */
    }
  }
  private unlock() {
    this.setAim(false)
    if (document.pointerLockElement === this.arena) document.exitPointerLock()
  }
  private release = () => {
    this.held.clear()
    this.pad = this.edges = 0
    this.stickId = this.aimId = -1
    this.sneak = false
    this.knob.style.transform = ''
    this.cb.stats(false)
    this.unlock()
  }
  private keyboard = (e: KeyboardEvent) => {
    if (
      document.querySelector('.winter-book[open]') ||
      e.altKey ||
      e.metaKey ||
      e.isComposing ||
      textInput(e) ||
      isRebinding() ||
      e.defaultPrevented
    )
      return
    const key = command(e, 'fight')
    if (e.ctrlKey && key !== 'ControlLeft' && (!this.held.has('ControlLeft') || !keys[key])) return
    if (this.paused && key !== 'KeyX' && key !== 'KeyM') return
    if (
      !keys[key] &&
      !key.startsWith('Arrow') &&
      !['Tab', 'KeyC', 'Space', 'KeyQ', 'KeyM', 'KeyV', 'KeyX', 'Backquote'].includes(key)
    )
      return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (e.repeat) return
    if (key === 'KeyX') {
      this.cb.quit()
      return
    }
    if (key === 'KeyM') {
      this.cb.volume()
      return
    }
    this.held.add(key)
    if (key === 'KeyC') this.sneak = !this.sneak
    if (key === 'Space') this.edges |= 64
    if (key === 'Tab') this.cb.stats(true)
    if (key === 'KeyV') this.first = !this.first
    if (key === 'KeyQ') this.cb.shot()
    if (key === 'Backquote') {
      if (this.arena.classList.contains('ice-tracking')) this.unlock()
      else this.lock()
    }
  }
  private look(dx: number, dy: number, factor = 1) {
    const gain = this.cb.sensitivity() * factor
    this.yaw = wrap(this.yaw + dx * 0.00283 * gain)
    this.pitch = clamp(this.pitch - dy * 0.00252 * gain, -0.97, 1.03)
  }
  constructor(arena: HTMLElement, cb: Commands) {
    this.cb = cb
    this.arena = arena
    const signal = this.stop.signal
    const pad = arena.querySelector<HTMLElement>('.ice-stick')!
    this.knob = pad.querySelector('i')!
    window.addEventListener('keydown', this.keyboard, { capture: true, signal })
    window.addEventListener(
      'keyup',
      (e) => {
        const key = command(e, 'fight')
        this.held.delete(key)
        if (key === 'Tab') this.cb.stats(false)
      },
      { capture: true, signal }
    )
    window.addEventListener('blur', this.release, { signal })
    document.addEventListener('fmm-screen-notice', this.release, { signal })
    document.addEventListener('visibilitychange', this.release, { signal })
    document.addEventListener(
      'pointerlockchange',
      () => {
        const active = document.pointerLockElement === arena
        if (active && (this.paused || !arena.classList.contains('ice-tracking'))) this.unlock()
        if (!active && this.captured) this.setAim(false)
        this.captured = active
      },
      { signal }
    )
    arena.tabIndex = -1
    arena.focus({ preventScroll: true })
    if (matchMedia('(pointer:fine)').matches) this.lock()
    arena.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    const joystick = (e: PointerEvent) => {
      const r = pad.getBoundingClientRect()
      const x = e.clientX - r.x - r.width / 2,
        y = e.clientY - r.y - r.height / 2,
        len = Math.hypot(x, y)
      const scale = r.width / 112
      const d = Math.max(1, len / (36 * scale))
      this.knob.style.transform = 'translate(' + x / d + 'px,' + y / d + 'px)'
      this.pad = len > 39 * scale ? 16 : 0
      if (Math.abs(x) > Math.max(6 * scale, len * 0.38)) this.pad |= x < 0 ? 4 : 8
      if (Math.abs(y) > Math.max(6 * scale, len * 0.38)) this.pad |= y < 0 ? 1 : 2
    }
    arena.addEventListener(
      'pointerdown',
      (e) => {
        const target = e.target as Element
        if (this.paused || target.closest('button')) return
        if (e.pointerType === 'touch') arena.classList.add('ice-touch')
        else if (e.pointerType === 'mouse') arena.classList.remove('ice-touch')
        e.preventDefault()
        if (target.closest('.ice-stick') && this.stickId === -1) {
          this.stickId = e.pointerId
          pad.setPointerCapture(e.pointerId)
          joystick(e)
          return
        }
        if (e.pointerType === 'mouse' && (e.button === 0 || e.button === 2)) {
          if (document.pointerLockElement !== arena) this.lock()
          this.cb.shot()
          return
        }
        if (this.aimId !== -1 || e.button !== 0) return
        this.aimId = e.pointerId
        this.x = e.clientX
        this.y = e.clientY
        this.distance = 0
        arena.setPointerCapture(e.pointerId)
      },
      { signal }
    )
    arena.addEventListener(
      'pointermove',
      (e) => {
        if (this.paused || document.pointerLockElement === arena) return
        if (e.pointerType === 'mouse' && arena.classList.contains('ice-tracking')) {
          this.look(e.movementX, e.movementY)
          return
        }
        if (e.pointerId === this.stickId) joystick(e)
        else if (e.pointerId === this.aimId) {
          const dx = e.clientX - this.x,
            dy = e.clientY - this.y
          this.x = e.clientX
          this.y = e.clientY
          this.distance += Math.abs(dx) + Math.abs(dy)
          this.look(dx, dy, e.pointerType === 'mouse' ? 1 : 1.54)
        }
      },
      { signal }
    )
    document.addEventListener(
      'mousemove',
      (e) => {
        if (!this.paused && document.pointerLockElement === arena) this.look(e.movementX, e.movementY)
      },
      { signal }
    )
    const finish = (e: PointerEvent) => {
      if (this.stickId === e.pointerId) {
        this.stickId = -1
        this.pad = 0
        this.knob.style.transform = ''
      }
      if (this.aimId === e.pointerId) {
        this.aimId = -1
        if (!this.paused && e.type === 'pointerup' && this.distance < 5) this.cb.shot()
      }
    }
    arena.addEventListener('pointerup', finish, { signal })
    arena.addEventListener('pointercancel', finish, { signal })
    arena.addEventListener('lostpointercapture', finish, { signal })
  }
  get flags() {
    if (this.paused) return 0
    let flags = this.pad | this.edges | (this.sneak ? 32 : 0)
    for (const key of this.held) flags |= keys[key] ?? 0
    return flags
  }
  tick(dt: number) {
    const k = (s: string) => +this.held.has(s)
    this.yaw = wrap(this.yaw + (k('ArrowRight') - k('ArrowLeft')) * 1.8 * dt)
    this.pitch = clamp(this.pitch + (k('ArrowUp') - k('ArrowDown')) * 1.27 * dt, -0.97, 1.03)
  }
  consume() {
    this.edges = 0
  }
  jump() {
    if (!this.paused) this.edges |= 64
  }
  crouch() {
    if (!this.paused) this.sneak = !this.sneak
  }
  pause(value: boolean) {
    this.paused = value
    if (value) {
      this.restore = this.arena.classList.contains('ice-tracking')
      this.release()
    } else {
      this.arena.focus({ preventScroll: true })
      if (this.restore) this.lock()
    }
  }
  dispose() {
    this.stop.abort()
    this.release()
  }
}
