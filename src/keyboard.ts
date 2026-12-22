// The HUD and the game both use these bindings. The dialog also uses its
// visible data-key attributes when dispatching commands. No hidden shortcuts
// should activate a control on another page.
export const hudBindings: Record<string, string> = {
  bag: 'KeyB',
  'dress-up': 'KeyY',
  full: 'KeyZ',
  bell: 'KeyL',
  camera: 'KeyV',
  shutter: 'KeyP',
  selfie: 'KeyT',
  tripod: 'KeyU',
  timer: 'KeyN',
  'cancel-capture': 'KeyP',
  'open-photos': 'KeyK',
  'last-shot': 'KeyK',
  'equip-camera': 'KeyP',
  'open-keys': 'Slash',
  sound: 'KeyM',
  map: 'KeyG',
  menu: 'Tab',
  journal: 'KeyJ',
  action: 'KeyE',
}
export const gameKeys = new Set([
  ...Object.values(hudBindings),
  'KeyI',
  'KeyO',
  'KeyF',
  'KeyC',
  'KeyQ',
  'KeyH',
  'KeyX',
  'Backquote',
  'BracketLeft',
  'BracketRight',
  'Home',
  ...Array.from({ length: 9 }, (_, i) => 'Digit' + (i + 1)),
])

export function physicalKey(e: KeyboardEvent) {
  if (e.key === '~' || e.key === '～' || e.key === '`') return 'Backquote'
  if (e.code === 'NumpadEnter') return 'Enter'
  if (/^Numpad[1-9]$/.test(e.code) && /^[1-9]$/.test(e.key)) return 'Digit' + e.key
  if (e.key === '?' || e.key === '？' || e.key === '/') return 'Slash'
  if (e.code && e.code !== 'Unidentified') return e.code
  // Some external tablet keyboards report a key but no hardware code.
  if (/^[a-z]$/i.test(e.key)) return 'Key' + e.key.toUpperCase()
  if (/^[1-9]$/.test(e.key)) return 'Digit' + e.key
  const fallback: Record<string, string> = {
    ' ': 'Space',
    '[': 'BracketLeft',
    ']': 'BracketRight',
    Control: 'ControlLeft',
    Shift: 'ShiftLeft',
  }
  return fallback[e.key] ?? e.key
}

const labels: Record<string, string> = {
  Slash: '/',
  Delete: 'Del',
  'Control+Enter': 'Ctrl+Enter',
  'Shift+Enter': 'Shift+↵',
  ArrowLeft: '←',
  ArrowRight: '→',
}
export function keycap(button: HTMLElement, key: string) {
  const text = labels[key] ?? key.replace(/^(Key|Digit)/, '')
  const aria =
    key === 'Slash'
      ? '/ Shift+/'
      : key === 'KeyB'
        ? 'B I'
        : key === 'Tab'
          ? 'Tab O'
          : key.replace(/^(Key|Digit)/, '')
  button.setAttribute('aria-keyshortcuts', aria)
  let cap = button.querySelector('kbd')
  if (!cap) {
    cap = document.createElement('kbd')
    cap.textContent = text
    button.append(cap)
  }
  cap.setAttribute('aria-hidden', 'true')
}

