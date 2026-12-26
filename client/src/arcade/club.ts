import { showBook, closeGuide, readingGuide } from './guide.ts'
import type { ActivityHost } from '../../../src/start.ts'
import { command, isRebinding, keyName, textInput } from '../../../src/bindings.ts'
import { opensGame, type GameId } from '../games/catalog.ts'
import { Directory, contextOf, nameOf, type Listing, type Send } from './hall.ts'
import { paintGallery, viewerBar, type PublicTable } from './spectate.ts'
import { icon } from '../tables/panels.ts'
import './club.css'
import './gallery.css'

type Pause = {
  op: 'pause'
  start: number
  resume: number
  until: number
  choose: boolean
  hold?: boolean
  player: boolean
  watch: boolean
  answer: boolean | null
}
type Watch = { op: 'watching'; key: number; code: number; game: GameId }
export type ArcadeMessage = { type: 'arcade' } & (
  | Listing
  | { op: 'cooldown'; game: GameId; request: number; retryMs: number }
  | Pause
  | Watch
  | { op: 'left' | 'notice'; message: string }
  | { op: 'live'; start: number; at: number }
)
type Access = {
  send: Send
  now: () => number
  notify: (message: string) => void
  dismiss: () => void
  dismissWatchOverlay: (game: GameId) => boolean
  beforeBreak: () => void
  suspend: () => () => void
}
const display = (at: number) => new Date(at + 8 * 3600000).toISOString().slice(11, 16)
const span = (v: number) =>
  String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0')

