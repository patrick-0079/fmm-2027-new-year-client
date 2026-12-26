import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { launch, watch } from './browser-support.mjs'

// Render the game's actual instruments into an offline stereo context. This
// works on a muted machine and never changes the user's volume or microphone.
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5215, hmr: false },
  logLevel: 'error',
})
await server.listen()
let browser
try {
  browser = await launch()
  const p = await browser.newPage()
  const errors = watch(p)
  await p.route('**/sound-check', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Web Audio</title>' })
  )
  await p.goto(server.resolvedUrls.local[0] + 'sound-check')
  const result = await p.evaluate(async () => {
    const { GardenSound } = await import('/src/audio.ts')
    const { Synth } = await import('/src/synth.ts')
    const { surface } = await import('/src/surfaces.ts')
    const { HOUSE_Z } = await import('/src/rules.ts')
    const { Timeline } = await import('/src/core/timeline.ts')
    const rate = 44100,
      total = 20
    const ctx = new OfflineAudioContext(2, total * rate, rate)
    window.AudioContext = class {
      constructor() {
        return ctx
      }
    }
    const sound = new GardenSound(),
      s = new Synth()
    // OfflineAudioContext stays suspended until all cues have been scheduled.
    Object.defineProperty(sound, 'audible', { value: s })
    s.levels(0, 0.7)
    let when = 0
    Object.defineProperty(s, 'now', {
      get() {
        return when
      },
    })
    const marks = []
    const g = {
      grounded: true,
      speed: 3.69,
      away: false,
      crouching: false,
      worldX: 0,
      worldZ: 0,
      pos: { y: 0 },
      seated: null,
    }
    // Wood adds a pitched knock to the brushed contact sound. Observe the
    // real synthesis call, independent of browser-specific decay envelopes.
    const knockHeights = []
    const note = s.note
    s.note = function (...args) {
      knockHeights.push(g.pos.y)
      return note.apply(this, args)
    }
    // The gallery's stone and wood samples share the same map position.
    // Only the supporting floor distinguishes the lantern grotto from the treehouse.
    for (const [x, z, y] of [
      [-7, 2.7, 0],
      [96, -9, -8.4],
      [96, -9, 6.8],
      [0, HOUSE_Z - 5, 0],
    ]) {
      g.worldX = x
      g.worldZ = z
      g.pos.y = y
      for (let i = 0; i < 4; i++) {
        when += 0.352
        if (i === 0) marks.push([surface(x, z, g.away, y), when, 0.339])
        sound.feet(s, g, 0.295)
      }
      when += 0.281
    }
    s.note = note
    when = 7.278
    g.speed = 0
    g.seated = { id: 'bench' }
    marks.push(['sit', when, 0.58])
    sound.feet(s, g, 0.02)
    when = 8.223
    g.seated = null
    marks.push(['stand', when, 0.58])
    sound.feet(s, g, 0.02)
    when = 9.245
    marks.push(['fuse', when, 0.43])
    sound.toy('fuse', 0.07, 1)
    when = 9.819
    marks.push(['cracker', when, 0.133])
    for (let i = 0; i < 7; i++) {
      sound.toy('crackle', (i - 3) * 0.118, 1)
      when += 0.151
    }
    when = 11.281
    sound.toy('lift', -0.08, 1)
    when = 12.573
    marks.push(['bloom', when, 0.57])
    sound.toy('bloom', -0.066, 1)
    const state = new Timeline()
    for (const [at, id] of [
      [15, 'stepStar1'],
      [15.75, 'hoopRose'],
      [16.64, 'tone4'],
      [17.5, 'budDawn'],
    ]) {
      when = at
      state.t = at
      state.apply([{ at: Math.round(at * 1000), key: id, count: 1 }])
      marks.push([id, when, 0.53])
      sound.action(id, false, state)
    }
    const data = await ctx.startRendering()
    const left = data.getChannelData(0),
      right = data.getChannelData(1)
    const metrics = {}
    const max = (data, a, b) => {
      let n = 0
      for (let i = a; i < b; i++) n = Math.max(n, Math.abs(data[i]))
      return n
    }
    for (const [id, t, d] of marks) {
      const a = Math.round(t * rate),
        b = a + Math.round(d * rate)
      let energy = 0,
        weighted = 0
      for (let i = a; i < b; i++) {
        energy += left[i] ** 2
        weighted += (left[i] ** 2 * (i - a)) / rate
      }
      metrics[id] = {
        peak: max(left, a, b),
        rms: Math.sqrt(energy / (b - a)),
        first20: max(left, a, a + 882),
        centre: weighted / energy,
      }
    }
    const peak = Math.max(max(left, 0, left.length), max(right, 0, right.length))
    // The audition reel is a separate local review file. Match all clips
    // to a single gain preserving the original level differences.
    const gain = 0.84 / peak
    const pcm = new Int16Array(2 * left.length)
    for (let i = 0; i < left.length; i++) {
      pcm[2 * i] = Math.round(left[i] * gain * 32767)
      pcm[2 * i + 1] = Math.round(right[i] * gain * 32767)
    }
    const bytes = new Uint8Array(pcm.buffer)
    let base64 = ''
    for (let i = 0; i < bytes.length; i += 32766)
      base64 += btoa(String.fromCharCode(...bytes.subarray(i, i + 32766)))
    return { metrics, peak, base64, rate, knockHeights }
  })
  // Simulate a footstep scheduled before a 67 ms main-thread stall. On
  // Android, assigning gain.value here would insert a new event *inside*
  // that footstep's envelope and make Web Audio throw during the game loop.
  const lateStep = await p.evaluate(async () => {
    const { Synth } = await import('/src/synth.ts')
    const ctx = new OfflineAudioContext(2, 24000, 48000)
    window.AudioContext = class {
      constructor() {
        return ctx
      }
    }
    const s = new Synth()
    const paused = ctx.suspend(0.137)
    const audio = ctx.startRendering()
    await paused
    const create = ctx.createGain.bind(ctx)
    ctx.createGain = () => {
      const node = create()
      // Some engines clamp past times, so also check the schedule itself.
      const value = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value')
      Object.defineProperty(node.gain, 'value', {
        get: value.get,
        set() {
          throw Error('gain.value would insert an event inside the running envelope')
        },
      })
      return node
    }
    Object.defineProperty(s, 'now', { value: ctx.currentTime - 0.067 })
    try {
      s.brush(316, 0.191, 0.087, 0, 0, 0.733, 0.302)
    } finally {
      await ctx.resume()
    }
    const samples = (await audio).getChannelData(0)
    return samples.slice(6800, 14900).some((v) => Math.abs(v) > 0.001)
  })
  assert.ok(lateStep, 'a delayed stone footstep should remain audible without interrupting the game loop')
  const m = result.metrics
  console.table(
    Object.fromEntries(
      Object.entries(m).map(([key, values]) => [
        key,
        Object.fromEntries(Object.entries(values).map(([k, v]) => [k, +v.toFixed(5)])),
      ])
    )
  )
  assert.deepEqual(errors, [])
  assert.ok(result.peak < 0.95)
  assert.deepEqual(result.knockHeights, [6.8, 6.8, 6.8, 6.8], 'only treehouse footsteps use the wood knock')
  for (const name of ['wood', 'snow', 'rug', 'stone', 'sit', 'stand']) {
    assert.ok(m[name].rms > 0.001, name + ' is inaudible')
    assert.ok(m[name].first20 < m[name].peak * 0.36, name + ' has too sharp an attack')
    assert.ok(m[name].peak < m.cracker.peak * 0.82, name + ' is too loud')
    assert.ok(m[name].centre > 0.064, name + ' has too short a decay')
  }
  // The energy centres drift a few milliseconds across Web Audio engines.
  assert.ok(m.sit.centre > 0.19 && m.stand.centre > 0.19)
  for (const name of ['stepStar1', 'hoopRose', 'tone4', 'budDawn']) {
    assert.ok(m[name].rms > 0.001 && m[name].peak < m.cracker.peak, name + ' cue level')
  }
  const pcm = Buffer.from(result.base64, 'base64')
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + pcm.length, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(2, 22)
  head.writeUInt32LE(result.rate, 24)
  head.writeUInt32LE(result.rate * 4, 28)
  head.writeUInt16LE(4, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(pcm.length, 40)
  await writeFile('artifacts/sound-check.wav', Buffer.concat([head, pcm]))
  console.log('PASS 四种脚步声、坐下起身、引线、鞭炮和烟花对照，踏星、穿环、风铃与对焦，20 秒离线试听')
} finally {
  await browser?.close()
  await server.close()
}
