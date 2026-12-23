import { hints, keyName } from '../../../src/bindings.ts'
import { onlineTitle as titleFor } from '../online.ts'
import { maps } from './layout.ts'
import { formatNames } from './protocol.ts'
import { paint } from '../../../src/icons.ts'
import { el, modes, type Access } from './club.ts'
import type { Fighter, IceFrame, Result, Start } from './protocol.ts'
import { SnowControls } from './controls.ts'
import { clamp } from './motion.ts'
import './hud.css'

function teamFormat(start: Start) {
  const n = start.teamSize
  return n + 'v' + n
}
function roundName(start: Start) {
  return start.mode === 'team' ? teamFormat(start) + ' ' + modes.team : modes[start.mode]
}
export type Exit = (action: 'again' | 'quit' | 'free') => void
const actions = [
  ['volume', '切换声音', 'KeyM', 'sound'],
  ['view', '切换视角', 'KeyV', 'lens'],
  ['score', '战绩', 'Tab', 'wreath'],
  ['exit', '离场', 'KeyX', 'close'],
  ['sneak', '潜行', 'KeyC', 'crouch'],
  ['jump', '跳跃', 'Space', 'up'],
  ['shot', '投掷', 'KeyQ', 'snowball'],
]
const buttons = actions.map(([id]) => '<button data-play="' + id + '"><i></i></button>')
const template = `<div class="ice-haze"></div><div class="ice-tags"></div>
<div class="ice-strip" role="group" aria-label="对局状态">
 <div class="ice-left ice-glass"><div class="ice-own"></div><div class="ice-hearts"></div><span class="ice-safe"></span></div>
 <div class="ice-center ice-glass"><strong></strong><small></small></div>
 <div class="ice-right ice-glass"><div class="ice-other"></div><div class="ice-hearts"></div></div>
</div>
<div class="ice-details ice-glass"><strong></strong><span></span><small></small></div>
<div class="ice-actions ice-glass">${buttons.slice(0, 4).join('')}</div>
<div class="ice-state" role="status" hidden><strong></strong><span></span></div>
<div class="ice-aim"><div class="ice-cross"></div><div class="ice-confirm"></div><div class="ice-hits"></div>
<div class="ice-ammo"><i></i><i></i><i></i></div><div class="ice-rest"></div></div>
<div class="ice-guide"></div>
<div class="ice-stick"><i></i></div>
<div class="ice-touch-actions">${buttons.slice(4).join('')}</div>
<div class="ice-scores ice-glass" hidden></div>
<div class="ice-dialog" hidden><section class="ice-glass" role="dialog" aria-modal="true" aria-labelledby="ice-head">
 <i class="ice-badge"></i><small class="ice-sub"></small><h2 id="ice-head"></h2>
 <p></p><div class="ice-summary"></div>
 <div class="ice-choices"><button data-play="leave">返回原地图</button><button class="ice-gold" data-play="again">再来一局</button></div>
 <small class="ice-auto"></small></section></div>`
