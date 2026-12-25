import { visibility, fillOption, settings, eye } from '../arcade/widgets.ts'
import { paint } from '../../../src/icons.ts'
import { type Mode, type Format, type TeamSize, formats, formatNames, teamSizes } from './protocol.ts'
import { maps } from './layout.ts'

const colors = ['#8ae3ff', '#ff9cac', '#ffc476', '#6bf0d3', '#e2aaff']
// The thumbnails use the exact cover and spawn coordinates used for simulation.
export function preview(index: number, teaching = false) {
  const { halfWidth: x, halfDepth: z, blocks, platforms, spawns, name } = maps[index]
  const shapes = blocks
    .map(
      ([cx, cz, w, d, h]) =>
        `<rect x="${cx - w / 2}" y="${cz - d / 2}" width="${w}" height="${d}" rx=".35" fill="currentColor" opacity="${Math.min(1, 0.45 + h / 5)}"/>`
    )
    .join('')
  const decks = platforms
    .map(
      ([cx, cz, w, d, h]) =>
        `<rect x="${cx - w / 2}" y="${cz - d / 2}" width="${w}" height="${d}" fill="#ffe8a1" opacity="${0.52 + h * 0.17}" stroke="#76394b" stroke-width=".14"/>`
    )
    .join('')
  const spots = spawns
    .slice(0, 2)
    .map(
      ([cx, cz], i) =>
        `<circle cx="${cx}" cy="${cz}" r="1.4" fill="${i ? '#8adfff' : '#ff668f'}" stroke="#fff" stroke-width=".55"/>`
    )
    .join('')
  return `<${teaching ? 'div' : 'button type="button"'} data-rink="${index}" style="--map-color:${colors[index]}">
    <svg aria-hidden="true" viewBox="${-x} ${-z} ${2 * x} ${2 * z}" xmlns="http://www.w3.org/2000/svg"><path stroke="currentColor" stroke-width=".45" stroke-dasharray="1 1.2" opacity=".4" d="M0 ${-z}V${z}"/>${shapes}${decks}${spots}</svg>
    <strong>${name}</strong><small>${x * 2} × ${z * 2} m</small></${teaching ? 'div' : 'button'}>`
}

export const roomPages = `
  <section class="frost-select ice-paths" hidden>
    <div class="ice-title"><small><i></i><span></span></small><h1>选择<span>房间</span></h1></div>
    <div class="ice-modes">
     <button class="ice-mode" data-path="create"><i></i><span><strong>创建房间</strong><small>自选地图与赛制</small></span><em>›</em></button>
     <button class="ice-mode" type="button" data-arc="browse" data-kind="snow"><i></i><span><strong>房间大厅</strong><small>查看房间与观战</small></span><em>›</em></button>
     <button class="ice-mode" data-path="code"><i></i><span><strong>加入指定房间</strong><small>输入六位房间号</small></span><em>›</em></button>
     <button class="ice-mode" data-path="random"><i></i><span><strong>随机加入房间</strong><small></small></span><em>›</em></button>
    </div>
  </section>
  <form class="ice-sheet ice-glass ice-code" hidden>
    <small></small><h2>加入指定房间</h2>
    <label for="ice-code">六位房间号</label>
    <input id="ice-code" maxlength="6" pattern="[0-9]{6}" inputmode="numeric" autocomplete="off" required>
    <div class="arc-code"><button type="submit" class="ice-gold" data-ice="join">加入房间</button><button type="button" data-arc="code" title="仅可观战大厅公开的对局" data-kind="snow">${eye} 观战</button></div>
  </form>
  <section class="ice-sheet ice-glass ice-create" hidden>
   <div class="ice-heading"><h2>创建房间</h2><span></span></div>
   <div class="ice-size">
     <h3>每队人数</h3>
     <div class="ice-variants" role="group" aria-label="每队人数">
     ${teamSizes.map((n) => `<button data-team-size="${n}">${n}v${n}</button>`).join('')}
     </div>
   </div>
   <h3>比赛地图</h3>
   <div class="ice-maps" role="group" aria-label="比赛地图">
    <button data-rink="-1"><i></i><strong>随机地图</strong><small>五选一</small></button>
    ${maps.map((_, i) => preview(i)).join('')}
   </div>
   <h3>回合模式</h3>
   <div class="ice-variants" role="group" aria-label="回合模式">
    ${formats.map((n) => `<button data-rounds="${n}">${formatNames[n]}</button>`).join('')}
   </div>
   <div class="arc-defaults">${visibility(true, false)}${fillOption}</div>
   <footer><span></span><button class="ice-gold" data-ice="create">创建并进入</button></footer>
  </section>`
