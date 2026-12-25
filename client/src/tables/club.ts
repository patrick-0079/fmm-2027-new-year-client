import { showBook, firstVisit, closeGuide, readingGuide, actionClock } from '../arcade/guide.ts'
import { command, isRebinding, keyName, textInput } from '../../../src/bindings.ts'
import { visibility, fillOption } from '../arcade/widgets.ts'
import { createSettings, modePicker, roomCode, sparkle, tool } from './panels.ts'
import type { GameId, TableInfo, TableOrder, Message } from './protocol.ts'
import './club.css'
export type TableAccess = {
  held?: () => boolean
  invitations?: Pick<import('../games/invites.ts').RoomInvites, 'open'>
  send: (msg: { type: GameId | 'property'; cmd: object }) => boolean
  now: () => number
  busy: () => boolean
  pending: () => boolean
  notify: (msg: string) => void
  enter: () => () => void
  sound: () => boolean
  toggleSound: () => void
  cue: (kind: 'tile' | 'ready' | 'win') => void
}
type Overlay = 'create' | 'scores' | 'leave' | ''

type Layout<T extends TableInfo> = {
  id: T['type']
  name: string
  menu: (join: boolean, backTo: number | null) => string
  result: (report: NonNullable<T['report']>, t: T) => string
  scores: (t: T) => string
  waiting: (t: T, canInvite: boolean) => string
}
// Trading a hand or rejoining never touches local storage. Disposing the
// authenticated room removes all private DOM, timers and input handlers.
export abstract class TableClub<T extends TableInfo, A extends { op: string }> {
  protected unchanged(_next: T, _prev: T) {
    return false
  }
  protected abstract board(t: T): string
  protected abstract onButton(el: HTMLButtonElement, t: T, event: MouseEvent): boolean
  protected abstract cancelSelection(): boolean
  protected abstract resetSelection(): void
  protected abstract changed(t: T, prev?: T): void
  protected afterDraw() {}
  protected finished() {}
  protected abstract animated(t: T, prev?: T): void
  protected readonly access: TableAccess
  private readonly root = document.createElement('div')
  private returnToGames?: () => void
  protected readonly stage: HTMLElement
  private readonly header: HTMLElement
  private readonly sheet: HTMLDialogElement
  private readonly toast: HTMLElement
  private readonly abort = new AbortController()
  protected t?: T
  private release?: () => void
  private join = false
  private openings = 0
  private resume: number | null = null
  protected overlay: Overlay = ''
  private dismissed = 0
  protected lock = 0
  private status = 0
  private message = 0
  private holding = false
  constructor(
    access: TableAccess,
    private readonly layout: Layout<T>
  ) {
    this.access = access
    const signal = this.abort.signal
    this.root.className = 'mj ' + layout.id
    this.root.setAttribute('role', 'region')
    this.root.setAttribute('aria-label', layout.name)
    this.root.hidden = true
    this.root.innerHTML =
      sparkle +
      '<div class="mj-header"></div><div class="mj-stage"></div><div class="mj-toast" hidden role="status"></div><dialog class="mj-pop" aria-labelledby="mj-title-' +
      layout.id +
      '"></dialog>'
    document.body.append(this.root)
    this.stage = this.root.querySelector('.mj-stage')!
    this.header = this.root.querySelector('.mj-header')!
    this.sheet = this.root.querySelector('dialog')!
    this.toast = this.root.querySelector('.mj-toast')!
    this.sheet.oncancel = (e) => e.preventDefault()
    this.root.onclick = this.click
    this.stage.oninput = (e) => {
      const el = e.target as HTMLInputElement
      if (el.id === 'mj-code') el.value = el.value.replace(/[^0-9]/g, '').slice(0, 6)
    }
    this.stage.onsubmit = (e) => {
      e.preventDefault()
      const el = this.stage.querySelector<HTMLInputElement>('#mj-code')
      if (el && /^[1-9]\d{5}$/.test(el.value)) this.order({ op: 'join', code: Number(el.value) })
      else this.note('请输入正确的六位房间号')
    }
    window.addEventListener('keydown', this.key, { signal, capture: true })
    window.addEventListener(
      'keyup',
      (e) => {
        if (command(e, this.layout.id) === 'Tab') this.releaseScore()
      },
      { signal, capture: true }
    )
    window.addEventListener('blur', () => this.releaseScore(), { signal })
  }
  get active() {
    return !!this.release
  }
  get browsing() {
    return this.active && !this.t && !this.overlay && !this.join && !this.lock
  }
  pause() {
    closeGuide(this.layout.id)
    this.releaseScore()
    this.popup('')
    this.resetSelection()
    this.unlock()
  }
  private releaseScore() {
    if (this.holding && this.overlay === 'scores') this.popup('')
    this.holding = false
  }
  private key = (e: KeyboardEvent) => {
    if (
      !this.active ||
      readingGuide() ||
      e.isComposing ||
      e.defaultPrevented ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      isRebinding() ||
      textInput(e)
    )
      return
    const k = command(e, this.layout.id)
    if (k === 'KeyX') {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) this.back()
    } else if (k === 'Tab' && this.t?.play && (!this.overlay || this.holding)) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) {
        this.holding = true
        this.popup('scores')
      }
    }
  }
  show(returnToGames?: () => void) {
    if (this.active) return
    if (!returnToGames && this.access.busy()) {
      this.access.notify('请先起身或结束当前互动')
      return
    }
    this.returnToGames = returnToGames
    this.enter()
    this.poll()
    this.stage.querySelector<HTMLElement>('.mj-entry')?.focus({ preventScroll: true })
    firstVisit(this.layout.id)
  }
  private enter() {
    if (document.pointerLockElement) document.exitPointerLock()
    this.release = this.access.enter()
    document.body.classList.add('at-' + this.layout.id)
    this.root.hidden = false
    this.join = false
    this.dismissed = 0
    this.resume = null
    this.openings = 0
    this.draw()
    this.status = window.setInterval(() => {
      if (!this.t) this.poll()
    }, 2400)
  }
  private poll() {
    this.access.send({ type: this.layout.id, cmd: { op: 'lobby' } })
  }
  protected order(cmd: TableOrder | A) {
    if (this.lock || (this.access.held?.() && cmd.op !== 'leave')) return
    if (['create', 'join', 'return'].includes(cmd.op) && this.access.pending()) {
      this.note('正在同步角色，请稍后再试')
      return
    }
    if (!this.access.send({ type: this.layout.id, cmd })) {
      this.note('连接中断，请重试')
      return
    }
    this.lock = window.setTimeout(() => {
      this.unlock()
      this.note('未收到响应，请重试')
    }, 4600)
  }
  private unlock() {
    clearTimeout(this.lock)
    this.lock = 0
  }
  private back() {
    if (this.overlay) {
      this.popup('')
      return
    }
    if (this.lock) return
    if (this.cancelSelection()) return
    if (this.t?.report && this.dismissed !== this.t.number) {
      this.dismissed = this.t.number
      this.draw()
      return
    }
    if (this.t) {
      this.popup('leave')
      return
    }
    if (this.join) {
      this.join = false
      this.draw()
      return
    }
    this.returnToGames?.()
    this.home()
  }
  private click = (e: MouseEvent) => {
    const el = (e.target as Element).closest<HTMLButtonElement>('button')
    if (!el || el.disabled) return
    const op = el.dataset.mj,
      t = this.t
    if (t?.play && !this.lock && !this.overlay && this.onButton(el, t, e)) return
    switch (op) {
      case 'back':
        this.back()
        break
      case 'close':
        this.popup('')
        break
      case 'sound':
        this.access.toggleSound()
        this.top()
        break
      case 'rules':
        showBook(this.layout.id, () => {
          const p = this.t?.play as { turn: number; deadline: number; claim?: number | null } | undefined
          if (!p) return ''
          return actionClock(
            p.claim != null ? '鸣牌响应' : (this.t?.seats[p.turn]?.name ?? '行动中'),
            p.deadline,
            this.access.now()
          )
        })
        break
      case 'scores':
        this.popup(op)
        break
      case 'code':
        this.join = true
        this.draw()
        this.stage.querySelector('input')?.focus()
        break
      case 'create':
        this.popup('create')
        break
      case 'build': {
        const opts = createSettings(this.layout.id, this.sheet)
        this.popup('')
        this.order({ op: 'create', ...opts })
        break
      }
      case 'return':
        this.order({ op })
        break
      case 'random':
        this.order({ op: 'join' })
        break
      case 'copy':
        if (t) this.copy(t.code)
        break
      case 'invite':
        if (t && !t.private && !t.play && t.seats.includes(null))
          this.access.invitations?.open(t.type, t.key, t.code)
        break
      case 'ready':
        if (t) this.order({ op: 'ready', key: t.key, epoch: t.epoch, yes: !t.seats[t.self]?.ready })
        break
      case 'continue':
        if (t) {
          this.dismissed = t.number
          this.draw()
        }
        break
      case 'leave':
        if (t) {
          this.popup('')
          this.order({ op: 'leave', key: t.key })
        }
        break
    }
  }
  private async copy(code: number) {
    try {
      await navigator.clipboard.writeText(String(code))
      this.note('房间号已复制')
    } catch {
      this.note('房间号 ' + code)
    }
  }
  protected note(msg: string) {
    if (!this.active) return
    clearTimeout(this.message)
    this.toast.textContent = msg
    this.toast.hidden = false
    this.message = window.setTimeout(() => (this.toast.hidden = true), 3000)
  }

  private popup(mode: Overlay) {
    this.overlay = mode
    if (!mode) {
      this.sheet.close()
      this.sheet.replaceChildren()
      return
    }
    const title = { create: '创建房间', scores: '本桌计分', leave: '离开牌桌' }[mode]
    const t = this.t
    const content =
      mode === 'create'
        ? `<div class="arc-build">${modePicker(this.layout.id)}${visibility()}${fillOption}
        <button type="button" class="mj-gold" data-mj="build">创建房间</button></div>`
        : mode === 'scores' && t
          ? this.layout.scores(t)
          : `<div class="mj-leave"><p>${t?.play ? '有其他真人留在房间时，由机器人托管，本局结束前可回桌。所有真人退出或断线后房间解散。' : '离开后会让出座位，其他人需要重新确认。'}</p>
    <div><button data-mj="close" type="button" class="mj-minor">留下</button>
    <button data-mj="leave" type="button" class="mj-gold">${t?.play ? '托管并离开' : '确认离开'}</button></div></div>`
    this.sheet.dataset.mode = mode
    this.sheet.innerHTML = `<div class="mj-popup-head"><h2 id="mj-title-${this.layout.id}">${title}</h2>${tool('close', '关闭 · ' + keyName('KeyX', this.layout.id), 'close')}</div>${content}`
    if (!this.sheet.open) this.sheet.showModal()
  }
  private availability() {
    const el = this.root.querySelector('.mj-available')
    if (el) el.textContent = this.openings ? this.openings + ' 桌可加入' : '暂时没有空桌'
  }
  private top() {
    const t = this.t
    const target = t ? '离开牌桌' : this.join ? '返回大厅' : this.returnToGames ? '返回小游戏' : '返回'
    const back = tool('back', target + ' · ' + keyName('KeyX', this.layout.id), 'back')
    const sound = this.access.sound()
    this.header.innerHTML = `<div>${back}${t?.play ? roomCode(t) : ''}</div><div>
    ${t ? tool('scores', '本桌计分' + (t.play ? ' · ' + keyName('Tab', this.layout.id) : ''), 'score') : ''}
    ${tool('rules', '游戏手册', 'help')}${tool('sound', sound ? '关闭声音' : '开启声音', sound ? 'sound' : 'mute')}</div>`
  }
  private shownReport?: { key: number; number: number }
  protected draw() {
    this.top()
    const t = this.t
    this.root.dataset.page = !t ? 'lobby' : t.play ? 'board' : 'waiting'
    if (t && !t.play && t.report && t.number !== this.dismissed) {
      // A settled hand is immutable. Other seats may be readying for the
      // next hand while this player is still reading the payments.
      if (this.shownReport?.key !== t.key || this.shownReport.number !== t.number) {
        this.stage.innerHTML = this.layout.result(t.report, t)
        this.shownReport = { key: t.key, number: t.number }
      }
    } else {
      this.shownReport = undefined
      this.stage.innerHTML = !t
        ? this.layout.menu(this.join, this.resume)
        : t.play
          ? this.board(t)
          : this.layout.waiting(t, !!this.access.invitations)
    }
    this.availability()
    this.afterDraw()
    this.tick()
    if (this.overlay === 'scores') this.popup('scores')
  }
  tick() {
    if (!this.t?.play) return
    const el = this.stage.querySelector<HTMLElement>('.mj-timer')
    if (!el) return
    const s = Math.max(0, Math.ceil((this.t.play.deadline - this.access.now()) / 1000))
    if (el.textContent !== String(s)) {
      el.textContent = String(s)
      el.classList.toggle('urgent', s <= 5)
    }
  }
  accept(m: Message<T>) {
    if (m.op === 'lobby') {
      if (!this.active || this.t) return
      this.openings = m.openings
      if (m.back !== this.resume) {
        this.resume = m.back
        this.draw()
      } else this.availability()
      return
    }
    if (m.op === 'notice') {
      this.unlock()
      this.note(m.message)
      if (!this.t && this.active) this.poll()
      return
    }
    if (!this.active) this.enter()
    const prev = this.t
    this.t = m
    if (prev && this.unchanged(m, prev)) return
    this.unlock()
    this.changed(m, prev)
    if (!prev || !!m.play !== !!prev.play) closeGuide(this.layout.id)
    if (m.play && !prev?.play) {
      this.popup('')
      this.access.cue('ready')
    } else if (!m.play && prev?.play) {
      this.holding = false
      this.popup('')
      this.access.cue('win')
    } else if (m.play && prev?.play?.step !== m.play.step) this.access.cue('tile')
    if (m.report && !prev) this.dismissed = m.number
    this.draw()
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (m.play && prev?.play?.step !== m.play.step) this.animated(m, prev)
      if (m.report && prev?.play) this.finished()
    }
  }
  home() {
    closeGuide(this.layout.id)
    this.returnToGames = undefined
    this.unlock()
    clearInterval(this.status)
    clearTimeout(this.message)
    this.t = undefined
    this.holding = false
    this.resetSelection()
    this.popup('')
    this.toast.hidden = true
    this.root.hidden = true
    this.shownReport = undefined
    this.stage.replaceChildren()
    this.header.replaceChildren()
    document.body.classList.remove('at-' + this.layout.id)
    this.release?.()
    this.release = undefined
    document.getElementById('world')?.focus({ preventScroll: true })
  }
  dispose() {
    this.abort.abort()
    if (this.active) this.home()
    this.root.remove()
  }
}
