// A second finger (e.g. while holding the joystick) may never produce a
// click. Activate on touch-down, keeping native mouse and keyboard clicks.
export function bindPress(button: HTMLButtonElement, action: () => void) {
  let direct = false
  button.addEventListener('pointerdown', (event) => {
    direct = event.pointerType === 'touch' || event.pointerType === 'pen'
    if (!direct || event.button !== 0 || button.disabled) return
    event.preventDefault()
    action()
  })
  button.addEventListener('click', (event) => {
    // Some browsers still dispatch a compatibility click for the first
    // finger. Keyboard and assistive clicks have no pointer or click count.
    if (direct && (event.detail || event.pointerType)) return
    action()
  })
}
