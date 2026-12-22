// Match the solo game's landscape tablet controls. Keyboard and pointer
// listeners stay local to this scene and detach on the switch to solo.
export function touchPad(signal: AbortSignal, enabled: () => boolean, jump: () => void) {
  const stick = document.getElementById('pad')!
  const knob = stick.querySelector('span')!
  const crouch = document.getElementById('crouch')!
  const controls = document.getElementById('touch')!
  const reveal = (e: PointerEvent) => {
    if (e.pointerType === 'touch') controls.hidden = false
  }
  controls.hidden = !matchMedia('(pointer: coarse)').matches
  window.addEventListener('pointerdown', reveal, { signal })
  let pointer: number | undefined,
    x = 0,
    y = 0,
    crouching = false
  function release() {
    if (pointer !== undefined && stick.hasPointerCapture(pointer)) stick.releasePointerCapture(pointer)
    pointer = undefined
    x = y = 0
    knob.style.transform = ''
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== pointer) return
    e.preventDefault()
    const box = stick.getBoundingClientRect()
    const r = box.width * 0.34
    const dx = (e.clientX - box.left - box.width / 2) / r
    const dy = (e.clientY - box.top - box.height / 2) / r
    const length = Math.hypot(dx, dy)
    const reach = length < 0.12 ? 0 : 1 / Math.max(length, 1)
    x = dx * reach
    y = dy * reach
    knob.style.transform = 'translate(' + x * r + 'px,' + y * r + 'px)'
  }
  stick.addEventListener(
    'pointerdown',
    (e) => {
      if (pointer !== undefined || !enabled()) return
      pointer = e.pointerId
      stick.setPointerCapture(pointer)
      move(e)
    },
    { signal }
  )
  stick.addEventListener('pointermove', move, { signal })
  for (const type of ['lostpointercapture', 'pointerup', 'pointercancel'] as const) {
    stick.addEventListener(
      type,
      (e) => {
        if (e.pointerId === pointer) release()
      },
      { signal }
    )
  }
  document.getElementById('jump')!.addEventListener(
    'pointerdown',
    (e) => {
      e.preventDefault()
      if (enabled()) jump()
    },
    { signal }
  )
  function duck(on: boolean) {
    crouching = on
    crouch.setAttribute('aria-pressed', String(on))
  }
  crouch.addEventListener(
    'click',
    () => {
      if (enabled()) duck(!crouching)
    },
    { signal }
  )
  return {
    clear() {
      release()
      duck(false)
    },
    read() {
      return { right: x, forward: -y, sprint: Math.hypot(x, y) > 0.89, crouching }
    },
  }
}