const guide = [
  [
    '移动与互动',
    'crouch',
    [
      ['W A S D', '移动'],
      ['↑ ↓ ← →', '环顾四周'],
      ['Shift', '按住快跑'],
      ['空格', '跳跃'],
      ['C', '切换蹲姿，或按住 Ctrl'],
      ['左键 / E', '互动、拾取或起身'],
      ['X', '挥动右手'],
      ['右键 / Q', '使用或放置手中物品'],
      ['~', '锁定或释放鼠标'],
    ],
  ],
  [
    '散步与拍照',
    'lens',
    [
      ['B / I', '旅行背包'],
      ['G', '散步地图'],
      ['L', '信物与花海往返'],
      ['P', '拿相机、拍照或取消定时'],
      ['T', '自拍或切换支架取景'],
      ['U', '架设或收起三脚架'],
      ['N', '定时关 / 3 / 5 / 10 秒'],
      ['K', '本机相册'],
      ['Home', '回花拱门或离开花海'],
    ],
  ],
  [
    '视角与设置',
    'keys',
    [
      ['Tab / O', '打开设置，再按返回'],
      ['F', '返回或关闭消息'],
      ['V', '第一、第三人称'],
      ['M', '声音开关'],
      ['Z', '全屏开关'],
      ['H', '隐藏或显示界面'],
      ['/', '按键指南（也可按 ?）'],
      ['Tab', '菜单切换焦点'],
      ['Shift+Tab', '反向切换焦点'],
    ],
  ],
  [
    '背包与快捷栏',
    'bag',
    [
      ['1–9', '切换快捷格'],
      ['[  ]', '上一格、下一格'],
      ['↑ ↓ ← →', '背包选格'],
      ['空格', '拿起或放下，F 取消'],

      ['Enter / Q', '使用物品'],
      ['1–9', '背包内放入快捷格'],
      ['Shift+Enter', '快速转移'],
      ['A D', '旋转人物预览'],
      ['PgUp / PgDn', '背包翻页'],
    ],
  ],
  [
    '相册与手帐',
    'book',
    [
      ['← →', '上一张、下一张'],
      ['S', '下载照片'],
      ['Del', '删除，再按一次确认'],
      ['P', '返回拍照'],
      ['J', '跨年手帐'],
      ['U', '展开或收起旅途拾遗'],
      ['N', '重读贺卡'],
      ['J', '从贺卡返回手帐'],
      ['PgUp / PgDn', '面板上下翻页'],
    ],
  ],
  [
    '设置与邮局',
    'letter',
    [
      ['Y', '角色衣橱（1–6 分页）'],
      ['↑ ↓', '选择设置项'],
      ['← →', '调节数值或画质'],
      ['空格', '切换勾选'],
      ['Enter', '确认操作'],
      ['Tab', '从信纸移到邮票'],
      ['← → / 1–4', '选择邮票'],
      ['Ctrl+Enter', '投递贺卡'],
    ],
  ],
] as const

export function initKeycaps() {
  const root = document.getElementById('key-groups')!
  for (const [name, icon, rows] of guide) {
    const group = document.createElement('div')
    group.innerHTML =
      '<h3><i data-icon="' +
      icon +
      '"></i>' +
      name +
      '</h3>' +
      rows.map(([code, desc]) => '<p><kbd>' + code + '</kbd><span>' + desc + '</span></p>').join('')
    root.append(group)
  }
  for (const [id, code] of Object.entries(hudBindings)) keycap(document.getElementById(id)!, code)
  for (const el of document.querySelectorAll<HTMLElement>('[data-key]')) keycap(el, el.dataset.key!)
}

export function focusNext(root: HTMLElement, backward: boolean) {
  const items = [
    ...root.querySelectorAll<HTMLElement>('button,input,textarea,select,summary,[tabindex]'),
  ].filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length)
  if (!items.length) return
  const i = items.indexOf(document.activeElement as HTMLElement)
  const next = backward ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length
  items[next].focus()
}

export function focusPage(section: HTMLElement) {
  const selector: Record<string, string> = {
    options: '#quality [aria-pressed=true]',
    backpack: '.slot.picked',
    wardrobe: '#ensemble-list [tabindex="0"]',
    album: 'summary',
    'photo-page': '#continue-photo',
    'map-page': '#map-close',
    'bell-page': '#locate',
    mailbox: '#wish-text',
    'key-page': '#guide-return',
  }
  const target = section.querySelector<HTMLElement>(selector[section.id])
  const panel = section.closest('dialog')!
  panel.scrollTop = 0
  if (!target) return
  const clipped = target.getBoundingClientRect().bottom > panel.getBoundingClientRect().bottom - 6
  if (clipped && section.id !== 'backpack' && section.id !== 'mailbox') {
    panel.querySelector<HTMLElement>('#back')!.focus({ preventScroll: true })
  } else {
    target.focus({ preventScroll: true })
    if (clipped) target.scrollIntoView({ block: 'nearest' })
  }
}

