import { createServer } from 'vite'
import { strict as assert } from 'node:assert'
import { launch, watch, output } from './browser-support.mjs'
import { emotes } from '../src/core/emotes.ts'
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5269, hmr: false, watch: null },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  const errors = watch(p)
  p.setDefaultTimeout(15000)
  const key = (k) => p.keyboard.press(k)
  const snap = async (id, extra = {}) => {
    await p.waitForTimeout(190)
    await p.screenshot({ path: output + 'winter-' + id + '.jpg', quality: 92, ...extra })
  }
  const ready = async () => {
    await p.waitForFunction(() => window.game?.sources.size === 5)
    await p.waitForSelector('#hud:visible')
  }
  await p.goto(server.resolvedUrls.local[0])
  await ready()
  await p.locator('#show-emotes').hover()
  assert.match(await p.innerText('#tool-tip'), /表情动作/)
  assert.deepEqual(
    await p
      .locator('#tool-strip button:visible')
      .evaluateAll((list) => list.filter((b) => !b.dataset.shortcut).map((b) => b.id)),
    []
  )
  await snap('tooltip')
  await key('o')
  await p.click('#fps [data-value="30"]')
  await p.click('#particles [data-value="medium"]')
  await snap('settings')
  await p.reload()
  await ready()
  assert.deepEqual(await p.evaluate(() => [game.fps, game.particles, game.effectLevel]), [30, 'medium', 1])
  await p.evaluate(() => {
    game.first = false
    game.teleport(0, 1.1, 0, -0.194)
    game.heading = 0
    game.pack.equip('camera')
    game.selfie = true
    game.photoZoom = 0.712
    game.clock.set(Date.parse('2026-12-31T23:11:00+08:00'), Date.now())
  })
  for (const [i, [kind, [title, length]]] of Object.entries(emotes).entries()) {
    await key('Period')
    await p.waitForSelector('#emote-page:visible')
    assert.equal(await p.locator('#emote-page button').count(), 10)
    assert.equal(await p.getAttribute('#emote-page button:nth-child(' + (i + 1) + ')', 'aria-label'), title)
    if (i === 0) {
      await snap('emotes')
      await key('ArrowDown')
      assert.equal(await p.evaluate(() => document.activeElement.dataset.emote), 'cheer')
    }
    await key(String((i + 1) % 10))
    await p.waitForFunction((kind) => game.emote?.kind === kind && game.hero.posed, kind)
    await p.evaluate((length) => {
      game.emote.at = game.session.time - length * 250
    }, length)
    await snap(kind, { clip: { x: 422, y: 89, width: 436, height: 526 } })
    assert.ok(await p.evaluate(() => game.hero.posed && game.hero.root.visible && game.pos.y === 0))
  }
  await p.waitForFunction(() => !game.hero.posed)
  console.log('PASS hover, FPS/particle preferences, ten emotes, physical pose and recovery')
  for (const [name, x, z, yaw] of [
    ['bridge', 22, -8.4, 1.57],
    ['hill', -16, 5, 1.57],
    ['stone', 58.63, 1, 1.57],
    ['bells', 57.5, 5.36, -1.57],
  ]) {
    await p.evaluate(
      ([x, z, yaw]) => ((game.selfie = false), game.pack.select(1), game.teleport(x, z, yaw, -0.17)),
      [x, z, yaw]
    )
    await snap(name)
  }
  async function rest(id) {
    const point = await p.evaluate((id) => {
      const a = game.build.actions.find((a) => a.id === id)
      if (!a) throw Error('no point for ' + id)
      const d = id === 'bed' ? 1.99 : id === 'benchTent' ? 3.053 : 1.896
      game.teleport(
        a.x + Math.sin(a.angle) * d + (game.away ? game.field.ox : 0),
        a.z + Math.cos(a.angle) * d + (game.away ? game.field.oz : 0),
        a.angle,
        -0.29,
        a.y - 0.918
      )
      return [a, game.pos.toArray(), game.near()?.id]
    }, id)
    assert.equal(point[2], id, JSON.stringify(point))
    await key('e')
    await p.waitForFunction((id) => game.seated?.id === id && game.hero.posed, id)
    await snap(id)
    const pose = await p.evaluate(() => [game.hero.root.rotation.x, game.distance, game.hero.root.visible])
    assert.ok(pose[0] < -1.4 && pose[2], JSON.stringify([id, pose]))
    console.log('PASS rest', id, pose)
    await key('e')
    await p.waitForFunction(() => !game.seated)
  }
  await rest('bed')
  await p.evaluate(() => game.travel(true))
  await p.waitForFunction(() => game.away && game.build.actions.some((a) => a.id === 'benchTent'))
  await p.evaluate(() => game.teleport(6.16, 14.91, 0.554, -0.161))
  await snap('camp')
  await key('g')
  await snap('field-map')
  await key('x')
  for (const id of ['benchTent', 'benchLoungerMint', 'benchLoungerPeach']) await rest(id)
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
