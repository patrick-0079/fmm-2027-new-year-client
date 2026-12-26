import { showBook, firstVisit, closeGuide, readingGuide, actionClock } from '../arcade/guide.ts'
import { command, isRebinding, keyName, textInput } from '../../../src/bindings.ts'
import type { Dress } from '../../../src/hooks.ts'
import type { ActivityHost } from '../../../src/start.ts'
import { escape, tool } from '../tables/panels.ts'
import type { TableAccess } from '../tables/club.ts'
import { symbol, sigil, family } from './art.ts'
import {
  defaults,
  events,
  timeText,
  cards,
  type Settings,
  type Board,
  type Play,
  type Table,
  type Piece,
  type PropertyMessage,
} from './protocol.ts'
import { billLines, boardChoices, cardDetail, caution, eventDetail, markTargets, whyCard } from './explain.ts'
import * as ui from './panels.ts'
import type { EstateStage } from './stage.ts'
import './club.css'

type Panel = '' | 'leave' | 'scores' | 'settings' | 'slot' | 'tile' | 'confirm'
type Page = 'lobby' | 'number' | 'builder' | 'waiting' | 'board' | 'podium'
function set(parent: HTMLElement, selector: string, value: string) {
  const el = parent.querySelector(selector)
  if (el && el.textContent !== value) el.textContent = value
}
function bool(n: string) {
  return n === 'true' ? true : n === 'false' ? false : /^\d+$/.test(n) ? Number(n) : n
}

