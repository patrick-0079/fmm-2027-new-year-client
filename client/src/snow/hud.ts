import { showBook, closeGuide, actionClock } from '../arcade/guide.ts'
import { icon } from '../tables/panels.ts'
import { hints, keyName } from '../../../src/bindings.ts'
import { onlineTitle as titleFor } from '../online.ts'
import { maps } from './layout.ts'
import { cancelled, formatNames, matchTotals, roundProgress } from './protocol.ts'
import { bindPress } from '../../../src/press.ts'
import { placeControls } from '../../../src/touch-layout.ts'
import { snowTouch } from './touch-layout.ts'
import { paint } from '../../../src/icons.ts'
import { el, modes, type Access } from './club.ts'
import type { Fighter, IceFrame, Result, Start } from './protocol.ts'
import { SnowControls } from './controls.ts'
import { goals, recap, reasons } from './recap.ts'
import { levels } from '../arcade/widgets.ts'
import { clamp } from './motion.ts'
import './hud.css'

function teamFormat(start: Start) {
  const n = start.teamSize
  return n + 'v' + n
}
function roundName(start: Start) {
  const mode = start.mode === 'team' ? teamFormat(start) + ' ' + modes.team : modes[start.mode]
  return mode + ' · ' + formatNames[start.rounds]
}
export type Exit = (action: 'again' | 'quit' | 'free') => void
const actions = [
  ['volume', '切换声音', 'KeyM', 'sound'],
  ['view', '切换视角', 'KeyV', 'lens'],
  ['score', '战绩', 'Tab', 'wreath'],
  ['exit', '房间菜单', 'KeyX', 'close'],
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
<div class="ice-details ice-glass"><strong></strong><span></span><small></small><span class="ice-difficulty" hidden></span></div>
<div class="ice-actions ice-glass">
<button data-play="nearby" title="邀请附近玩家" aria-label="邀请附近玩家" hidden>
<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2c0-7 14-7 14 0v2M19 6v8m-4-4h8"/></svg></button>
<button data-play="help" title="游戏手册" aria-label="游戏手册" class="wb-open">${icon('help')}</button>${buttons.slice(0, 4).join('')}</div>
<div class="ice-state" role="status" hidden><strong></strong><span></span></div>
<div class="ice-aim"><div class="ice-cross"></div><div class="ice-confirm"></div><div class="ice-hits"></div>
<div class="ice-ammo"><i></i><i></i><i></i></div><div class="ice-rest"></div></div>
<button type="button" class="ice-guide" data-play="guide" aria-expanded="false">
  <span class="ice-unlock"></span><span class="ice-guide-title">操作提示</span>
  <span class="ice-guide-keys" hidden></span><i aria-hidden="true"></i>
</button>
<div class="ice-feed" aria-live="polite"></div>
<div class="ice-stick"><i></i></div>
<div class="ice-touch-actions">${buttons.slice(4).join('')}</div>
<div class="ice-scores ice-glass" hidden></div>
<div class="ice-dialog" hidden><section class="ice-glass" role="dialog" aria-modal="true" aria-labelledby="ice-head">
 <i class="ice-badge"></i><small class="ice-sub"></small><h2 id="ice-head"></h2>
 <p></p><div class="ice-summary"></div>
 <div class="ice-choices"><button class="ice-book" data-play="help">${icon('help')} 手册</button><button data-play="leave">返回原地图</button><button class="arc-snow-fill" type="button" data-arc="fill" data-kind="snow" hidden>机器人补位</button><button data-play="invite" hidden>邀请附近玩家</button><button class="ice-gold" data-play="again">再来一场</button></div>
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
  private layout: ReturnType<typeof placeControls>
  readonly keys: SnowControls
  readonly tags: HTMLElement
  private access: Access
  private exit: Exit
  private start: Start
  private frame?: IceFrame
  private me?: Fighter
  private result?: Result
  private confirm = false
  private inviting = false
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
  private attacker = ''
  private lines: { at: number; text: string; kind: string }[] = []
  private feed(text: string, kind: string) {
    const at = performance.now()
    this.lines.push({ at, text, kind })
    this.lines = this.lines.slice(-3)
    this.displayFeed(at)
  }
  private displayFeed(at: number) {
    const target = el(this.root, '.ice-feed')
    this.lines = this.lines.filter((entry) => at - entry.at < 2850)
    target.replaceChildren(
      ...this.lines.map((entry) => {
        const row = document.createElement('div')
        row.dataset.kind = entry.kind
        row.textContent = entry.text
        return row
      })
    )
  }
  private lastScore = new WeakMap<HTMLElement, string>()
  private series: HTMLElement
  private difficulty: HTMLElement
  private invite: HTMLElement
  private nearby: HTMLElement
  constructor(root: HTMLElement, access: Access, start: Start, exit: Exit, shot: () => void) {
    this.start = start
    this.root = root
    this.access = access
    this.exit = exit
    root.innerHTML = template
    const fill = root.querySelector<HTMLButtonElement>('.arc-snow-fill')!
    fill.dataset.key = String(start.key)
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
    this.invite = get('[data-play=invite]')
    this.nearby = get('[data-play=nearby]')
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
    label(get('.ice-details strong'), '房间 ' + start.code + ' · ' + modes[start.mode])
    label(get('.ice-details span'), maps[start.map].name + ' · ' + formatNames[start.rounds])
    this.series = get('.ice-details small')
    this.difficulty = get('.ice-difficulty')
    label(this.difficulty, '机器人难度 · ' + levels[start.difficulty ?? 'normal'])
    const guide = get('.ice-guide-keys')
    label(get('.ice-unlock'), hints('~', 'fight') + ' 解锁鼠标')
    for (const [keys, desc] of [
      ['WASD', '移动'],
      ['Shift', '快跑'],
      ['空格', '跳跃'],
      ['C', '切换潜行'],
      ['Ctrl', '按住潜行'],
      ['Q / 点击', '投掷'],
      ['~', '鼠标锁定'],
      ['Tab', '战绩'],
      ['X', '房间菜单'],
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
    bindPress(el(root, '[data-play=jump]'), () => this.keys.jump())
    bindPress(el(root, '[data-play=sneak]'), () => this.keys.crouch())
    bindPress(el(root, '[data-play=shot]'), shot)
    this.layout = placeControls(snowTouch, {
      stick: get('.ice-stick'),
      sneak: get('[data-play=sneak]'),
      jump: get('[data-play=jump]'),
      shot: get('[data-play=shot]'),
    })
    root.onclick = (e) => {
      const op = (e.target as Element).closest<HTMLButtonElement>('button')?.dataset.play
      if (!op) return
      switch (op) {
        case 'guide':
          guide.hidden = !guide.hidden
          get('.ice-guide').setAttribute('aria-expanded', String(!guide.hidden))
          root.focus({ preventScroll: true })
          break
        case 'help':
          this.scoreboard(false)
          if (!this.blocked) this.keys.pause(true)
          showBook(
            'snow',
            () => {
              const f = this.frame
              return f?.phase === 2 ? actionClock('比赛中', f.at + f.left, this.access.now()) : '雪场'
            },
            () => {
              if (!this.blocked) this.keys.pause(false)
            }
          )
          break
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
        case 'nearby':
        case 'invite':
          if (!this.result && !this.invite.hidden) {
            this.scoreboard(false)
            if (!this.confirm) this.toggleQuit()
            this.inviting = true
            this.access.invitations?.open('snow', this.start.key, this.start.code)
          }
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
    const text = JSON.stringify([f.round, rows])
    if (this.lastScore.get(node) === text && node.childElementCount) return
    this.lastScore.set(node, text)
    node.replaceChildren()
    const table = document.createElement('table')
    table.createCaption().textContent = formatNames[this.start.rounds] + ' · 第 ' + f.round + ' 局'
    for (const [i, cells] of [['玩家', '胜局', '生命', '击倒', '命中', '阵亡'], ...rows].entries()) {
      const row = table.insertRow()
      if (i > 0 && team) row.dataset.side = String(side(players[i - 1].id))
      if (i > 0 && players[i - 1].id === this.access.self) row.className = 'is-me'
      for (const cell of cells) row.insertCell().textContent = cell
    }
    node.append(table)
  }
  toggleQuit() {
    if (this.result) {
      this.exit('quit')
      return
    }
    if (this.showing) {
      this.scoreboard(false)
      return
    }
    this.confirm = !this.confirm
    if (!this.confirm) this.inviting = false
    this.scoreboard(false)
    this.pop.hidden = !this.confirm
    el(this.root, '.ice-actions').inert = this.confirm
    el(this.root, '.ice-touch-actions').inert = this.confirm
    this.keys.pause(this.confirm)
    if (!this.confirm) return
    paint(el(this.panel, '.ice-badge'), 'snowball')
    label(el(this.panel, '.ice-sub'), maps[this.start.map].name + '　/　' + roundName(this.start))
    label(
      el(this.panel, 'h2'),
      this.start.private
        ? '仅限房号 · ' + this.start.code
        : this.invite.hidden && el(this.panel, '.arc-snow-fill').hidden
          ? '离开雪场？'
          : '房间 ' + this.start.code
    )
    label(
      el(this.panel, 'p'),
      this.start.players.filter((p) => !p.bot && !p.gone && !p.away).length === 1
        ? '你是最后一名真人。离开后房间将解散，观众也会退出。'
        : this.start.fill
          ? '离开后由机器人接替你的席位，其他玩家可以继续。'
          : this.frame?.phase === 5
            ? this.invite.hidden
              ? '离开房间，返回原来的位置。'
              : '正在热身，等人到齐后开始对战。'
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
  private showInvite(show: boolean) {
    if (show === !this.invite.hidden) return
    this.invite.hidden = this.nearby.hidden = !show
    if (!show) {
      // The final join may close the nearby list before the full-roster frame arrives.
      // Release its parent menu too, without dismissing an unrelated exit prompt.
      if (this.access.invitations?.isOpen) this.access.invitations.close()
      if (this.inviting && this.confirm && !this.result) this.toggleQuit()
    }
    if (this.confirm) label(el(this.panel, 'h2'), show ? '房间 ' + this.start.code : '离开雪场？')
  }
  update(f: IceFrame, me: Fighter) {
    if (this.me && this.me.maxHp !== me.maxHp)
      this.feed(me.maxHp > 5 ? '少人队补偿 · 多 1 ♥' : '双方人数恢复 · 补偿结束', 'up')
    if (this.me && this.me.hp === 0 && me.hp > 0 && this.frame?.round === f.round && f.phase === 2)
      this.feed('重新上场 · 1.5 秒护盾', 'up')
    this.frame = f
    this.me = me
    const mine = this.start.players.find((p) => p.id === me.id)
    const side = this.start.mode === 'team' ? (mine?.team ?? 0) : 0
    label(this.own, (side ? teamName(side) + '　' : '') + (mine?.name ?? '我'))
    this.own.dataset.side = String(side)
    hearts(this.health, me.hp, me.maxHp)
    const { mode } = this.start
    const fill = this.root.querySelector<HTMLButtonElement>('.arc-snow-fill')!
    const active = f.players.filter((q) => !q.gone)
    const capacity =
      mode === 'team' ? this.start.teamSize * 2 : mode === 'free' ? 8 : mode === 'practice' ? 3 : 2
    const host = this.start.players.find((p) => !p.bot && !p.gone)?.id
    const open =
      f.phase === 5 || ((mode === 'free' || mode === 'practice') && (f.phase === 1 || f.phase === 2))
    const available = open && !this.result && active.length < capacity
    fill.hidden = host !== me.id || !available
    if (!fill.hidden) fill.dataset.epoch = String(active.length)
    if (this.access.invitations) {
      this.showInvite(!this.start.private && available)
    }
    // A player joining practice late hasn't personally won the earlier rounds.
    const sideWins =
      mode === 'practice'
        ? Math.max(
            me.wins,
            ...active
              .filter((p) => this.start.players.find((m) => m.id === p.id)?.team === mine?.team)
              .map((p) => p.wins)
          )
        : me.wins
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
    this.difficulty.hidden = !this.start.players.some((p) => p.bot && !p.gone)
    label(
      this.series,
      roundProgress(mode, f.round, sideWins, enemyWins) + (me.maxHp > 5 ? '　补偿 +1 ♥' : '')
    )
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
    const player = (id: number) =>
      id === me.id ? '你' : (this.start.players.find((m) => m.id === id)?.name ?? '对方')
    for (const event of f.impacts) {
      if (event.kind === 3) {
        if (event.target === me.id) this.attacker = player(event.owner)
        this.feed(
          player(event.owner) + ' 击倒 ' + player(event.target),
          event.target === me.id ? 'hit' : 'ko'
        )
      } else if (event.target === me.id && event.kind > 0) {
        this.feed(
          event.kind === 1
            ? f.phase === 5
              ? '热身 · 不扣血'
              : '护盾挡下 ' + player(event.owner) + ' 的雪球'
            : player(event.owner) + ' 命中你　−1 ♥',
          event.kind === 1 ? 'up' : 'hit'
        )
      }
      if (event.owner === me.id && event.kind > 0) {
        this.lastHit = performance.now()
        this.root.dataset.hit = String(event.kind)
        label(
          this.hit,
          event.kind === 1
            ? f.phase === 5
              ? '练习命中'
              : '护盾挡下'
            : event.kind === 3
              ? '击倒 ' + player(event.target)
              : '命中 ' + player(event.target) + '　−1 ♥'
        )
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
      label(btn, '新开单局乱斗')
      return
    }
    const players = f.players.filter((a) => !this.start.players.some((p) => p.id === a.id && p.bot))
    const votes = players.filter((a) => a.vote)
    if (players.some((a) => a.gone) || this.result?.reason === 'load') {
      label(btn, '对局已结束')
      btn.title = '有人已离场或雪场加载未完成，请返回小镇重新开房'
      btn.disabled = true
    } else if (votes.length) {
      if (this.me?.vote) btn.disabled = true
      label(btn, (this.me?.vote ? '等待回应' : '再来一场') + ' ' + votes.length + '/' + players.length)
    }
  }
  end(result: Result) {
    this.result = result
    closeGuide('snow')
    this.showInvite(false)
    this.root.classList.add('ended')
    el(this.panel, '.arc-snow-fill').hidden = true
    this.keys.pause(true)
    this.confirm = false
    this.scoreboard(false)
    this.pop.hidden = false
    const draw = !result.winners.length,
      win = result.winners.includes(this.access.self)
    const abandoned = cancelled(result)
    const title = abandoned ? '本局取消' : draw ? '平分秋色' : win ? '雪球大胜！' : '变成雪人啦'
    const caption = reasons[result.reason]
    paint(el(this.panel, '.ice-badge'), win ? 'wreath' : draw ? 'snowball' : 'bear')
    label(
      el(this.panel, 'h2'),
      !draw && !win && this.me?.hp && result.reason !== 'leave' && this.start.mode !== 'free'
        ? '惜败，再来一场？'
        : title
    )
    label(el(this.panel, '.ice-sub'), roundName(this.start) + '　·　' + caption)
    label(el(this.panel, 'p'), matchTotals(result, this.access.self, this.me))
    label(el(this.panel, '[data-play=again]'), '再来一场')
    if (this.frame) {
      const review = recap(this.start, result, this.access.self)
      if (review) el(this.panel, '.ice-summary').innerHTML = review
      else this.table(el(this.panel, '.ice-summary'), this.frame)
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
    this.timer.classList.toggle('urgent', phase === 2 && left <= 5000)
    if (this.lines[0] && wall - this.lines[0].at >= 2850) this.displayFeed(wall)
    label(
      this.sub,
      this.start.mode === 'team'
        ? teamFormat(this.start) + ' · 10 分制'
        : this.start.mode === 'free'
          ? f.players.filter((a) => !a.gone).length + ' 人乱斗'
          : goals[this.start.mode]
    )
    if (this.root.dataset.hit && wall - this.lastHit > 750) delete this.root.dataset.hit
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
                  ? this.attacker
                    ? '被 ' + this.attacker + ' 击倒'
                    : '变成雪人啦'
                  : ''
    this.state.hidden = !text || this.blocked
    if (!this.state.hidden) {
      const line =
        phase === 6
          ? (f.roundReason === 'time' ? '时间到' : '达到目标') +
            ' · ' +
            seconds +
            ' 秒后进入第 ' +
            (f.round + 1) +
            ' 局'
          : phase === 3
            ? Math.ceil(left / 1000) + ' 秒后继续'
            : load
              ? '正在连接其他玩家'
              : phase === 5
                ? '已就绪 ' +
                  f.players.filter((q) => !q.gone && q.ready).length +
                  '/' +
                  (this.start.teamSize * 2 || 2) +
                  (this.invite.hidden
                    ? '　·　等待开场，可练习投掷'
                    : '　·　按 ' + keyName('KeyX', 'fight') + ' 邀请附近玩家')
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
      chosenAmmo < 3 && p.refill > age && !down
        ? '补充中　' + (Math.max(0, p.refill - age) / 1000).toFixed(1) + ' 秒'
        : ''
    )
    if (this.result) label(el(this.panel, '.ice-auto'), Math.ceil(left / 1000) + ' 秒后自动返回')
  }
  dispose() {
    this.layout.dispose()
    this.keys.dispose()
    this.root.onclick = null
    this.root.replaceChildren()
  }
}
