import { showBook, firstVisit, closeGuide, readingGuide } from '../arcade/guide.ts'
import { icon } from '../tables/panels.ts'
import { paint } from '../../../src/icons.ts'
import type { Dress, Hooks } from '../../../src/hooks.ts'
import type { ActivityHost } from '../../../src/start.ts'
import type { Monitor } from '../monitor.ts'
import { command } from '../protocol/wire.ts'
import type { SnowMessage, Mode, Start, Invite, Lobby, IceFrame, Result } from './protocol.ts'
import { onlineTitle as titleFor } from '../online.ts'
import { bindInviteButton } from '../games/invites.ts'
import { Picker, roomPages } from './picker.ts'
import { command as binding, onBindings, isRebinding, textInput } from '../../../src/bindings.ts'
import type { SnowStage } from './stage.ts'
import './club.css'

export type Access = {
  held?: () => boolean
  arcade?: import('../arcade/club.ts').Arcade
  invitations?: Pick<import('../games/invites.ts').RoomInvites, 'open' | 'close' | 'isOpen'>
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
  practice: ['1 至 2 人', '独自或结伴迎战糯米雪人', 'bear'],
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
const menu = `<section class="frost-lobby" aria-label="雪球大作战">
  <div class="frost-top">
    <button data-ice="back" class="ice-glass"><i></i></button>
    <button data-ice="help" class="ice-glass wb-open" title="游戏手册" aria-label="游戏手册">${icon('help')}</button>
    <button data-ice="music" class="ice-glass" aria-label="切换声音"><i></i></button>
  </div>
  <div class="frost-select ice-main-page">
    <div class="ice-title"><small><i></i> 冬星雪堡 <b>✦</b> 冬日游乐场</small><h1>雪球<span>大作战</span></h1></div>
    <div class="ice-modes">${(Object.keys(modes) as Mode[])
      .map((mode) => {
        const [count, desc] = details[mode]
        return `<button class="ice-mode" data-mode="${mode}"><i></i><span><strong>${modes[mode]}</strong><b>${count}</b><small>${desc}</small></span><em>›</em></button>`
      })
      .join('')}</div>
    <p class="frost-info">每局满血开场，雪球自动补充，不消耗背包道具</p>
  </div>
  ${roomPages}
  <aside class="frost-friends ice-glass">
    <div class="ice-near-heading"><strong>附近 1v1</strong><small>同地图 · 12 米内</small></div>
    <div class="ice-near"></div>
    <label><input name="duel-invites" type="checkbox" checked> 接收约战邀请</label>
  </aside>
  <div class="ice-queue ice-glass" hidden><i></i><span></span><button data-ice="cancel">取消</button></div>
</section>
<section class="ice-battle" hidden></section>
<div class="ice-loading" role="status" hidden>正在铺雪…</div>
<div class="ice-text" role="status" hidden></div>`

// The live castle belongs to the snow lobby. Load it only when visiting the
// club, or start directly on the invited match's map when bypassing the lobby.
export class SnowClub {
  private access: Access
  private returnToGames?: () => void
  private root: HTMLElement
  private lobby: HTMLElement
  private battle: HTMLElement
  private incoming: HTMLElement
  private readonly permission: HTMLInputElement
  private loader: HTMLElement
  private line: HTMLElement
  private stage?: SnowStage
  private match?: Start
  private result?: Result
  private frame?: IceFrame
  private invitation?: Invite
  private state?: Lobby
  private cancel?: () => void
  private picker: Picker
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
    this.root = node('div', 'frost-game', document.body)
    this.root.innerHTML = menu
    this.root.hidden = true
    this.loader = el(this.root, '.ice-loading')
    this.lobby = el(this.root, '.frost-lobby')
    this.battle = el(this.root, '.ice-battle')
    this.line = el(this.root, '.ice-text')
    paint(el(this.lobby, '.ice-main-page .ice-title i'), 'snowball')
    this.picker = new Picker(this.lobby, modes, this.requestEntry)
    const back = el(this.lobby, '[data-ice=back]'),
      music = el(this.lobby, '[data-ice=music]')
    paint(el(back, 'i'), 'up')
    const update = () => {
      titleFor(back, '返回', 'KeyX', 'lobby')
      titleFor(music, '切换声音', 'KeyM', 'lobby')
    }
    update()
    this.listeners.signal.addEventListener('abort', onBindings(update), { once: true })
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
    bindInviteButton(el(this.incoming, '[data-ice=yes]'), this.listeners.signal)
    this.permission = el<HTMLInputElement>(this.lobby, 'input[name=duel-invites]')
    this.permission.checked = access.invites.allow
    this.permission.onchange = () => this.preferences()
    this.root.onclick = this.click
    this.incoming.onclick = this.click
    window.addEventListener('keydown', this.key, { capture: true, signal: this.listeners.signal })
  }
  private send = (op: string, meta: object = {}) =>
    this.access.send(command({ type: 'snow', cmd: { op, ...meta } }))
  get browsing() {
    return this.active && !this.match && !this.pending && !this.invitation && this.picker.browsing
  }
  dismissLobby() {
    if (this.active && !this.match) this.hide()
  }
  handleBack() {
    if (this.match) this.stage?.back()
    else if (this.active) this.back()
    else if (this.invitation) {
      this.send('cancel')
      this.clearInvite()
    } else return false
    return true
  }
  private blocked() {
    return this.access.blocked() || (!this.active && this.access.host.busy())
  }
  private key = (e: KeyboardEvent) => {
    if (
      document.body.matches('.at-mahjong,.at-doudizhu,.at-property') ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      textInput(e) ||
      isRebinding() ||
      e.defaultPrevented ||
      this.match
    )
      return
    if (readingGuide()) return
    const code = binding(e, this.active ? 'lobby' : 'play')
    if (this.active && (code === 'KeyX' || code === 'KeyM')) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.repeat) return
      if (code === 'KeyX') this.handleBack()
      else this.toggle()
    } else if (
      !this.active &&
      code === 'KeyX' &&
      this.invitation &&
      !document.querySelector('dialog[open]')
    ) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) this.handleBack()
    }
  }
  show(returnToGames?: () => void) {
    // Let users browse while the server acknowledges e.g. the initial hand.
    // Invitations and room entry still wait for outstanding gameplay writes.
    if (
      !this.match &&
      !returnToGames &&
      (this.access.host.busy() || document.querySelector('dialog[open]'))
    ) {
      this.access.api.notify('请先起身、退出拍摄或结束当前互动')
      return
    }
    if (this.active) return
    this.returnToGames = returnToGames
    this.active = true
    this.cancel = this.access.api.suspendInput()
    document.body.classList.add('at-rink')
    this.root.hidden = false
    this.lobby.hidden = !!this.match
    this.battle.hidden = !this.match
    if (!this.match) this.lobby.querySelector<HTMLButtonElement>('.ice-mode')?.focus({ preventScroll: true })
    if (!this.match) firstVisit('snow')
    this.refreshMusic()
    this.lastRequest = 0
    this.lastList = ''
    this.displayLobby()
    this.loader.hidden = false
    const generation = ++this.generation
    void import('./stage.ts')
      .then(({ SnowStage }) => {
        if (!this.active || generation !== this.generation) return
        const stage = (this.stage = new SnowStage(this.access, this.battle, this.quit, this.match?.map ?? 0))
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
    if (this.access.arcade?.watching) this.access.arcade.stop()
    else if (this.match) this.send('quit', { key: this.match.key })
    else this.send('cancel')
    this.hide()
    this.access.api.notify('雪场加载失败，已退出。请刷新页面后重试')
  }
  private hide() {
    closeGuide('snow')
    this.returnToGames = undefined
    this.generation++
    this.release?.()
    this.release = undefined
    this.stage?.dispose()
    this.stage = undefined
    this.cancel?.()
    this.cancel = undefined
    this.active = false
    this.picker.reset()
    this.root.hidden = true
    this.line.hidden = true
    this.state = undefined
    this.pending = 0
    this.lastOptions = ''
    document.body.classList.remove('at-rink')
    if (!this.disposed) el(document, '#world').focus({ preventScroll: true })
  }
  private back() {
    if (this.pending) return
    if (this.invitation) {
      this.send('cancel')
      this.clearInvite()
      this.displayLobby()
      return
    }
    if (!this.state?.closed && this.picker.back()) return
    this.send('cancel')
    if (!this.state?.closed) this.returnToGames?.()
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
    if (op === 'help') return showBook('snow')
    if (op === 'music') return this.toggle()
    if (this.match) return
    if (op === 'cancel') {
      this.clearInvite()
      this.send('cancel')
      this.pending = 0
      this.nextClick = 0
      return
    }
    if (op === 'yes' || op === 'no') {
      if (this.invitation?.op !== 'invite' || this.access.held?.()) return
      const { key, until } = this.invitation
      const yes = op === 'yes' && !this.blocked() && this.access.invites.allow
      this.clearInvite()
      if (until > this.access.now()) this.send('answer', { key, yes })
      return
    }
    if (op === 'invite') this.requestEntry('invite', { player: Number(btn.dataset.id) })
    else this.picker.choose(btn)
  }
  private requestEntry = (op: 'create' | 'join' | 'invite', meta: object) => {
    if (this.pending || this.invitation || this.state?.closed || performance.now() < this.nextClick) return
    if (this.access.blocked()) {
      this.note('正在同步角色，稍后即可入场')
      return
    }
    this.nextClick = performance.now() + 180
    this.pending = performance.now() + 4000
    this.preferences()
    if (!this.send(op, meta)) {
      this.pending = 0
      this.note('连接中断，请重试')
    }
    this.displayLobby()
  }
  private clearInvite() {
    this.invitation = undefined
    this.incoming.hidden = true
  }
  private preferences() {
    const allow = this.permission.checked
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
      inv = this.invitation
    const queue = el(this.lobby, '.ice-queue')
    const joined = inv?.op === 'sent'
    queue.hidden = !(joined || this.pending || state?.closed)
    if (!queue.hidden) {
      el(queue, 'span').textContent = state?.closed
        ? '跨年烟花即将开始，稍后再来玩吧'
        : joined
          ? '等待 ' +
            inv.name +
            ' 回应　' +
            Math.max(0, Math.ceil((inv.until - this.access.now()) / 1000)) +
            ' 秒'
          : '正在入场…'
      el(queue, 'button').hidden = !joined
    }
    const locked = !!(this.pending || state?.closed || inv)
    this.picker.update(locked, state?.counts)
    for (const btn of this.lobby.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      const mode = btn.dataset.mode as Mode,
        count = state?.counts[mode] ?? 0
      const tag = el(btn, 'b'),
        value = count ? count + ' 间可加入' : details[mode][0]
      if (tag.textContent !== value) tag.textContent = value
    }
    const list = el(this.lobby, '.ice-near')
    const names = state?.nearby ?? []
    const update = JSON.stringify([locked, names.map((n) => [n.id, n.name, n.retry > this.access.now()])])
    if (this.lastList === update) return
    this.lastList = update
    list.replaceChildren()
    if (!names.length) {
      node('p', 'ice-empty', list).textContent = joined
        ? '等待对方回应'
        : '走近同一张地图上的玩家，邀请对方去雪场单挑。对方接受后开赛。'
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
    if (!this.access.arcade?.watching) this.send('ready', { key: this.match.key })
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
        if (m.until <= this.access.now()) return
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
        if (m.players) for (const p of m.players) if (p.bot) p.name = '[机器人] ' + p.name
        closeGuide('snow')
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
        for (const p of m.players) if (p.bot) p.name = '[机器人] ' + p.name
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
  pause() {
    closeGuide('snow')
    this.clearInvite()
    this.stage?.pause()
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
      this.send('create', { mode: play, rounds: 1 })
    }
  }
  dispose() {
    this.disposed = true
    this.listeners.abort()
    if (this.active) this.hide()
    this.root.remove()
    this.incoming.remove()
  }
}
