import { strict as assert } from 'node:assert'
import { createServer } from 'vite'
import { checkCameraLayout, launch, watch, output } from './browser-support.mjs'
const live = process.env.SITE_URL
const server = live
  ? null
  : await createServer({
      mode: 'debug',
      server: { host: '127.0.0.1', port: 5284, hmr: false, watch: null },
      logLevel: 'error',
    })
let browser
try {
  await server?.listen()
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(page)
  if (!live) page.setDefaultTimeout(8200)
  const key = async (...keys) => {
    for (const code of keys) await page.keyboard.press(code)
  }
  const visible = (id) => page.locator('#' + id).waitFor({ state: 'visible' })
  const hidden = (id) => page.locator('#' + id).waitFor({ state: 'hidden' })
  const frame = () =>
    page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    )
  const shot = async (name) => {
    await frame()
    await page.screenshot({ path: output + 'tripod-' + name + '.jpg', quality: 94 })
  }
  await page.goto(live || server.resolvedUrls.local[0])
  await visible('hud')
  if (!live) {
    await page.waitForFunction(() => window.game?.sources.size === 5)
    await page.evaluate(() => {
      game.home()
      game.first = false
      game.clock.set(Date.parse('2026-12-31T22:13:52+08:00'), Date.now())
      game.quality = 'high'
      game.resize()
      const render = game.renderer.render.bind(game.renderer)
      window.framesTaken = []
      game.renderer.render = function (scene, camera) {
        if (game.takingPhoto && scene === game.scene) {
          framesTaken.push({
            lens: camera === game.tripod.lens,
            actor: game.hero.root.visible,
            hand: game.hero.hand.visible,
            rig: game.tripod.base.visible,
          })
        }
        return render(scene, camera)
      }
    })
  } else assert.equal(await page.evaluate(() => typeof window.game), 'undefined')
  await key('p')
  await visible('camera-bar')
  for (const [id, code] of Object.entries({ tripod: 'U', shutter: 'Q', selfie: 'T' })) {
    const button = page.locator('#' + id)
    assert.equal(await button.getAttribute('aria-keyshortcuts'), code)
    assert.equal(await button.innerText(), '')
  }
  await page.setViewportSize({ width: 960, height: 540 })
  await key('u')
  await page.waitForSelector('#tripod[aria-pressed=true]')
  await checkCameraLayout(page, '#tip')
  await page.setViewportSize({ width: 1280, height: 720 })
  await shot('framing')
  assert.equal(await page.locator('#timer,#cancel-capture').count(), 0)
  await key('n', '=', '=')
  assert.equal(await page.innerText('#zoom-level'), '1.3×')
  await page.keyboard.down('ArrowRight')
  await page.waitForTimeout(96)
  await page.keyboard.up('ArrowRight')
  await frame()
  const before = live
    ? null
    : await page.evaluate(() => [
        game.tripod.lens.position.toArray(),
        game.tripod.lens.quaternion.toArray(),
        game.pos.toArray(),
      ])
  await page.keyboard.down('d')
  await page.waitForTimeout(178)
  await page.keyboard.up('d')
  await shot('moving')
  if (!live) {
    const after = await page.evaluate(() => [
      game.tripod.lens.position.toArray(),
      game.tripod.lens.quaternion.toArray(),
      game.pos.toArray(),
    ])
    assert.deepEqual(before.slice(0, 2), after.slice(0, 2))
    assert.notDeepEqual(before[2], after[2])
  }
  await page.mouse.click(640, 360)
  await page.evaluate(() => document.exitPointerLock?.())
  await visible('last-shot')
  await page.setViewportSize({ width: 640, height: 320 })
  await checkCameraLayout(page, '#last-shot')
  await page.setViewportSize({ width: 1280, height: 720 })
  await key('k')
  await visible('photo')
  assert.match(await page.innerText('#photo-count'), /1 *\/ *1/)
  await shot('album')
  await key('x', 't')
  await page.waitForSelector('#selfie[aria-pressed=false]')
  if (!live) {
    assert.deepEqual(await page.evaluate(() => framesTaken), [
      { lens: true, actor: true, hand: false, rig: false },
    ])
    await page.evaluate(() => {
      game.first = true
      game.yaw = Math.PI
      game.pitch = -0.1
    })
    await frame()
    assert.ok(
      await page.evaluate(
        () => game.tripod.base.visible && game.tripod.blocks.length > 3 && !game.hero.toolFirst.visible
      )
    )
    await shot('model')
    await key('q')
    await page.waitForFunction(() => framesTaken.length === 2)
    assert.deepEqual(await page.evaluate(() => framesTaken[1]), {
      lens: true,
      actor: true,
      hand: false,
      rig: false,
    })
    await visible('last-shot')
    await key('Home')
    await page.waitForFunction(() => !game.tripod.placed)
    await page.evaluate(() => {
      game.first = true
      game.home()
      game.grounded = false
      game.vy = 6.4
    })
    await key('u')
    await frame()
    assert.equal(await page.evaluate(() => game.tripod.placed), false)
    await page.waitForFunction(() => game.grounded)
    await key('u', 't')
    await page.waitForFunction(() => game.tripod.placed && !game.tripod.viewing)
    await page.keyboard.down('w')
    await page.waitForTimeout(690)
    await page.keyboard.up('w')
    assert.ok(await page.evaluate(() => game.pos.z > game.tripod.base.position.z + 0.28))
    await key('u')
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true })
      document.dispatchEvent(new Event('visibilitychange'))
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await frame()
    assert.equal(await page.evaluate(() => framesTaken.length), 2)
    await key('q')
    await page.waitForFunction(() => framesTaken.length === 3)
    await visible('last-shot')
    assert.deepEqual(await page.evaluate(() => framesTaken[2]), {
      lens: false,
      actor: false,
      hand: false,
      rig: false,
    })
    await page.evaluate(() => game.home())
    await key('u', 't')
    await page.evaluate(() => {
      game.pos.z += 22
    })
    await page.waitForFunction(() => !game.tripod.placed)
  } else {
    await page.locator('#tripod').click()
    await page.waitForSelector('#tripod[aria-pressed=false]')
  }
  assert.deepEqual(errors, [])
  console.log('PASS 支架变焦、独立构图、左键拍摄、支架收回和相册', live || 'local')
} finally {
  await browser?.close()
  await server?.close()
}
