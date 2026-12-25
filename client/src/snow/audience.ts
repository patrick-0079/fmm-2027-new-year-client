import * as T from 'three'
import {
  cancelled,
  formatNames,
  type Fighter,
  type IceFrame,
  type Participant,
  type Result,
  type Start,
} from './protocol.ts'
import { maps } from './layout.ts'
import { escape } from '../tables/panels.ts'
import { bots } from '../arcade/widgets.ts'
import { portrait } from '../arcade/portrait.ts'

// Fit the full rink within the landscape play area, leaving space for the HUD.
export function overview(map: { halfWidth: number; halfDepth: number }, aspect: number, fov: number) {
  const scale = Math.tan((fov * Math.PI) / 360)
  const height =
    Math.max((map.halfWidth + 1) / (0.8 * aspect), (map.halfDepth + 1) / 0.79) / scale + map.halfDepth * 0.15
  return { x: 0, y: height, z: Math.min(height * 0.15, map.halfDepth * 0.7) }
}

const overviewIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6-14v16"/></svg>'
const toggleIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2" aria-hidden="true"><path d="M20 9l-8 8-8-8"/></svg>'
const koIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-label="击倒"><circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>'
function snowPortrait(color: string) {
  return `<svg viewBox="0 0 20 20" shape-rendering="crispEdges" aria-hidden="true"><path fill="#f1feff" d="M3 6h14v9h-2v2h2v3H3v-3h2v-2H3zM9 0h3v3H9z"/><path fill="${color}" d="M5 3h10v3h2v2H3V6h2zM4 15h12v2h-2v3h-3v-3H4z"/><path fill="#253354" d="M5 9h2v3H5zm8 0h2v3h-2z"/><path fill="#ff995d" d="M9 11h2v2H9z"/></svg>`
}
const modes = { team: '团队赛', free: '乱斗', practice: '雪人陪练', duel: '单挑' }
const stripBot = (p?: Participant) => p?.name.replace(/^\[机器人\] /, '') ?? '雪场玩家'

function lane(q: Fighter, p: Participant | undefined, team: boolean, jersey: number) {
  const side = team ? p?.team : 0
  const name = escape(stripBot(p))
  const color = side === 1 ? '#ff6678' : side === 2 ? '#489eff' : '#faad42'
  const face = p?.bot ? snowPortrait(color) : portrait(color, p?.dress)
  return `<button type="button" data-view="${q.id}" data-side="${side}" title="跟随 ${name}">
    <span class="arc-face">${face}<i>${jersey}</i></span><span class="arc-scout-name"><b>${name}</b>${p?.bot ? bots : ''}</span>
    <span class="arc-hp" role="meter" aria-label="生命" aria-valuemin="0"></span>
    <small title="击倒">${koIcon}<b></b></small>
  </button>`
}
function updateLane(button: HTMLElement, p: Fighter) {
  const track = button.querySelector<HTMLElement>('.arc-hp')!
  const hp = String(p.hp),
    max = String(Math.max(1, p.maxHp))
  const state = p.offline ? '断线' : p.hp ? '' : '复活中'
  if (
    track.getAttribute('aria-valuenow') !== hp ||
    track.getAttribute('aria-valuemax') !== max ||
    track.textContent !== state
  ) {
    track.setAttribute('aria-valuenow', hp)
    track.setAttribute('aria-valuemax', max)
    track.title = '生命 ' + hp + ' / ' + max
    track.style.setProperty('--units', max)
    track.style.setProperty('--hp', String((100 * p.hp) / Number(max)) + '%')
    track.textContent = state
  }
  const ko = button.querySelector('small b')!
  if (ko.textContent !== String(p.kos)) ko.textContent = String(p.kos)
}

