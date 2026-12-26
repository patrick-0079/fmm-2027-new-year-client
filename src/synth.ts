import { FireworkAudio } from './firework-audio.ts'
import { clamp, seeded } from './rules.ts'

export type Bus = 'music' | 'fx'
type Listener = { gain: GainNode; pan?: StereoPannerNode }

// A small, self-contained instrument. No network requests are made on unmute.
export class Synth {
  readonly ctx = new AudioContext({ latencyHint: 'interactive' })
  private main = this.ctx.createGain()
  private buses = { music: this.ctx.createGain(), fx: this.ctx.createGain() }
  readonly fireworks = new FireworkAudio(this.ctx, this.buses.fx)
  private noise: AudioBuffer
  private rng = seeded(9194)
  readonly wind: Listener
  readonly creek: Listener
  readonly fire: Listener
  get now() {
    return this.ctx.currentTime
  }
  constructor() {
    const ctx = this.ctx
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -14
    compressor.knee.value = 10
    compressor.ratio.value = 4
    compressor.attack.value = 0.004
    compressor.release.value = 0.19
    this.buses.fx.connect(this.main)
    this.buses.music.connect(this.main)
    this.main.connect(compressor).connect(ctx.destination)
    this.main.gain.value = 0
    this.main.gain.setTargetAtTime(0.85, this.now, 0.033)
    // Short stereo tails keep the music gentle without washing out footsteps.
    for (const side of [-1, 1]) {
      const delay = ctx.createDelay(0.5),
        dampen = ctx.createBiquadFilter()
      delay.delayTime.value = side < 0 ? 0.196 : 0.287
      dampen.frequency.value = 1660
      const feedback = ctx.createGain()
      feedback.gain.value = 0.227
      this.buses.music.connect(delay).connect(dampen).connect(feedback)
      feedback.connect(delay)
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner()
        pan.pan.value = side * 0.76
        feedback.connect(pan).connect(this.main)
      } else feedback.connect(this.main)
    }
    this.noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 3.1), ctx.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = (this.rng() - 0.5) * 2
    this.wind = this.bed(294, 0.61)
    this.creek = this.bed(1326, 0.48)
    this.fire = this.bed(471, 0.51)
  }
  levels(music: number, fx: number) {
    for (const [bus, vol] of [
      [this.buses.music, music],
      [this.buses.fx, fx],
    ] as const) {
      bus.gain.setTargetAtTime(clamp(vol, 0, 1), this.now, 0.022)
    }
  }
  off(immediate = false) {
    const close = () => {
      this.fireworks.dispose()
      if (this.ctx.state !== 'closed') void this.ctx.close().catch(() => {})
    }
    if (immediate || this.ctx.state === 'closed') return close()
    this.main.gain.setTargetAtTime(0, this.now, 0.012)
    setTimeout(close, 95)
  }
  private channel(gain: GainNode, pan: number, bus: Bus): Listener {
    if (this.ctx.createStereoPanner && pan !== 0) {
      const panner = this.ctx.createStereoPanner()
      gain.connect(panner).connect(this.buses[bus])
      panner.pan.value = pan
      return { gain, pan: panner }
    }
    gain.connect(this.buses[bus])
    return { gain }
  }
  private bed(hz: number, q: number) {
    const source = this.ctx.createBufferSource(),
      filter = this.ctx.createBiquadFilter(),
      gain = this.ctx.createGain()
    source.buffer = this.noise
    source.loop = true
    source.playbackRate.value = 0.73 + this.rng() * 0.41
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    source.connect(filter).connect(gain)
    gain.gain.value = 0
    const layer = this.channel(gain, 0.001, 'fx')
    source.start(this.now, this.rng() * 2)
    return layer
  }
  listen(layer: Listener, vol: number, pan = 0) {
    layer.gain.gain.setTargetAtTime(vol, this.now, 0.156)
    layer.pan?.pan.setTargetAtTime(clamp(pan, -1, 1), this.now, 0.087)
  }
  note(
    hz: number,
    duration: number,
    volume: number,
    delay = 0,
    end = hz,
    pan = 0,
    bus: Bus = 'fx',
    rise = 0.012
  ) {
    const ctx = this.ctx,
      at = this.now + delay
    const osc = ctx.createOscillator(),
      amp = ctx.createGain()
    osc.frequency.setValueAtTime(hz, at)
    if (end !== hz) osc.frequency.exponentialRampToValueAtTime(end, at + duration * 0.713)
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(volume, at + rise)
    amp.gain.exponentialRampToValueAtTime(0.00001, at + duration)
    osc.connect(amp)
    this.channel(amp, pan, bus)
    osc.start(at)
    osc.stop(at + duration + 0.01)
  }
  // Cloth, compressed snow and soles need time to swell. Smooth both ends
  // and remove high-frequency hiss, even at a device's higher sample rates.
  brush(hz: number, duration: number, volume: number, delay = 0, pan = 0, tail = 0.75, rise = 0.33) {
    const ctx = this.ctx,
      at = this.now + delay
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter()
    const shade = ctx.createBiquadFilter(),
      amp = ctx.createGain()
    source.buffer = this.noise
    source.loop = true
    source.playbackRate.value = 0.84 + 0.26 * this.rng()
    filter.type = 'bandpass'
    filter.Q.value = 0.83
    filter.frequency.setValueAtTime(hz, at)
    filter.frequency.exponentialRampToValueAtTime(hz * tail, at + duration)
    shade.type = 'lowpass'
    shade.Q.value = -3
    shade.frequency.value = Math.min(2970, hz * Math.max(1, tail) * 1.74)
    const curve = new Float32Array(65)
    for (let i = 0; i < curve.length; i++) {
      const t = i / (curve.length - 1)
      const phase = t < rise ? t / rise : (1 - t) / (1 - rise)
      curve[i] = volume * (0.5 - 0.5 * Math.cos(Math.PI * phase))
    }
    // The source starts with the curve, whose first value is zero. A
    // separate gain.value write is timed at *now*, which on a busy frame
    // may be inside this curve and make Web Audio reject the whole event.
    amp.gain.setValueCurveAtTime(curve, at, duration)
    source.connect(filter).connect(shade).connect(amp)
    this.channel(amp, pan, 'fx')
    source.start(at, this.rng() * 1.9)
    source.stop(at + duration + 0.01)
  }
  rustle(hz: number, duration: number, volume: number, delay = 0, pan = 0, tail = 0.321) {
    const ctx = this.ctx,
      at = this.now + delay
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      amp = ctx.createGain()
    source.buffer = this.noise
    source.loop = true
    source.playbackRate.value = 0.89 + 0.22 * this.rng()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(hz, at)
    filter.frequency.exponentialRampToValueAtTime(hz * tail, at + duration)
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(volume, at + Math.min(0.018, duration * 0.21))
    amp.gain.exponentialRampToValueAtTime(0.00001, at + duration)
    source.connect(filter).connect(amp)
    this.channel(amp, pan, 'fx')
    source.start(at, this.rng() * 1.88)
    source.stop(at + duration + 0.012)
  }
  keys(pitch: number, volume: number, delay: number, pan: number, soft = false) {
    const f = 440 * 2 ** ((pitch - 69) / 12)
    this.note(f, soft ? 3.76 : 2.64, volume, delay, f, pan, 'music', soft ? 0.156 : 0.022)
    this.note(f * 2.002, soft ? 2.19 : 0.949, volume * 0.203, delay, f * 2, pan, 'music', 0.023)
    if (!soft) this.note(f * 3.009, 0.51, volume * 0.091, delay, f * 3, pan, 'music')
  }
}
