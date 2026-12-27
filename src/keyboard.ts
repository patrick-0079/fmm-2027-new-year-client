import { keys, hints, command, titleFor, onBindings } from './bindings.ts'
import { aria, label } from './core/bindings.ts'
import { getHost } from './host.ts'
import { paint } from './icons.ts'
export { physicalKey } from './core/bindings.ts'
// The HUD and the game both use these bindings. The dialog also uses its
// visible data-key attributes when dispatching commands. No hidden shortcuts
// should activate a control on another page.
export const hudBindings: Record<string, string> = {
  bag: 'KeyB',
  'dress-up': 'KeyY',
  full: 'KeyZ',
  home: 'Home',
  camera: 'KeyV',
  shutter: 'KeyQ',
  selfie: 'KeyT',
  tripod: 'KeyU',
  'zoom-in': 'Equal',
  'zoom-out': 'Minus',
  'open-photos': 'KeyK',
  'last-shot': 'KeyK',
  'equip-camera': 'KeyP',
  pictures: 'KeyK',
  sound: 'KeyM',
  map: 'KeyG',
  'open-passport': 'End',
  'watch-sky': 'Insert',
  menu: 'KeyO',
  'show-emotes': 'Period',

  action: 'KeyE',
}
export const gameKeys = new Set([
  ...Object.values(hudBindings),
  'PageUp',
  'PageDown',
  'Quote',
  'Comma',
  'Semicolon',
  'KeyF',
  'Slash',
  'NumpadAdd',
  'NumpadSubtract',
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

export function keycap(button: HTMLElement, key: string) {
  const scope = button.closest('section')?.id ?? (button.closest('#camera-bar') ? 'camera' : 'play')
  const code = keys.code(key, scope)
  const text = label(code)
  button.setAttribute('aria-keyshortcuts', aria(code))
  const icon = button.closest('#tool-strip, #camera-bar') || button.matches('#back,#dismiss,#accept')
  const name = button.dataset.actionName ?? button.getAttribute('aria-label')?.replace(/（[^）]*）$/, '')
  if ((icon || button.title) && name) titleFor(button, name, key, scope)
  if (icon) return
  let cap = button.querySelector('kbd')
  if (!cap) {
    cap = document.createElement('kbd')
    button.append(cap)
  }
  cap.textContent = text
  cap.setAttribute('aria-hidden', 'true')
}

type GuideScope = 'camera' | 'backpack' | 'photo-page' | 'fixed'
type GuideRow = [key: string, description: string, scope?: GuideScope]
const guide: [string, string, GuideScope, GuideRow[]][] = [
  [
    '移动与互动',
    'crouch',
    'camera',
    [
      ['W A S D', '移动'],
      ['↑ ↓ ← →', '环顾四周'],
      ['Shift', '按住快跑'],
      ['空格', '跳跃'],
      ['C / Ctrl', '切换 / 按住潜行'],
      ['左键 / E', '互动、拾取或起身'],
      ['F / .', '挥手 / 表情动作'],
      ['右键 / Q', '使用或放置手中物品'],
      ['~', '锁定或释放鼠标'],
    ],
  ],
  [
    '散步与拍照',
    'lens',
    'camera',
    [
      ['B', '旅行背包与游园道具'],
      ['G', '散步地图'],
      ['End', '游园册、线索与合成'],
      ["'", '逗一逗纪念玩具'],
      ['PageUp', '重复使用常用藏品'],
      ['PageDown', '合成七件玩具后召唤巡游'],
      ['Insert', '倒数或烟花演出中切换观景镜头'],
      ['月光铃', '拿在手里按 Q 往返花海'],
      ['P', '拿起或收起相机'],
      ['T', '自拍或切换支架取景'],
      ['U', '架设或收起三脚架'],
      ['+ / −', '调节取景范围'],
      ['K', '本机相册'],
      ['Home', '回花拱门，书中回到出发地'],
    ],
  ],
  [
    '视角与设置',
    'keys',
    'camera',
    [
      ['O', '打开设置，再按返回'],
      ['X', '返回或关闭界面'],
      ['V', '第一、第三人称'],
      ['M', '声音开关'],
      ['Z', '全屏开关'],
      ['H', '隐藏或显示界面'],
      ['/', '按键指南'],
      ['Tab', '菜单切换焦点', 'fixed'],
      ['Shift+Tab', '反向切换焦点', 'fixed'],
    ],
  ],
  [
    '背包与快捷栏',
    'bag',
    'backpack',
    [
      ['1–9', '切换快捷格'],
      ['[  ]', '上一格、下一格', 'camera'],
      ['↑ ↓ ← →', '背包选格'],
      ['空格', '拿起或放下，X 取消'],
      ['Enter / Q', '使用物品'],
      ['1–9', '背包内放入快捷格'],
      ['Shift+Enter', '快速转移'],
      ['A D', '旋转人物预览'],
      ['PgUp / PgDn', '滚动背包'],
    ],
  ],
  [
    '照片与取景',
    'gallery',
    'photo-page',
    [
      ['← →', '上一张、下一张'],
      ['S', '下载照片'],
      ['Del', '删除，再按一次确认'],
      ['P', '返回拍照'],
      ['左键 / Q', '手持或支架取景时拍照', 'camera'],
      ['滚轮', '相机取景时变焦'],
      ['PgUp / PgDn', '面板上下翻页'],
    ],
  ],
  [
    '设置与邮局',
    'letter',
    'fixed',
    [
      ['Y', '角色衣橱（1–6 分页）', 'camera'],
      ['↑ ↓', '选择设置项'],
      ['← →', '调节数值或画质'],
      ['空格', '切换勾选'],
      ['Enter', '确认操作'],
      ['Tab', '从信纸移到邮票'],
      ['← → / 1–4', '选择邮票'],
      ['Ctrl+Enter', '投递贺卡'],
    ],
  ],
]

function showGuide(touch: boolean) {
  document.getElementById('panel-title')!.textContent = touch ? '触控指南' : '按键指南'
  paint(document.getElementById('panel-icon')!, touch ? 'book' : 'keys')
  document.getElementById('touch-groups')!.hidden = !touch
  document.getElementById('key-groups')!.hidden = touch
  document.getElementById('mouse-guide')!.hidden = touch
  const toggle = document.getElementById('guide-switch')!
  toggle.hidden = !touch && !navigator.maxTouchPoints && !matchMedia('(any-pointer: coarse)').matches
  toggle.textContent = touch ? '按键指南' : '触控指南'
  document.getElementById('guide-body')!.scrollTop = 0
}

export function initKeycaps() {
  const root = document.getElementById('key-groups')!
  const gestures = document.getElementById('touch-groups')!
  const body = document.getElementById('guide-body')!
  const scrollHint = document.getElementById('guide-scroll')!
  const observer = new ResizeObserver(() => {
    scrollHint.hidden = !!gestures.hidden || body.scrollHeight <= body.clientHeight + 1
  })
  observer.observe(body)
  observer.observe(gestures)
  document.getElementById('guide-switch')!.onclick = () => showGuide(!!gestures.hidden)
  const host = getHost()
  if (host?.savePhoto) {
    const destination = host.screen?.handheld ? '系统相册' : '图片文件夹'
    document.getElementById('touch-photo-save')!.textContent =
      '拍照会自动保存到' + destination + '。保存失败时，可在游戏相册点「导出 PNG」。'
  }
  const updates: (() => void)[] = []
  for (const [name, icon, groupScope, rows] of guide) {
    const group = document.createElement('div')
    group.innerHTML = '<h3><i data-icon="' + icon + '"></i>' + name + '</h3>'
    for (const [key, desc, scope = groupScope] of rows) {
      const row = document.createElement('p'),
        cap = document.createElement('kbd'),
        text = document.createElement('span')
      row.append(cap, text)
      group.append(row)
      updates.push(() => {
        cap.textContent =
          scope === 'fixed'
            ? key
            : key === '/'
              ? label(keys.code('Slash'))
              : key === 'Del'
                ? label(keys.code('Delete', scope))
                : key === 'F / .'
                  ? label(keys.code('KeyF')) + ' / ' + label(keys.code('Period'))
                  : hints(key, scope)
        text.textContent = host?.savePhoto && desc === '下载照片' ? '导出照片' : hints(desc, scope)
      })
    }
    root.append(group)
  }
  for (const el of document.querySelectorAll<HTMLElement>(
    '#hints kbd, #bag-help kbd, #portrait small kbd, .pocket-title kbd, #options .key-help kbd'
  )) {
    const original = el.textContent!
    const scope = el.closest('#backpack') ? 'backpack' : 'play'
    if (el.closest('#options') && original !== 'X') continue
    updates.push(() => {
      el.textContent = hints(original, scope)
    })
  }
  for (const el of document.querySelectorAll<HTMLElement>('#mouse-guide,#photo-empty .photo-keys')) {
    const markup = el.innerHTML
    updates.push(() => {
      el.innerHTML = hints(markup, 'camera')
    })
  }
  function refresh() {
    keycap(document.getElementById('more-tools')!, 'Comma')
    keycap(document.getElementById('open-card')!, 'Semicolon')
    for (const [id, code] of Object.entries(hudBindings)) keycap(document.getElementById(id)!, code)
    for (const el of document.querySelectorAll<HTMLElement>('[data-key]')) keycap(el, el.dataset.key!)
    for (const update of updates) update()
  }
  onBindings(refresh)
  refresh()
}

export function focusNext(root: HTMLElement, backward: boolean) {
  const items = [
    ...root.querySelectorAll<HTMLElement>('button,input,textarea,select,summary,[tabindex]'),
  ].filter(
    (el) =>
      el.tabIndex >= 0 && !el.closest('[inert]') && !el.matches(':disabled') && el.getClientRects().length
  )
  if (!items.length) return
  const i = items.indexOf(document.activeElement as HTMLElement)
  const next = backward ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length
  items[next].focus()
}

export function focusPage(section: HTMLElement) {
  // Choose the active input only on entry. A tap on the switch must not
  // immediately switch a hybrid device back to the touch instructions.
  if (section.id === 'key-page') showGuide(document.body.classList.contains('touch'))
  const selector: Record<string, string> = {
    'emote-page': 'button',
    passport: 'button[aria-selected=true], button[aria-current=true]',
    options: '#quality [aria-pressed=true]',
    bindings: '[data-bind]',
    'touch-editor': '#layout-scenes [aria-pressed=true]',
    backpack: '.slot.picked',
    wardrobe: '#ensemble-list [tabindex="0"]',

    'photo-page': '#continue-photo',

    mailbox: '#wish-text',
    'key-page': '#guide-return',
  }
  if (section.id === 'map-page') {
    document.getElementById('back')!.focus({ preventScroll: true })
    return
  }
  const target = section.querySelector<HTMLElement>(selector[section.id])
  const panel = section.closest('dialog')!
  panel.scrollTop = 0
  if (section.id === 'bindings') document.getElementById('bindings-list')!.scrollTop = 0
  if (!target) return
  const clipped = target.getBoundingClientRect().bottom > panel.getBoundingClientRect().bottom - 6
  if (clipped && section.id !== 'backpack' && section.id !== 'mailbox') {
    panel.querySelector<HTMLElement>('#back')!.focus({ preventScroll: true })
  } else {
    target.focus({ preventScroll: true })
    // The inventory grid restores its own scroll position on return.
    if (clipped && !target.closest('#storage')) target.scrollIntoView({ block: 'nearest' })
  }
}

function settingsArrow(code: string) {
  const focus = document.activeElement as HTMLElement
  const quality = [
    ...(focus.closest('.tuning [role=group]')?.querySelectorAll<HTMLButtonElement>('button') ?? []),
  ]
  const q = quality.indexOf(focus as HTMLButtonElement)
  const dir = code === 'ArrowUp' || code === 'ArrowLeft' ? -1 : 1
  if (q !== -1 && (code === 'ArrowLeft' || code === 'ArrowRight')) {
    const el = quality[(q + dir + quality.length) % quality.length]
    el.click()
    el.focus()
    return true
  }
  const items = [...document.querySelectorAll<HTMLElement>('.tuning button[aria-pressed=true],.tuning input')]
  const i = items.indexOf(focus)
  if (i !== -1 && (code === 'ArrowUp' || code === 'ArrowDown')) {
    items[(i + dir + items.length) % items.length].focus()
    return true
  }
  return false
}

const closeKeys: Record<string, string> = {
  backpack: 'KeyB',

  'key-page': 'Slash',
  'map-page': 'KeyG',
  passport: 'End',
  wardrobe: 'KeyY',
  'photo-page': 'KeyK',

  'emote-page': 'Period',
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
      const code = command(e, section.id)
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
        focusNext(panel, e.shiftKey)
        return
      }
      // Always leave letters, editing and punctuation to the postal editor.
      if (e.target instanceof HTMLTextAreaElement && !e.target.readOnly) return
      if (e.target instanceof HTMLInputElement && e.target.type === 'range' && code === 'Home') return
      if (code === 'KeyX' && e.repeat) return consume()
      if (section.id === 'backpack' && bagKey(code, e)) return consume()
      if ((code === 'PageUp' || code === 'PageDown') && !(e.target instanceof HTMLInputElement)) {
        consume()
        const list = section.querySelector<HTMLElement>('#bindings-list')
        const scroller = list ?? section.querySelector<HTMLElement>('#guide-body') ?? panel
        scroller.scrollBy(0, (code === 'PageDown' ? 1 : -1) * scroller.clientHeight * 0.82)
        if (list && list.contains(document.activeElement)) {
          const bounds = list.getBoundingClientRect()
          const visible = (item: Element) => {
            const rect = item.getBoundingClientRect()
            return rect.top >= bounds.top && rect.bottom <= bounds.bottom
          }
          if (!visible(document.activeElement!)) {
            const buttons = [...list.querySelectorAll<HTMLElement>('[data-bind]')]
            buttons.find(visible)?.focus({ preventScroll: true })
          }
        }
        return
      }
      if (code === 'KeyX') {
        consume()
        if (!e.repeat) close()
        return
      }
      if (section.id === 'emote-page' && code.startsWith('Arrow')) {
        const entries = [...section.querySelectorAll('button')]
        const columns = getComputedStyle(section).gridTemplateColumns.split(' ').length
        const shift =
          code === 'ArrowUp' ? -columns : code === 'ArrowDown' ? columns : code === 'ArrowLeft' ? -1 : 1
        const k = Math.max(0, entries.indexOf(document.activeElement as HTMLButtonElement))
        entries[(k + shift + entries.length) % entries.length].focus()
        return consume()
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
      const key = code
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