function settingsArrow(code: string) {
  const focus = document.activeElement as HTMLElement
  const quality = [...document.querySelectorAll<HTMLButtonElement>('#quality button')]
  const q = quality.indexOf(focus as HTMLButtonElement)
  const dir = code === 'ArrowUp' || code === 'ArrowLeft' ? -1 : 1
  if (q !== -1 && (code === 'ArrowLeft' || code === 'ArrowRight')) {
    const el = quality[(q + dir + quality.length) % quality.length]
    el.click()
    el.focus()
    return true
  }
  const items = [...document.querySelectorAll<HTMLElement>('.tuning button[aria-pressed=true],.tuning input')]
  const i = q === -1 ? items.indexOf(focus) : 0
  if (i !== -1 && (code === 'ArrowUp' || code === 'ArrowDown')) {
    items[(i + dir + items.length) % items.length].focus()
    return true
  }
  return false
}

const closeKeys: Record<string, string> = {
  backpack: 'KeyB',
  album: 'KeyJ',
  'key-page': 'Slash',
  'map-page': 'KeyG',
  wardrobe: 'KeyY',
  'photo-page': 'KeyK',
  'bell-page': 'KeyL',
  options: 'KeyO',
}
type DialogControls = { close: () => void; bagKey: (code: string, e: KeyboardEvent) => boolean }
export function bindDialog(panel: HTMLDialogElement, { close, bagKey }: DialogControls) {
  // Browsers reserve their own exit gesture for fullscreen and pointer lock.
  panel.addEventListener('cancel', (e) => e.preventDefault())
  // A disabled button (e.g. after dressing) can drop focus on <body>.
  // Intercept only shortcuts for the active page, even after that change.
  window.addEventListener(
    'keydown',
    (e) => {
      if (!panel.open || e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.altKey) return
      const section = panel.querySelector<HTMLElement>('section:not([hidden])')!
      const code = physicalKey(e)
      const consume = () => {
        e.preventDefault()
        e.stopPropagation()
      }
      if (e.metaKey || e.ctrlKey) {
        if (section.id === 'mailbox' && code === 'Enter' && !document.getElementById('compose')!.hidden) {
          consume()
          if (!e.repeat) document.getElementById('seal')!.click()
        }
        return
      }
      if (code === 'Tab') {
        consume()
        if (section.id === 'options' && panel.dataset.tabToggle === 'true' && !e.shiftKey) {
          if (!e.repeat) close()
        } else focusNext(panel, e.shiftKey)
        return
      }
      // Always leave letters, editing and punctuation to the postal editor.
      if (e.target instanceof HTMLTextAreaElement && !e.target.readOnly) return
      if (e.target instanceof HTMLInputElement && e.target.type === 'range' && code === 'Home') return
      if (section.id === 'backpack' && bagKey(code, e)) return consume()
      if ((code === 'PageUp' || code === 'PageDown') && !(e.target instanceof HTMLInputElement)) {
        consume()
        panel.scrollBy(0, (code === 'PageDown' ? 1 : -1) * panel.clientHeight * 0.82)
        return
      }
      if (code === 'KeyF') {
        consume()
        if (!e.repeat) close()
        return
      }
      if (section.id === 'options' && code.startsWith('Arrow') && settingsArrow(code)) return consume()
      if (code === 'Enter' || code === 'Space') {
        if (e.repeat) return consume()
        if (code === 'Enter' && e.target instanceof HTMLInputElement && e.target.type === 'checkbox') {
          consume()
          e.target.click()
        }
        return
      }
      const key = code === 'KeyI' ? 'KeyB' : code
      const button = [...section.querySelectorAll<HTMLElement>('[data-key]')].find(
        (b) => b.dataset.key === key
      )
      if (button && button.getClientRects().length) {
        consume()
        if (!e.repeat && !button.matches(':disabled')) {
          button.click()
          if (button.tagName === 'SUMMARY') {
            button.focus({ preventScroll: true })
            button.scrollIntoView({ block: button.parentElement!.hasAttribute('open') ? 'start' : 'nearest' })
          }
        }
        return
      }
      if (closeKeys[section.id] === key) {
        consume()
        if (!e.repeat) close()
      }
    },
    true
  )
}
