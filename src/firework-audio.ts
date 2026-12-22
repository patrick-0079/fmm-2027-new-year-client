import { clamp, seeded } from './rules.ts'
import type { Cue } from './toys.ts'

// A complete cue is one short mono sample. Bake the noise, pitch bends and
// delayed crackles once per type rather than building a filter graph per spark.
const rate = 32000
const durations: Record<Cue, number> = {
  fuse: 0.48,
  lift: 1.5,
  crackle: 0.27,
  gold: 0.76,
  bloom: 1.86,
  ice: 1.92,
  petals: 1.9,
  throw: 0.32,
  powder: 0.35,
  wheel: 0.76,
  double: 0.77,
  shoot: 0.397,
  twinkle: 0.9,
  rain: 0.78,
  swirl: 0.86,
  paper: 0.59,
}
export function fireworkSample(ctx: BaseAudioContext, id: Cue) {
  const buffer = ctx.createBuffer(1, Math.ceil(rate * durations[id]), rate)
  const out = buffer.getChannelData(0)
  const rnd = seeded(2027 + Object.keys(durations).indexOf(id) * 7351)
  // Exponentially swept tones and a soft band of filtered noise.
  function layer(
    kind: 'tone' | 'hiss' | 'pop',
    at: number,
    seconds: number,
    hz: number,
    to: number,
    gain: number,
    rise = 0.025
  ) {
    const first = Math.round(at * rate),
      n = Math.min(out.length - first, Math.round(seconds * rate))
    let phase = 0,
      f = hz,
      lo = 0,
      body = 0
    const ratio = Math.pow(to / hz, 1 / n)
    for (let i = 0; i < n; i++) {
      const t = i / n
      const env =
        t < rise
          ? 0.5 - 0.5 * Math.cos((Math.PI * t) / rise)
          : kind === 'hiss'
            ? 0.5 + 0.5 * Math.cos((Math.PI * (t - rise)) / (1 - rise))
            : Math.exp((-7.4 * (t - rise)) / (1 - rise))
      let v
      if (kind === 'tone') {
        v = Math.sin(phase)
        phase += (2 * Math.PI * f) / rate
      } else {
        const a = 1 - Math.exp((-2 * Math.PI * f) / rate)
        lo += ((rnd() - 0.5) * 2 - lo) * a
        body += (lo - body) * a * (kind === 'hiss' ? 0.63 : 0.12)
        v = kind === 'hiss' ? (lo - body) * 2.3 : lo - body
      }
      out[first + i] += env * gain * v
      f *= ratio
    }
  }
  const pop = (time: number, base: number, size: number) => {
    layer('pop', time, 0.173, base, base * 0.35, 0.226 * size, 0.045)
    layer('tone', time, 0.192, 197, 87, 0.069 * size, 0.048)
    layer('pop', time + 0.081, 0.164, 1010, 380, 0.101 * size)
  }
  const bell = (time: number, f: number, gain = 0.028) => layer('tone', time, 0.69, f, f * 1.001, gain, 0.018)
  switch (id) {
    case 'fuse':
      layer('hiss', 0, 0.47, 1950, 2770, 0.117, 0.32)
      for (let i = 0; i < 5; i++) layer('pop', i * 0.074, 0.081, 2960, 930, 0.047)
      break
    case 'lift':
      layer('hiss', 0, 1.26, 788, 2260, 0.172, 0.23)
      layer('tone', 0.13, 1.32, 544, 1451, 0.036, 0.24)
      break
    case 'crackle':
      pop(0, 3070, 1)
      break
    case 'double':
      pop(0, 1850, 1.06)
      layer('hiss', 0.018, 0.27, 1060, 2510, 0.098, 0.33)
      layer('pop', 0.304, 0.42, 987, 364, 0.243)
      layer('tone', 0.304, 0.411, 135, 55, 0.094)
      break
    case 'wheel':
    case 'swirl':
      for (let i = 0; i < 2; i++) {
        layer('hiss', i * 0.321, 0.427, id === 'wheel' ? 1290 : 790, 2680, 0.129, 0.424)
        layer('pop', 0.079 + i * 0.321, 0.227, 3180, 1090, 0.073)
        if (id === 'swirl') layer('tone', i * 0.316, 0.548, 719, 393, 0.015, 0.43)
      }
      break
    case 'gold':
    case 'rain':
      layer('hiss', 0, 0.75, id === 'rain' ? 3730 : 1840, id === 'rain' ? 1854 : 3120, 0.094, 0.308)
      for (let i = 0; i < 6; i++) layer('pop', 0.012 + rnd() * 0.41, 0.109, 2450 + rnd() * 1800, 1120, 0.057)
      break
    case 'throw':
      layer('hiss', 0, 0.31, 686, 1096, 0.09, 0.375)
      break
    case 'powder':
      layer('hiss', 0, 0.26, 450, 294, 0.21, 0.184)
      layer('hiss', 0.014, 0.318, 1868, 756, 0.088, 0.297)
      break
    case 'shoot':
      layer('pop', 0, 0.29, 830, 297, 0.21, 0.026)
      layer('hiss', 0.03, 0.359, 884, 2698, 0.142, 0.211)
      layer('tone', 0.031, 0.326, 572, 1280, 0.027, 0.118)
      break
    case 'twinkle':
      layer('pop', 0, 0.41, 1568, 386, 0.16)
      for (const [i, hz] of [1046.5, 1318.5, 1568].entries()) bell(i * 0.084, hz)
      break
    case 'paper':
      pop(0, 1175, 0.69)
      for (let i = 0; i < 9; i++) layer('hiss', 0.063 + rnd() * 0.287, 0.18, 1984, 919, 0.075, 0.31)
      break
    case 'ice':
    case 'petals':
    case 'bloom':
      layer('pop', 0.018, 1.809, 1042, 266, 0.46, 0.01)
      layer('tone', 0.023, 1.78, 113, 44, 0.126, 0.014)
      for (let i = 0; i < 16; i++) layer('pop', 0.213 + rnd() * 1.116, 0.203, 1911 + rnd() * 2218, 847, 0.061)
      if (id === 'ice')
        for (const [i, hz] of [1318.51, 1760, 1975.53, 2637].entries()) bell(0.113 * i, hz, 0.025)
      if (id === 'petals')
        for (let j = 1; j <= 2; j++) layer('pop', 0.188 * j, 0.91, 960 + j * 197, 380, 0.173)
      break
  }
  return buffer
}

