import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { firefox, webkit } from 'playwright'
import { watch, output, directEnvironment } from './browser-support.mjs'
import { arrival } from '../src/wild.ts'
import { mkdir } from 'node:fs/promises'

const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5208, hmr: false },
  logLevel: 'error',
})
await server.listen()
await mkdir(output, { recursive: true })
let failed = 0
try {
  for (const engine of [firefox, webkit]) {
    let browser
    try {
      const flags =
        engine === firefox
          ? {
              firefoxUserPrefs: {
                'network.proxy.type': 0,
                'webgl.disabled': false,
                'webgl.force-enabled': true,
              },
            }
          : {}
      browser = await engine.launch({ headless: true, env: directEnvironment(), ...flags })
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
      const errors = watch(page)
      // Embedded views can omit both browser APIs. They must still support
      // walking, free-look, using items and returning the pointer.
      await page.addInitScript(() => {
        Object.defineProperty(HTMLCanvasElement.prototype, 'requestPointerLock', { value: undefined })
        for (const api of ['requestFullscreen', 'webkitRequestFullscreen'])
          Object.defineProperty(Element.prototype, api, { value: undefined })
      })
      await page.goto(server.resolvedUrls.local[0])
      await page.waitForSelector('#hud:visible,#reload:visible', { timeout: 25000 })
      assert.ok(await page.isVisible('#hud'), await page.textContent('#loading'))
      await page.waitForFunction(() => window.game?.sources.size === 5)
      await page.keyboard.press('z')
      assert.match(await page.innerText('#tip'), /全屏/)
      await page.mouse.click(488, 301)
      await page.waitForSelector('body.aiming', { state: 'attached' })
      const [yaw, pitch] = await page.evaluate(() => [game.yaw, game.pitch])
      await page.mouse.move(653, 375, { steps: 5 })
      await page.waitForFunction(([a, b]) => game.yaw < a - 0.12 && game.pitch < b - 0.07, [yaw, pitch], {
        timeout: 4200,
      })
      await page.keyboard.press('b')
      await page.waitForSelector('body:not(.aiming)', { state: 'attached' })
      await page.keyboard.press('x')
      await page.waitForSelector('body.aiming', { state: 'attached' })
      await page.keyboard.press('Backquote')
      await page.waitForSelector('body:not(.aiming)', { state: 'attached' })
      const heading = await page.evaluate(() => game.yaw)
      await page.mouse.move(395, 425)
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
      )
      assert.equal(await page.evaluate(() => game.yaw), heading)
      await page.keyboard.press('o')
      await page.waitForSelector('#quality [aria-pressed=true]:focus')
      await page.keyboard.press('ArrowDown')
      await page.waitForSelector('#fps [aria-pressed=true]:focus')
      await page.keyboard.press('ArrowDown')
      await page.waitForSelector('#particles [aria-pressed=true]:focus')
      await page.keyboard.press('ArrowDown')
      await page.waitForSelector('#sensitivity:focus')
      await page.keyboard.press('/')
      await page.waitForSelector('#key-page:visible')
      await page.keyboard.press('o')
      await page.waitForSelector('#options:visible')
      await page.keyboard.press('x')
      await page.keyboard.press('b')
      await page.keyboard.press('y')
      await page.keyboard.press('ArrowRight')
      await page.waitForSelector('#ensemble-list [data-choice="spring"]:focus')
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => game.wardrobe.suit === 'spring')
      const inspected = page.locator('#storage .slot[data-item]:not([data-item=""])').last()
      await inspected.click()
      const scrollTop = () => page.locator('#storage').evaluate((el) => el.scrollTop)
      const originalScroll = await scrollTop()
      assert(originalScroll > 0)
      await page.click('#bag-wardrobe')
      await page.click('#ensemble-list [data-choice="ember"]')
      await page.waitForFunction(() =>
        document
          .querySelector('#wardrobe-doll')
          .getContext('2d')
          .getImageData(0, 0, 338, 442)
          .data.some((v) => v > 10)
      )
      await page.keyboard.press('6')
      await page.click('[data-surface=back]')
      await page.selectOption('#fabric-pattern', 'snow')
      await page.locator('#fabric-grid').focus()
      await page.keyboard.press('Space')
      await page.keyboard.press('Shift+ArrowRight')
      await page.click('#save-look')
      assert.equal(await inspected.getAttribute('aria-current'), 'true')
      assert(Math.abs((await scrollTop()) - originalScroll) < 1)
      assert.equal(await page.evaluate(() => game.wardrobe.suit), 'ember')
      assert.equal(await page.evaluate(() => Object.keys(game.wardrobe.look.designs.back.pixels).length), 2)
      await page.keyboard.press('b')
      await page.keyboard.press('7')
      await page.keyboard.press('q')
      await page.waitForFunction(() => game.lamp && game.u.uLantern.value.w > 1)
      await page.keyboard.press('c')
      await page.waitForFunction(() => game.crouching)
      await page.keyboard.press('c')
      await page.waitForFunction(() => !game.crouching)
      await page.keyboard.press('F3')
      await page.click('[data-t="1.6"]')
      await page.click('#trial')
      await page.waitForFunction(
        () => game.away && !document.querySelector('#crossfade').classList.contains('active')
      )
      await page.keyboard.press('F3')
      assert.deepEqual(await page.evaluate(() => [game.worldX, game.worldZ]), [arrival.x, arrival.z])
      await page.waitForFunction(() => game.renderer.info.render.triangles > 5000)
      await page.keyboard.press('v')
      await page.keyboard.down('w')
      await page.waitForFunction(() => game.first && game.worldZ < 11)
      await page.keyboard.up('w')
      await page.screenshot({ path: output + engine.name() + '-meadow.png' })
      await page.keyboard.press('F3')
      await page.click('#trial')
      await page.keyboard.press('F3')
      await page.waitForFunction(
        () => !game.away && !document.querySelector('#crossfade').classList.contains('active')
      )
      assert.equal(await page.evaluate(() => game.field.tiles.size), 0)
      await page.keyboard.press('v')
      await page.keyboard.press('g')
      assert(await page.isVisible('#atlas-view'))
      await page.keyboard.press('x')
      await page.keyboard.press('p')
      await page.waitForSelector('#shutter:visible')
      await page.keyboard.press('t')
      await page.waitForSelector('#selfie[aria-pressed=true]')
      await page.keyboard.press('q')
      await page.waitForSelector('#last-shot:visible')
      await page.keyboard.press('k')
      await page.waitForFunction(() => document.getElementById('photo').naturalWidth > 250)
      await page.screenshot({ path: output + engine.name() + '-photo.png' })
      await page.keyboard.press('k')
      await page.keyboard.press('7')
      await page.screenshot({ path: output + engine.name() + '-main.png' })
      assert.deepEqual(errors, [])
      console.log(
        'PASS',
        engine.name(),
        browser.version(),
        '锁定与全屏降级、换装、道具、蹲姿、视角、花海、地图和自拍相册'
      )
    } catch (e) {
      failed++
      console.error(engine.name(), String(e?.stack || e).slice(0, 2400))
    } finally {
      await browser?.close()
    }
  }
} finally {
  await server.close()
}
if (failed) process.exitCode = 1
