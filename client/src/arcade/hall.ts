import { games, type GameId } from '../games/catalog.ts'
import { maps as rinks } from '../snow/layout.ts'
import { formatNames, type Format, type Mode } from '../snow/protocol.ts'
import type { MahjongMode } from '../tables/protocol.ts'
import { modes as mahjongModes, tableLabel } from '../mahjong/protocol.ts'
import { maps as towns, type Region, type Settings } from '../property/protocol.ts'
import { escape, icon } from '../tables/panels.ts'
import { keyName } from '../../../src/bindings.ts'

export type RoomRow = {
  key: number
  code: number
  max: number
  difficulty?: import('../tables/protocol.ts').Difficulty
  players: {
    control?: import('../tables/protocol.ts').Control
    name: string
    bot: boolean
    away?: boolean
    team?: number
  }[]
  viewers: number
  live: boolean
  open: boolean
  fill: boolean
  mode?: Mode | MahjongMode
  rounds?: Format
  round?: number
  finished?: boolean
  map?: number | Region
  rules?: Settings
}
export type Listing = { op: 'list'; game: GameId; rooms: RoomRow[]; request: number }
export type Send = (cmd: object) => boolean
import { eye, badgeOf, levels } from './widgets.ts'
export const snowMode: Record<Mode, string> = {
  duel: '双人决斗',
  practice: '雪人陪练',
  free: '自由乱斗',
  team: '红蓝团战',
}
export const nameOf = (k: GameId) => games.find((x) => x.id === k)!.name
export const contextOf = (id: GameId) => (id === 'snow' ? 'lobby' : id)
function label(g: GameId, room: RoomRow) {
  if (g === 'mahjong')
    return tableLabel({
      mode: room.mode === 'hanchan' ? 'hanchan' : 'endless',
      round: room.round ?? 0,
      finished: room.finished,
    })
  if (room.mode && room.mode !== 'hanchan' && room.mode !== 'endless')
    return [
      snowMode[room.mode],
      room.rounds === undefined ? '' : formatNames[room.rounds],
      rinks[Number(room.map)]?.name ?? '随机地图',
    ]
      .filter(Boolean)
      .join(' · ')
  if (room.rules) {
    const r = room.rules,
      m = room.map as Region | undefined
    return [towns[m ?? r.map], r.teams ? '组队' : '个人', r.minutes ? r.minutes + ' 分' : '不限时'].join(
      ' · '
    )
  }
  return '经典叫分'
}
function room(g: GameId, r: RoomRow) {
  const live = r.live
  const player = (p: RoomRow['players'][number]) =>
    `<span class="arc-name" data-team="${r.mode === 'team' ? p.team : 0}">${badgeOf(p) || '<i></i>'}${escape(p.name)}</span>`
  return `<article class="arc-row" data-room="${r.code}" data-id="${r.key}">
  <div class="arc-id"><b>${r.code}</b><small class="${live ? 'playing' : ''}">${live ? '对局中' : r.open ? '等待玩家' : '准备中'}</small></div>
  <div class="arc-info"><div><strong>${escape(label(g, r))}</strong><span class="arc-count">${r.players.length} / ${r.max} 人</span>${g === 'snow' ? '' : '<small class="arc-open-hands" title="观众可查看所有玩家的手牌">明牌观战</small>'}${r.viewers ? ' <span>' + eye + r.viewers + '</span>' : ''}${r.fill || r.mode === 'practice' || r.players.some((p) => p.bot) ? '<span>机器人 · ' + levels[r.difficulty ?? 'normal'] + '</span>' : ''}</div>
  <div class="arc-names">${r.players.map(player).join('')}</div></div>
  <div class="arc-actions">
   ${r.open ? '<button class="mj-gold" data-arc="join">加入房间</button>' : ''}
   ${live ? '<button class="mj-minor" data-arc="watch">' + eye + '观战</button>' : ''}
   ${!r.open && !live ? '<small>暂时满员</small>' : ''}</div></article>`
}