export const MAX_FIREWORK_VOICES = 12
type Voice = { amp: GainNode; pan?: StereoPannerNode; source?: AudioBufferSourceNode }
export class FireworkAudio {
  private clips = new Map<Cue, AudioBuffer>()
  private last = new Map<Cue, number>()
  private slots: Voice[] = []
  private rng = seeded(2201)
  private ctx: AudioContext
  private output: GainNode
  constructor(ctx: AudioContext, output: GainNode) {
    this.ctx = ctx
    this.output = output
  }
  get playing() {
    return this.slots.reduce((n, q) => n + Number(!!q.source), 0)
  }
  play(id: Cue, pan: number, volume: number, at: number) {
    // Coalesce coincident charges. Keep room for a launch, impact or explosion
    // when a whole row of fountains is already playing.
    const ambient = id === 'rain' || id === 'wheel' || id === 'gold' || id === 'swirl'
    if (
      volume < 0.01 ||
      !Number.isFinite(pan + volume + at) ||
      this.ctx.state === 'closed' ||
      at - (this.last.get(id) ?? -1) < (ambient ? 0.103 : 0.037) ||
      (ambient && this.playing >= MAX_FIREWORK_VOICES - 3)
    )
      return
    let slot = this.slots.find((s) => !s.source)
    const ctx = this.ctx
    if (!slot) {
      if (this.slots.length >= MAX_FIREWORK_VOICES) return
      const amp = ctx.createGain()
      const pan = ctx.createStereoPanner?.()
      if (pan) amp.connect(pan).connect(this.output)
      else amp.connect(this.output)
      this.slots.push((slot = { amp, pan }))
    }
    let buffer = this.clips.get(id)
    if (!buffer) {
      buffer = fireworkSample(ctx, id)
      this.clips.set(id, buffer)
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = 0.96 + 0.08 * this.rng()
    slot.amp.gain.setValueAtTime(clamp(volume, 0, 1) / Math.sqrt(1 + this.playing * 0.142), at)
    slot.pan?.pan.setValueAtTime(clamp(pan, -1, 1), at)
    source.connect(slot.amp)
    source.onended = () => {
      source.disconnect()
      source.onended = null
      slot.source = undefined
    }
    source.start(at)
    slot.source = source
    this.last.set(id, at)
  }
  dispose() {
    for (const q of this.slots) {
      if (q.source) {
        q.source.onended = null
        q.source.disconnect()
        q.source = undefined
      }
      q.amp.disconnect()
      q.pan?.disconnect()
    }
    this.slots.length = 0
    this.clips.clear()
    this.last.clear()
  }
}
