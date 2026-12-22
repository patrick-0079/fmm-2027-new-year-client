import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { launch, watch } from './browser-support.mjs'
import { MIDNIGHT } from '../src/rules.ts'
import { writeFile } from 'node:fs/promises'
import { marks } from '../src/landmarks.ts'

// Frame times are informational. Differences in display refresh rate and
// software rasterization make them unsuitable for hard pass/fail thresholds.
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5218, hmr: false },
  logLevel: 'error',
})
await server.listen()
let browser
try {
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(p)
  await p.addInitScript(() => localStorage.setItem('fufu2027.seed', '2027'))
  await p.goto(server.resolvedUrls.local[0])
  await p.waitForFunction(() => window.game?.sources.size === 5)
  const report = await p.evaluate(
    async ({ midnight, points }) => {
      const rows = []
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
      const info = game.renderer.info
      const memory = () => ({ ...info.memory, programs: info.programs.length })
      const clock = (t) => {
        game.clock.set(midnight + t, Date.now())
        game.clock.pause(true, Date.now())
      }
      const quality = (mode) => {
        game.quality = mode
        game.resize()
      }
      async function take(name) {
        for (let i = 0; i < 9; i++) await frame()
        let last = await frame()
        const elapsed = []
        let calls = 0,
          triangles = 0
        for (let i = 0; i < 60; i++) {
          const now = await frame()
          elapsed.push(now - last)
          last = now
          calls = Math.max(calls, info.render.calls)
          triangles = Math.max(triangles, info.render.triangles)
        }
        elapsed.sort((a, b) => a - b)
        rows.push({
          name,
          mode: game.quality,
          calls,
          triangles,
          ...memory(),
          p50: +elapsed[29].toFixed(1),
          p95: +elapsed[56].toFixed(1),
        })
      }
      for (const q of ['high', 'low']) {
        quality(q)
        for (const [name, ...coordinates] of points) {
          game.go(...coordinates)
          clock(name === '大屏观赏位' ? 1680 : -7200000)
          await take(name)
        }
        game.travel(true)
        await take('花海营地')
        game.travel()
      }
      // Revisit the same set of equipment and streamed districts repeatedly.
      // Static shader/mesh caches may warm once, but must then plateau.
      game.home()
      const checkpoints = []
      const suits = ['berry', 'forest', 'bunny', 'ember', 'spring', 'nova']
      for (let i = 0; i < 6; i++) {
        document.getElementById('bag').click()
        for (const suit of suits) {
          document.querySelector('#storage [data-item="' + suit + '"]').click()
          await frame()
          document.getElementById('use-slot').click()
          await frame()
        }
        document.getElementById('back').click()
        for (let j = 0; j < 18; j++) {
          game.pack.select(j % 9)
          game.swing()
          await frame()
        }
        game.travel(true)
        for (let j = 0; j < 10; j++) {
          game.teleport(75012 + j * 16, 31773, 0.38, -0.11)
          await frame()
        }
        game.travel()
        game.home()
        game.pack.select(0)
        await frame()
        await frame()
        checkpoints.push(memory())
      }
      return { rows, checkpoints, remaining: game.field.tiles.size }
    },
    {
      midnight: MIDNIGHT,
      points: marks.filter((m) => ['花拱门', '大屏观赏位', '小镇入口', '月窗', '古树全景'].includes(m[0])),
    }
  )
  console.table(report.rows)
  console.table(report.checkpoints)
  await writeFile('artifacts/frame-check.json', JSON.stringify(report, null, 2))
  assert.deepEqual(errors, [])
  assert.ok(report.rows.every((row) => row.calls > 5 && row.triangles > 5000))
  assert.equal(report.remaining, 0)
  const start = report.checkpoints[1],
    end = report.checkpoints.at(-1)
  assert.ok(end.geometries <= start.geometries + 2)
  assert.ok(end.textures <= start.textures + 1)
  assert.ok(end.programs <= start.programs + 1)
  console.log('PASS 连续换装 36 次、快捷栏 108 次、花海往返 6 次、跨区 60 次，检查 GPU 资源回收')
} finally {
  await browser?.close()
  await server.close()
}