type Page = 'mode' | 'actions' | 'create' | 'code'
export class Picker {
  private mode: Mode = 'duel'
  private page: Page = 'mode'
  private rounds: Format = 1
  private size: TeamSize = 2
  private map = -1
  private locked = false
  private lobby: HTMLElement
  private names: Record<Mode, string>
  private send: (action: 'create' | 'join', meta: object) => void
  private input: HTMLInputElement
  constructor(
    lobby: HTMLElement,
    names: Record<Mode, string>,
    send: (action: 'create' | 'join', meta: object) => void
  ) {
    this.lobby = lobby
    this.names = names
    this.send = send
    this.input = lobby.querySelector('#ice-code')!
    this.input.oninput = () => {
      this.input.value = this.input.value.replace(/[^0-9]/g, '')
      this.syncJoin()
    }
    lobby.querySelector<HTMLFormElement>('.ice-code')!.onsubmit = (e) => {
      e.preventDefault()
      if (!this.locked && this.valid() && this.page === 'code')
        this.send('join', { mode: this.mode, code: Number(this.input.value) })
    }
    paint(lobby.querySelector('.ice-paths .ice-title i')!, 'snowball')
    paint(lobby.querySelector('[data-arc=browse] i')!, 'map')
    paint(lobby.querySelector('[data-path=create] i')!, 'plus')
    paint(lobby.querySelector('[data-path=code] i')!, 'keys')
    paint(lobby.querySelector('[data-path=random] i')!, 'rotate')
    paint(lobby.querySelector('[data-rink="-1"] i')!, 'rotate')
  }
  get browsing() {
    return this.page === 'mode' || this.page === 'actions'
  }
  private valid() {
    return /^[1-9]\d{5}$/.test(this.input.value)
  }
  private syncJoin() {
    this.lobby.querySelector<HTMLButtonElement>('[data-ice=join]')!.disabled = this.locked || !this.valid()
  }
  private display(page: Page) {
    this.page = page
    this.lobby.dataset.page = page
    const set = (selector: string, show: boolean) => {
      this.lobby.querySelector<HTMLElement>(selector)!.hidden = !show
    }
    set('.ice-main-page', page === 'mode')
    set('.ice-paths', page === 'actions')
    this.lobby.querySelector<HTMLElement>('[data-arc=browse]')!.dataset.variant = this.mode
    set('.ice-create', page === 'create')
    set('.ice-code', page === 'code')
    set('.frost-friends', page === 'mode')
    set('.ice-size', this.mode === 'team')
    for (const item of this.lobby.querySelectorAll(
      '.ice-paths .ice-title small span,.ice-create .ice-heading span,.ice-code small'
    ))
      item.textContent = this.names[this.mode]
    if (page === 'create') this.refresh()
    if (page === 'code') {
      this.input.value = ''
      this.syncJoin()
      this.input.focus({ preventScroll: true })
    } else {
      const target = this.lobby.querySelector<HTMLElement>(
        page === 'create' ? '.ice-create' : page === 'mode' ? '.ice-main-page' : '.ice-paths'
      )!
      target.scrollTop = 0
      target.querySelector<HTMLElement>('button:not(:disabled):not([hidden])')?.focus({ preventScroll: true })
    }
  }
  reset() {
    this.display('mode')
  }
  back() {
    if (this.page === 'mode') return false
    this.display(this.page === 'actions' ? 'mode' : 'actions')
    return true
  }
  private refresh() {
    for (const el of this.lobby.querySelectorAll<HTMLElement>('[data-team-size],[data-rink],[data-rounds]')) {
      const { teamSize, rink, rounds } = el.dataset
      const selected =
        teamSize !== undefined
          ? Number(teamSize) === this.size
          : rink !== undefined
            ? Number(rink) === this.map
            : Number(rounds) === this.rounds
      el.setAttribute('aria-pressed', String(selected))
    }
    this.lobby.querySelector('.ice-create footer span')!.textContent = [
      this.mode === 'team' ? this.size + 'v' + this.size : this.names[this.mode],
      maps[this.map]?.name ?? '随机地图',
      formatNames[this.rounds],
    ].join(' · ')
  }
  choose(btn: HTMLButtonElement) {
    if (this.locked) return
    const { mode, path, teamSize, rink, rounds, ice } = btn.dataset
    if (mode) {
      this.mode = mode as Mode
      this.display('actions')
    } else if (path === 'code' || path === 'create') this.display(path)
    else if (path === 'random') this.send('join', { mode: this.mode })
    else if (ice === 'create')
      this.send('create', {
        ...settings(this.lobby),
        mode: this.mode,
        teamSize: this.mode === 'team' ? this.size : undefined,
        map: this.map >= 0 ? this.map : undefined,
        rounds: this.rounds,
      })
    else {
      if (teamSize !== undefined) this.size = Number(teamSize) as TeamSize
      else if (rink !== undefined) this.map = Number(rink)
      else if (rounds !== undefined) this.rounds = Number(rounds) as Format
      else return
      this.refresh()
    }
  }
  update(locked: boolean, counts?: Record<Mode, number>) {
    const count = counts?.[this.mode] ?? 0
    const detail = count ? count + ' 间可加入' : '暂无可加入的房间'
    const hint = this.lobby.querySelector('[data-path=random] small')!
    if (hint.textContent !== detail) hint.textContent = detail
    if (locked === this.locked) return
    this.locked = locked
    for (const btn of this.lobby.querySelectorAll<HTMLButtonElement>(
      '[data-mode],[data-path],.ice-create button,[data-arc=browse]'
    ))
      btn.disabled = locked
    this.syncJoin()
  }
}