function label(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value
}
const clock = (t: number) => {
  const s = Math.max(0, Math.ceil(t / 1000))
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
}
function hearts(row: HTMLElement, n: number, max: number) {
  if (row.dataset.hp === String(n) && row.children.length === max) return
  row.dataset.hp = String(n)
  row.dataset.max = String(max)
  while (row.children.length > max) row.lastElementChild!.remove()
  while (row.children.length < max) {
    const heart = document.createElement('i')
    paint(heart, 'heart')
    row.append(heart)
  }
  row.setAttribute('aria-label', n * 20 + ' / ' + max * 20 + ' HP')
  for (const [i, v] of Array.from(row.children).entries()) v.classList.toggle('empty', i >= n)
}
const teamName = (v: number) => (v === 1 ? '◆ 红队' : v === 2 ? '● 蓝队' : '')
export class Hud {
  readonly root: HTMLElement
  readonly keys: SnowControls
  readonly tags: HTMLElement
  private access: Access
  private exit: Exit
  private start: Start
  private shot: () => void
  private frame?: IceFrame
  private me?: Fighter
  private result?: Result
  private confirm = false
  private showing = false
  private state: HTMLElement
  private own: HTMLElement
  private health: HTMLElement
  private other: HTMLElement
  private rival: HTMLElement
  private timer: HTMLElement
  private sub: HTMLElement
  private shield: HTMLElement
  private ammo: HTMLElement[]
  private rest: HTMLElement
  private pop: HTMLElement
  private panel: HTMLElement
  private sheet: HTMLElement
  private hit: HTMLElement
  private mask: HTMLElement
  private lastHit = 0
  private lastDamage = 0
  private lastScore = new WeakMap<HTMLElement, string>()
  private series: HTMLElement
  constructor(root: HTMLElement, access: Access, start: Start, exit: Exit, shot: () => void) {
    this.start = start
    this.root = root
    this.access = access
    this.exit = exit
    this.shot = shot
    root.innerHTML = template
    root.className = 'ice-battle' + (document.body.classList.contains('touch') ? ' ice-touch' : '')
    const get = (s: string) => el(root, s)
    this.tags = get('.ice-tags')
    this.state = get('.ice-state')
    this.own = get('.ice-own')
    this.health = get('.ice-left .ice-hearts')
    this.other = get('.ice-other')
    this.rival = get('.ice-right .ice-hearts')
    this.timer = get('.ice-center strong')
    this.sub = get('.ice-center small')
    this.shield = get('.ice-safe')
    this.pop = get('.ice-dialog')
    this.panel = get('.ice-dialog section')
    this.root.classList.toggle('large-teams', start.teamSize >= 4)
    this.root.classList.toggle('squads', start.mode === 'team')
    if (start.mode === 'team') this.other.innerHTML = '<b data-side="1"></b><b data-side="2"></b>'
    this.sheet = get('.ice-scores')
    this.hit = get('.ice-hits')
    this.mask = get('.ice-haze')
    this.rest = get('.ice-rest')
    this.ammo = Array.from(root.querySelectorAll('.ice-ammo i'))
    for (const [id, name, code, icon] of actions) {
      const btn = get('[data-play=' + id + ']')
      titleFor(btn, name, code, 'fight')
      paint(el(btn, 'i'), icon)
    }
    label(get('.ice-details strong'), '房间 ' + start.code)
    label(get('.ice-details span'), maps[start.map].name + ' · ' + formatNames[start.rounds])
    this.series = get('.ice-details small')
    const guide = get('.ice-guide')
    for (const [keys, desc] of [
      ['WASD', '移动'],
      ['Shift', '快跑'],
      ['空格', '跳跃'],
      ['C', '切换潜行'],
      ['Ctrl', '按住潜行'],
      ['Q / 点击', '投掷'],
      ['~', '鼠标锁定'],
      ['Tab', '战绩'],
      ['X', '离场'],
    ]) {
      const b = document.createElement('b')
      b.textContent = keys === 'Tab' ? keyName('Tab', 'fight') : hints(keys, 'fight')
      guide.append(b, ' ' + desc + '　')
    }
    this.music()
    this.keys = new SnowControls(root, {
      quit: () => this.toggleQuit(),
      stats: (show) => this.scoreboard(show),
      volume: () => this.volume(),
      shot,
      sensitivity: access.host.sensitivity,
    })
    root.onclick = (e) => {
      const op = (e.target as Element).closest<HTMLButtonElement>('button')?.dataset.play
      if (!op) return
      switch (op) {
        case 'volume':
          this.volume()
          break
        case 'view':
          this.keys.first = !this.keys.first
          break
        case 'score':
          this.scoreboard(!this.showing)
          break
        case 'exit':
          this.toggleQuit()
          break
        case 'jump':
          this.keys.jump()
          break
        case 'shot':
          this.shot()
          break
        case 'sneak':
          this.keys.crouch()
          break
        case 'again':
          if (!this.result) this.toggleQuit()
          else {
            el<HTMLButtonElement>(this.panel, '[data-play=again]').disabled = true
            this.exit(this.start.mode === 'free' ? 'free' : 'again')
          }
          break
        case 'leave':
          this.exit('quit')
          break
      }
    }
  }
  private music() {
    const btn = el(this.root, '[data-play=volume]'),
      on = this.access.host.sound.enabled
    paint(el(btn, 'i'), on ? 'sound' : 'mute')
    btn.setAttribute('aria-pressed', String(on))
  }
  private volume() {
    this.access.host.toggleSound()
    this.music()
  }
  private scoreboard(show: boolean) {
    this.showing = show && !this.confirm && !this.result
    this.sheet.hidden = !this.showing
    if (this.showing && this.frame) this.table(this.sheet, this.frame)
  }
  private table(node: HTMLElement, f: IceFrame) {
    const side = (id: number) => this.start.players.find((p) => p.id === id)?.team ?? 0
    const team = this.start.mode === 'team'
    const players = f.players
      .filter((a) => !a.gone)
      .sort(
        (a, b) => (team ? side(a.id) - side(b.id) : 0) || b.kos - a.kos || b.hits - a.hits || a.lost - b.lost
      )
    const rows = players.map((p) => {
      const member = this.start.players.find((m) => m.id === p.id)
      const side = team ? teamName(member?.team ?? 0) : ''
      const name = (p.id === this.access.self ? '你 · ' : '') + (member?.name ?? '…')
      return [
        (side ? side + '　' : '') + name + (p.offline ? ' · 断线' : ''),
        String(p.wins),
        p.hp + '/' + p.maxHp,
        String(p.kos),
        String(p.hits),
        String(p.lost),
      ]
    })
    const text = JSON.stringify(rows)
    if (this.lastScore.get(node) === text && node.childElementCount) return
    this.lastScore.set(node, text)
    node.replaceChildren()
    const table = document.createElement('table')
    for (const [i, cells] of [['玩家', '胜局', '生命', '击倒', '命中', '阵亡'], ...rows].entries()) {
      const row = table.insertRow()
      if (i > 0 && team) row.dataset.side = String(side(players[i - 1].id))
      if (i > 0 && players[i - 1].id === this.access.self) row.className = 'is-me'
      for (const cell of cells) row.insertCell().textContent = cell
    }
    node.append(table)
  }
  private toggleQuit() {
    if (this.result) {
      this.exit('quit')
      return
    }
    if (this.showing) {
      this.scoreboard(false)
      return
    }
    this.confirm = !this.confirm
    this.scoreboard(false)
    this.pop.hidden = !this.confirm
    el(this.root, '.ice-actions').inert = this.confirm
    el(this.root, '.ice-touch-actions').inert = this.confirm
    this.keys.pause(this.confirm)
    if (!this.confirm) return
    paint(el(this.panel, '.ice-badge'), 'snowball')
    label(el(this.panel, '.ice-sub'), maps[this.start.map].name + '　/　' + roundName(this.start))
    label(el(this.panel, 'h2'), '离开雪场？')
    label(
      el(this.panel, 'p'),
      this.frame?.phase === 5
        ? '离开房间，返回原来的位置。'
        : this.start.mode === 'free'
          ? '你会离开本轮乱斗，其他玩家继续比赛。'
          : this.start.mode === 'team'
            ? '离场后队友将少一人。比赛仍在继续。'
            : this.start.mode === 'practice'
              ? '退出本次陪练，返回原来的位置。'
              : '现在离开将视为认输。'
    )
    label(el(this.panel, '[data-play=again]'), '继续游戏')
    el(this.panel, '[data-play=again]').focus({ preventScroll: true })
  }
  get blocked() {
    return !!this.result || this.confirm
  }
  update(f: IceFrame, me: Fighter) {
    this.frame = f
    this.me = me
    const mine = this.start.players.find((p) => p.id === me.id)
    const side = this.start.mode === 'team' ? (mine?.team ?? 0) : 0
    label(this.own, (side ? teamName(side) + '　' : '') + (mine?.name ?? '我'))
    this.own.dataset.side = String(side)
    hearts(this.health, me.hp, me.maxHp)
    const { mode } = this.start
    const enemyWins = Math.max(
      0,
      ...f.players
        .filter(
          (p) =>
            !p.gone &&
            p.id !== me.id &&
            (!mine?.team || this.start.players.find((m) => m.id === p.id)?.team !== mine.team)
        )
        .map((p) => p.wins)
    )
    const series = mode === 'free' ? me.wins + ' 胜' : '胜局 ' + me.wins + ' ∶ ' + enemyWins
    label(this.series, '第 ' + f.round + ' 局　' + series + (me.maxHp > 5 ? '　补偿 +1 ♥' : ''))
    // Protection, damage and KO indicators must change on the same server
    // snapshot for all players, even if one browser is rendering late.
    const safe = me.hp > 0 && me.shield > 0
    label(this.shield, safe ? '护盾 ' + (Math.ceil(me.shield / 100) / 10).toFixed(1) + ' 秒' : '')
    if (mode === 'duel' || mode === 'practice') {
      const enemy = f.players.find((q) => !q.gone && (mode === 'practice' ? q.id === 0 : q.id !== me.id))
      this.rival.classList.toggle('safe', !!enemy && enemy.hp > 0 && enemy.shield > 0)
      const info = this.start.players.find((q) => q.id === enemy?.id)
      label(this.other, info?.name ?? '等待对手')
      this.other.dataset.side = String(info?.team ?? 0)
      this.rival.hidden = false
      hearts(this.rival, enemy?.hp ?? 0, enemy?.maxHp ?? 5)
    } else {
      this.rival.hidden = false
      if (mode === 'team') {
        const count = (n: number) =>
          f.players.filter((p) => !p.gone && this.start.players.find((m) => m.id === p.id)?.team === n).length
        label(this.other.children[0] as HTMLElement, teamName(1) + ' ' + count(1))
        label(this.other.children[1] as HTMLElement, teamName(2) + ' ' + count(2))
        label(this.rival, f.red + '　:　' + f.blue)
      } else {
        label(this.other, '本轮击倒')
        label(this.rival, me.kos + ' / 5')
      }
    }
    if (this.showing) this.table(this.sheet, f)
    if (this.result) this.refreshVote(f)
    for (const event of f.impacts) {
      if (event.owner === me.id && event.kind > 0) {
        this.lastHit = performance.now()
        this.root.dataset.hit = String(event.kind)
        label(this.hit, ['', '护盾抵挡', '命中  −20', '变成雪人！'][event.kind])
      }
    }
    const hit = f.impacts.find((q) => q.target === me.id && q.kind >= 2)
    if (hit) {
      this.lastDamage = performance.now()
      const source = f.players.find((p) => p.id === hit.owner)
      const angle = source ? Math.atan2(source.x - me.x, me.z - source.z) - this.keys.yaw : 0
      this.mask.style.setProperty('--from', angle + 'rad')
      this.mask.classList.add('hurt')
    }
  }
  private refreshVote(f: IceFrame) {
    const btn = el<HTMLButtonElement>(this.panel, '[data-play=again]')
    if (this.start.mode === 'free') {
      label(btn, '再进乱斗')
      return
    }
    const players = f.players.filter((a) => a.id !== 0)
    const votes = players.filter((a) => a.vote)
    if (players.some((a) => a.gone) || this.result?.reason === 'load') {
      label(btn, '对局已结束')
      btn.disabled = true
    } else if (votes.length) {
      if (this.me?.vote) btn.disabled = true
      label(btn, (this.me?.vote ? '等待回应' : '再来一局') + ' ' + votes.length + '/' + players.length)
    }
  }
  end(result: Result) {
    this.result = result
    this.root.classList.add('ended')
    this.keys.pause(true)
    this.confirm = false
    this.scoreboard(false)
    this.pop.hidden = false
    const draw = !result.winners.length,
      win = result.winners.includes(this.access.self)
    const abandoned = result.reason === 'load' || (result.reason === 'leave' && draw)
    const title = abandoned ? '本局取消' : draw ? '平分秋色' : win ? '雪球大胜！' : '变成雪人啦'
    const caption =
      result.reason === 'leave'
        ? '对方已离场'
        : result.reason === 'load'
          ? '有人未能加载雪场'
          : result.reason === 'time'
            ? '时间到'
            : win
              ? '雪花桂冠属于你'
              : '下局再战'
    paint(el(this.panel, '.ice-badge'), win ? 'wreath' : draw ? 'snowball' : 'bear')
    label(
      el(this.panel, 'h2'),
      !draw && !win && this.me?.hp && result.reason !== 'leave' ? '惜败，再来一局？' : title
    )
    label(el(this.panel, '.ice-sub'), roundName(this.start) + '　·　' + caption)
    label(
      el(this.panel, 'p'),
      '胜局 ' +
        (this.me?.wins ?? 0) +
        '　·　本局命中 ' +
        (this.me?.hits ?? 0) +
        ' 次　·　用时 ' +
        Math.ceil(result.elapsed / 1000) +
        ' 秒'
    )
    label(el(this.panel, '[data-play=again]'), '再来一局')
    if (this.frame) {
      this.table(el(this.panel, '.ice-summary'), this.frame)
      this.refreshVote(this.frame)
    }
    el(this.panel, '[data-play=leave]').focus({ preventScroll: true })
    this.access.host.sound.toy(win ? 'twinkle' : 'powder', 0, 0.55)
  }