export class PropertyClub {
  private root = document.createElement('section')
  private viewport = document.createElement('div')
  private top = document.createElement('header')
  private body = document.createElement('div')
  private toast = document.createElement('div')
  private modal = document.createElement('dialog')
  private stop = new AbortController()
  private previous?: () => void
  private release?: () => void
  private restore?: () => void
  private t?: Table
  private pinned?: number
  private layout?: Board
  private people: (Piece | null)[] = []
  private stage?: EstateStage
  private loading = false
  private generation = 0
  private page: Page = 'lobby'
  private panel: Panel = ''
  private lock = 0
  private poll = 0
  private alert = 0
  private number = 0
  private openRooms = 0
  private holding = false
  private slot = -1
  private aim = -1
  private owners = false
  private tile = -1
  private hidden = false
  private pending = -1
  private level: import('../tables/protocol.ts').Difficulty = 'normal'
  private draft = { ...defaults }
  private listed = true
  private views = new WeakMap<HTMLElement, string>()
  pause() {
    closeGuide('property')
    this.releaseRank()
    this.popup('')
    this.unlock()
  }
  private lastUpdate = 0
  private drawFail = false
  constructor(
    private access: TableAccess,
    private host: ActivityHost,
    private suspend: () => () => void,
    private frame: () => void
  ) {
    this.root.className = 'mj property'
    this.root.addEventListener('change', (e) => {
      const el = e.target as HTMLInputElement
      if (el.name === 'difficulty') this.level = el.value as typeof this.level
      if (el.name === 'listed') this.listed = el.checked
    })
    const preview = (e: Event) => {
      const p = this.t?.play
      if (!p || this.t?.watch) return
      const option = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-act]') : null
      const a = option && p.choices[Number(option.dataset.act)]
      if (this.aim >= 0) {
        this.stage?.markers(this.aim, a?.op === 'card' && a.slot === this.aim ? a.target : -1)
      } else if (this.panel === 'slot') {
        const target = a?.op === 'card' ? a.target : -1
        const card = p.hand[this.slot]
        this.stage?.markers(this.slot, [4, 11, 13, 14].includes(card) ? p.players[target]?.pos : target)
      } else if (p.phase === 'fork') this.stage?.markers(-1, a?.op === 'road' ? a.tile : -1)
    }
    this.root.addEventListener('pointerover', preview)
    this.root.addEventListener('focusin', preview)
    this.root.hidden = true
    this.root.setAttribute('aria-label', '星愿大富翁')
    this.top.className = 'mj-header'
    this.body.className = 'mj-stage'
    this.viewport.className = 'st-surface'
    this.toast.className = 'mj-toast'
    this.toast.hidden = true
    this.toast.setAttribute('role', 'status')
    this.modal.className = 'st-window st-dialog'
    this.modal.setAttribute('aria-labelledby', 'st-popup-title')
    this.modal.oncancel = (e) => e.preventDefault()
    this.root.append(this.viewport, this.top, this.body, this.toast, this.modal)
    document.body.append(this.root)
    const { signal } = this.stop
    this.root.addEventListener('click', this.click, { signal })
    this.root.addEventListener(
      'submit',
      (e) => {
        e.preventDefault()
        const input = this.body.querySelector('input')
        if (input && /^[1-9][0-9]{5}$/.test(input.value)) this.order({ op: 'join', code: +input.value })
        else this.note('请输入六位房间号')
      },
      { signal }
    )
    window.addEventListener('keydown', this.keyDown, { signal, capture: true })
    window.addEventListener(
      'keyup',
      (e) => {
        if (command(e, 'property') === 'Tab') this.releaseRank()
      },
      { signal, capture: true }
    )
    window.addEventListener('blur', () => this.releaseRank(), { signal })
  }
  get active() {
    return !!this.release
  }
  get browsing() {
    return this.active && !this.t && this.page === 'lobby' && !this.panel && !this.lock
  }
  private releaseRank() {
    if (this.holding && this.panel === 'scores') this.popup('')
    this.holding = false
  }
  private keyDown = (e: KeyboardEvent) => {
    if (
      !this.active ||
      readingGuide() ||
      e.defaultPrevented ||
      e.isComposing ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      isRebinding() ||
      textInput(e) ||
      this.root.hidden
    )
      return
    const k = command(e, 'property')
    // During targeting, let Tab and Space operate the accessible list, never roll a die.
    if (this.aim >= 0 && (k === 'Tab' || k === 'Space')) return
    if (this.panel && !(k === 'KeyX' || (k === 'Tab' && this.holding))) return
    if (
      !['KeyX', 'KeyM'].includes(k) &&
      (this.page !== 'board' ||
        ![
          'Tab',
          'Home',
          'KeyH',
          'KeyO',
          'Space',
          'Digit1',
          'Digit2',
          'Digit3',
          'Digit4',
          'Digit5',
          'Digit6',
        ].includes(k))
    )
      return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (e.repeat) return
    if (this.t?.watch && (k === 'KeyO' || k === 'Space' || k.startsWith('Digit'))) return
    if (k === 'KeyX') this.back()
    else if (k === 'KeyM') this.sound()
    else if (k === 'KeyH') this.hideUi()
    else if (k === 'KeyO') this.popup('settings')
    else if (k === 'Tab') {
      this.holding = true
      this.popup('scores')
    } else if (k === 'Home') this.follow()
    else if (k === 'Space') {
      const index = this.t?.play?.choices.findIndex((a) => a.op === 'roll') ?? -1
      if (index >= 0) this.act(index)
    } else if (k.startsWith('Digit')) this.pickSlot(+k.slice(-1) - 1, true)
  }
  private note(s: string) {
    clearTimeout(this.alert)
    this.toast.textContent = s
    this.toast.hidden = false
    this.alert = window.setTimeout(() => (this.toast.hidden = true), 2400)
  }
  private enter() {
    if (this.active) return
    if (document.pointerLockElement) document.exitPointerLock()
    this.release = this.suspend()
    this.root.hidden = false
    document.body.classList.add('at-property')
    this.restore = this.host.present(this.draw)
    this.poll = window.setInterval(() => {
      if (this.browsing) this.access.send({ type: 'property', cmd: { op: 'lobby' } })
    }, 2500)
  }
  show(back?: () => void) {
    if (this.active) return
    if (!back && this.access.busy()) {
      this.access.notify('请先结束当前互动')
      return
    }
    this.previous = back
    this.enter()
    this.page = 'lobby'
    this.render()
    this.access.send({ type: 'property', cmd: { op: 'lobby' } })
    this.body.querySelector<HTMLElement>('.mj-entry')?.focus({ preventScroll: true })
    firstVisit('property')
  }
  private order(cmd: { op: string; [k: string]: unknown }) {
    if (this.t?.watch) return
    if (this.lock || (this.access.held?.() && cmd.op !== 'leave')) return
    if (!this.t && this.access.pending()) {
      this.note('正在同步角色，请稍后再试')
      return
    }
    if (!this.access.send({ type: 'property', cmd })) {
      this.note('网络中断，请重试')
      return
    }
    this.lock = window.setTimeout(() => {
      this.unlock()
      this.note('等待回应超时，请重试')
    }, 4500)
  }
  private unlock() {
    clearTimeout(this.lock)
    this.lock = 0
  }
  private act(index: number, confirmed = false) {
    const t = this.t,
      p = t?.play
    if (!t || t.watch || !p || this.lock || !p.choices[index]) return
    if (this.aim >= 0) {
      const a = p.choices[index]
      if (a.op !== 'card' || boardChoices(t, this.aim).get(a.target) !== index) return
    }
    if (!confirmed && caution(p.choices[index], p, t.self)) {
      this.pending = index
      this.popup('confirm')
      return
    }
    this.popup('')
    this.order({ op: 'act', key: t.key, hand: t.number, step: p.step, choice: index })
  }
  private options(which: string) {
    const t = this.t,
      p = t?.play
    if (!t || t.watch || !p) return
    const values = ui.optionValues(p, t.self)
    if (which !== 'autoRent' && which !== 'autoGuard' && which !== 'shieldFirst' && which !== 'auto') return
    values[which] = !values[which]
    const { autoRent: rent, autoGuard: guard, shieldFirst, auto } = values
    this.order({ op: 'options', key: t.key, hand: t.number, rent, guard, shieldFirst, auto })
  }
  private sound() {
    this.access.toggleSound()
    this.header()
  }
  private hideUi() {
    if (this.page !== 'board') return
    this.stopAiming()
    this.hidden = !this.hidden
    this.root.classList.toggle('st-clean', this.hidden)
    this.stage?.targets(-1, this.owners && !this.hidden)
    if (this.hidden)
      this.note(
        document.body.classList.contains('touch')
          ? '点右上角恢复界面'
          : '按 ' + keyName('KeyH', 'property') + ' 或点右上角恢复界面'
      )
  }
  dismissOverlay() {
    if (this.panel || this.aim >= 0) this.popup('')
    else if (this.hidden) this.hideUi()
    else return false
    return true
  }
  back() {
    if (this.dismissOverlay() || this.lock) return
    if (this.page === 'podium') {
      this.toWaiting()
      return
    }
    if (this.t) {
      this.popup('leave')
      return
    }
    if (this.page !== 'lobby') {
      this.page = 'lobby'
      this.render()
      return
    }
    this.previous?.()
    this.home()
  }
  private pickSlot(slot: number, keyboard = false) {
    if (this.lock || this.t?.watch || this.t?.play?.hand?.[slot] === undefined) return
    if (this.aim === slot) {
      this.stopAiming()
      return
    }
    if (!this.hidden && this.stage && boardChoices(this.t, slot).size) {
      this.aim = slot
      this.render()
      if (keyboard) this.body.querySelector<HTMLElement>('.st-aim summary')?.focus({ preventScroll: true })
      return
    }
    this.slot = slot
    this.popup('slot')
  }
  private stopAiming() {
    if (this.aim < 0) return
    this.aim = -1
    this.root.classList.remove('st-aiming')
    if (this.page === 'board' && this.t?.play && this.layout) this.render()
  }
  private click = (e: MouseEvent) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button')
    if (!b || b.disabled) return
    const d = b.dataset,
      t = this.t
    if (d.focus !== undefined) {
      this.follow(+d.focus)
      return
    }
    if (d.option) {
      if (this.page === 'builder') {
        const k = d.option as keyof Settings
        this.draft = { ...this.draft, [k]: bool(d.value!) }
        const offset = this.body.querySelector('.st-builder')?.scrollTop ?? 0
        this.render()
        const box = this.body.querySelector('.st-builder')
        if (box) box.scrollTop = offset
        this.body
          .querySelector<HTMLElement>('[data-option=' + k + '][aria-pressed=true]')
          ?.focus({ preventScroll: true })
      } else this.options(d.option)
      return
    }
    if (d.act !== undefined) {
      this.act(+d.act)
      return
    }
    if (d.slot !== undefined) {
      this.pickSlot(+d.slot, e.detail === 0)
      return
    }
    switch (d.mj) {
      case 'cancel-target':
        this.stopAiming()
        break
      case 'owners':
        this.owners = !this.owners
        this.header()
        this.stage?.targets(this.aim, this.owners)
        break
      case 'accept-risk':
        if (this.panel === 'confirm') this.act(this.pending, true)
        break
      case 'back':
        this.back()
        break
      case 'close':
        this.popup('')
        break
      case 'rules':
        showBook('property', () => {
          const p = this.t?.play
          if (!p) return ''
          return actionClock(
            p.phase === 'meteor' ? '全员选卡' : (this.t?.seats[p.actor]?.name ?? '行动中'),
            ['defend', 'meteor', 'rest', 'end'].includes(p.phase) ? p.due : p.deadline,
            this.access.now()
          )
        })
        break
      case 'scores':
      case 'settings':
        this.popup(d.mj)
        break
      case 'sound':
        this.sound()
        break
      case 'code':
        this.page = 'number'
        this.render()
        this.body.querySelector('input')?.focus()
        break
      case 'create':
        this.page = 'builder'
        this.render()
        break
      case 'build':
        this.order({ op: 'build', difficulty: this.level, private: !this.listed, rules: this.draft })
        break
      case 'random':
        this.order({ op: 'join' })
        break
      case 'return':
        this.order({ op: 'return' })
        break
      case 'invite':
        if (t && !t.private && !t.play) this.access.invitations?.open('property', t.key, t.code)
        break
      case 'ready':
        if (t) this.order({ op: 'ready', key: t.key, epoch: t.epoch, yes: !t.seats[t.self]?.ready })
        break
      case 'leave':
        if (t) {
          this.popup('')
          this.order({ op: 'leave', key: t.key })
        }
        break
      case 'continue':
        this.toWaiting()
        break
      case 'manual':
        this.options('auto')
        break
      case 'follow':
        this.follow()
        break
      case 'overview':
        this.stage?.overview()
        if (t?.watch) {
          this.pinned = undefined
          this.render()
        }
        break
      case 'hide':
        this.hideUi()
        break
      case 'copy':
        if (t) void this.copy(t.code)
        break
      case 'reload':
        this.drawFail = false
        this.load()
        break
    }
  }
  private async copy(n: number) {
    try {
      await navigator.clipboard.writeText(String(n))
      this.note('已复制房间号')
    } catch {
      this.note('房间号 ' + n)
    }
  }
  private toWaiting() {
    this.clearStage()
    this.page = 'waiting'
    this.render()
  }
  private paint(el: HTMLElement, html: string) {
    if (this.views.get(el) === html) return
    this.views.set(el, html)
    el.innerHTML = html
  }
  private updateBills(t: Table, p: Play) {
    // Rank and payment order can change independently. Keep native details
    // and summary nodes in their seats, including when a newer bill arrives.
    for (const slot of this.modal.querySelectorAll<HTMLElement>('[data-bill]')) {
      const seat = Number(slot.dataset.bill)
      const bill = p.bills?.[seat]
      if (!bill) {
        if (slot.firstChild) slot.replaceChildren()
        continue
      }
      if (!slot.firstChild) slot.innerHTML = '<details class="st-bill"><summary></summary><p></p></details>'
      const { summary, detail } = billLines(bill, t.seats[seat]!.name)
      set(slot, 'summary', summary)
      set(slot, 'p', detail)
    }
  }
  private popup(name: Panel): void {
    this.stopAiming()
    if (this.panel === 'slot' && name !== 'slot') {
      this.stage?.markers()
      for (const el of this.body.querySelectorAll('.st-target')) el.classList.remove('st-target')
    }
    if (!name) {
      this.panel = ''
      this.modal.close()
      this.modal.replaceChildren()
      this.holding = false
      return
    }
    const t = this.t,
      p = t?.play
    let title = '',
      text = ''
    let refresh: (() => void) | undefined
    if (name === 'leave') {
      title = '退出房间？'
      text = `<p>${p ? '离开后由机器人接手，本局无法重新参赛。最后一名真人离开或断线后房间解散。' : '离开后将释放你的座位。'}</p><footer><button class="mj-minor" data-mj="close">留下</button><button class="mj-gold" data-mj="leave">确认退出</button></footer>`
    } else if (t && p && this.layout) {
      if (name === 'confirm') {
        const a = p.choices[this.pending]
        if (!a || t.watch) return this.popup('')
        title = ui.actionText(a, t, p, this.layout)
        text = `<p>${caution(a, p, t.self)}</p><footer><button class="mj-minor" data-mj="close">取消</button><button class="mj-gold" data-mj="accept-risk">确认</button></footer>`
      } else if (name === 'scores') {
        const gallery =
          t.watch && p.visibleHands && t.rules.cards !== 'off'
            ? { hands: p.visibleHands, people: this.people, actor: p.actor }
            : undefined
        title = gallery ? '资产排行与全员手牌' : '资产排行'
        const ranking = ui.ranking(
          t.seats.map((v) => v!.name),
          p.players.map((q) => q.assets),
          t.rules.teams,
          [],
          t.watch ? -1 : t.self,
          t.seats.map((s) => !!s?.bot),
          gallery,
          t.seats.map((s) => s?.control)
        )
        text = '<div class="st-leaders"></div>'
        if (t.rules.teams)
          text +=
            '<p>队友免租，破产按零计。' +
            (p.players.length % 2
              ? '按开局人数比较人均，蓝队交租补贴 ' + p.subsidies[1] + '%。'
              : '比较团队总资产。') +
            '</p>'
        text += t.seats.map((_, i) => `<div data-bill="${i}"></div>`).join('')
        if (!t.watch) text += '<p class="st-balance"></p>'
        refresh = () => {
          this.paint(this.modal.querySelector<HTMLElement>('.st-leaders')!, ranking)
          this.updateBills(t, p)
          if (!t.watch) {
            const mine = p.players[t.self]
            set(
              this.modal,
              '.st-balance',
              `现金 ${mine.cash} · 存款 ${mine.savings} · 地产净值 ${mine.assets - mine.cash - mine.savings}`
            )
          }
        }
      } else if (name === 'settings') {
        if (t.watch) return this.popup('')
        title = '棋局设置'
        const values = ui.optionValues(p, t.self)
        text = ui.options(values)
        refresh = () => {
          for (const [id, on] of Object.entries(values))
            this.modal.querySelector(`[data-option="${id}"]`)?.setAttribute('aria-checked', String(on))
        }
      } else if (name === 'slot') {
        const id = p.hand[this.slot]
        if (id === undefined) return this.popup('')
        title = cards[id][0]
        const actions = ui.actionButtons(p, t, this.layout, this.slot)
        const reason = whyCard(p, t.self, id)
        this.stage?.markers(this.slot)
        const { players } = markTargets(p, this.slot)
        for (const el of this.body.querySelectorAll<HTMLElement>('[data-focus]'))
          el.classList.toggle('st-target', players.has(Number(el.dataset.focus)))
        text =
          `<div class="st-preview" style="--card:${family(id)}">${sigil(id)}<p>${cards[id][1]}<br><small>${cardDetail(id)}</small></p></div>` +
          (actions ? `<div class="st-options">${actions}</div>` : `<p>${reason}</p>`)
      } else if (name === 'tile') {
        if (!this.layout.tiles[this.tile]) return this.popup('')
        title = '查看地块'
        const description = ui.describe(this.tile, this.layout, t, p)
        text = '<div class="st-inspection"></div>'
        refresh = () => this.paint(this.modal.querySelector<HTMLElement>('.st-inspection')!, description)
      }
    } else return this.popup('')
    if (refresh && this.modal.open && this.panel === name) {
      const offset = this.modal.scrollTop
      refresh()
      this.modal.scrollTop = offset
      return
    }
    this.panel = name
    this.modal.dataset.panel = name
    this.modal.innerHTML =
      `<div class="st-title"><h2 id="st-popup-title">${escape(title)}</h2>${tool('close', '关闭 · ' + keyName('KeyX', 'property'), 'close')}</div>` +
      text
    refresh?.()
    if (!this.modal.open) this.modal.showModal()
  }
  private inspect = (tile: number) => {
    if (this.page !== 'board' || this.panel || this.hidden) return
    if (this.aim >= 0 && this.t) {
      const choice = boardChoices(this.t, this.aim).get(tile)
      if (choice !== undefined) this.act(choice)
      else this.note('请点选金框目标')
      return
    }
    this.tile = tile
    this.popup('tile')
  }
  private follow(seat?: number) {
    const t = this.t
    if (!t?.play) return
    this.pinned = seat
    this.stage?.follow(seat ?? (t.watch ? t.play.actor : t.self))
    if (t.watch) this.render()
  }
  private header() {
    const t = this.t
    this.paint(this.top, ui.header(this.access.sound(), t, this.page === 'board'))
    this.top.querySelector('[data-mj=owners]')?.setAttribute('aria-pressed', String(this.owners))
    // Keep the button that opened the dialog available for native focus restoration.
    if (this.page === 'board' && t?.play) {
      set(this.top, '.st-area small', `第 ${t.play.round} 轮`)
      set(this.top, '.st-timer small', t.play.final ? '最终庆典' : t.rules.teams ? '红蓝组队' : '个人赛')
    }
  }

  private render() {
    this.header()
    const t = this.t
    this.root.dataset.page =
      this.page === 'board' || this.page === 'podium'
        ? 'board'
        : this.page === 'waiting' || this.page === 'builder'
          ? 'waiting'
          : 'lobby'
    this.root.dataset.view = this.page
    if (!t) {
      this.body.innerHTML =
        this.page === 'builder'
          ? ui.builder(this.draft, this.listed, this.level)
          : ui.welcome(this.page === 'number', this.number || null)
      this.availability()
      return
    }
    if (this.page === 'waiting') {
      this.body.innerHTML = ui.waiting(t, this.people, !!this.access.invitations)
      return
    }
    if (this.page === 'podium' && t.report) {
      // Ready votes and departures do not change the immutable match report.
      if (!this.body.querySelector('.st-result')) this.body.innerHTML = ui.result(t.report, t.watch)
      return
    }
    const p = t.play,
      b = this.layout
    if (!p || !b) return
    if (!this.body.querySelector('.st-deck')) {
      this.body.innerHTML = `<aside class="st-roster"></aside><aside class="st-command"></aside>
        <div class="st-deck"></div><div class="st-marquee"></div><div class="st-event"></div>
        <div class="st-mods"></div><button class="mj-tool st-reveal" data-mj="hide" title="恢复界面">${symbol('hide')}</button>
        <div class="st-preparing">正在点亮棋盘…</div>`
    }
    const draw = (selector: string, html: string) => {
      this.paint(this.body.querySelector<HTMLElement>(selector)!, html)
    }
    draw('.st-roster', ui.stats(t, p, this.people, this.pinned))
    draw('.st-deck', t.watch ? ui.galleryHand(t, p, this.pinned ?? p.actor) : ui.pocket(p))
    this.root.classList.toggle('st-aiming', this.aim >= 0)
    for (const button of this.body.querySelectorAll<HTMLElement>('[data-slot]')) {
      const selected = Number(button.dataset.slot) === this.aim
      button.classList.toggle('aiming', selected)
      button.setAttribute('aria-pressed', String(selected))
    }
    draw('.st-command', ui.actions(t, p, b, this.aim))
    this.stage?.targets(this.aim, this.owners && !this.hidden)
    const msg = p.history
      .slice(-2)
      .map(([, s]) => escape(s).replace(/#([1-6])/g, (_a, n) => ui.flag(+n - 1) + ui.who(t, +n - 1)))
      .map((x) => '<p>' + x + '</p>')
      .join('')
    draw('.st-marquee', msg)
    draw(
      '.st-event',
      p.event ? events[p.event.kind] + '<small>' + eventDetail[p.event.kind] + '</small>' : ''
    )
    draw(
      '.st-mods',
      [
        '物价 ×' + (p.inflation / 100).toFixed(2) + (p.nextRaise ? ' · 第 ' + p.nextRaise + ' 轮上调' : ''),
        p.nextDouble ? '下轮钟楼双倍' : '',
        p.dark ? '本轮停电 −50%' : '',
        p.trade ? '本轮商业 +30%' : '',
        p.fair ? '本轮商街 +20%' : '',
        p.doubleClock ? '钟楼双倍' : '',
        p.final ? '冲刺 +10%' : '',
      ]
        .filter(Boolean)
        .map((s) => '<span>' + s + '</span>')
        .join('')
    )
    this.timer(this.access.now())
  }
  private availability() {
    set(
      this.body,
      '.mj-available',
      this.openRooms ? '可加入 ' + this.openRooms + ' 个房间' : '暂时没有等待中的房间'
    )
  }
  private clearStage() {
    this.aim = -1
    this.root.classList.remove('st-aiming')
    this.generation++
    this.loading = false
    this.drawFail = false
    this.stage?.dispose()
    this.stage = undefined
    this.layout = undefined
    this.viewport.replaceChildren()
    this.viewport.hidden = true
  }
  private fail() {
    if (this.drawFail) return
    this.drawFail = true
    this.stage?.dispose()
    this.stage = undefined
    const msg = this.body.querySelector<HTMLElement>('.st-preparing')
    if (msg) {
      msg.hidden = false
      msg.innerHTML = '棋盘加载失败 <button data-mj="reload" class="mj-minor">重新加载</button>'
    }
  }
  private load() {
    const b = this.layout
    if (!b || this.stage || this.loading || this.drawFail) return
    this.loading = true
    const gen = this.generation
    void import('./stage.ts')
      .then(({ EstateStage }) => {
        if (gen !== this.generation || !this.t) return
        this.viewport.hidden = false
        this.stage = new EstateStage(this.host.graphics, b, this.viewport, this.inspect)
        this.stage.sync(this.t, this.people, this.pinned)
        this.stage.targets(this.aim, this.owners)
        const msg = this.body.querySelector<HTMLElement>('.st-preparing')
        if (msg) msg.hidden = true
      })
      .catch((e) => {
        if (gen === this.generation) {
          console.error('星愿棋盘', e)
          this.fail()
        }
      })
      .finally(() => {
        if (gen === this.generation) this.loading = false
      })
  }
  private timer(now: number) {
    const p = this.t?.play
    if (!p) return
    const left = p.end === null ? Infinity : p.end - now
    set(this.top, '[data-time]', p.end === null ? '不限时' : timeText(left))
    this.root.classList.toggle('st-final', left <= 60000)
    const total = p.phase === 'meteor' ? 12 : p.phase === 'defend' ? 5 : 20
    const turn = Math.max(0, ((total === 20 ? p.deadline : p.due) - now) / 1000)
    const visible = p.phase !== 'rest' && p.phase !== 'end'
    set(this.body, '[data-turn-time]', visible ? Math.ceil(turn) + ' s' : '')
    this.body.querySelector('.st-command')?.classList.toggle('urgent', visible && turn <= 5)
    const track = this.body.querySelector<HTMLElement>('.st-track i')
    if (track) track.style.transform = 'scaleX(' + (visible ? Math.min(1, turn / total) : 0) + ')'
    const pop = this.body.querySelector<HTMLElement>('.st-event')
    if (pop) pop.hidden = !p.event || now - p.event.at > 4300
  }
  private draw = (dt: number) => {
    this.frame()
    const now = this.access.now()
    if (this.stage && !this.drawFail) {
      try {
        this.stage.draw(dt, now)
      } catch (e) {
        console.error('星愿棋盘', e)
        this.fail()
      }
    }
    if (this.page === 'board' && performance.now() - this.lastUpdate > 100) {
      this.lastUpdate = performance.now()
      this.timer(now)
    }
  }
  accept(m: PropertyMessage) {
    if (m.op === 'lobby') {
      if (!this.active || this.t) return
      this.openRooms = m.openings
      if ((m.back ?? 0) !== this.number) {
        this.number = m.back ?? 0
        this.render()
      } else this.availability()
      return
    }
    this.unlock()
    if (m.op === 'notice') {
      if (this.active) this.note(m.message)
      else this.access.notify(m.message)
      return
    }
    const last = this.t
    const sameMatch = last?.key === m.key && last.number === m.number && !!last.watch === !!m.watch
    if (
      this.aim >= 0 &&
      (!sameMatch ||
        m.play?.step !== last?.play?.step ||
        m.play?.hand[this.aim] !== last?.play?.hand[this.aim] ||
        !boardChoices(m, this.aim).size)
    )
      this.stopAiming()
    if (!sameMatch || !!last.play !== !!m.play) {
      closeGuide('property')
      this.popup('')
    }
    if (!this.active) this.enter()
    if (!sameMatch || (m.play && !last.play)) this.clearStage()
    this.t = m
    this.people = m.seats.map((s, i) =>
      !s ? null : s.piece === undefined ? (this.people[i] ?? null) : s.piece
    )
    if (m.board) this.layout = m.board
    if (m.play) {
      if (!sameMatch || !last.play) {
        this.pinned = undefined
        this.body.replaceChildren()
        this.access.cue('ready')
      } else if (last.play.step !== m.play.step) {
        // Only an action tied to a previous step is no longer valid.
        if (this.panel === 'slot' || this.panel === 'confirm') this.popup('')
        if (last.play.motion.seq !== m.play.motion.seq) this.access.cue('tile')
      }
      this.page = 'board'
      this.load()
    } else if (m.report && (last?.play || this.page === 'podium')) {
      this.hidden = false
      this.root.classList.remove('st-clean')
      if (last?.play) this.access.cue('win')
      this.page = 'podium'
    } else {
      this.page = 'waiting'
    }
    this.stage?.sync(m, this.people, this.pinned)
    this.render()
    if (this.panel === 'scores' || this.panel === 'tile' || this.panel === 'settings') this.popup(this.panel)
  }
  repaint(id: number, dress: Dress) {
    const i = this.people.findIndex((q) => q?.id === id)
    if (i >= 0) {
      this.people[i]!.dress = dress
      this.stage?.repaint(i, dress)
    }
  }
  home() {
    closeGuide('property')
    this.unlock()
    clearInterval(this.poll)
    clearTimeout(this.alert)
    this.clearStage()
    this.popup('')
    this.root.hidden = true
    this.hidden = false
    this.root.classList.remove('st-clean')
    this.number = 0
    this.openRooms = 0
    this.t = undefined
    this.previous = undefined
    this.people = []
    this.body.replaceChildren()
    this.toast.hidden = true
    document.body.classList.remove('at-property')
    this.restore?.()
    this.restore = undefined
    this.release?.()
    this.release = undefined
    document.getElementById('world')?.focus({ preventScroll: true })
  }
  dispose() {
    this.stop.abort()
    if (this.active) this.home()
    this.root.remove()
  }
}
