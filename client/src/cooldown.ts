import { isFirework, type GameCommand } from '../../src/core/events.ts'
import { isPicture } from '../../src/core/items.ts'

export const intervals = [1000, 2000, 240] as const
const snowNotice = '频率太快了,休息一下吧'
const limits = ['普通烟花每秒可放一次', '大型烟花每 2 秒可放一次', snowNotice] as const
export function cooldownNotice(index: number, level = 0) {
  return index !== 2 && level >= 2 ? '烟花还在冷却中，请稍等' : limits[index]
}
// A server rejection can race the local timer. Keep unrelated errors intact.
export function actionNotice(error: string) {
  return error === '请稍等再扔雪球' ? snowNotice : error
}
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
  private interval: number
  constructor(readyAt: number, interval: number = intervals[0]) {
    this.interval = interval
    this.readyAt = readyAt
  }
  dressNotice(now: number) {
    if (this.pending) return '正在保存装扮…'
    const ms = this.readyAt - now
    return ms > 0 ? '还需 ' + Math.ceil(ms / 1000) + ' 秒才能换装，试穿和编辑不受影响' : ''
  }
  adapt(ms: number, first = false) {
    if (ms <= 0) return
    if (!first && this.readyAt > 0) this.readyAt = this.readyAt - this.interval + ms
    this.interval = ms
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
