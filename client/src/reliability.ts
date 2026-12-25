import type { Monitor } from './monitor.ts'

export type ServiceLimits = {
  level: number
  admission: number
  safe: boolean
  fire: [number, number]
  snow: number
  dress: number
  hall: number
  spectator: number
  paused: boolean
  savingBusy: boolean
  retryMs: number
}
export type ServiceUpdate = {
  type: 'service'
  limits?: ServiceLimits
  reset?: boolean
  processed?: number
  retryMs?: number
  saving?: boolean
  recovering?: boolean
  playAt?: number
  until?: number
  waiting?: number
  invalid?: boolean
  message?: string
  at?: number
}
export class ServiceState {
  limits?: ServiceLimits
  private banner = document.createElement('aside')
  private waiting = 0
  private journalBlocked = false
  private frozenAt?: number
  private until = 0
  private timer = 0
  private room = false
  private readonly stats: Monitor
  private readonly now: () => number
  constructor(stats: Monitor, now: () => number) {
    this.stats = stats
    this.now = now
    this.banner.id = 'service-note'
    this.banner.setAttribute('role', 'status')
    this.banner.setAttribute('aria-live', 'polite')
    this.banner.hidden = true
    document.body.append(this.banner)
  }
  get locked() {
    return this.journalBlocked || this.waiting > 0 || !!this.limits?.paused
  }
  playTime = () => this.frozenAt ?? this.now()
  get saving() {
    return this.limits?.savingBusy
      ? '存档服务繁忙，请稍后再试'
      : this.limits?.dress === 0
        ? '暂缓换装，仍可试穿和编辑'
        : ''
  }
  block(index: number) {
    const l = this.limits
    if (!l) return ''
    if (index === 2) return l.snow === 0 ? '雪球暂时停用，请稍后再试' : ''
    return l.safe || l.fire[index] === 0 ? '暂缓手动燃放，跨年烟花秀照常进行' : ''
  }
  apply(m: ServiceUpdate, room: boolean) {
    if (m.limits) this.limits = m.limits
    if (m.saving) this.journalBlocked = true
    if (m.reset || !room) this.journalBlocked = false
    if (m.recovering !== undefined) {
      this.waiting = m.recovering ? Math.max(1, m.waiting ?? 0) : 0
      this.until = m.recovering ? (m.until ?? 0) : 0
    }
    this.room = room
    if (!room) this.waiting = 0
    if (room && this.locked) this.frozenAt = m.playAt ?? this.frozenAt ?? m.at ?? this.now()
    else this.frozenAt = undefined
    this.refresh()
    clearInterval(this.timer)
    if (this.waiting) this.timer = window.setInterval(this.refresh, 500)
  }
  private refresh = () => {
    const l = this.limits
    if (!l) return
    const reason = this.journalBlocked
      ? '正在保存对局，计时已暂停，请稍候'
      : this.waiting
        ? '等待 ' +
          this.waiting +
          ' 位玩家重连 · ' +
          Math.max(0, Math.ceil((this.until - this.now()) / 1000)) +
          ' 秒'
        : l.paused
          ? '对局计时已暂停，服务恢复后继续'
          : l.safe
            ? '小游戏与手动烟花暂时关闭'
            : l.admission >= 4
              ? '暂缓新开房间和观战'
              : l.savingBusy
                ? '存档排队中，暂缓换装和改名'
                : l.level >= 2
                  ? '服务器繁忙，已调整道具间隔'
                  : ''
    this.stats.service = reason || '正常'
    this.stats.refreshRate = l.hall === 0 ? '暂缓刷新' : l.hall / 1000 + ' 秒'
    this.stats.spectatorRate = l.spectator === 0 ? '暂缓观战' : l.spectator + ' Hz'
    const text = this.room ? (this.locked ? reason : '') : reason
    if (this.banner.textContent !== text) this.banner.textContent = text
    this.banner.hidden = !text
    document.body.classList.toggle('service-held', this.room && this.locked)
  }
  dispose() {
    clearInterval(this.timer)
    this.banner.remove()
    document.body.classList.remove('service-held')
  }
}
