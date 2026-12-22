export const cooldownMs = 2000

// Hold the slot during a round trip. Only a successful acknowledgement
// consumes the two seconds. Clocks here are estimated server milliseconds.
export class Cooldown {
  private readyAt = 0
  private pending = false
  constructor(readyAt: number) {
    this.readyAt = readyAt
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
