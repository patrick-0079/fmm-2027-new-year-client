import { isFirework, type GameCommand } from '../../src/core/events.ts'
import { isPicture } from '../../src/core/items.ts'

export const intervals = [1000, 2000, 240] as const
export const limits = ['普通烟花每秒可放一次', '大型烟花每 2 秒可放一次', '请稍等再扔雪球'] as const
export function bucket(m: GameCommand) {
  if (m.type === 'launch') return m.flight.item === 'snowball' ? 2 : isPicture(m.flight.item) ? 1 : 0
  return isFirework(m) ? 0 : undefined
}
export const itemGates = (ready: number[] = []) => intervals.map((ms, i) => new Cooldown(ready[i] ?? 0, ms))

// Hold the slot until acknowledgement. Fireworks add their own interval
// on success. Outfit replies carry the next allowed server timestamp.
export class Cooldown {
  private readyAt = 0
  private pending = false
  private readonly interval: number
  constructor(readyAt: number, interval: number = intervals[0]) {
    this.interval = interval
    this.readyAt = readyAt
  }
  dressNotice(now: number) {
    if (this.pending) return '正在保存装扮…'
    const ms = this.readyAt - now
    return ms > 0 ? '还需 ' + Math.ceil(ms / 1000) + ' 秒才能换装，试穿和编辑不受影响' : ''
  }
  sync(readyAt?: number) {
    this.pending = false
    if (readyAt !== undefined) this.readyAt = readyAt
  }
  begin(now: number) {
    if (this.pending || now < this.readyAt) return false
    this.pending = true
    return true
  }
  finish(acceptedAt?: number) {
    this.pending = false
    if (acceptedAt !== undefined) this.readyAt = acceptedAt + this.interval
  }
}