export class Directory {
  readonly root = document.createElement('dialog')
  private game?: GameId
  private filter = 'all'
  private mode = ''
  private entries?: RoomRow[]
  private seq = 0
  private last = 0
  period = 1000
  private notBefore = 0
  defer(game: GameId, request: number, ms: number) {
    if (this.active && this.seq === request && game === this.game) {
      this.notBefore = performance.now() + ms
      this.last = this.notBefore - this.period
    }
  }
  private previous = ''
  private pending = 0
  private notice = 0
  constructor(private send: Send) {
    this.root.id = 'arc-rooms'
    this.root.className = 'mj'
    this.root.setAttribute('aria-labelledby', 'arc-title')
    this.root.oncancel = (e) => e.preventDefault()
    this.root.addEventListener('click', this.click)
    document.body.append(this.root)
  }
  get active() {
    return this.root.open
  }
  open(id: GameId, mode = '') {
    this.notBefore = 0
    this.game = id
    this.filter = 'all'
    this.mode = mode
    this.entries = undefined
    this.previous = ''
    this.root.dataset.game = id
    const filter = (value: string, s: string) =>
      `<button data-arc="filter" data-filter="${value}" aria-pressed="${value === 'all'}">${s}</button>`
    this.root.innerHTML = `<div class="arc-heading"><i></i><div><small>${nameOf(id)}</small><h2 id="arc-title">房间大厅</h2></div><button class="mj-tool" data-arc="back" title="返回 · ${keyName('KeyX', contextOf(id))}" aria-label="返回">${icon('close')}</button></div>
   <form class="arc-search"><input aria-label="输入六位房间号" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off" placeholder="输入六位房间号">
   <button class="mj-gold" type="submit">加入</button><button class="mj-minor" data-arc="code" title="仅可观战大厅公开的对局" type="button">${eye}观战</button></form>
   <div class="arc-filters">${filter('all', '全部')}${filter('join', '可加入')}${filter('watch', '对局中')}
   ${
     id === 'snow' || id === 'mahjong'
       ? '<select aria-label="比赛类型"><option value="">全部模式</option>' +
         Object.entries(id === 'snow' ? snowMode : mahjongModes)
           .map(([k, s]) => '<option value="' + k + '">' + s + '</option>')
           .join('') +
         '</select>'
       : ''
   }
   <small></small></div>
   <div class="arc-list"></div><div class="arc-alert" role="status" hidden></div>`
    const input = this.root.querySelector('input')!
    input.oninput = () => {
      input.value = input.value.replace(/[^0-9]/g, '')
    }
    this.root.querySelector('form')!.onsubmit = (e) => {
      e.preventDefault()
      this.enter(id, Number(input.value), false)
    }
    const select = this.root.querySelector('select')
    if (select) {
      select.value = mode
      select.onchange = () => {
        this.mode = select.value
        this.draw()
      }
    }
    this.draw()
    if (!this.root.open) this.root.showModal()
    this.root.querySelector<HTMLButtonElement>('[data-arc=back]')?.focus({ preventScroll: true })
    this.refresh()
  }
  close() {
    this.root.close()
    this.pending = 0
    this.game = undefined
    this.entries = undefined
    this.root.replaceChildren()
    clearTimeout(this.notice)
  }
  dispose() {
    this.close()
    this.root.remove()
  }
  enter(id: GameId, code: number, watch: boolean, key?: number) {
    if (this.pending) return
    if (!Number.isInteger(code) || code < 100000 || code > 999999) {
      this.note('请输入六位房间号')
      return
    }
    this.pending = performance.now() + 4000
    if (!this.send({ op: 'enter', game: id, code, key, watch })) {
      this.pending = 0
      this.note('连接中断，请重试')
    }
  }
  private click = (e: MouseEvent) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('button[data-arc]')
    if (!b || !this.game) return
    const a = b.dataset.arc
    if (a === 'code') {
      const i = this.root.querySelector('input')!
      if (!i.checkValidity()) {
        this.note('请输入六位房间号')
        i.focus()
        return
      }
      this.enter(this.game, Number(i.value), true)
    } else if (a === 'filter') {
      this.filter = b.dataset.filter!
      this.root
        .querySelectorAll('[data-filter]')
        .forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
      this.root.querySelector('.arc-list')!.scrollTop = 0
      this.draw()
    } else if (a === 'back') this.close()
    else if (a === 'watch' || a === 'join') {
      const r = b.closest<HTMLElement>('article')!
      this.enter(this.game, Number(r.dataset.room), a === 'watch', Number(r.dataset.id))
    }
  }
  note(message: string) {
    this.pending = 0
    const el = this.root.querySelector<HTMLElement>('.arc-alert')
    if (!el) return false
    clearTimeout(this.notice)
    el.textContent = message
    el.hidden = false
    this.notice = window.setTimeout(() => (el.hidden = true), 2600)
    return true
  }
  accept(m: Listing) {
    if (!this.active || m.request !== this.seq || m.game !== this.game) return
    this.entries = m.rooms
    this.draw()
  }
  tick() {
    const now = performance.now()
    if (this.pending && now > this.pending) {
      this.pending = 0
      this.note('请求超时，请再试一次')
    }
    if (
      this.active &&
      this.period > 0 &&
      !document.hidden &&
      now >= this.notBefore &&
      now - this.last >= this.period
    )
      this.refresh()
  }
  private refresh() {
    if (this.period === 0) {
      this.note('大厅刷新暂停，请稍后再试')
      return
    }
    if (performance.now() < this.notBefore) return
    this.last = performance.now()
    this.send({ op: 'list', game: this.game, request: ++this.seq })
  }
  private draw() {
    const list = this.root.querySelector<HTMLElement>('.arc-list')!
    const shown = this.entries?.filter(
      (r) =>
        (!this.mode || this.mode === r.mode) &&
        (this.filter === 'all' || (this.filter === 'watch' ? r.live : r.open))
    )
    const total = this.root.querySelector('.arc-filters small')!
    total.textContent = shown ? shown.length + ' 间' : ''
    if (!shown?.length) {
      const text = !shown
        ? '正在读取房间…'
        : !this.entries?.length
          ? '还没有房间，来开第一间吧'
          : this.filter === 'watch'
            ? '还没有进行中的对局'
            : '当前筛选下没有房间'
      if (this.previous !== text) {
        list.innerHTML = `<div class="arc-empty"><i></i>${text}<button data-arc="back" class="mj-minor">返回</button></div>`
        this.previous = text
      }
      return
    }
    const state = JSON.stringify(shown)
    if (this.previous === state) return
    this.previous = state
    const scroll = list.scrollTop,
      current = document.activeElement as HTMLElement | null
    const focus = current?.closest<HTMLElement>('article')?.dataset.id
    const button = current?.dataset.arc
    list.innerHTML = shown.map((r) => room(this.game!, r)).join('')
    list.scrollTop = scroll
    if (focus && button)
      list
        .querySelector<HTMLElement>('[data-id="' + focus + '"] [data-arc="' + button + '"]')
        ?.focus({ preventScroll: true })
  }
}
