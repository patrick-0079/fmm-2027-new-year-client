import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch } from './browser-support.mjs'
import { TOWER, origins } from '../src/rules.ts'

const poses = {
  snow1: [-3.912, 0, 7.623, -6.489, 1, 5.933],
  snow2: [2.691, 0, -2.478, 5.434, 1, -4.726],
  snow3: [46.26, 0, 8.734, 48.171, 0.84, 4.894],
  apple: [60.644, 0, -1.585, 60.644, 1.374, -5.047],
  bell: [0, TOWER.deck, origins.town.z - TOWER.z - 3.8, 0, 11.12, origins.town.z - TOWER.z],
}
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5219, hmr: false },
  logLevel: 'error',
})
await server.listen()
let browser
try {
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(p)
  await p.goto(server.resolvedUrls.local[0])
  await p.waitForFunction(() => window.game?.sources.size === 5, null, { timeout: 25000 })
  await p.evaluate(() => {
    game.quality = 'low'
    game.resize()
  })
  await p.keyboard.press('8')
  assert.ok(await p.isVisible('#crosshair'))
  const misses = []
  for (const first of [true, false]) {
    for (const [id, pose] of Object.entries(poses)) {
      const before = await p.evaluate(
        async ({ id, pose: [x, y, z, tx, ty, tz], first }) => {
          game.first = first
          game.teleport(x, z, Math.atan2(x - tx, z - tz), -0.1, y)
          const frame = () => new Promise((r) => requestAnimationFrame(r))
          // Match the centre ray to an actual surface from both camera positions.
          for (let i = 0; i < 23; i++) {
            await frame()
            const c = game.camera.position
            const yaw = Math.atan2(c.x - tx, c.z - tz)
            const pitch = Math.atan2(ty - c.y, Math.hypot(c.x - tx, c.z - tz))
            const d = yaw - game.yaw
            game.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * 1.5
            game.pitch += (pitch - game.pitch) * 1.4
          }
          await frame()
          return {
            count: game.motion.state.count(id),
            reach: game.distance,
            pos: game.pos.toArray(),
            camera: game.camera.position.toArray(),
            angle: [game.yaw, game.pitch],
          }
        },
        { id, pose, first }
      )
      await p.mouse.click(585, 385, { button: 'right' })
      await p.waitForFunction(
        () => game.toys.active.some((q) => q.id === 'snowball' && q.stage === 1),
        null,
        { timeout: 4000 }
      )
      const result = await p.evaluate(
        (id) => ({
          count: game.motion.state.count(id),
          impact: game.toys.active.find((q) => q.stage === 1)?.pos.toArray(),
        }),
        id
      )
      if (result.count !== before.count + 1 || (!first && before.reach < 1.463))
        misses.push({ id, first, before, result })
      else
        console.log(
          'Hit',
          first ? 'first' : 'third',
          id,
          result.impact.map((v) => v.toFixed(2))
        )
    }
  }
  assert.deepEqual(misses, [])
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
