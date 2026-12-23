import {
  addBindings,
  command,
  isRebinding,
  keyName,
  onBindings,
  textInput,
  keys,
  titleFor,
  hints,
} from '../../src/bindings.ts'
import { group, aria } from '../../src/core/bindings.ts'
import { paint } from '../../src/icons.ts'

export function onlineKeys() {
  addBindings([
    ...group(
      '联机',
      ['play', 'camera'],
      [
        ['players', '按住查看在线玩家', 'Tab'],
        ['arena', '打开雪球对战', 'KeyR'],
        ['rename', '修改昵称', 'Backslash'],
        ['network', '只读网络面板', 'F3', 'lobby', 'fight'],
      ]
    ),
    ...group(
      '雪球对战',
      ['fight'],
      [
        ['score', '按住查看战绩', 'Tab'],
        ['throw', '投掷雪球', 'KeyQ'],
        ['snowForward', '向前', 'KeyW'],
        ['snowBack', '向后', 'KeyS'],
        ['snowLeft', '向左', 'KeyA'],
        ['snowRight', '向右', 'KeyD'],
        ['snowSprint', '按住快跑', 'ShiftLeft'],
        ['snowCrouch', '切换潜行', 'KeyC'],
        ['snowHoldCrouch', '按住潜行', 'ControlLeft'],
        ['snowJump', '跳跃', 'Space'],
        ['snowView', '切换视角', 'KeyV'],
        ['snowLock', '释放或锁定鼠标', 'Backquote'],
        ['snowSound', '声音', 'KeyM', 'lobby'],
        ['snowUp', '抬头', 'ArrowUp'],
        ['snowDown', '低头', 'ArrowDown'],
        ['snowAimLeft', '向左看', 'ArrowLeft'],
        ['snowAimRight', '向右看', 'ArrowRight'],
      ]
    ),
  ])
}
export function onlineTitle(el: HTMLElement, name: string, code: string, scope = 'play') {
  titleFor(el, name, code, scope)
  el.setAttribute('aria-keyshortcuts', aria(keys.code(code, scope)))
}
export function onlineGuide() {
  const group = document.createElement('div')
  group.id = 'room-help'
  group.innerHTML = '<h3><i></i>联机与雪球对战</h3>'
  paint(group.querySelector('i')!, 'snowball')
  const moves = document.createElement('div')
  moves.innerHTML = '<h3><i></i>雪场移动与视角</h3>'
  paint(moves.querySelector('i')!, 'mouse')
  const rooms = document.createElement('div')
  rooms.innerHTML = '<h3><i></i>加入房间</h3>'
  paint(rooms.querySelector('i')!, 'ribbon')
  const rows = [
    ['Tab', '按住查看全服玩家'],
    ['KeyR', '打开雪球对战'],
    ['Backslash', '修改昵称'],
    ['F3', '只读网络面板'],
    ['Tab', '对战中按住查看战绩', 'fight'],
    ['KeyQ', '投掷雪球，也可点鼠标', 'fight'],
    ['KeyM', '对战声音', 'fight'],
    ['KeyX', '返回或退出确认', 'fight'],
  ]
  const update = () => {
    for (const card of [group, moves, rooms]) card.querySelectorAll('p').forEach((el) => el.remove())
    const append = (card: HTMLElement, shortcut: string, label: string) => {
      const row = document.createElement('p'),
        key = document.createElement('kbd'),
        caption = document.createElement('span')
      key.textContent = shortcut
      caption.textContent = label
      row.append(key, caption)
      card.append(row)
    }
    for (const [code, label, scope] of rows) append(group, keyName(code, scope), label)
    for (const [code, label] of [
      ['WASD', '移动'],
      ['Shift', '按住快跑'],
      ['空格', '跳跃'],
      ['C', '切换潜行'],
      ['Ctrl', '按住潜行'],
      ['↑ ↓ ← →', '瞄准'],
      ['V', '切换视角'],
      ['~', '锁定或释放鼠标'],
    ])
      append(moves, hints(code, 'fight'), label)
    for (const [key, label] of [
      ['Tab', '切换焦点'],
      ['Shift+Tab', '反向切换焦点'],
      ['Enter', '确认加入'],
      [keyName('KeyM', 'lobby'), '切换声音'],
      [keyName('KeyX', 'lobby'), '返回上一级'],
      ['PgUp / PgDn', '翻看在线列表'],
    ])
      append(rooms, key, label)
  }
  document.getElementById('key-groups')!.append(group, moves, rooms)
  update()
  onBindings(update)
}

