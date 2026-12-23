import { paint } from '../../../src/icons.ts'
import type { Dress, Hooks } from '../../../src/hooks.ts'
import type { ActivityHost } from '../../../src/start.ts'
import type { Monitor } from '../monitor.ts'
import { command } from '../wire.ts'
import type { SnowMessage, Mode, Start, Invite, Lobby, IceFrame, Result } from './protocol.ts'
import { teamSizes, type TeamSize } from './protocol.ts'
import type { SnowStage } from './stage.ts'
import './club.css'

export type Access = {
  invites: { allow: boolean }
  self: number
  api: Hooks
  host: ActivityHost
  stats: Monitor
  now: () => number
  send: (bytes: Uint8Array) => boolean
  blocked: () => boolean
}
export const modes: Record<Mode, string> = {
  duel: '双人决斗',
  free: '自由乱斗',
  team: '红蓝团战',
  practice: '雪人陪练',
}
const details: Record<Mode, [string, string, string]> = {
  duel: ['1 对 1 · 随时开场', '60 秒 · 先打掉五颗心获胜', 'heart'],
  free: ['随时加入', '90 秒 · 最多 8 人，先击倒 5 人获胜', 'snowball'],
  team: ['2v2 至 5v5', '90 秒 · 自选队伍人数，先拿 10 分获胜', 'ribbon'],
  practice: ['单人', '和糯米雪人练习瞄准与闪避', 'bear'],
}
export function el<E extends HTMLElement = HTMLElement>(root: ParentNode, selector: string) {
  return root.querySelector<E>(selector)!
}
function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement) {
  const n = document.createElement(tag)
  n.className = cls
  parent.append(n)
  return n
}
function teamButton(size: TeamSize) {
  const slots = '<i></i>'.repeat(size * 2)
  return `<button class="ice-mode ice-format" data-team-size="${size}">
    <span class="ice-pair">${size}<small>v</small><strong>${size}</strong></span>
    <span class="ice-spots"><span><strong></strong><b></b></span><span aria-hidden="true">${slots}</span></span>
    <em>›</em>
  </button>`
}
const menu = `<section class="frost-lobby" aria-label="雪球大作战">
  <div class="frost-top">
    <button data-ice="back" class="ice-glass">‹　返回</button>
    <button data-ice="music" class="ice-glass" aria-label="切换声音"><i></i></button>
  </div>
  <div class="frost-select ice-main-page">
    <div class="ice-title"><small><i></i> 霜糖雪堡 <b>✦</b> 冬日游乐场</small><h1>雪球<span>大作战</span></h1></div>
    <div class="ice-modes">${(Object.keys(modes) as Mode[])
      .map((mode) => {
        const [count, desc] = details[mode]
        return `<button class="ice-mode" data-mode="${mode}"><i></i><span><strong>${modes[mode]}</strong><b>${count}</b><small>${desc}</small></span><em>›</em></button>`
      })
      .join('')}</div>
    <p class="frost-info">每局满血开场，雪球自动补充，不消耗背包道具</p>
  </div>
  <div class="frost-select ice-team-page" hidden>
    <div class="ice-title"><small><i></i> 选择每队人数 <b>✦</b> 满员开场</small><h1>红蓝<span>团战</span></h1></div>
    <div class="ice-modes" role="group" aria-label="选择人数并加入匹配">${teamSizes.map(teamButton).join('')}</div>
    <p class="frost-info">每种人数单独匹配　·　90 秒一局，先得 10 分获胜</p>
  </div>
  <aside class="frost-friends ice-glass">
    <div class="ice-near-heading"><strong>附近约战</strong><small>12 米以内</small></div>
    <div class="ice-near"></div>
    <label><input type="checkbox" checked> 接收约战邀请</label>
  </aside>
  <div class="ice-queue ice-glass" hidden><i></i><span></span><button data-ice="cancel">取消</button></div>
</section>
<section class="ice-battle" hidden></section>
<div class="ice-loading" role="status" hidden>正在铺雪…</div>
<div class="ice-text" role="status" hidden></div>`

