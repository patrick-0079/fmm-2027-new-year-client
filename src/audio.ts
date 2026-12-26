import type { SceneRead as State } from './core/timeline.ts'
import { activitySound, records } from './presentation/activity-sound.ts'
import { pads, targets, pitches, recordTime } from './core/scene-events.ts'
import type { Secret } from './inventory.ts'
import type { Cue } from './toys.ts'
import { hearth } from './camp.ts'
import type { Game } from './game.ts'
import { midnightAudio } from './presentation/midnight-audio.ts'
import { clamp, seeded, smooth, SHOW, HOUSE_Z } from './rules.ts'
import { Synth } from './synth.ts'

// Six eighth notes per bar. The same motif returns with small changes in the
// second half. Frequencies are generated at the device's native sample rate.
const score = [
  [50, 57, 66, 69, 0, 73, 74, 0, 78],
  [47, 54, 62, 76, 0, 73, 69, 0, 0],
  [43, 50, 59, 66, 69, 71, 74, 0, 73],
  [45, 52, 61, 69, 0, 0, 0, 66, 64],
  [42, 49, 57, 66, 0, 69, 73, 0, 71],
  [47, 54, 62, 69, 0, 66, 62, 0, 0],
  [43, 50, 59, 64, 66, 69, 71, 0, 74],
  [45, 52, 61, 73, 0, 0, 0, 0, 0],
  [50, 57, 66, 69, 0, 71, 74, 0, 78],
  [47, 54, 62, 81, 0, 78, 76, 0, 73],
  [43, 50, 59, 71, 0, 69, 66, 0, 62],
  [45, 52, 61, 64, 0, 0, 69, 0, 0],
  [42, 49, 57, 73, 0, 76, 78, 0, 73],
  [47, 54, 62, 74, 0, 69, 66, 0, 0],
  [43, 50, 59, 67, 0, 66, 64, 0, 69],
  [50, 57, 66, 62, 0, 0, 0, 0, 0],
]
const panTo = (dx: number, dz: number, yaw: number) =>
  (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(2, Math.hypot(dx, dz))
import { surface } from './surfaces.ts'

export class GardenSound {
  private synth?: Synth
  private music = 0.45
  private sfx = 0.7
  private parade = midnightAudio()
  private last = NaN
  private beat = 0
  private nextBeat = 0
  private nextBed = 0
  private echo = 0
  private seated = false
  private steps = 0
  private side = 1
  private air = 0
  private variant = 0
  private lastAction = -1
  private rng = seeded(20270101)
  private focused = false
  // A page may be waiting for a gesture even though the player wants sound.
  private wanted: boolean
  constructor(enabled = true) {
    this.wanted = enabled
  }
  get enabled() {
    return this.wanted
  }
  private get audible() {
    return this.focused && this.synth?.ctx.state === 'running' ? this.synth : undefined
  }
  toggle() {
    if (this.wanted) {
      this.wanted = false
      this.release()
    } else {
      this.play()
      this.wanted = true
      this.action('on')
    }
    return this.enabled
  }
  release(immediate = false) {
    const s = this.synth
    if (!s) return
    this.synth = undefined
    s.ctx.onstatechange = null
    s.off(immediate || s.ctx.state !== 'running')
  }
  private play() {
    if (!this.focused) return
    if (!this.synth || this.synth.ctx.state === 'closed') {
      const s = (this.synth = new Synth())
      s.levels(this.music, this.sfx)
      s.ctx.onstatechange = () => {
        // A pending autoplay request can finish after the app goes to sleep.
        if (!this.focused && s.ctx.state === 'running') void s.ctx.suspend().catch(() => {})
      }
      this.last = NaN
      this.lastAction = -1
      this.nextBed = this.echo = this.musicBoxEnds = 0
      this.nextBeat = 0.45
      this.air = this.steps = 0
    }
    void this.synth.ctx.resume().catch(() => {})
  }
  unlock(resuming = false) {
    if (!this.wanted || !this.focused || (!resuming && this.audible)) return
    try {
      this.play()
    } catch {
      // Some WebViews defer even the AudioContext constructor until a gesture.
    }
  }
  focus(visible: boolean) {
    this.focused = visible
    if (visible) {
      this.last = NaN
      // Queue the resume behind a suspend that may still be in flight.
      this.unlock(true)
    } else void this.synth?.ctx.suspend().catch(() => {})
  }
  levels(music: number, sfx: number) {
    this.music = music / 100
    this.sfx = sfx / 100
    this.synth?.levels(this.music, this.sfx)
  }
  private musicBoxEnds = 0
  action(id: string, win = false, state?: State) {
    const s = this.audible
    if (!s || s.now - this.lastAction < 0.103) return
    this.lastAction = s.now
    if (state && activitySound(s, id, state)) return
    const chime = (notes: number[], t = 0.109, vol = 0.042) => {
      notes.forEach((n, i) => s.note(n, 0.93 + i * 0.118, vol / (1 + i * 0.326), i * t, n, 0.31 * (i - 1)))
    }
    if (win) chime([784, 987.77, 1174.66, 1567.98], 0.161, 0.035)
    if (id.startsWith('stepStar')) {
      const i = Number(id.slice(8)) - 1,
        hz = pitches[i % 5] * (i >= 5 ? 2 : 1)
      s.note(hz, 0.69, 0.039, 0, hz, ((i % 3) - 1) * 0.26)
      s.note(hz * 1.5, 0.485, 0.019, 0.081)
    } else if (pads.includes(id) || targets.includes(id)) {
      const bell = targets.includes(id)
      const i = bell ? targets.indexOf(id) * 2 : pads.indexOf(id)
      const f = pitches[i] * (bell ? 1.5 : 1)
      s.note(f, 0.874, 0.06, 0, f, (i - 2) * 0.175)
      s.note(f * 2.001, 0.219, 0.022, 0, f * 2.001, (i - 2) * 0.175)
      if (bell) s.brush(780, 0.213, 0.054, 0.04, 0, 1.1)
    } else if (id === 'musicbox') {
      if (this.musicBoxEnds > s.now) return
      this.musicBoxEnds = s.now + 6.47
      for (const [j, i] of [0, 2, 4, 3, 1, 0, 2, 3, 4, 2, 1, 3, 0, 2, 1, 0, 4, 3, 2, 1, 0].entries()) {
        const n = pitches[i] * 2
        s.note(n, 0.93, 0.024, j * 0.304, n, Math.cos(j) * 0.29)
        if (j % 3 === 0) s.note(pitches[j % 5] * 0.5, 1.085, 0.024, j * 0.304)
      }
    } else if (id === 'cocoa') {
      for (let i = 0; i < 5; i++) s.note(352 + 32 * i, 0.128, 0.027, i * 0.11, 554 + 53 * i)
      s.brush(810, 0.819, 0.107, 0.01, 0.092, 1.352)
      s.note(987.77, 0.62, 0.04, 0.734)
    } else if (id === 'fortune') {
      for (let i = 0; i < 4; i++) s.rustle(1590 + i * 183, 0.166, 0.09, i * 0.137)
      s.note(554, 0.61, 0.041, 0.676)
    } else if (id === 'windmill') {
      s.brush(623, 1.774, 0.103, 0, 0, 0.46, 0.54)
      chime([587.33, 880, 1174.66], 0.294, 0.025)
    } else if (id === 'firefly' || id === 'telescope') {
      const multiplier = id === 'firefly' ? 1 : 0.5
      for (const [i, n] of [659.25, 987.77, 1174.66, 1318.51].entries()) {
        s.note(n * multiplier, 2.163, 0.023, 0.447 * i, n * multiplier, (i - 1.5) * 0.34, 'fx', 0.167)
      }
    } else if (id === 'tripod') {
      s.rustle(696, 0.118, 0.064, 0, -0.13)
      s.note(307, 0.098, 0.028, 0.112, 189, 0.14)
    } else if (id === 'shutter') {
      // Two short, dry clicks from the shutter and the return spring.
      s.rustle(1744, 0.058, 0.126, 0, 0.13)
      s.note(416, 0.051, 0.032, 0, 173, 0.16)
      s.rustle(2842, 0.073, 0.099, 0.072, 0.06)
      s.brush(850, 0.154, 0.061, 0.053, 0.11, 0.63)
    } else if (id === 'swing') {
      s.brush(378, 0.226, 0.098, 0, 0.253, 2.32, 0.49)
    } else if (id === 'dress') {
      s.brush(686, 0.364, 0.077, 0, -0.159, 1.916)
      s.brush(973, 0.292, 0.064, 0.113, 0.138)
    } else if (id === 'shell' || id === 'echo') {
      for (let j = 0; j < 3; j++) {
        s.brush(832 + j * 94, 2.73, 0.06, j * 0.87, (j - 1) * 0.51, 0.46, 0.48)
        s.note(
          329.628 * (1 + j * 0.5),
          3.79,
          0.026,
          j * 0.48,
          329.628 * (1 + j * 0.5),
          0.41 - j * 0.44,
          'fx',
          0.475
        )
      }
    } else if (id === 'travel') {
      chime([440, 659.255, 987.77, 1318.51], 0.128, 0.052)
      s.note(330, 3.18, 0.054, 0.06)
      s.rustle(719, 1.711, 0.067, 0, 0, 1.62)
      this.echo = s.now + 5.58
    } else if (id === 'ribbon' || id === 'silver' || id === 'stone') chime([659.25, 830.61, 987.77], 0.113)
    else if (id === 'bell') {
      for (const [mult, vol] of [
        [1, 0.138],
        [2.008, 0.085],
        [2.771, 0.041],
        [4.097, 0.013],
        [5.428, 0.009],
      ]) {
        s.note(196 * mult, 5.378, vol, 0.102)
        s.note(196 * mult, 3.816, vol * 0.43, 0.681)
      }
    } else if (id === 'apple') {
      s.rustle(2182, 0.738, 0.126)
      for (let j = 0; j < 3; j++) {
        const at = 0.788 + j * 0.169
        s.note(245 + j * 19, 0.239, 0.082, at, 108, 0.26 * (j - 1))
        s.rustle(761, 0.124, 0.157, at)
        s.note(185, 0.17, 0.042, at + 0.43, 91)
      }
    } else if (id === 'fox') {
      s.rustle(734, 0.91, 0.115)
      s.note(369, 0.49, 0.039, 0.057, 588)
      s.note(492, 0.453, 0.026, 0.269, 311)
    } else if (id === 'water' || id === 'wish' || id.startsWith('jelly')) {
      const pour = id === 'water'
      if (id === 'wish') s.note(1047, 0.433, 0.045)
      for (let j = 0; j < (pour ? 11 : 4); j++) {
        const at = j * (pour ? 0.174 : 0.105) + (id === 'wish' ? 0.931 : 0.042)
        const n = 320 + this.rng() * 315
        s.rustle(1852, 0.216, 0.065, at)
        s.note(n, 0.228, 0.032, at, n * 1.833, this.rng() - 0.5)
      }
    } else if (id === 'camp' || id === 'sparks' || id === 'baker') {
      s.rustle(954, 1.234, 0.154)
      if (id !== 'baker')
        for (let i = 0; i < 16; i++) s.rustle(2230, 0.084, 0.083, this.rng() * 1.29, this.rng() - 0.5)
    } else if (id === 'post' || id === 'letter' || id === 'tree' || id === 'books') {
      s.rustle(3165, 0.531, 0.112)
      s.rustle(1615, 0.28, 0.135, 0.237)
      if (id === 'post') s.note(202, 0.206, 0.117, 0.468, 92)
      else s.note(739.99, 1.09, 0.023, 0.39)
    } else if (id === 'balloons') {
      s.note(244, 0.598, 0.072, 0.008, 935)
      s.note(523, 0.286, 0.035, 0.21, 839)
    } else if (id.startsWith('snow')) {
      s.brush(920, 0.49, 0.067)
      s.brush(470, 0.314, 0.061, 0.084)
    } else if (
      id.startsWith('lamb') ||
      id === 'bear' ||
      id === 'rabbit' ||
      id === 'gardener' ||
      id === 'postman'
    ) {
      const f = id === 'bear' || id === 'gardener' ? 221 : 405
      s.note(f, 0.272, 0.054, 0.015, f * 1.35)
      s.note(f * 1.4, 0.317, 0.042, 0.129, f * 0.97)
    } else if (id === 'radio') {
      s.rustle(1712, 0.579, 0.135)
      this.variant = 1 - this.variant
      this.beat = this.variant ? 48 : 0
      this.nextBeat = s.now + 0.17
    } else if (
      id === 'wreath' ||
      id === 'gift' ||
      id === 'craft' ||
      id === 'lily' ||
      id === 'moon' ||
      id === 'florist'
    ) {
      chime([587.33, 739.99, 880, 1174.66], 0.14)
    } else chime([587.33, 880])
  }

  discovery(key: Secret) {
    const s = this.audible
    if (!s) return
    if (key === 'aurora') {
      for (let i = 0; i < 3; i++) {
        const f = [147, 220, 293.66][i]
        s.note(f, 6.57, 0.041, i * 0.58, f * 1.137, (i - 1) * 0.51, 'fx', 1.783)
        s.brush(f * 3.57, 4.59, 0.036, i * 0.85, (i - 1) * 0.29, 0.71, 0.53)
      }
    } else {
      const melody =
        key === 'choir' ? [392, 493.88, 587.33, 783.99, 987.77, 1174.66] : [493.88, 739.99, 987.77, 1108.73]
      for (const [i, f] of melody.entries())
        s.note(f, 2.23, 0.031, 0.376 + i * 0.266, f, ((i % 3) - 1) * 0.362, 'fx', 0.078)
    }
  }
  // One sample per cue, shared across repeated bursts.
  toy(cue: Cue, pan: number, v: number, remote = false) {
    const s = this.audible
    if (s && this.sfx > 0) s.fireworks.play(cue, pan, v, s.now, remote ? 'visitor' : 'local')
  }

  private ambience(s: Synth, g: Game) {
    const t = s.now,
      { x, z } = g.pos
    if (t < this.nextBed) return
    this.nextBed = t + 0.094
    if (g.away) {
      s.listen(s.creek, 0)
      const fx = hearth.x - g.worldX,
        fz = hearth.z - g.worldZ
      const pan = panTo(fx, fz, g.yaw)
      const warmth = (1 - smooth(1, 9, Math.hypot(fx, fz))) * (g.motion.state.count('camp') % 2 ? 0.54 : 1)
      s.listen(s.fire, 0.076 * warmth, pan)
      if (warmth > 0.01 && this.rng() < 0.417)
        s.rustle(934 + this.rng() * 1160, 0.101, 0.102 * warmth, 0.017, pan)
      s.listen(
        s.wind,
        0.053 + 0.018 * Math.sin(t * 0.429) + 0.014 * Math.cos(t * 0.141),
        0.49 * Math.sin(t * 0.183)
      )
      if (this.rng() < 0.051 && g.speed > 1) s.rustle(1854, 0.693, 0.028, 0.067, this.rng() - 0.5)
      return
    }
    const dx = (x < 35 ? 18.3 : 52) - x
    const dz = clamp(z, x < 35 ? HOUSE_Z - 11 : -16, x < 35 ? 14 : 16) - z
    const fx = -4.68 - x,
      fz = HOUSE_Z - 6.216 - z
    const warmth = g.indoors ? 1 - smooth(0.736, 6.48, Math.hypot(fx, fz, g.pos.y - 1.12)) : 0
    s.listen(s.fire, 0.067 * warmth, panTo(fx, fz, g.yaw))
    s.listen(
      s.wind,
      g.indoors ? 0.008 : 0.042 + 0.017 * Math.sin(0.629 * t) + 0.012 * Math.sin(0.189 * t),
      Math.sin(0.148 * t) * 0.33
    )
    s.listen(s.creek, 0.073 * (1 - smooth(1, 10, Math.hypot(dx, dz))), panTo(dx, dz, g.yaw))
    if (g.spark > 0 && this.rng() < 0.68) s.rustle(2814, 0.099, 0.041, 0, 0.324)
  }
  private playScore(s: Synth, g: Game) {
    if (g.away) {
      if (s.now >= this.echo) {
        const n = [50, 57, 62, 64, 69][Math.floor(this.rng() * 5)]
        const pan = this.rng() * 1.16 - 0.58
        s.keys(n, 0.032, 0, pan, true)
        if (this.rng() > 0.446) s.keys(n + 7, 0.014, 1.03, -pan, true)
        this.echo = s.now + 6.6 + this.rng() * 9.61
      }
      return
    }
    if (this.nextBeat < s.now - 0.16) this.nextBeat = s.now + 0.017
    while (this.nextBeat < s.now + 0.173) {
      const i = this.beat % 6,
        bar = score[Math.floor(this.beat / 6) % score.length]
      const delay = Math.max(0, this.nextBeat - s.now)
      const p = this.variant ? 5 : 0
      const quiet = g.indoors ? 1.33 : g.clockView.day > 0.3 ? 1.16 : 1.09
      if (i === 0) s.keys(bar[0] + p, 0.056 * quiet, delay, -0.185, true)
      if (i === 2 || i === 4) s.keys(bar[i === 2 ? 1 : 2] + p, 0.031 * quiet, delay, 0.21, true)
      if (bar[3 + i] > 0) s.keys(bar[3 + i] + p, (i % 3 ? 0.048 : 0.061) * quiet, delay, 0.07)
      this.nextBeat += this.variant ? 0.294 : 0.338
      this.beat++
    }
  }
  private feet(s: Synth, g: Game, dt: number) {
    if (this.seated !== !!g.seated) {
      this.seated = !!g.seated
      this.air = this.steps = 0
      // Sitting compresses a cushion. Standing lifts the cloth, then fades.
      if (this.seated) {
        s.brush(977, 0.456, 0.074, 0, -0.078, 0.487, 0.372)
        s.brush(283, 0.413, 0.105, 0.157, 0.084, 0.694, 0.284)
      } else {
        s.brush(378, 0.333, 0.095, 0, 0.146, 1.681)
        s.brush(792, 0.398, 0.068, 0.082, -0.153, 1.436, 0.44)
      }
    }
    if (this.seated) return
    if (!g.grounded) {
      this.air += dt
      return
    }
    this.steps += g.speed * dt
    const landing = this.air > 0.172
    this.air = 0
    if (!landing && this.steps < 1.079) return
    this.steps = 0
    const v = (g.away ? 0.71 : 1) * (g.crouching ? 0.334 : 1) * (landing ? 1.39 : 0.816 + this.rng() * 0.29)
    const pan = (this.side *= -1) * 0.118
    const hz = 0.868 + this.rng() * 0.267
    const pace = g.speed > 4.82 ? 0.84 : 1
    const f = surface(g.worldX, g.worldZ, g.away, g.pos.y)
    if (f === 'wood') {
      s.brush(333 * hz, 0.242 * pace, 0.098 * v, 0, pan, 0.622, 0.262)
      s.brush(701 * hz, 0.163 * pace, 0.045 * v, 0.038, pan, 0.859, 0.418)
      s.note(128 * hz, 0.251, 0.014 * v, 0.008, 125 * hz, pan, 'fx', 0.054)
    } else if (f === 'stone') {
      s.brush(316 * hz, 0.191 * pace, 0.087 * v, 0, pan, 0.733, 0.302)
      s.brush(889 * hz, 0.186 * pace, 0.047 * v, 0.027, pan, 0.615, 0.356)
    } else if (f === 'rug') {
      s.brush(477 * hz, 0.292 * pace, 0.071 * v, 0, pan, 0.68, 0.391)
    } else {
      s.brush(519 * hz, 0.293 * pace, 0.084 * v, 0, pan, 0.694, 0.35)
      s.brush(1267 * hz, 0.283 * pace, 0.048 * v, 0.048, pan, 0.641, 0.396)
    }
  }
  private lastGroove = -1
  // Read one note per beat. Changing a record or leaving the shop never
  // leaves a long sequence of previously scheduled notes playing.
  private record(s: Synth, g: Game) {
    if (g.zone !== 'town') return false
    const state = g.motion.state,
      age = state.age('vinyl')
    if (age >= recordTime) return false
    const device = g.land.actions.find((a) => a.id === 'vinyl')
    if (!device) return false
    const d = Math.hypot(g.pos.x - device.x, g.pos.z - device.z)
    if (d > 11) return false
    const i = state.count('vinyl'),
      line = records[(i - 1) % records.length]
    const j = Math.floor((age * line.length) / recordTime)
    if (j >= 0 && j < line.length && this.lastGroove !== i * line.length + j) {
      const pan = panTo(device.x - g.pos.x, device.z - g.pos.z, g.yaw)
      const volume = (1 - smooth(3, 12, d)) * 0.047
      s.note(line[j], 0.786, volume, 0, line[j], pan)
      if (j % 3 === 0) s.note(line[j] * 0.5, 1.081, volume * 0.65, 0, line[j] * 0.5, pan)
      this.lastGroove = i * line.length + j
    }
    return true
  }
  interlude(g: Game) {
    const s = this.audible
    if (s) this.playScore(s, g)
  }
  frame(g: Game, seconds: number, dt: number) {
    const s = this.audible
    if (!s) return
    const { x, z } = g.gala?.camera?.position ?? g.pos
    this.ambience(s, g)
    this.feet(s, g, dt)
    if (seconds >= -3 && seconds < 0 && Math.floor(seconds) !== Math.floor(this.last)) {
      s.note(783.99, 0.358, 0.104)
      s.note(1174.66, 0.233, 0.028)
    }
    if (seconds >= 0 && seconds < SHOW) {
      if (this.sfx > 0)
        this.parade(this.last, seconds, x, z, g.away, (cue, dx, dz, gain) => {
          s.fireworks.play(
            cue,
            panTo(dx, dz, g.gala?.active ? g.gala.yaw : g.yaw) * 0.82,
            gain * (g.away ? 0.33 : g.indoors && !g.gala?.active ? 0.46 : 0.926),
            s.now,
            'show'
          )
        })
    } else if ((seconds < -3 || seconds >= SHOW) && !this.record(s, g)) this.playScore(s, g)
    this.last = seconds
  }
}
