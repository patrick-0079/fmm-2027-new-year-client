import { command, isRebinding, keyName, keys, onBindings, textInput } from '../../../src/bindings.ts'
import { onlineTitle } from '../online.ts'
import { icon } from '../tables/panels.ts'
import { games, type GameId } from './catalog.ts'
import { acceptInvite, acceptsInviteKey } from './invitation-key.ts'
import './invites.css'

type Room = { game: GameId; key: number }
type Address = Room & { code: number }
type Person = { id: number; name: string; retry: number; token?: number; until?: number }
type Roster = Address & { op: 'list'; free: number; remaining: number; people: Person[] }
type Offer = Address & { op: 'offer'; name: string; mode: string; token: number; until: number }
export type RoomInvitation = { type: 'roomInvite' } & (
  | Roster
  | Offer
  | (Room & { op: 'closed'; message: string })
  | { op: 'end'; token: number; message: string }
  | { op: 'notice'; message: string }
)
type Order =
  | { op: 'presence'; available: boolean }
  | (Room & { op: 'list' })
  | (Room & { op: 'send'; to: number })
  | { op: 'reply'; token: number; yes: boolean }
  | { op: 'cancel'; token: number }
type Access = {
  send: (cmd: Order) => boolean
  now: () => number
  available: () => boolean
  notify: (message: string) => void
}
function title(game: GameId) {
  return games.find((g) => g.id === game)!.name
}
function label(node: Element, text: string) {
  if (node.textContent !== text) node.textContent = text
}

// Use the same click path for a physical key and the on-screen button. The
// server allows one pending invitation across room offers and direct duels.
export function bindInviteButton(button: HTMLButtonElement, signal: AbortSignal) {
  const caption = button.textContent!
  const cap = document.createElement('kbd')
  cap.setAttribute('aria-hidden', 'true')
  button.append(cap)
  const update = () => {
    onlineTitle(button, caption, acceptInvite.code)
    cap.textContent = keyName(acceptInvite.code)
  }
  update()
  signal.addEventListener('abort', onBindings(update), { once: true })
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        !acceptsInviteKey(keys, event) ||
        isRebinding() ||
        textInput(event) ||
        document.hidden ||
        button.disabled ||
        document.querySelector('dialog[open]')?.contains(button) === false
      )
        return
      const cards = document.querySelectorAll('#room-offer:not([hidden]), .ice-invite:not([hidden])')
      if (
        cards.length !== 1 ||
        !cards[0].contains(button) ||
        !button.getClientRects().length ||
        getComputedStyle(button).visibility !== 'visible'
      )
        return
      event.preventDefault()
      event.stopImmediatePropagation()
      button.click()
    },
    { capture: true, signal }
  )
}