// Maps are lazy-loaded only after a signed-in user opens the snow club. A
// disconnected or older server never leaves a half-working menu in solo.
export class SnowClub {
  private access: Access
  private open: HTMLButtonElement
  private root: HTMLElement
  private lobby: HTMLElement
  private battle: HTMLElement
  private incoming: HTMLElement
  private loader: HTMLElement
  private line: HTMLElement
  private stage?: SnowStage
  private match?: Start
  private result?: Result
  private frame?: IceFrame
  private invitation?: Invite
  private state?: Lobby
  private cancel?: () => void
  private choosingTeam = false
  private active = false
  private disposed = false
  private generation = 0
  private release?: () => void
  private pending = 0
  private lastList = ''
  private lastRequest = 0
  private lastOptions = ''
  private nextCheck = 0
  private until = 0
  private nextClick = 0
  private quickRestart?: Mode
  private listeners = new AbortController()
  constructor(access: Access) {
    this.access = access
    this.open = node('button', 'glass', el(document, '#hud-tools'))
    this.open.id = 'snow-open'
    this.open.title = '雪球大作战（R）'
    this.open.innerHTML = '<i></i><span>打雪仗</span>'
    paint(el(this.open, 'i'), 'snowball')
    el(document, '#enter-room').after(this.open)
    this.open.onclick = () => this.show()
    this.root = node('div', 'frost-game', document.body)
    this.root.innerHTML = menu
    this.root.hidden = true
    this.loader = el(this.root, '.ice-loading')
    this.lobby = el(this.root, '.frost-lobby')
    this.battle = el(this.root, '.ice-battle')
    this.line = el(this.root, '.ice-text')
    paint(el(this.lobby, '.ice-main-page .ice-title i'), 'snowball')
    paint(el(this.lobby, '.ice-team-page .ice-title i'), 'ribbon')
    for (const b of this.lobby.querySelectorAll<HTMLElement>('[data-mode]')) {
      const id = b.dataset.mode as Mode
      paint(el(b, 'i'), details[id][2])
    }
    this.incoming = node('aside', 'ice-invite ice-glass', document.body)
    this.incoming.setAttribute('role', 'status')
    this.incoming.innerHTML =
      '<i></i><span><strong></strong><small></small></span><button data-ice="yes" class="ice-gold">接受</button><button data-ice="no">婉拒</button>'
    paint(el(this.incoming, 'i'), 'snowball')
    this.incoming.hidden = true
    const permission = el<HTMLInputElement>(this.lobby, 'input')
    permission.checked = access.invites.allow
    permission.onchange = () => this.preferences()
    this.root.onclick = this.click
    this.incoming.onclick = this.click
    window.addEventListener('keydown', this.key, { capture: true, signal: this.listeners.signal })
  }
  private send = (op: string, meta: object = {}) =>
    this.access.send(command({ type: 'snow', cmd: { op, ...meta } }))
  private blocked() {
    return !this.active && (this.access.blocked() || this.access.host.busy())
  }
  private key = (e: KeyboardEvent) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
    if (
      !this.active &&
      e.code === 'KeyR' &&
      !this.blocked() &&
      !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
    ) {
      e.preventDefault()
      e.stopImmediatePropagation()
      this.show()
    } else if (this.active && !this.match && ['Escape', 'KeyM'].includes(e.code)) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.code === 'Escape') this.back()
      else this.toggle()
    }
  }
  private show() {
    if (!this.match && this.blocked()) {
      this.access.api.notify('请先起身、退出拍摄或结束当前互动')
      return
    }
    if (this.active) return
    this.active = true
    this.cancel = this.access.api.suspendInput()
    document.body.classList.add('at-rink')
    this.root.hidden = false
    this.lobby.hidden = !!this.match
    this.battle.hidden = !this.match
    this.refreshMusic()
    this.lastRequest = 0
    this.lastList = ''
    this.displayLobby()
    this.loader.hidden = false
    const generation = ++this.generation
    void import('./stage.ts')
      .then(({ SnowStage }) => {
        if (!this.active || generation !== this.generation) return
        const stage = (this.stage = new SnowStage(this.access, this.battle, this.quit))
        this.release = this.access.host.present((dt) => {
          try {
            stage.draw(dt)
            this.access.stats.frame()
          } catch {
            this.failure()
          }
        })
        this.loader.hidden = true
        if (this.match) this.begin()
      })
      .catch(() => {
        if (this.active && generation === this.generation) this.failure()
      })
  }
  private failure() {
    if (this.match) this.send('quit', { key: this.match.key })
    else this.send('cancel')
    this.hide()
    this.access.api.notify('雪场加载失败，已退出。请刷新页面后重试')
  }
  private hide() {
    this.generation++
    this.release?.()
    this.release = undefined
    this.stage?.dispose()
    this.stage = undefined
    this.cancel?.()
    this.cancel = undefined
    this.active = false
    this.teamPage(false)
    this.root.hidden = true
    this.line.hidden = true
    this.state = undefined
    this.pending = 0
    this.lastOptions = ''
    document.body.classList.remove('at-rink')
    if (!this.disposed) el(document, '#world').focus({ preventScroll: true })
  }
  private teamPage(show: boolean) {
    this.choosingTeam = show
    el(this.lobby, '.ice-main-page').hidden = show
    el(this.lobby, '.ice-team-page').hidden = !show
    el(this.lobby, '[data-ice=back]').textContent = show ? '‹　选择模式' : '‹　返回'
  }
  private back() {
    if (this.choosingTeam && !this.state?.closed) {
      if (this.state?.queue || this.pending) this.send('cancel')
      this.pending = 0
      this.teamPage(false)
      this.displayLobby()
      return
    }
    this.send('cancel')
    this.clearInvite()
    this.hide()
  }
  private refreshMusic() {
    const btn = el(this.lobby, '[data-ice=music]'),
      on = this.access.host.sound.enabled
    paint(el(btn, 'i'), on ? 'sound' : 'mute')
    btn.setAttribute('aria-pressed', String(on))
  }
  private toggle() {
    this.access.host.toggleSound()
    this.refreshMusic()
  }
  private note(message: string) {
    if (!this.active) {
      this.access.api.notify(message)
      return
    }
    this.line.hidden = false
    this.line.textContent = message
    this.until = performance.now() + 2900
  }
  private click = (event: MouseEvent) => {
    const btn = (event.target as Element).closest<HTMLButtonElement>('button')
    if (!btn || btn.disabled) return
    const op = btn.dataset.ice
    if (op === 'back') return this.back()
    if (op === 'music') return this.toggle()
    if (this.match || (!btn.dataset.mode && !btn.dataset.teamSize && !op)) return
    if (op === 'cancel') {
      this.clearInvite()
      this.send('cancel')
      this.pending = 0
      this.nextClick = 0
      return
    }
    if (btn.dataset.mode === 'team') {
      this.teamPage(true)
      this.displayLobby()
      el(this.lobby, '.ice-format').focus({ preventScroll: true })
      return
    }
    if (performance.now() < this.nextClick) return
    this.nextClick = performance.now() + 180
    if ((op === 'yes' || op === 'no') && this.invitation) {
      const yes = op === 'yes' && !this.blocked()
      this.send('answer', { key: this.invitation.key, yes })
      this.clearInvite()
      return
    }
    if (this.pending || this.invitation || this.state?.queue || this.state?.closed) return
    this.pending = performance.now() + 4000
    this.preferences()
    if (op === 'invite') this.send('invite', { player: Number(btn.dataset.id) })
    else if (btn.dataset.teamSize)
      this.send('queue', { mode: 'team', teamSize: Number(btn.dataset.teamSize) })
    else if (btn.dataset.mode) this.send('queue', { mode: btn.dataset.mode })
    this.displayLobby()
  }
  private clearInvite() {
    this.invitation = undefined
    this.incoming.hidden = true
  }
  private preferences() {
    const allow = el<HTMLInputElement>(this.lobby, 'input').checked
    const busy = this.blocked()
    const opt = String(allow) + String(busy)
    this.access.invites.allow = allow
    if (this.lastOptions === opt) return
    this.lastOptions = opt
    this.send('options', { allow, busy })
    if ((busy || !allow) && this.invitation?.op === 'invite') this.clearInvite()
  }

  private displayLobby() {
    if (!this.active || this.match) return
    const state = this.state,
      q = state?.queue,
      inv = this.invitation
    const queue = el(this.lobby, '.ice-queue')
    const joined = !!q || inv?.op === 'sent'
    const size = state?.teamSize ?? 2
    const waiting = (n: TeamSize) => state?.teamCounts?.[n - 2] ?? 0
    queue.hidden = !(joined || this.pending || state?.closed)
    if (!queue.hidden) {
      el(queue, 'span').textContent = state?.closed
        ? '跨年烟花即将开始，稍后再来玩吧'
        : inv?.op === 'sent'
          ? '等待 ' +
            inv.name +
            ' 回应　' +
            Math.max(0, Math.ceil((inv.until - this.access.now()) / 1000)) +
            ' 秒'
          : q
            ? size + 'v' + size + ' 团战　' + waiting(size) + ' / ' + size * 2 + ' 人　等待队友…'
            : '正在入场…'
      el(queue, 'button').hidden = !joined
    }
    const locked = !!(this.pending || q || state?.closed || inv)
    for (const btn of this.lobby.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      btn.disabled = locked
      const mode = btn.dataset.mode as Mode
      const count =
        mode === 'practice'
          ? 0
          : mode === 'team'
            ? teamSizes.reduce((sum, n) => sum + waiting(n), 0)
            : (state?.counts[mode] ?? 0)
      el(btn, 'b').textContent = count
        ? mode === 'duel'
          ? '有人等你'
          : mode === 'team'
            ? '2v2 至 5v5 · ' + count + ' 人排队'
            : count + ' 人在场'
        : details[mode][0]
    }
    if (this.choosingTeam)
      for (const btn of this.lobby.querySelectorAll<HTMLButtonElement>('[data-team-size]')) {
        const n = Number(btn.dataset.teamSize) as TeamSize
        const count = waiting(n),
          needed = 2 * n - count,
          selected = !!q && n === size
        btn.disabled = locked
        btn.classList.toggle('is-queued', selected)
        if (btn.dataset.count === String(count) && btn.getAttribute('aria-pressed') === String(selected))
          continue
        btn.dataset.count = String(count)
        btn.setAttribute('aria-pressed', String(selected))
        btn.setAttribute(
          'aria-label',
          n + ' 对 ' + n + '，' + count + ' / ' + n * 2 + ' 人，' + (selected ? '匹配中' : '加入匹配')
        )
        el(btn, '.ice-spots strong').textContent = selected
          ? '匹配中'
          : count
            ? '还差 ' + needed + ' 人'
            : '加入匹配'
        el(btn, '.ice-spots b').textContent = count + ' / ' + 2 * n + ' 人'
        btn.querySelectorAll('.ice-spots i').forEach((slot, i) => slot.classList.toggle('taken', i < count))
      }
    const list = el(this.lobby, '.ice-near')
    const names = state?.nearby ?? []
    const update = JSON.stringify([locked, names.map((n) => [n.id, n.name, n.retry > this.access.now()])])
    if (this.lastList === update) return
    this.lastList = update
    list.replaceChildren()
    if (!names.length) {
      node('p', 'ice-empty', list).textContent = joined
        ? '匹配中，暂时无法约战'
        : '走近花园或花海中的好友，就可以邀请对方来一局。'
    }
    for (const { id, name, retry } of names) {
      const b = node('button', '', list)
      b.dataset.ice = 'invite'
      b.dataset.id = String(id)
      const cooling = retry > this.access.now()
      b.disabled = locked || cooling
      node('span', '', b).textContent = name
      node('small', '', b).textContent = cooling ? '稍后邀请' : '约战 ›'
    }
  }
  pulse(t: number) {
    if (this.disposed) return
    if (!this.match && t >= this.nextCheck) {
      this.nextCheck = t + 220
      this.preferences()
      if (this.invitation) {
        const seconds = Math.ceil((this.invitation.until - this.access.now()) / 1000)
        if (seconds <= 0) this.clearInvite()
        else if (this.invitation.op === 'invite')
          el(this.incoming, 'small').textContent = '邀你打一场 60 秒雪仗 · ' + seconds + ' 秒'
      }
      if (this.active) {
        if (this.pending && t > this.pending) this.pending = 0
        if (t - this.lastRequest > 1000 || !this.lastRequest) {
          this.send('lobby')
          this.lastRequest = t
        }
        this.displayLobby()
      }
    }
    this.stage?.pulse(t)
    if (!this.line.hidden && t > this.until) this.line.hidden = true
  }
  private begin() {
    if (!this.stage || !this.match) return
    this.stage.start(this.match)
    if (this.frame) this.stage.snapshot(this.frame)
    if (this.result) this.stage.end(this.result)
    this.send('ready', { key: this.match.key })
  }
  private quit = (action: 'again' | 'quit' | 'free') => {
    if (!this.match) return
    if (action === 'again') this.send('again', { key: this.match.key })
    else {
      if (action === 'free') this.quickRestart = 'free'
      this.send('quit', { key: this.match.key })
    }
  }
  accept(m: SnowMessage) {
    if (this.disposed) return
    switch (m.op) {
      case 'lobby':
        this.state = m
        if (m.queue) this.pending = 0
        if (m.closed && this.active && !this.match) {
          this.back()
          this.note('跨年烟花期间暂停开局')
        }
        this.displayLobby()
        break
      case 'notice':
        this.pending = 0
        this.clearInvite()
        this.note(m.message)
        this.displayLobby()
        break
      case 'invite':
      case 'sent':
        this.pending = 0
        if (m.op === 'invite' && (this.blocked() || !this.access.invites.allow)) {
          this.send('answer', { key: m.key, yes: false })
          return
        }
        this.invitation = m
        if (m.op === 'invite') {
          this.incoming.hidden = false
          el(this.incoming, 'strong').textContent = m.name
          el(this.incoming, 'small').textContent = '邀你打一场 60 秒雪仗'
          this.access.host.sound.toy('twinkle', 0, 0.33)
        }
        this.displayLobby()
        break
      case 'start':
        this.match = m
        this.frame = undefined
        this.result = undefined
        this.clearInvite()
        this.pending = 0
        this.line.hidden = true
        this.show()
        this.lobby.hidden = true
        this.battle.hidden = false
        this.begin()
        break
      case 'roster':
        if (this.match?.key !== m.key) break
        this.match.players = m.players
        this.stage?.roster(m.players)
        break
      case 'frame':
        if (this.match?.key !== m.key) return
        this.frame = m
        this.stage?.snapshot(m)
        break
      case 'result':
        if (this.match?.key !== m.key) return
        this.result = m
        this.stage?.end(m)
        break
    }
  }
  repaint(id: number, dress: Dress) {
    const p = this.match?.players.find((a) => a.id === id)
    if (!p) return
    p.dress = dress
    this.stage?.repaint(id, dress)
  }
  home() {
    const play = this.quickRestart
    this.quickRestart = undefined
    this.match = undefined
    this.frame = undefined
    this.result = undefined
    this.hide()
    if (play) {
      this.show()
      this.preferences()
      this.pending = performance.now() + 4000
      this.send('queue', { mode: play })
    }
  }
  dispose() {
    this.disposed = true
    this.listeners.abort()
    if (this.active) this.hide()
    this.open.remove()
    this.root.remove()
    this.incoming.remove()
  }
}
