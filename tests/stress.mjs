import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch, output } from './browser-support.mjs'
import { writeFile } from 'node:fs/promises'
import { displays, fuses } from '../src/inventory.ts'
import { MAX_FIREWORK_VOICES } from '../src/firework-audio.ts'
import { durations } from '../src/show-toys.ts'
import { MIDNIGHT, SHOW } from '../src/rules.ts'

const ids = ['fountain', 'wheel', ...fuses, ...displays]
const duration = Number(process.argv.find((s) => s.startsWith('--seconds='))?.slice(10) || SHOW + 7)
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5261, watch: null, hmr: false },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 })
  const errors = watch(p)
  p.on('crash', () => errors.push('renderer crashed'))
  await p.goto(server.resolvedUrls.local[0])
  await p.waitForFunction(() => window.game?.sources.size === 5, null, { timeout: 32000 })
  await p.keyboard.press('m')
  await p.waitForFunction(() => audio.synth?.ctx.state === 'running')
  await p.evaluate(
    ({ ids, midnight, durations }) => {
      const g = game
      g.first = true
      g.quality = 'high'
      g.resize()
      g.teleport(0, 1.56, 0, -0.41)
      const stats = (window.stats = {
        durations,
        requests: 0,
        starting: g.toys.serial,
        maxDots: 0,
        maxAudio: 0,
        maxActive: 0,
        maxBlocks: 0,
        frames: 0,
        maxGap: 0,
        lost: 0,
        restored: 0,
        errors: [],
        ids,
        midnight,
        settled: [],
        placed: {},
      })
      const canvas = g.renderer.domElement
      canvas.addEventListener('webglcontextlost', () => stats.lost++)
      canvas.addEventListener('webglcontextrestored', () => stats.restored++)
      window.use = () => {
        const item = g.pack.hand
        const before = g.toys.serial
        stats.requests++
        window.dispatchEvent(
          new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q', bubbles: true, cancelable: true })
        )
        if (g.toys.serial === before) return false
        stats.placed[item] = (stats.placed[item] ?? 0) + 1
        return true
      }
      let last = performance.now()
      function sample(ms) {
        stats.frames++
        stats.maxGap = Math.max(stats.maxGap, ms - last)
        last = ms
        stats.maxDots = Math.max(stats.maxDots, g.details.count)
        stats.maxActive = Math.max(stats.maxActive, g.toys.active.length)
        stats.maxBlocks = Math.max(stats.maxBlocks, g.toys.blocks.length)
        stats.maxAudio = Math.max(stats.maxAudio, audio.synth.fireworks.playing)
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
      window.snapshot = () => {
        const t = g.toys,
          a = audio.synth.fireworks
        return {
          geometries: g.renderer.info.memory.geometries,
          textures: g.renderer.info.memory.textures,
          programs: g.renderer.info.programs.length,
          active: t.active.length,
          blocks: t.blocks.length,
          spare: [...t.spare.values()].reduce((n, p) => n + p.length, 0),
          voices: a.playing,
          slots: a.slots.length,
          clips: a.clips.size,
          heapMB: Math.round(performance.memory?.usedJSHeapSize / 1048576),
        }
      }
    },
    { ids, midnight: MIDNIGHT, durations }
  )
  // Saturate each model pool, including the independently shrinking fuse buffers.
  // Advance simulation for placement and retirement; render the dense middle at wall-clock speed.
  for (const mode of ['high', 'high', 'low', 'reduced']) {
    const settled = await p.evaluate(async (mode) => {
      const g = game
      const frame = () => new Promise((done) => requestAnimationFrame(done))
      g.quality = mode === 'reduced' ? 'low' : mode
      g.reduced = mode === 'reduced'
      g.resize()
      for (const id of stats.ids) {
        g.teleport(0, 1.56, 0, -0.32)
        g.pack.equip(id)
        for (let j = 0; j < 7; j++) {
          g.time += 0.297
          g.yaw = (j * Math.PI * 2) / 7
          if (!use())
            throw Error(
              'could not place ' + id + ' at ' + j + ' · ' + document.querySelector('#tip').textContent
            )
          // A simultaneous series of requests must not consume inventory or allocate more instances.
          for (let k = 0; k < 65; k++) if (use()) throw Error('cooldown bypass')
        }
        g.time += 0.331
        if (use() || g.toys.active.length !== 7) throw Error('active cap failed')
        const pool = g.toys.active
        const p = pool[0].pos
        g.pos.z = p.z + 1.037
        g.yaw = 0
        g.pitch = id === 'waterfall' ? -0.151 : -0.624
        for (let j = 0; j < 7; j++)
          pool[j].age = (['crackers', 'thunder', 'rosette'].includes(id) ? 0.491 : 1.567) + 0.061 * j
        for (let j = 0; j < 8; j++) await frame()
        if (!g.toys.active.length || g.details.count < 12) throw Error('missing effects ' + id)
        if (g.details.count > (g.reduced ? 1300 : g.lightMode ? 2470 : 4930))
          throw Error('particle budget ' + g.details.count)
        // Clockwork toys play a 400 ms fuse before their timed performance.
        const end = stats.durations[id] ? 0.4 + stats.durations[id] : 8.1
        for (const q of pool) q.age = end + 0.002
        await frame()
        await frame()
        if (pool.length || g.toys.blocks.length) throw Error('not retired ' + id)
      }
      const info = snapshot()
      stats.settled.push({ mode, ...info })
      return info
    }, mode)
    console.log('pool', mode, settled)
    assert.equal(settled.spare, ids.length * 7)
    assert.ok(settled.slots <= MAX_FIREWORK_VOICES)
  }
  const [warm, again] = await p.evaluate(() => stats.settled)
  for (const k of ['geometries', 'textures', 'programs', 'spare']) assert.ok(again[k] <= warm[k] + 1, k)
  await p.evaluate(() => {
    const g = game
    g.teleport(0, 1.56, 0, -0.34)
    g.quality = 'high'
    g.reduced = false
    g.resize()
    g.clock.set(stats.midnight - 5780, Date.now())
    stats.sustain = g.toys.serial
    let i = 0
    window.stress = setInterval(() => {
      const id = stats.ids[Math.floor(i / 93) % stats.ids.length]
      if (g.pack.hand !== id) g.pack.equip(id)
      g.yaw = (i++ * 0.131) % 6.28318
      use()
    }, 32)
  })
  for (let t = 0; t < duration; t += 5) {
    await p.waitForTimeout(1000 * Math.min(5, duration - t))
    console.log(
      'sustain',
      ...(await p.evaluate(() => [
        game.time.toFixed(1),
        stats.frames,
        game.toys.serial,
        stats.maxDots,
        stats.maxAudio,
        stats.lost,
        stats.restored,
        snapshot().heapMB,
      ]))
    )
    if (t === 0) await p.screenshot({ path: output + 'stress-active.jpg', quality: 89 })
  }
  await p.evaluate(() => clearInterval(stress))
  const canRestore = await p.evaluate(() => {
    window.glTest = game.renderer.getContext().getExtension('WEBGL_lose_context')
    if (!glTest) return false
    if (!game.toys.active.length) throw Error('missing active props before restore')
    glTest.loseContext()
    return true
  })
  assert.ok(canRestore, 'test browser must expose context recovery')
  await p.waitForSelector('#boot:visible')
  await p.waitForTimeout(355)
  await p.evaluate(() => glTest.restoreContext())
  await p.waitForSelector('#boot', { state: 'hidden' })
  await p.waitForFunction(
    () => game.renderer.info.render.triangles > 5000 && !game.renderer.getContext().isContextLost()
  )
  await p.waitForFunction(() => !game.toys.active.length && !audio.synth.fireworks.playing, null, {
    timeout: 18500,
  })
  await p.evaluate(() => {
    game.home()
    game.first = true
    game.pack.equip('fountain')
  })
  await p.keyboard.press('q')
  await p.waitForFunction(() => game.toys.active[0]?.age > 1)
  const report = await p.evaluate(() => {
    game.toys.clear()
    return { ...stats, ending: game.toys.serial, final: snapshot() }
  })
  await writeFile(output + 'stress.json', JSON.stringify(report, null, 2))
  assert.deepEqual(errors, [])
  assert.equal(report.maxActive, 7)
  assert.ok(report.maxAudio > 0 && report.maxAudio <= MAX_FIREWORK_VOICES)
  assert.ok(report.maxDots > 700 && report.maxDots <= 6144)
  assert.equal(report.lost, 1)
  assert.equal(report.restored, 1)
  assert.ok(report.ending - report.sustain > 10)
  assert.equal(report.final.active + report.final.blocks, 0)
  assert.ok(report.final.spare <= ids.length * 7)
  console.log(
    'PASS 压力测试',
    report.requests,
    '次操作',
    report.ending - report.starting,
    '次燃放',
    '粒子峰值',
    report.maxDots,
    '烟花音轨峰值',
    report.maxAudio,
    '恢复',
    report.restored
  )
} finally {
  await browser?.close()
  await server.close()
}
