// Let the wall clock run at its normal rate across the entire show. Only its
// initial offset is simulated. All inputs and sounds are live during the test.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch } from './browser-support.mjs'
import { MIDNIGHT, SHOW } from '../src/rules.ts'

let browser
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5213, hmr: false },
  logLevel: 'error',
})
await server.listen()
try {
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(page)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.game?.worldLoaded)
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'true')
  await page.keyboard.press('ArrowUp')
  await page.waitForFunction(() => audio.synth?.ctx.state === 'running')
  await page.evaluate(
    ({ midnight, duration }) => {
      const g = game,
        c = audio.synth
      g.go('garden', 1.27, 1.475, -0.658, 0.245)
      g.clock.set(midnight - 11100, Date.now())
      const analysis = c.ctx.createAnalyser()
      analysis.fftSize = 2048
      c.main.connect(analysis)
      const wave = new Float32Array(analysis.fftSize)
      const showFrames = new Set()
      const notes = [],
        digits = [],
        stats = { notes, digits, mismatches: 0, peak: 0, flashes: 0, frames: 0, dim: 0 }
      const note = c.note.bind(c)
      c.note = (hz, ...args) => {
        if (hz === 783.99 && args[0] === 0.358) notes.push(g.clockView.ss)
        note(hz, ...args)
      }
      const check = () => {
        const t = (g.clock.now(Date.now()) - midnight) / 1000
        const [big, small] = g.screens.map((s) => s.last.slice(0, -1))
        if (small !== '' && big !== small) stats.mismatches++
        if (small !== '' && digits.at(-1) !== small) digits.push(small)
        stats.frames++
        if (g.u.uFlash.value.length() > 0.002) stats.flashes++
        const fireworks = g.scene.getObjectByName('midnight-show')
        if (fireworks.visible && fireworks.geometry.drawRange.count > 0 && t >= 0 && t < duration)
          showFrames.add(Math.floor(t))
        if (t >= 32 && t < duration - 3 && g.u.uDim.value < 0.98) stats.earlyLights = true
        stats.dim = Math.max(g.u.uDim.value, stats.dim)
        analysis.getFloatTimeDomainData(wave)
        if (t > 0) for (const sample of wave) stats.peak = Math.max(stats.peak, Math.abs(sample))
        if (t >= 0 && !stats.atZero) stats.atZero = [g.pos.x, g.pos.z, g.yaw, g.first]
        if (t < duration + 0.8) {
          requestAnimationFrame(check)
          return
        }
        stats.end = [big, small, g.u.uDim.value, g.u.uFlash.value.length()]
        stats.secondsPlayed = showFrames.size
        stats.ended = !fireworks.visible && fireworks.geometry.drawRange.count === 0
        window.celebration = stats
      }
      requestAnimationFrame(check)
    },
    { midnight: MIDNIGHT, duration: SHOW }
  )
  await page.waitForFunction(() => game.clockView.input === '2026-12-31T23:59:56')
  await page.keyboard.press('x')
  await page.waitForFunction(() => game.clockView.input === '2027-01-01T00:00:02')
  assert.equal(await page.locator('#preview, #show').count(), 0)
  await page.keyboard.press('v')
  await page.keyboard.down('w')
  await page.waitForFunction(() => game.first && game.pos.z < 0.5)
  await page.keyboard.up('w')
  await page.keyboard.press('v')
  await page.waitForFunction(() => !!window.celebration, null, { timeout: (SHOW + 10) * 1000 })
  const report = await page.evaluate(() => window.celebration)
  assert.deepEqual(report.notes, [57, 58, 59])
  assert.deepEqual(report.digits, [
    ...Array.from({ length: 10 }, (_, i) => '00:00:' + String(10 - i).padStart(2, '0')),
    '2027',
  ])
  assert.deepEqual(report.atZero, [1.27, 1.475, -0.658, false])
  assert.equal(report.mismatches, 0)
  assert.ok(report.peak > 0.008 && report.peak < 1)
  assert.equal(report.secondsPlayed, SHOW)
  assert.ok(report.ended && !report.earlyLights)
  assert.ok(report.flashes > 0 && report.dim === 1)
  assert.deepEqual(report.end, ['2027', '2027', 0, 0])
  assert.deepEqual(errors, [])
  console.log(
    'PASS 完整跨年倒数与烟花',
    report.secondsPlayed,
    '秒，',
    report.frames,
    '帧，双屏差异',
    report.mismatches,
    '帧，倒数提示音',
    report.notes,
    '秒，音频峰值',
    report.peak.toFixed(3)
  )
} finally {
  await browser?.close()
  await server.close()
}