export class Arcade {
  readonly directory: Directory
  readonly stage: ActivityHost
  private current?: { draw: (dt: number) => void; release?: () => void }
  private break?: Pause
  private timer: number
  private signal = new AbortController()
  private banner = document.createElement('aside')
  private question = document.createElement('dialog')
  private bar = document.createElement('aside')
  private seats = document.createElement('section')
  private note = document.createElement('aside')
  private alert = 0
  private release?: () => void
  private next?: number
  private painted?: ReturnType<typeof paintGallery>
  private active?: Watch
  private cached = ''
  constructor(
    private host: ActivityHost,
    private access: Access
  ) {
    this.directory = new Directory(access.send)
    this.stage = { ...host, present: this.present, busy: () => this.paused || host.busy() }
    this.bar.id = 'arc-watch'
    this.banner.id = 'arc-break'
    this.question.id = 'arc-vote'
    this.question.setAttribute('aria-labelledby', 'arc-vote-title')
    this.question.oncancel = (e) => e.preventDefault()
    this.seats.id = 'arc-table'
    this.note.id = 'arc-toast'
    this.note.setAttribute('role', 'status')
    for (const el of [this.banner, this.bar, this.seats, this.note]) el.hidden = true
    document.body.append(this.seats, this.bar, this.banner, this.question, this.note)
    const { signal } = this.signal
    document.addEventListener('click', this.click, { capture: true, signal })
    window.addEventListener('keydown', this.key, { capture: true, signal })
    window.addEventListener(
      'keyup',
      (e) => {
        if (this.active && command(e, contextOf(this.active.game)) === 'Tab') this.hideRanking()
      },
      { capture: true, signal }
    )
    window.addEventListener('blur', this.hideRanking, { signal })
    this.timer = window.setInterval(this.tick, 120)
  }
  // A single renderer owner lets all four activities yield to the original
  // garden and its synchronized celebration without disposing match state.
  present = (draw: (dt: number) => void) => {
    this.current?.release?.()
    const entry = { draw, release: this.paused ? undefined : this.host.present(draw) }
    this.current = entry
    return () => {
      if (entry !== this.current) return
      entry.release?.()
      this.current = undefined
    }
  }
  get paused() {
    return !!this.break
  }
  get watching() {
    return this.active?.game
  }
  open(id: GameId, mode?: string) {
    if (!this.paused) this.directory.open(id, mode)
  }
  private report(message: string) {
    if (!message || this.directory.note(message)) return
    this.note.textContent = message
    this.note.hidden = false
    clearTimeout(this.alert)
    this.alert = window.setTimeout(() => (this.note.hidden = true), 2800)
  }
  stop = () => {
    const w = this.active
    if (w) this.access.send({ op: 'stop', game: w.game, key: w.key })
  }
  private click = (e: MouseEvent) => {
    const target = e.target as Element
    if (this.paused && target.closest('#games-open')) {
      e.stopImmediatePropagation()
      e.preventDefault()
      this.report('小游戏暂停中，' + display(this.break!.resume) + ' 开始恢复')
      return
    }
    const btn = target.closest<HTMLButtonElement>('[data-arc]')
    if (!btn || btn.disabled || this.directory.root.contains(btn)) return
    const { arc, kind, key, epoch } = btn.dataset
    if (!arc) return
    const game = kind as GameId
    e.preventDefault()
    e.stopImmediatePropagation()
    switch (arc) {
      case 'browse':
        this.open(game, btn.dataset.variant)
        break
      case 'code': {
        const i = btn.closest('form')?.querySelector('input')
        if (!i || !i.checkValidity()) {
          i?.reportValidity()
          return
        }
        this.directory.enter(game, Number(i.value), true)
        break
      }
      case 'fill':
        this.access.send({
          op: 'fill',
          game,
          key: Number(key),
          epoch: Number(epoch),
          enabled: btn.getAttribute('aria-checked') !== 'true',
        })
        break
      case 'stop':
        this.stop()
        break
      case 'manual':
        if (this.active) showBook(this.active.game)
        break
      case 'sound':
        this.host.toggleSound()
        this.sound()
        break
      case 'yes':
      case 'no': {
        const w = this.break
        if (!w?.choose || w.answer !== null || this.access.now() >= w.until) return
        if (this.access.send({ op: 'resume', start: w.start, yes: arc === 'yes' })) {
          for (const b of this.question.querySelectorAll('button')) b.disabled = true
        }
        break
      }
    }
  }
  private hideRanking = () => this.seats.removeAttribute('data-ranking')
  back() {
    if (this.directory.active) this.directory.close()
    else if (!this.active || this.paused) return false
    else if (this.seats.hasAttribute('data-ranking')) this.hideRanking()
    // Native Back and the spectator shortcut must dismiss the current view
    // before sending a request to leave the match.
    else if (!this.access.dismissWatchOverlay(this.active.game)) this.stop()
    return true
  }
  private key = (e: KeyboardEvent) => {
    if (readingGuide() || e.isComposing || isRebinding() || e.metaKey || e.altKey || e.ctrlKey) return
    if (this.directory.active) {
      if (!textInput(e) && command(e, contextOf(this.directory.root.dataset.game as GameId)) === 'KeyX') {
        e.preventDefault()
        if (!e.repeat) this.back()
      }
      e.stopImmediatePropagation()
      return
    }
    if (this.break) {
      if (this.break.player || this.break.watch) {
        if (!textInput(e) && !document.querySelector('dialog[open]')) {
          const key = command(e)
          const sky = document.querySelector<HTMLButtonElement>('body > #watch-sky:not([hidden])')
          if (sky && (key === 'Insert' || (key === 'KeyX' && sky.ariaPressed === 'true'))) {
            e.preventDefault()
            if (!e.repeat) sky.click()
          }
        }
        if (e.code !== 'F3') e.stopImmediatePropagation()
        return
      }
      if (!textInput(e) && !document.querySelector('dialog[open]') && opensGame(command(e))) {
        e.stopImmediatePropagation()
        e.preventDefault()
        if (!e.repeat) this.report('小游戏暂停中，' + display(this.break.resume) + ' 开始恢复')
      }
    }
    if (!this.active || textInput(e) || document.querySelector('dialog[open]')) return
    const k = command(e, this.active.game === 'snow' ? 'fight' : contextOf(this.active.game))
    // A dialog restores focus to its opener. A jump/roll in the spectator
    // view must not reopen that dialog or click the last focused exit button.
    // Keep Enter for keyboard activation and still handle remapped game keys.
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement) e.preventDefault()
    if (k === 'KeyX') {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) this.back()
    } else if (k === 'Tab' && this.painted?.ranking) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) this.seats.toggleAttribute('data-ranking', true)
    } else if (k === 'KeyM' && this.active.game !== 'property') {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) {
        this.host.toggleSound()
        this.sound()
      }
    }
  }
  private sound() {
    const button = this.bar.querySelector<HTMLButtonElement>('[data-arc=sound]')
    if (!button || !this.active) return
    const on = this.host.sound.enabled
    button.innerHTML = icon(on ? 'sound' : 'mute')
    button.title = (on ? '关闭声音' : '开启声音') + ' · ' + keyName('KeyM', contextOf(this.active.game))
    button.setAttribute('aria-label', button.title)
    button.setAttribute('aria-pressed', String(on))
  }
  private tick = () => {
    this.directory.tick()
    const w = this.break
    if (w) {
      const seconds = Math.max(0, Math.ceil(((w.choose ? w.until : w.resume) - this.access.now()) / 1000))
      const txt = w.hold ? '' : w.choose ? seconds + ' 秒' : span(seconds)
      const t = this.banner.querySelector('time'),
        v = this.question.querySelector('time')
      if (t && t.textContent !== txt) t.textContent = txt
      if (v && v.textContent !== txt) v.textContent = txt
    } else if (this.next) {
      const el = this.seats.querySelector('time')
      const left = Math.max(0, Math.ceil((this.next - this.access.now()) / 1000))
      const txt = left + ' 秒'
      if (el) el.toggleAttribute('data-urgent', left <= 5)
      if (el && el.textContent !== txt) el.textContent = txt
    }
  }
  private freeze(w: Pause) {
    if (!this.break) {
      this.hideRanking()
      closeGuide()
      this.break = w
      this.directory.close()
      this.access.beforeBreak()
      if (document.pointerLockElement) document.exitPointerLock()
      if (this.current) {
        this.current.release?.()
        this.current.release = undefined
      }
      document.body.classList.add('arc-paused')
    }
    this.break = w
    const voting = w.player && w.choose && w.answer === null
    // Everyone receives the pause to block new games. Only a seated player
    // or spectator needs the overlay above the game view.
    const atTable = w.player || w.watch
    this.host.intermission(!w.choose && atTable)
    const title = !w.choose
      ? '小游戏暂停中'
      : w.answer
        ? '已确认恢复'
        : w.watch
          ? '等待对局恢复'
          : '等待小游戏恢复'
    const html = `<b>${title}</b><span>${w.hold ? '服务恢复后再确认' : w.choose ? '等待其他玩家' : display(w.resume) + ' 恢复选择'}</span><time></time>${w.watch ? '<button data-arc="stop">退出观战</button>' : ''}`
    if (this.cached !== html) {
      this.banner.innerHTML = html
      this.cached = html
    }
    this.banner.hidden = !atTable || voting
    if (voting && !this.question.open) {
      this.question.innerHTML = `<div class="arc-vote-star">✦</div><h2 id="arc-vote-title">继续刚才的对局吗？</h2>
        <p>请在 <time></time> 内确认。未选择将退出本局，由机器人接替。</p>
        <footer><button data-arc="no">退出本局</button><button data-arc="yes">继续游戏</button></footer>`
      this.question.showModal()
    } else if (!voting) this.question.close()
    this.tick()
  }
  private thaw() {
    this.host.intermission(false)
    this.break = undefined
    this.cached = ''
    this.question.close()
    this.banner.hidden = true
    document.body.classList.remove('arc-paused')
    if (this.current && !this.current.release) this.current.release = this.host.present(this.current.draw)
  }
  accept(m: ArcadeMessage) {
    if (m.op === 'cooldown') this.directory.defer(m.game, m.request, m.retryMs)
    else if (m.op === 'list') this.directory.accept(m)
    else if (m.op === 'pause') this.freeze(m)
    else if (m.op === 'live') {
      if (this.break?.start === m.start) this.thaw()
    } else if (m.op === 'notice') this.report(m.message)
    else if (m.op === 'watching') {
      closeGuide()
      this.directory.close()
      this.access.dismiss()
      clearTimeout(this.alert)
      this.note.hidden = true
      this.active = m
      document.body.classList.add('arc-viewing')
      this.bar.dataset.game = m.game
      this.bar.innerHTML = viewerBar(
        m.game,
        nameOf(m.game),
        m.code,
        keyName('KeyX', m.game === 'snow' ? 'fight' : contextOf(m.game))
      )
      this.sound()
      this.bar.hidden = false
    } else if (m.op === 'left') {
      this.leave()
      if (this.break) this.freeze({ ...this.break, watch: false })
      if (m.message) this.report(m.message)
    }
  }
  cards(t: PublicTable) {
    if (!this.active || this.active.game !== t.type || this.active.key !== t.key) return
    if (!this.release) {
      const unlock = this.access.suspend()
      const restore = this.present(() => {})
      this.release = () => {
        restore()
        unlock()
      }
      this.seats.hidden = false
    }
    this.seats.dataset.game = t.type
    if (!t.play) this.hideRanking()
    this.next = t.play?.deadline
    this.painted = paintGallery(this.seats, t, this.painted)
    this.tick()
  }
  leave() {
    this.hideRanking()
    if (this.active) closeGuide(this.active.game)
    this.active = undefined
    this.next = undefined
    this.bar.hidden = this.seats.hidden = true
    this.release?.()
    this.release = undefined
    this.painted = undefined
    this.seats.replaceChildren()
    this.bar.replaceChildren()
    document.body.classList.remove('arc-viewing')
  }
  dispose() {
    clearInterval(this.timer)
    clearTimeout(this.alert)
    this.signal.abort()
    this.directory.dispose()
    this.leave()
    this.current?.release?.()
    this.current = undefined
    this.thaw()
    this.bar.remove()
    this.banner.remove()
    this.question.remove()
    this.seats.remove()
    this.note.remove()
  }
}
