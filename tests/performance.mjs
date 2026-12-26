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
  await p.waitForFunction(() => window.game?.worldLoaded)
  const report = await p.evaluate(
    async ({ midnight, points }) => {
      const rows = []
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
      const info = game.renderer.info
      const memory = () => ({ ...info.memory, programs: info.programs.length })
      // A rotating cabin may enter the frustum for the first time much later
      // than the fairground loads. Count the first draw of existing district
      // geometry separately from allocations made by each new visit.
      const drawn = new WeakSet()
      const render = game.renderer.renderBufferDirect
      game.renderer.renderBufferDirect = function (camera, scene, geometry, ...args) {
        drawn.add(geometry)
        return render.call(this, camera, scene, geometry, ...args)
      }
      function districtGeometry() {
        const found = new Set()
        for (const { scene } of game.districts.values())
          scene.traverse((object) => {
            if (object.geometry) found.add(object.geometry)
          })
        return found
      }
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
      const offsets = { 大屏观赏位: 1680, 海湾广场: 41300, 灯塔观景台: -43200000 }
      for (const q of ['high', 'low']) {
        quality(q)
        for (const [name, ...coordinates] of points) {
          game.go(...coordinates)
          // Face the ocean from the airfield. At the default pitch the
          // departure hall and sky hide most of the animated surface.
          if (name === '浮鲸空港') game.pitch = -0.64
          clock(offsets[name] ?? -7200000)
          await take(name)
        }
        // Leave the book first. Page travel deliberately blocks meadow portals.
        game.go('garden')
        if (!game.travel(true) || !game.away) throw Error('没有进入花海')
        await take('花海营地')
        if (!game.travel() || game.away) throw Error('没有离开花海')
      }
      // Revisit the same set of equipment and streamed districts repeatedly.
      // Static shader/mesh caches may warm once, but must then plateau.
      game.home()
      const checkpoints = []
      const original = [...districtGeometry()]
      const suits = [...document.querySelectorAll('#ensemble-list [data-choice]')]
        .map((b) => b.dataset.choice)
        .filter((id) => game.wardrobe.has(id))
      for (let i = 0; i < 6; i++) {
        for (const [j, suit] of suits.entries()) {
          document.getElementById('dress-up').click()
          document.querySelector('#ensemble-list [data-choice="' + suit + '"]').click()
          document.querySelector('[data-page="shape"]').click()
          document
            .querySelector('#model-list [data-choice="' + ['fufu', 'mugi', 'lumi'][j % 3] + '"]')
            .click()
          await frame()
          if (document.getElementById('save-look').disabled) throw Error('体型被阻挡')
          document.getElementById('save-look').click()
          if (game.wardrobe.suit !== suit) throw Error('套装未切换')
          await frame()
        }
        for (let j = 0; j < 18; j++) {
          game.pack.select(j % 9)
          game.swing()
          await frame()
        }
        if (!game.travel(true) || !game.away) throw Error('花海重访失败')
        for (let j = 0; j < 10; j++) {
          game.teleport(75012 + j * 16, 31773, 0.38, -0.11)
          await frame()
        }
        if (!game.travel() || game.away) throw Error('花海返程失败')
        for (const [, ...coordinates] of points) {
          game.go(...coordinates)
          await frame()
        }
        game.go('garden')
        game.pack.select(0)
        await frame()
        await frame()
        const live = districtGeometry()
        const warmed = original.filter((g) => live.has(g) && drawn.has(g)).length
        const stats = memory()
        checkpoints.push({
          ...stats,
          district: live.size,
          warmed,
          dynamic: stats.geometries - warmed,
        })
      }
      game.renderer.renderBufferDirect = render
      return { rows, checkpoints, remaining: game.field.tiles.size, dresses: suits.length * 6 }
    },
    {
      midnight: MIDNIGHT,
      points: marks.filter(([name]) =>
        [
          '花拱门',
          '大屏观赏位',
          '月窗',
          '岁末储藏室',
          '小镇入口',
          '白鲸大剧院',
          '海湾广场',
          '古树全景',
          '地下灯河',
          '风车山脊',
          '星环摩天轮',
          '流光水晶洞',
          '灯塔观景台',
          '玻璃海廊',
          '晨钟云岛',
          '浮鲸空港',
          '灯火小屋',
          '树梢乐园',
          '倒悬鲸海',
        ].includes(name)
      ),
    }
  )
  console.table(report.rows)
  console.table(report.checkpoints)
  await writeFile('artifacts/frame-check.json', JSON.stringify(report, null, 2))
  assert.deepEqual(errors, [])
  assert.equal(report.rows.length, 40)
  assert.ok(report.rows.every((row) => row.calls > 5 && row.triangles > 5000))
  assert.equal(report.remaining, 0)
  const start = report.checkpoints[1],
    end = report.checkpoints.at(-1)
  assert.equal(end.district, start.district)
  assert.ok(end.dynamic <= start.dynamic + 2)
  assert.ok(end.textures <= start.textures + 1)
  assert.ok(end.programs <= start.programs + 1)
  assert.ok(report.dresses >= 66)
  console.log(
    'PASS 连续换装和变更体型',
    report.dresses,
    '次、快捷栏 108 次、花海往返 6 次、跨区 60 次、重访 19 处地标各 6 次，检查 GPU 资源回收'
  )
} finally {
  await browser?.close()
  await server.close()
}
