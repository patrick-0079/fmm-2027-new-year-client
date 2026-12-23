export const cooldownMs = 2000

// Hold the slot until acknowledgement. Fireworks add their own interval
// on success. Outfit replies carry the next allowed server timestamp.
export class Cooldown {
  private readyAt = 0
  private pending = false
  constructor(readyAt: number) {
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
    if (acceptedAt !== undefined) this.readyAt = acceptedAt + cooldownMs
  }
}