  draw(at: number, lockout: number) {
    const f = this.frame,
      p = this.me
    if (!p || !f) return
    const wall = performance.now(),
      age = f.phase === 3 || f.phase === 4 ? 0 : clamp(at - f.at, 0, 500)
    const left = Math.max(0, f.left - Math.max(0, at - f.at))
    const phase = f.phase
    label(
      this.timer,
      phase === 6
        ? '局间'
        : phase === 5
          ? '热身'
          : phase === 2
            ? clock(left)
            : phase === 4
              ? '终场'
              : phase === 3
                ? '暂停'
                : '准备'
    )
    this.timer.classList.toggle('urgent', phase === 2 && left <= 10000)
    label(
      this.sub,
      this.start.mode === 'team'
        ? teamFormat(this.start) + ' · 10 分制'
        : this.start.mode === 'free'
          ? f.players.filter((a) => !a.gone).length + ' 人乱斗'
          : modes[this.start.mode]
    )
    if (this.root.dataset.hit && wall - this.lastHit > 435) delete this.root.dataset.hit
    if (wall - this.lastDamage > 420) this.mask.classList.remove('hurt')
    const load = phase === 0 || !p.ready
    const down = p.hp === 0
    const seconds = Math.ceil(left / 1000)
    const text =
      phase === 6
        ? p.won
          ? '本局获胜'
          : f.players.some((q) => q.won)
            ? '本局落败'
            : '本局平手'
        : phase === 3
          ? '等待重连'
          : load
            ? '准备入场'
            : phase === 5
              ? '自由热身'
              : phase === 1
                ? String(Math.max(1, Math.ceil(left / 1000)))
                : phase === 2 && down
                  ? '变成雪人啦'
                  : ''
    this.state.hidden = !text || this.blocked
    if (!this.state.hidden) {
      const line =
        phase === 6
          ? seconds + ' 秒后进入第 ' + (f.round + 1) + ' 局'
          : phase === 3
            ? Math.ceil(left / 1000) + ' 秒后继续'
            : load
              ? '正在连接其他玩家'
              : phase === 5
                ? '已就绪 ' +
                  f.players.filter((q) => !q.gone && q.ready).length +
                  '/' +
                  (this.start.teamSize * 2 || 2) +
                  '　·　等待开场，可练习投掷'
                : phase === 1
                  ? '可以移动，倒计时结束后投掷'
                  : this.start.mode === 'practice' && down
                    ? '等待队友完成本局'
                    : Math.max(1, Math.ceil((p.respawn - age) / 1000)) + ' 秒后重新上场'
      label(el(this.state, 'strong'), text)
      label(el(this.state, 'span'), line)
      this.state.classList.toggle('warm', phase === 5)
    }
    this.root.classList.toggle(
      'can-aim',
      !this.blocked && !down && (phase === 2 || phase === 5 || phase === 1)
    )
    const chosenAmmo = p.ammo
    this.root.classList.toggle('reloading', chosenAmmo <= 0 || lockout > 0)
    for (const [i, slot] of this.ammo.entries()) {
      const progress =
        i < chosenAmmo ? 1 : i === chosenAmmo && p.refill ? clamp(1 - (p.refill - age) / 1500, 0, 0.99) : 0
      slot.style.setProperty('--fill', Math.round(progress * 100) + '%')
    }
    label(
      this.rest,
      chosenAmmo === 0 ? '补充中　' + (Math.max(0, p.refill - age) / 1000).toFixed(1) + ' s' : ''
    )
    if (this.result) label(el(this.panel, '.ice-auto'), Math.ceil(left / 1000) + ' 秒后自动返回')
  }
  dispose() {
    this.keys.dispose()
    this.root.onclick = null
    this.root.replaceChildren()
  }
}
