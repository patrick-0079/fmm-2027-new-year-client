import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch, output } from './browser-support.mjs'
import { pads, targets } from '../src/core/scene-events.ts'
import { rangeSpot } from '../src/core/hoops.ts'
import { buds, sightDistance } from '../src/core/trials.ts'
import { THIRD, FLOOR } from '../src/rules.ts'
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5287, hmr: false, watch: null },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(p)
  p.setDefaultTimeout(6000)
  const frame = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const key = async (...ks) => {
    for (const code of ks) await p.keyboard.press(code)
  }
  const shot = async (name) => {
    await key('h')
    await frame()
    await p.screenshot({ path: output + 'fair-' + name + '.jpg', quality: 95 })
    await key('h')
  }
  await p.goto(server.resolvedUrls.local[0])
  await p.waitForFunction(() => window.game?.worldLoaded, null, { timeout: 30000 })
  await p.evaluate(() => {
    game.clock.set(Date.parse('2026-12-31T22:09:57+08:00'), Date.now())
    game.first = true
    game.quality = 'high'
    game.hideActor = true
    game.resize()
  })
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'true')
  async function approach(id, d = 1.15, pitch = -0.22) {
    await p.evaluate(
      ({ id, d, pitch, level }) => {
        const a = game.build.actions.find((a) => a.id === id)
        if (!a) throw Error('missing ' + id)
        game.teleport(
          a.x + d * Math.sin(a.angle) + (game.away ? game.field.ox : 0),
          a.z + d * Math.cos(a.angle) + (game.away ? game.field.oz : 0),
          a.angle,
          pitch,
          level
        )
      },
      { id, d, pitch, level: id === 'musicbox' ? THIRD + FLOOR : 0 }
    )
    await frame()
  }
  const use = async (id) => {
    await approach(id)
    const [name, n] = await p.evaluate((id) => [game.near()?.id, game.motion.state.count(id)], id)
    assert.equal(name, id)
    await key('e')
    await p.waitForFunction(([id, n]) => game.motion.state.count(id) === n + 1, [id, n])
  }
  async function hit(id, item, first = true) {
    const data = await p.evaluate(
      async ({ id, item, first, spot }) => {
        game.first = first
        game.pack.equip(item)
        const b = game.land.blocks.find((b) => b.impact === id)
        const { x, z, y } = b ? { ...b, y: (b.lo + b.hi) / 2 } : game.play.catalog.target(id)
        const from = b ? { x: x + b.s * 3.198, z: z + b.c * 3.198 } : spot
        const yaw = Math.atan2(from.x - x, from.z - z)
        game.teleport(from.x, from.z, yaw, 0)
        const frame = () => new Promise((done) => requestAnimationFrame(done))
        for (let i = 0; i < (first ? 5 : 22); i++) {
          await frame()
          const c = game.camera.position
          const change = Math.atan2(c.x - x, c.z - z) - game.yaw
          game.yaw += Math.atan2(Math.sin(change), Math.cos(change)) * (first ? 1 : 1.36)
          game.pitch += (Math.atan2(y - c.y, Math.hypot(c.x - x, c.z - z)) - game.pitch) * (first ? 1 : 1.33)
        }
        await frame()
        return { counts: game.motion.state.count(id), at: game.pos.toArray(), aim: [x, y, z] }
      },
      { id, item, first, spot: rangeSpot }
    )
    if (first) await key('q')
    else await p.mouse.click(414, 366, { button: 'right' })
    await p.waitForFunction(() => game.toys.active.some((q) => q.stage === 1))
    const result = await p.evaluate(
      (id) => ({ count: game.motion.state.count(id), point: game.toys.active[0].pos.toArray() }),
      id
    )
    assert.equal(result.count, data.counts + 1, JSON.stringify({ id, item, data, result }))
  }
  await use('range')
  assert.equal(await p.evaluate(() => game.pack.hand), 'snowball')
  await hit(targets[0], 'snowball')
  await hit(targets[1], 'meteor', false)
  await hit(targets[2], 'stardust')
  assert.equal(await p.evaluate(() => game.motion.state.count('hoopsWin')), 1)
  await p.evaluate(({ x, z }) => game.teleport(x + 1.22, z, 1.623, 0.112), rangeSpot)
  await p.waitForTimeout(450)
  await shot('range')
  await use('range')
  assert.deepEqual(
    await p.evaluate((keys) => keys.map((id) => game.motion.state.count(id)), targets),
    [0, 0, 0]
  )
  for (const id of pads) await use(id)
  assert.deepEqual(
    await p.evaluate((ids) => ids.map((id) => game.motion.state.count(id)), pads),
    [1, 1, 1, 1, 1]
  )
  await approach('tone3', 3.83, -0.14)
  await shot('chimes')
  await hit('tone4', 'confetti')
  for (const id of ['musicbox', 'cocoa', 'fortune', 'windmill', 'telescope']) {
    await use(id)
    await approach(
      id,
      id === 'musicbox' ? 1.97 : 3.428,
      id === 'telescope' ? 0.725 : id === 'windmill' ? 0 : id === 'musicbox' ? -0.298 : -0.138
    )
    await p.waitForTimeout(id === 'telescope' ? 1690 : id === 'fortune' ? 1180 : 825)
    await shot(id)
  }
  await use('constellation')
  assert.equal(await p.evaluate(() => game.pack.hand), 'camera')
  for (const b of buds) {
    await p.evaluate(
      ({ b, d }) => {
        game.go(
          'courage',
          b.x + b.sn * d + 1.765 * b.cs,
          b.z + b.cs * d - 1.765 * b.sn,
          b.angle,
          Math.atan2(b.starY - 1.53, d)
        )
      },
      { b, d: sightDistance }
    )
    await frame()
    await p.waitForTimeout(785)
    assert.equal(await p.evaluate((key) => game.motion.state.count(key), b.key), 0)
    await p.evaluate(
      ({ b, d }) =>
        game.go('courage', b.x + b.sn * d, b.z + b.cs * d, b.angle, Math.atan2(b.starY - 1.53, d)),
      { b, d: sightDistance }
    )
    await p.waitForFunction((key) => game.motion.state.count(key) === 1, b.key)
  }
  assert.equal(await p.evaluate(() => game.motion.state.count('bloom')), 1)
  await use('constellation')
  await approach('constellation', 3.257, 0.527)
  await p.waitForFunction(() => game.motion.state.age('bloom') > 3.68)
  await shot('rainbow')
  await use('budDawn')
  assert.equal(await p.evaluate(() => game.motion.state.count('bloom')), 0)
  await key('x', 'g')
  await p.waitForSelector('#atlas-view')
  await p.screenshot({ path: output + 'fair-map.jpg', quality: 95 })
  await key('x')
  await p.evaluate(() => game.go('meadow'))
  await use('firefly')
  await approach('firefly', 1.72, -0.226)
  await p.waitForTimeout(1580)
  await shot('firefly')
  assert.ok(await p.evaluate(() => game.motion.state.age('firefly') < 4.5))
  await p.evaluate(() => game.home())
  assert.deepEqual(errors, [])
  console.log('PASS 三环、借景寻星、双视角命中、重置、五座风铃、地图与营地')
} finally {
  await browser?.close()
  await server.close()
}
