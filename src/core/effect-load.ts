// Carry the deadline across refreshes, e.g. when limiting a 144 Hz screen to 60 fps.
export class FrameLimit {
  private due = 0
  private limit = -1
  allow(now: number, fps: number) {
    if (!fps) {
      this.limit = 0
      return true
    }
    const period = 1000 / fps
    if (this.limit !== fps || now - this.due >= period || this.due - now > period + 1) {
      this.limit = fps
      this.due = now + period
      return true
    }
    if (now + 0.5 < this.due) return false
    this.due += period
    return true
  }
}

// Render-only feedback. Sample elapsed time so a 15 Hz machine does not
// have to struggle through the same number of frames as a 60 Hz machine.
export class EffectLoad {
  level = 0
  private elapsed = 0
  private frames = 0
  private slow = 0
  private pressure = 0
  private recovery = 0

  sample(dt: number, automatic: boolean) {
    if (!automatic || !(dt > 0 && dt <= 1)) {
      if (!automatic) this.level = 0
      this.elapsed = this.frames = this.slow = this.pressure = this.recovery = 0
      return
    }
    this.elapsed += Math.min(dt, 0.25)
    this.frames++
    if (dt > 0.043) this.slow++
    if (this.elapsed < 0.75) return
    const fps = this.frames / this.elapsed
    // Keep stable 30 Hz displays at full detail. Require consecutive bad
    // windows to shed detail, and much longer headroom to add it back.
    const busy = fps < 27 || this.slow * 5 > this.frames
    const stable = fps >= 29 && this.slow * 20 <= this.frames
    this.pressure = busy ? this.pressure + 1 : 0
    this.recovery = stable ? this.recovery + this.elapsed : 0
    if (this.pressure >= 2) {
      this.level = Math.min(2, this.level + 1)
      this.pressure = 0
    } else if (this.recovery >= 5) {
      this.level = Math.max(0, this.level - 1)
      this.recovery = 0
    }
    this.elapsed = this.frames = this.slow = 0
  }
}

export function particleBudget(reduced: boolean, low: boolean, level: number) {
  return reduced ? 950 : level === 2 ? 1550 : low ? 2150 : level === 1 ? 3160 : 4610
}
