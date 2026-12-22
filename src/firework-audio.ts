import { clamp, seeded } from './rules.ts'
import type { Cue } from './toys.ts'
import { doubleLift } from './core/pyro.ts'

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
  kick: 1.987,
  roll: 1.12,
  knock: 0.381,
  shake: 0.74,
  croak: 0.448,
  giggle: 0.64,
  pfft: 0.39,
  whistle: 1.04,
  sing: 1.162,
  chord: 1.396,
  thump: 0.42,
  deep: 2.46,
  gong: 2.46,
  sneeze: 0.889,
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
    case 'kick':
      pop(0, 1700, 1.08)
      layer('tone', 0.065, 0.594, 478, 1344, 0.045, 0.155)
      layer('hiss', 0.023, 0.51, 775, 2148, 0.11, 0.2)
      layer('pop', doubleLift, 1.143, 1488, 314, 0.395, 0.009)
      layer('tone', doubleLift, 1.2, 138, 45, 0.102, 0.016)
      for (let i = 0; i < 6; i++) pop(doubleLift + 0.16 + rnd() * 0.567, 1677, 0.131)
      break
    case 'roll':
      for (let i = 0; i < 4; i++) pop(i * 0.035, 1650 + i * 310, 0.59)
      layer('pop', 0.424, 0.65, 1520, 336, 0.245, 0.028)
      layer('tone', 0.424, 0.68, 97, 55, 0.083, 0.036)
      break
    case 'knock':
    case 'thump':
      for (let i = 0; i < 2; i++) {
        const f = id === 'knock' ? 548 : 184
        const start = 0.137 * i
        layer('pop', start, 0.139, 1370, 418, 0.117, 0.082)
        layer('tone', start, 0.235, f * 1.13, f * 0.69, 0.105, 0.044)
        layer('tone', start, 0.164, f * 1.88, f * 1.69, 0.031, 0.041)
      }
      break
    case 'shake':
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 7; i++) {
          const t = j * 0.181 + rnd() * 0.078,
            f = 581 + 426 * rnd()
          layer('pop', t, 0.091, 2102, 924, 0.063, 0.09)
          layer('tone', t, 0.063, f, f * 0.926, 0.032, 0.06)
        }
      bell(0.468, 1396)
      break
    case 'croak':
    case 'giggle':
    case 'sing':
      for (const [i, pitch] of (id === 'croak'
        ? [134, 182]
        : id === 'giggle'
          ? [246, 294, 354]
          : [392, 493.88, 587.33, 783.99]
      ).entries()) {
        const t = i * (id === 'sing' ? 0.203 : 0.161)
        const f = pitch * (id === 'croak' ? 0.92 : 1)
        for (let n = 1; n <= 5; n++) {
          layer('tone', t, 0.134, f * n * 0.765, f * n * 1.43, 0.112 / n, 0.49)
          layer('tone', t + 0.077, 0.194, f * n * 1.23, f * n * 0.737, 0.062 / n, 0.16)
        }
        layer('hiss', t + 0.047, 0.087, 998, 423, 0.043, 0.34)
        if (id === 'sing') bell(t, f * 2, 0.047)
      }
      break
    case 'pfft':
      for (let i = 0; i < 5; i++) layer('tone', 0.034 * i, 0.094, 139 - i * 12, 109 - i * 12, 0.077, 0.17)
      layer('hiss', 0, 0.25, 431, 209, 0.151, 0.14)
      bell(0.184, 1567, 0.032)
      break
    case 'sneeze':
      layer('hiss', 0, 0.39, 682, 1946, 0.142, 0.819)
      layer('tone', 0.05, 0.28, 189, 365, 0.07, 0.721)
      layer('hiss', 0.32, 0.55, 3418, 694, 0.196, 0.042)
      pop(0.35, 1655, 0.796)
      break
    case 'whistle':
      for (const hz of [622, 784])
        for (const at of [0, 0.331]) {
          layer('tone', at, 0.512, hz * 0.967, hz * 1.052, 0.043, 0.23)
          layer('hiss', at, 0.416, 1157, 624, 0.051, 0.195)
        }
      break
    case 'chord':
      for (const [i, f] of [523.25, 659.25, 783.99, 1046.5, 1567.98].entries()) {
        bell(0.108 * i, f, 0.051)
        bell(0.108 * i + 0.21, f * 2, 0.018)
      }
      break
    case 'deep':
      layer('tone', 0, 2.387, 182, 52, 0.121, 0.167)
      layer('tone', 0.132, 2.25, 287, 105, 0.067, 0.192)
      layer('hiss', 0.047, 2.27, 409, 1865, 0.076, 0.21)
      break
    case 'gong':
      for (const [i, ratio] of [1, 2.01, 2.96, 4.17, 5.33].entries()) {
        layer('tone', 0, 2.374, 261.6 * ratio, 261.2 * ratio, 0.101 / (1 + i), 0.014)
        layer('tone', 0.066, 2.383, 260.3 * ratio, 260.6 * ratio, 0.033 / (1 + i), 0.03)
      }
      layer('pop', 0.01, 0.367, 646, 281, 0.104, 0.038)
      break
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
export const MAX_VISITOR_VOICES = 6
type Channel = 'visitor' | 'show' | 'local'
const family: Partial<Record<Cue, string>> = {
  bloom: 'burst',
  ice: 'burst',
  petals: 'burst',
  deep: 'burst',
  rain: 'shimmer',
  wheel: 'shimmer',
  gold: 'shimmer',
  swirl: 'shimmer',
  twinkle: 'shimmer',
  lift: 'lift',
  whistle: 'lift',
  shoot: 'lift',
  fuse: 'fuse',
  crackle: 'fuse',
  powder: 'fuse',
  paper: 'fuse',
  roll: 'fuse',
}
type Voice = {
  amp: GainNode
  pan?: StereoPannerNode
  source?: AudioBufferSourceNode
  channel?: Channel
  group?: string
  started: number
  strength: number
  direction: number
}
export class FireworkAudio {
  private clips = new Map<Cue, AudioBuffer>()
  private last = new Map<string, number>()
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
  play(id: Cue, pan: number, volume: number, at: number, channel: Channel = 'local') {
    if (volume < 0.01 || !Number.isFinite(pan + volume + at) || this.ctx.state === 'closed') return
    const ambient = family[id] === 'shimmer'
    const group = family[id] ?? id
    const active = this.playing
    const key = channel + id
    if (channel === 'visitor') {
      // Merge near-simultaneous sounds from the same direction. If the closer
      // one arrives second, steer the existing sample instead of stacking it.
      let guests = 0,
        same = 0
      for (const q of this.slots) {
        if (!q.source) continue
        if (q.channel === 'visitor') guests++
        if (q.group !== group) continue
        if (q.channel === 'visitor') same++
        if (at - q.started > (ambient ? 0.16 : 0.085) || Math.abs(q.direction - pan) > 0.66) continue
        if (q.channel === 'visitor' && volume > q.strength) {
          q.strength = volume
          q.direction = pan
          const t = Math.max(this.ctx.currentTime, at)
          q.amp.gain.setTargetAtTime(clamp(volume, 0, 1) / Math.sqrt(1 + active * 0.19), t, 0.012)
          q.pan?.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.012)
        }
        return
      }
      if (
        guests >= MAX_VISITOR_VOICES ||
        same >= (ambient ? 2 : 3) ||
        active >= MAX_FIREWORK_VOICES - 3 ||
        (guests >= 3 && volume < 0.12)
      )
        return
    } else if (
      at - (this.last.get(key) ?? -1) < (ambient ? 0.103 : 0.037) ||
      (ambient && active >= MAX_FIREWORK_VOICES - 3)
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
      this.slots.push((slot = { amp, pan, started: 0, strength: 0, direction: 0 }))
    }
    let buffer = this.clips.get(id)
    if (!buffer) {
      buffer = fireworkSample(ctx, id)
      this.clips.set(id, buffer)
    }
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = 0.96 + 0.08 * this.rng()
    slot.amp.gain.setValueAtTime(
      clamp(volume, 0, 1) / Math.sqrt(1 + active * (channel === 'visitor' ? 0.19 : 0.142)),
      at
    )
    slot.pan?.pan.setValueAtTime(clamp(pan, -1, 1), at)
    source.connect(slot.amp)
    source.onended = () => {
      source.disconnect()
      source.onended = null
      slot.source = undefined
    }
    source.start(at)
    slot.source = source
    slot.started = at
    slot.group = group
    slot.channel = channel
    slot.strength = volume
    slot.direction = pan
    if (channel !== 'visitor') this.last.set(key, at)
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