/** Camera and public scoreboard only. This never installs combat controls. */
import { recap } from './recap.ts'
export class Audience {
  readonly tags: HTMLElement
  private roster: HTMLElement
  private title: HTMLElement
  private status: HTMLElement
  private selected: number | null
  private previous = ''
  private list?: Participant[]
  private rows: HTMLElement[] = []
  private overlay: HTMLElement
  private pins: { id: number; button: HTMLButtonElement; dx: number; dy: number }[] = []
  private point = new T.Vector3()
  private first = true
  private outcome?: Result
  private from = new T.Vector3()
  private to = new T.Vector3()
  private aim = new T.Vector3()
  private readonly root: HTMLElement
  private readonly game: Start
  constructor(root: HTMLElement, game: Start) {
    this.root = root
    this.game = game
    const team = game.mode === 'team'
    root.className = 'ice-battle ice-gallery' + (team ? ' squads' : '')
    root.innerHTML = `<div class="ice-tags"></div><div class="arc-pins" hidden></div>
    <div class="arc-score">
      <div class="arc-board">
       ${team ? '<div class="arc-team" data-side="1"><span>◆ 红队</span><b>0</b></div>' : '<div class="arc-format">' + modes[game.mode] + '</div>'}
       <time></time>
       ${team ? '<div class="arc-team" data-side="2"><b>0</b><span>蓝队 ●</span></div>' : ''}
      </div>
      <div class="arc-round"></div>
    </div>
    <aside class="arc-audience ice-glass">
       <div class="arc-wide"><button type="button" data-view="all">${overviewIcon}全场视角</button>
       <button type="button" data-scout aria-expanded="true" aria-controls="arc-follow" title="收起跟随列表" aria-label="收起跟随列表">${toggleIcon}</button></div>
       <section id="arc-follow" aria-label="跟随玩家"></section>
    </aside>`
    this.selected = game.players.find((p) => !p.bot && !p.gone)?.id ?? null
    this.tags = root.querySelector('.ice-tags')!
    this.roster = root.querySelector('.arc-audience section')!
    this.overlay = root.querySelector('.arc-pins')!
    this.title = root.querySelector('.arc-round')!
    this.status = root.querySelector('.arc-score time')!
    root.onclick = (e) => {
      const toggle = (e.target as Element).closest<HTMLButtonElement>('[data-scout]')
      if (toggle) {
        this.roster.hidden = !this.roster.hidden
        toggle.title = this.roster.hidden ? '展开跟随列表' : '收起跟随列表'
        toggle.setAttribute('aria-label', toggle.title)
        toggle.setAttribute('aria-expanded', String(!this.roster.hidden))
        return
      }
      const b = (e.target as Element).closest<HTMLButtonElement>('[data-view]')
      if (!b) return
      const value = b.dataset.view!
      this.selected = value === 'all' ? null : Number(value)
      this.first = true
      this.highlight()
    }
  }
  private highlight() {
    this.overlay.hidden = this.selected !== null
    this.tags.hidden = this.selected === null
    for (const b of this.root.querySelectorAll<HTMLElement>('.arc-audience [data-view]')) {
      b.setAttribute('aria-pressed', String(b.dataset.view === String(this.selected ?? 'all')))
    }
  }
  end(win: Result) {
    this.outcome = win
    if (win.lines?.length) {
      const panel = document.createElement('section')
      panel.className = 'ice-summary ice-glass ice-view-recap'
      panel.innerHTML = recap(this.game, win)
      this.root.querySelector('.ice-view-recap')?.remove()
      this.root.append(panel)
    }
  }
  update(f: IceFrame) {
    const players = f.players.filter((q) => !q.gone)
    if (this.selected !== null && !players.some((q) => q.id === this.selected)) {
      this.first = true
      this.selected = null
    }
    const team = this.game.mode === 'team'
    const meta = (i: number) => this.game.players.find((p) => p.id === i)
    const caption =
      maps[this.game.map].name + ' · ' + formatNames[this.game.rounds] + ' · 第 ' + f.round + ' 局'
    if (!this.outcome?.winners.length && this.title.textContent !== caption) this.title.textContent = caption
    if (team) {
      players.sort((a, b) => (meta(a.id)?.team ?? 0) - (meta(b.id)?.team ?? 0))
      const totals = [f.red, f.blue]
      this.root.querySelectorAll('.arc-team b').forEach((el, i) => {
        if (el.textContent !== String(totals[i])) el.textContent = String(totals[i])
      })
    }
    // Preserve buttons, keyboard focus and the scroll position between frames.
    const lineup = players.map((q) => q.id).join(',')
    if (this.previous !== lineup || this.list !== this.game.players) {
      const focus = (document.activeElement as HTMLElement)?.dataset.view
      this.roster.innerHTML = players.map((q, i) => lane(q, meta(q.id), team, i + 1)).join('')
      this.pins = players.map((q, i) => {
        const p = meta(q.id),
          button = document.createElement('button')
        button.type = 'button'
        button.style.setProperty('--pin-order', String(players.length - i))
        button.dataset.side = String(team ? p?.team : 0)
        button.dataset.view = String(q.id)
        button.title = '跟随 ' + (p?.bot ? '机器人 ' : '') + stripBot(p)
        button.setAttribute('aria-label', button.title)
        button.textContent = String(i + 1)
        return { id: q.id, button, dx: 0, dy: 0 }
      })
      this.overlay.replaceChildren(...this.pins.map((p) => p.button))
      this.rows = Array.from(this.roster.querySelectorAll('button'))
      if (focus) this.rows.find((b) => b.dataset.view === focus)?.focus({ preventScroll: true })
      this.highlight()
      this.previous = lineup
      this.list = this.game.players
    }
    this.rows.forEach((b, i) => updateLane(b, players[i]))
  }
  // Short numbered pins keep an overhead view readable. Offset crowded
  // markers only when necessary, connecting each one to its actual position.
  private positionPins(camera: T.Camera, f: IceFrame) {
    const width = innerWidth,
      height = innerHeight
    const size = Math.max(16, Math.min(29, height * 0.032))
    for (const [i, pin] of this.pins.entries()) {
      const q = f.players.find((p) => p.id === pin.id)
      const b = pin.button
      b.hidden = !q || !q.hp
      if (!q || !q.hp) continue
      this.point.set(q.x, q.y + 1, q.z).project(camera)
      const x = Math.round((1 + this.point.x) * 0.5 * width)
      const y = Math.round((1 - this.point.y) * 0.5 * height - size * 0.87)
      let py = y
      for (let j = 0; j < i; j++) {
        const other = this.pins[j]
        if (!other.button.hidden && Math.abs(other.dx - x) < size && Math.abs(other.dy - py) < size) {
          py = other.dy - Math.ceil(size * 1.1)
          j = -1
        }
      }
      if (pin.dx !== x || pin.dy !== py) {
        b.style.transform = `translate3d(${x}px,${py}px,0) translate(-50%,-50%)`
        pin.dx = x
        pin.dy = py
      }
      b.style.setProperty('--tail', y - py + Math.round(size * 0.28) + 'px')
    }
  }
  camera(camera: T.PerspectiveCamera, f: IceFrame, dt: number, reduced: boolean, now: number) {
    const current = f.players.find((q) => q.id === this.selected)
    const left = Math.max(0, Math.ceil((f.left + f.at - now) / 1000))
    const status = this.outcome
      ? cancelled(this.outcome)
        ? '本局取消'
        : this.outcome.winners.length
          ? '整场结束'
          : '平局'
      : [
          '入场',
          '准备 ' + left,
          Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'),
          '暂停',
          '本局结束',
          '热身',
          '局间',
        ][f.phase]
    if (this.outcome?.winners.length) {
      const result = this.outcome.winners
        .map((i) => this.game.players.find((a) => a.id === i))
        .filter((p) => p)
      const winners =
        this.game.mode === 'team'
          ? result[0]?.team === 1
            ? '红队'
            : '蓝队'
          : result.map(stripBot).join('、')
      const message = winners + ' 获胜'
      if (this.title.textContent !== message) this.title.textContent = message
    }
    if (status !== this.status.textContent) this.status.textContent = status
    if (current) {
      const { x, y, z, yaw } = current,
        s = Math.sin(yaw),
        c = Math.cos(yaw)
      this.from.set(x - s * 5.6, y + 5.3, z + c * 5.6)
      this.to.set(x + s * 2.9, y + 0.84, z - c * 2.9)
    } else {
      const view = overview(maps[this.game.map], camera.aspect, camera.fov)
      this.from.set(view.x, view.y, view.z)
      this.to.set(0, 0, 0)
    }
    const weight = this.first || reduced ? 1 : 1 - Math.exp(-dt * 7.2)
    camera.position.lerp(this.from, weight)
    this.aim.lerp(this.to, weight)
    camera.lookAt(this.aim)
    const far = Math.max(168, Math.ceil(camera.position.y / 40) * 40 + 80)
    if (camera.far !== far) {
      camera.far = far
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
    if (this.selected === null) this.positionPins(camera, f)
    this.first = false
  }
  dispose() {
    this.root.onclick = null
    this.root.classList.remove('ice-gallery', 'squads')
    this.root.replaceChildren()
  }
}