type Person = [number, string, string, string, number | null]
export class Directory {
  private readonly root = document.createElement('aside')
  private readonly scroll: HTMLElement
  private readonly stop = new AbortController()
  private readonly self: number
  private refresh = 0
  private request: () => void
  constructor(self: number, request: () => void) {
    this.self = self
    this.request = request
    const root = this.root
    root.hidden = true
    root.id = 'online-list'
    root.setAttribute('aria-label', '全服在线玩家')
    root.innerHTML =
      '<h2><i></i>在线玩家 <span></span></h2><div class="online-scroll"><table><thead><tr><th>昵称</th><th>所在地图</th><th>状态</th><th>延迟</th></tr></thead><tbody></tbody></table></div><small></small>'
    paint(root.querySelector('i')!, 'fox')
    this.scroll = root.querySelector('.online-scroll')!
    document.body.append(root)
    const signal = this.stop.signal
    window.addEventListener(
      'keydown',
      (e) => {
        if (
          this.blocked() ||
          textInput(e) ||
          isRebinding() ||
          e.ctrlKey ||
          e.altKey ||
          e.metaKey ||
          e.defaultPrevented
        )
          return
        const key = command(e)
        if (key === 'Tab') {
          e.preventDefault()
          e.stopImmediatePropagation()
          if (e.repeat || !root.hidden) return
          root.hidden = false
          this.scroll.scrollTop = 0
          this.request()
          this.refresh = window.setInterval(() => {
            if (this.blocked()) this.hide()
            else this.request()
          }, 1200)
        } else if (!root.hidden) {
          if (key === 'KeyX' || key === 'PageUp' || key === 'PageDown') {
            e.preventDefault()
            e.stopImmediatePropagation()
            if (key === 'KeyX') this.hide()
            else this.scroll.scrollBy(0, (key === 'PageUp' ? -1 : 1) * this.scroll.clientHeight * 0.82)
          } else if (['KeyR', 'KeyO', 'KeyY', 'KeyB', 'KeyK', 'KeyG', 'Slash', 'F3'].includes(key))
            this.hide()
        }
      },
      { signal, capture: true }
    )
    window.addEventListener(
      'keyup',
      (e) => {
        if (command(e) === 'Tab') this.hide()
      },
      { signal, capture: true }
    )
    window.addEventListener('blur', this.hide, { signal })
    window.addEventListener(
      'wheel',
      (e) => {
        if (root.hidden || e.ctrlKey) return
        e.preventDefault()
        e.stopImmediatePropagation()
        this.scroll.scrollTop += e.deltaY * (e.deltaMode === 1 ? 18 : 1)
      },
      { signal, capture: true, passive: false }
    )
    document.addEventListener('visibilitychange', this.hide, { signal })
    const guard = new MutationObserver(() => {
      if (!root.hidden && this.blocked()) this.hide()
    })
    for (const dialog of document.querySelectorAll('dialog'))
      guard.observe(dialog, { attributeFilter: ['open'] })
    guard.observe(document.body, { attributeFilter: ['class'] })
    signal.addEventListener('abort', () => guard.disconnect(), { once: true })
  }
  private blocked() {
    return (
      document.hidden ||
      document.body.matches('.at-rink,.at-door') ||
      !!document.querySelector('dialog[open]')
    )
  }
  private hide = () => {
    clearInterval(this.refresh)
    this.root.hidden = true
  }
  show(people: Person[]) {
    if (this.root.hidden) return
    const rows = document.createDocumentFragment()
    const root = this.root
    root.querySelector('h2 span')!.textContent = people.length + ' 人'
    people.sort(([a], [b]) => Number(b === this.self) - Number(a === this.self))
    for (const [id, name, place, state, rtt] of people) {
      const row = document.createElement('tr')
      row.classList.toggle('me', id === this.self)
      for (const val of [name, place, state, rtt === null ? '—' : rtt + ' ms']) {
        const cell = document.createElement('td')
        cell.textContent = val
        row.append(cell)
      }
      row.lastElementChild!.className = rtt === null ? '' : rtt < 100 ? 'fast' : rtt < 220 ? 'fair' : 'slow'
      rows.append(row)
    }
    root.querySelector('tbody')!.replaceChildren(rows)
    root.querySelector('small')!.textContent =
      '松开 ' +
      keyName('Tab') +
      ' 收起' +
      (this.scroll.scrollHeight > this.scroll.clientHeight ? '　·　滚轮或 PgUp / PgDn 翻看' : '')
  }
  dispose() {
    this.hide()
    this.stop.abort()
    this.root.remove()
  }
}
