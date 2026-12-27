import { defaults, Keymap, label, physicalKey, type Binding } from './core/bindings.ts'
import { getHost } from './host.ts'
import { load, save } from './journal.ts'
import './bindings.css'

function restore(actions: Binding[]) {
  if (getHost()?.savePhoto)
    actions = actions.map((action) => (action.id === 'download' ? { ...action, name: '导出照片' } : action))
  try {
    return new Keymap(actions, JSON.parse(load('controls', '{}')))
  } catch {
    return new Keymap(actions)
  }
}
export let keys = restore(defaults)
// Hosts register their own modes before starting the shared engine.
export function addBindings(extension: Binding[]) {
  keys = restore([...defaults, ...extension])
}
const listeners = new Set<() => void>()
export function onBindings(update: () => void) {
  listeners.add(update)
  return () => {
    listeners.delete(update)
  }
}
export function command(e: KeyboardEvent, scope = 'play') {
  return keys.command(physicalKey(e), scope)
}
export function keyName(original: string, scope = 'play') {
  return label(keys.code(original, scope))
}
export function textInput(e: KeyboardEvent) {
  const el = e.target
  return (
    e.isComposing ||
    e.keyCode === 229 ||
    (el instanceof HTMLElement &&
      (el.isContentEditable ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        (el instanceof HTMLInputElement && !['checkbox', 'range', 'button', 'submit'].includes(el.type))))
  )
}
const symbols: Record<string, string> = {
  "'": 'Quote',
  '~': 'Backquote',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '+': 'Equal',
  '−': 'Minus',
  空格: 'Space',
  Shift: 'ShiftLeft',
  Ctrl: 'ControlLeft',
  '↑': 'ArrowUp',
  '↓': 'ArrowDown',
  '←': 'ArrowLeft',
  '→': 'ArrowRight',
}
// Only apply to game-authored help, never to chat, nicknames or player text.
export function hints(text: string, scope = 'play') {
  return text.replace(
    /WASD|方向键|1–9|空格|(?<![A-Za-z0-9])(?:Shift|Ctrl|Home|End|PageUp|PageDown|Insert|[A-Z]|[~↑↓←→\[\]−+'])(?![a-zA-Z0-9])/gu,
    (token) => {
      const key = (code: string) => keyName(code, scope)
      if (token === '方向键') {
        const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
        return arrows.some((k) => keys.code(k, scope) !== k) ? arrows.map(key).join(' ') : token
      }
      if (token === 'WASD') {
        const movement = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(key)
        return movement.join('').length === 4 ? movement.join('') : movement.join(' ')
      }
      if (token === '1–9') {
        const slots = Array.from({ length: 9 }, (_, i) => key('Digit' + (i + 1)))
        return slots.join('') === '123456789' ? token : slots.join(' ')
      }
      return key(symbols[token] ?? (token.length === 1 ? 'Key' + token : token))
    }
  )
}
// In-world instructions follow the active controls. Keep the keyboard guide
// and the binding editor independent of the last input device.
export function playHints(text: string, scope = 'play') {
  if (!document.body.classList.contains('touch')) return hints(text, scope)
  return text
    .replaceAll('按数字键或滚轮选中物品', '点快捷栏选中物品')
    .replaceAll('按 Q 拍照', '点「拍」拍照')
    .replace(/按 Q(?: 或(?:点按)?右键)?|右键(?:或| \/ ) ?Q/g, '点「用」')
    .replace(/按 E|用?左键(?:或| \/ ) ?E/g, '点互动按钮')
    .replaceAll('按 U 架起相机', '点相机里的支架按钮')
    .replaceAll('按 V', '点视角按钮')
    .replaceAll('按 B', '点背包按钮')
    .replaceAll('按 G', '点地图按钮')
    .replaceAll('按 End', '点游园册按钮')
    .replaceAll('按 PageUp', '在背包中使用藏品')
    .replaceAll('按 PageDown', '在背包中召唤星鲸')
}
export function titleFor(button: HTMLElement, name: string, code: string, scope = 'play') {
  button.dataset.actionName = name
  const shortcut = keyName(code, scope)
  button.dataset.shortcut = shortcut
  button.title = name + '（' + shortcut + '）'
  button.setAttribute('aria-label', name)
}
let target: Binding | undefined
export const isRebinding = () => !!target
export function setupBindings() {
  const list = document.getElementById('bindings-list')!
  const status = document.getElementById('bindings-status')!
  const cancel = document.getElementById('bindings-cancel')!
  const reset = document.getElementById('bindings-reset')!
  const section = document.getElementById('bindings')!
  const panel = section.closest('dialog')!
  const buttons = new Map<Binding, HTMLButtonElement>()
  const message = (msg: string, error = false) => {
    status.classList.toggle('invalid', error)
    status.textContent = msg
  }
  function update() {
    cancel.hidden = !target
    for (const [b, btn] of buttons) {
      btn.setAttribute('aria-pressed', String(target === b))
      btn.querySelector('kbd')!.textContent = target === b ? '…' : label(keys.key(b))
      btn.classList.toggle('changed', keys.key(b) !== b.code)
    }
  }
  function stop() {
    target = undefined
    update()
    message('选择操作后按下新键，可在不同场景复用同一个键。')
  }
  function changed(msg: string) {
    const saved = save('controls', JSON.stringify(keys.saved()))
    stop()
    for (const update of listeners) update()
    message(msg + (saved ? ' · 已保存在本机' : ' · 无法保存到本机，仅本次有效'))
  }
  let group = ''
  for (const b of keys.actions) {
    if (b.group !== group) {
      const h = document.createElement('h3')
      h.textContent = group = b.group
      list.append(h)
    }
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.dataset.bind = b.id
    btn.append(b.name, document.createElement('kbd'))
    btn.onclick = () => {
      if (target === b) return stop()
      target = b
      message('为「' + b.name + '」按下新键')
      update()
    }
    list.append(btn)
    buttons.set(b, btn)
  }
  reset.onclick = () => {
    keys.reset()
    changed('已恢复默认键位')
  }
  cancel.onclick = stop
  panel.addEventListener('close', stop)
  window.addEventListener('blur', () => {
    if (target) stop()
  })
  window.addEventListener(
    'keydown',
    (e) => {
      if (!target || !panel.open || section.hidden) return
      e.stopImmediatePropagation()
      if (e.code === 'Escape') {
        stop()
        return
      }
      e.preventDefault()
      if (e.repeat || e.isComposing || e.keyCode === 229) return
      if ((e.ctrlKey && !(target.code === 'ControlLeft' && e.key === 'Control')) || e.metaKey || e.altKey)
        return message('请选择单键，不支持组合键', true)
      const code = physicalKey(e)
      if (keys.command(code, 'bindings') === 'KeyX' && target.id !== 'close') return stop()
      const err = keys.bind(target.id, code)
      if (err) return message(err, true)
      changed(target.name + '　' + label(code))
    },
    true
  )
  stop()
  return stop
}