// Two independent surfaces. The sender stays in the current game, while
// recipients may keep walking and never enter a room on receipt alone.
export class RoomInvites {
  private readonly access: Access
  private readonly dialog = document.createElement('dialog')
  private readonly card = document.createElement('aside')
  private readonly stop = new AbortController()
  private readonly list = document.createElement('ul')
  private readonly tip = document.createElement('p')
  private readonly count = document.createElement('b')
  private readonly rows = new Map<
    number,
    { row: HTMLLIElement; name: HTMLElement; status: HTMLElement; action: HTMLButtonElement }
  >()
  private roster?: Roster
  private room?: Address
  private offer?: Offer
  private available?: boolean
  private nextCheck = 0
  private nextList = 0
  private nextClick = 0
  private tipUntil = 0
  constructor(access: Access) {
    this.access = access
    const d = this.dialog,
      c = this.card
    d.id = 'room-invites'
    d.setAttribute('aria-labelledby', 'room-invite-title')
    d.innerHTML =
      `<div class="inv-heading"><div><h2 id="room-invite-title">邀请附近玩家</h2><small></small></div>
      <button type="button" data-invite="close" aria-label="关闭">` +
      icon('close') +
      '</button></div>'
    const summary = document.createElement('div')
    summary.className = 'inv-summary'
    summary.append('进房前所在位置 12 米内', this.count)
    this.tip.setAttribute('role', 'status')
    d.append(summary, this.list, this.tip)
    d.oncancel = (e) => e.preventDefault()
    d.querySelector('button')!.onclick = () => this.close()
    this.list.onclick = (e) => {
      const b = (e.target as Element).closest('button')
      const row = b?.closest('li')
      if (!b || !row || b.disabled || !this.room || performance.now() < this.nextClick) return
      const { game, key } = this.room
      const person = this.roster?.people.find((p) => p.id === Number(row.dataset.id))
      if (!person) return
      this.nextClick = performance.now() + 260
      if (person.token) access.send({ op: 'cancel', token: person.token })
      else if (access.send({ op: 'send', game, key, to: person.id })) {
        this.note('已向 ' + person.name + ' 发出邀请')
      }
      b.disabled = true
      this.nextList = performance.now() + 1150
    }
    c.id = 'room-offer'
    c.hidden = true
    c.setAttribute('role', 'region')
    c.setAttribute('aria-label', '房间邀请')
    c.innerHTML = `<i aria-hidden="true"></i><div aria-live="polite"><small></small><strong></strong><span></span></div>
      <div class="inv-choice"><button type="button" data-invite="decline">婉拒</button><button type="button" data-invite="accept">加入</button></div>`
    const accept = c.querySelector<HTMLButtonElement>('[data-invite=accept]')!
    accept.onclick = () => this.reply(true)
    bindInviteButton(accept, this.stop.signal)
    c.querySelector<HTMLButtonElement>('[data-invite=decline]')!.onclick = () => this.reply(false)
    document.body.append(d, c)
    window.addEventListener('keydown', this.key, { capture: true, signal: this.stop.signal })
  }
  private key = (e: KeyboardEvent) => {
    if (
      (!this.dialog.open && !this.offer) ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.defaultPrevented ||
      isRebinding() ||
      textInput(e)
    )
      return
    if (this.offer && !this.access.available()) return
    const scope = this.room?.game === 'snow' ? 'fight' : (this.room?.game ?? 'play')
    if (command(e, scope) === 'KeyX') {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) this.back()
    } else if (this.dialog.open && e.code !== 'F3') {
      // Native Tab, Enter and Space still work in the dialog. Suppress game controls underneath it.
      e.stopImmediatePropagation()
    }
  }
  private note(text: string) {
    this.tip.textContent = text
    this.tipUntil = performance.now() + 2400
  }
  private poll(t: number) {
    if (!this.room) return
    const { game, key } = this.room
    this.nextList = t + 1500
    this.access.send({ op: 'list', game, key })
  }
  get isOpen() {
    return this.dialog.open
  }
  back() {
    if (this.dialog.open) this.close()
    else if (this.offer && this.access.available()) this.reply(false)
    else return false
    return true
  }
  open(game: GameId, key: number, code: number) {
    if (this.dialog.open) return
    this.room = { game, key, code }
    this.dialog.dataset.game = game
    this.dialog.querySelector('small')!.textContent = title(game) + '　·　房间 ' + code
    this.dialog.querySelector('button')!.title = '关闭 · ' + keyName('KeyX', game === 'snow' ? 'fight' : game)
    this.count.textContent = ''
    this.tip.textContent = '正在查看附近的玩家…'
    this.tipUntil = 0
    this.dialog.showModal()
    this.poll(performance.now())
  }
  close() {
    if (this.dialog.open) this.dialog.close()
    this.room = undefined
    this.roster = undefined
    this.rows.clear()
    this.list.replaceChildren()
  }
  private clearOffer() {
    this.offer = undefined
    this.card.hidden = true
    if (this.card.parentElement !== document.body) document.body.append(this.card)
  }
  private positionCard() {
    // A modal makes the rest of the page inert. Keep the card on its active
    // surface when switching between the picker, game lobbies and the world.
    const parent = document.querySelector('#games-menu[open]') ?? document.body
    if (this.card.parentElement !== parent) parent.append(this.card)
  }
  reset() {
    this.close()
    this.clearOffer()
  }
  private reply(yes: boolean) {
    if (!this.offer) return
    const { token, until } = this.offer
    const valid = until > this.access.now() && this.access.available()
    this.clearOffer()
    if (yes && !valid) this.access.notify('当前无法加入房间')
    this.access.send({ op: 'reply', token, yes: yes && valid })
  }
  private render(t: number) {
    const r = this.roster
    if (!r) return
    const now = this.access.now()
    const countdown = (at: number) => Math.max(0, Math.ceil((at - now) / 1000)) + ' 秒'
    label(this.count, '空位 ' + r.free + '　待回应 ' + (r.free - r.remaining))
    for (const p of r.people) {
      let entry = this.rows.get(p.id)
      if (!entry) {
        const row = document.createElement('li'),
          name = document.createElement('strong'),
          status = document.createElement('small'),
          action = document.createElement('button')
        action.type = 'button'
        row.dataset.id = String(p.id)
        row.append(name, status, action)
        entry = { row, name, status, action }
        this.rows.set(p.id, entry)
        this.list.append(row)
      }
      const { name, status, action } = entry
      label(name, p.name)
      const retry = p.retry > now
      label(status, p.token ? '等待 ' + countdown(p.until!) : retry ? countdown(p.retry) + ' 后可邀' : '')
      const type = p.token ? 'cancel' : 'send'
      if (action.dataset.invite !== type) action.dataset.invite = type
      label(action, p.token ? '撤回' : '邀请')
      const disabled = !p.token && (retry || !r.remaining)
      if (action.disabled !== disabled) action.disabled = disabled
    }
    if (t >= this.tipUntil)
      label(
        this.tip,
        !r.remaining
          ? '已发出足够的邀请，等待回应中'
          : !r.people.length
            ? '附近暂无可邀请的玩家'
            : '邀请 15 秒内有效，关闭列表不会撤回'
      )
  }
  private updateTimer() {
    const q = this.offer
    if (!q) return
    const seconds = Math.ceil((q.until - this.access.now()) / 1000)
    if (seconds <= 0) {
      this.clearOffer()
      return
    }
    label(this.card.querySelector('span')!, '房间 ' + q.code + '　·　' + seconds + ' 秒')
  }
  accept(m: RoomInvitation) {
    const t = performance.now()
    switch (m.op) {
      case 'list':
      case 'closed':
        if (this.room?.game !== m.game || this.room.key !== m.key) return
        if (m.op === 'closed') {
          this.close()
          return
        }
        const live = new Set(m.people.map((p) => p.id))
        for (const [id, { row }] of this.rows) {
          if (!live.has(id)) {
            row.remove()
            this.rows.delete(id)
          }
        }
        this.roster = m
        this.render(t)
        return
      case 'offer':
        if (!this.access.available() || m.until <= this.access.now()) {
          this.access.send({ op: 'reply', token: m.token, yes: false })
          return
        }
        this.offer = m
        this.positionCard()
        this.card.dataset.roomGame = m.game
        this.card.querySelector('small')!.textContent = m.name + ' 邀你加入'
        this.card.querySelector('strong')!.textContent = title(m.game) + (m.mode ? ' · ' + m.mode : '')
        this.card.hidden = false
        this.updateTimer()
        return
      case 'end':
        if (this.offer?.token === m.token) {
          this.clearOffer()
          this.access.notify(m.message)
        }
        if (this.room) {
          this.note(m.message)
          this.nextList = 0
        }
        return
      case 'notice':
        if (this.room) this.note(m.message)
        else this.access.notify(m.message)
    }
  }
  pulse(t: number) {
    if (t < this.nextCheck) return
    this.nextCheck = t + 225
    const available = this.access.available()
    if (available !== this.available && this.access.send({ op: 'presence', available }))
      this.available = available
    if (this.offer) {
      if (!available) this.clearOffer()
      else {
        this.positionCard()
        this.updateTimer()
      }
    }
    if (this.room) {
      if (t >= this.nextList) this.poll(t)
      this.render(t)
    }
  }
  dispose() {
    this.stop.abort()
    this.reset()
    this.dialog.remove()
    this.card.remove()
  }
}
