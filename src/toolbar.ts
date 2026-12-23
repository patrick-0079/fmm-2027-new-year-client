import { byId } from './input.ts'
import './toolbar.css'

// Keep a single button for each command, including activities added by a host.
// Moving the original button preserves focus semantics, labels and handlers.
export function toolbar() {
  const strip = byId('tool-strip')
  const row = byId('hud-tools')
  const pop = byId('tool-popover')
  const more = byId('more-tools')
  const menu = byId('menu')
  const priority = ['bag', 'dress-up', 'map']
  function collapse() {
    if (pop.hidden) return false
    pop.hidden = true
    more.setAttribute('aria-expanded', 'false')
    return true
  }
  more.onclick = () => {
    if (collapse()) return
    pop.hidden = false
    more.setAttribute('aria-expanded', 'true')
  }
  strip.addEventListener('click', (e) => {
    if (e.target instanceof Element && !more.contains(e.target)) collapse()
  })
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target instanceof Element && !strip.contains(e.target)) collapse()
    },
    true
  )
  const observer = new MutationObserver(layout)
  function layout() {
    const width = strip.clientWidth
    if (!width) return
    const gap = parseFloat(getComputedStyle(strip).columnGap)
    const slots = Math.max(0, Math.floor((width + gap + 0.1) / (menu.offsetWidth + gap)) - 1)
    const buttons = [...row.children, ...pop.children] as HTMLElement[]
    const rank = (b: HTMLElement) => {
      const i = priority.indexOf(b.id)
      return i < 0 ? Number(b.dataset.priority ?? 10) : i
    }
    buttons.sort((a, b) => rank(a) - rank(b))
    const visible = buttons.filter((b) => !b.hidden)
    const overflow = visible.length > slots
    const n = overflow ? Math.max(0, slots - 1) : slots
    const first = visible.slice(0, n)
    const rest = buttons.filter((b) => !first.includes(b))
    observer.disconnect()
    const arrange = (container: HTMLElement, items: HTMLElement[]) => {
      for (const [i, button] of items.entries()) {
        if (container.children[i] !== button) container.insertBefore(button, container.children[i] ?? null)
      }
    }
    arrange(row, first)
    arrange(pop, rest)
    more.hidden = !overflow
    if (!overflow) collapse()
    for (const parent of [row, pop])
      observer.observe(parent, { childList: true, subtree: true, attributeFilter: ['hidden'] })
  }
  const resize = new ResizeObserver(layout)
  resize.observe(strip)
  resize.observe(menu)
  layout()
  return collapse
}
