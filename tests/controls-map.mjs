import { strict as assert } from 'node:assert'
import { createServer } from 'vite'
import { launch, watch, output } from './browser-support.mjs'
const live = process.env.SITE_URL
const server = live
  ? null
  : await createServer({
      mode: 'debug',
      server: { host: '127.0.0.1', port: 5294, hmr: false, watch: null },
      logLevel: 'error',
    })
let browser
try {
  await server?.listen()
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = watch(page)
  page.on('pageerror', (e) => console.error(e.message))
  page.setDefaultTimeout(live ? 26000 : 12000)
  if (!live) await page.addInitScript(() => localStorage.setItem('fufu2027.pieces', 'stone,silver,ribbon'))
  const key = (code) => page.keyboard.press(code)
  const show = (id) => page.waitForSelector('#' + id + ':visible')
  const snap = async (id) => {
    await page.waitForTimeout(250)
    await page.screenshot({ path: output + 'ui-' + id + '.jpg', quality: 93 })
  }
  await page.goto(live || server.resolvedUrls.local[0])
  await show('hud')
  if (!live) await page.waitForFunction(() => window.game?.sources.size === 5)
  await snap('garden')
  assert.equal(
    await page.locator('#journal,#bell,#timer,#cancel-capture,#shortcuts,#pocket-pages,#route-note').count(),
    0
  )
  const top = page.locator('#hud-tools button:visible')
  assert.deepEqual(await top.evaluateAll((b) => b.slice(0, 2).map((e) => e.id)), ['bag', 'dress-up'])
  assert(await top.evaluateAll((b) => b.every((e) => !e.textContent.trim() && e.title && e.ariaLabel)))
  await key('o')
  await show('options')
  await snap('settings')
  await page.click('#guide')
  await show('key-page')
  await key('f')
  assert(await page.isVisible('#key-page'))
  await key('x')
  await show('options')
  await key('x')
  await key('g')
  await show('atlas-view')
  await snap('map')
  await page.click('#atlas-plus')
  await page.click('#atlas-center')
  await snap('zoom')
  await key('x')
  await key('b')
  await show('backpack')
  await snap('bag')
  assert.equal(await page.locator('#storage .slot').count(), 54)
  assert(!((await page.innerText('#backpack')) + (await page.innerText('#belt'))).includes('∞'))
  await key('PageDown')
  await key('PageDown')
  assert(await page.locator('#storage').evaluate((b) => b.scrollTop > 0))
  await page.click('#storage [data-item=camera],#hotbar [data-item=camera]')
  assert.equal(await page.innerText('#item-info'), '')
  await page.click('#use-slot')
  await show('camera-guide')
  await page.mouse.move(640, 420)
  await page.mouse.wheel(0, -120)
  await page.waitForFunction(() => document.querySelector('#zoom-level').textContent !== '1×')
  await page.click('#zoom-in')
  await key('u')
  await page.waitForSelector('#tripod[aria-pressed=true]')
  await snap('tripod')
  if (!live)
    await page.evaluate(() => {
      const render = game.renderer.render.bind(game.renderer)
      window.photos = []
      game.renderer.render = (scene, cam) => {
        if (game.takingPhoto && scene === game.scene)
          photos.push({ lens: game.tripod.lens === cam, zoom: cam.zoom, punch: game.punch, wave: game.wave })
        return render(scene, cam)
      }
    })
  await page.locator('#world').click({ position: { x: 625, y: 428 } })
  await show('last-shot')
  if (!live) {
    const photo = await page.evaluate(() => photos[0])
    assert(photo.lens && photo.zoom > 1 && photo.punch <= 0 && photo.wave <= 0, JSON.stringify(photo))
  }
  await page.evaluate(() => document.exitPointerLock?.())
  await key('k')
  await show('photo')
  await snap('photo')
  await key('x')
  await key('u')
  await key('1')
  console.log('OK icon-only top bar, guide, X, map, continuous storage, tripod framing, left click photo')
  if (!live) {
    await key('l')
    assert(!(await page.evaluate(() => game.away)))
    await key('b')
    await page.click('#backpack .slot[data-item=moonbell]')
    await page.click('#use-slot')
    await page.waitForFunction(() => game.pack.hand === 'moonbell')
    assert(!(await page.evaluate(() => game.away)))
    await key('q')
    await page.waitForFunction(() => game.away && !document.querySelector('#crossfade.active'))
    await key('Home')
    await key('l')
    assert(await page.evaluate(() => game.away))
    await key('g')
    await show('atlas-view')
    await snap('meadow')
    await key('x')
    await key('q')
    await page.waitForFunction(() => !game.away && !document.querySelector('#crossfade.active'))
    console.log('OK hand-only bell travel and map of current meadow')
  }
  for (const [width, height] of [
    [480, 580],
    [420, 620],
    [375, 710],
  ]) {
    await page.setViewportSize({ width, height })
    await show('more-tools')
    await page.click('#more-tools')
    await show('tool-popover')
    await snap('more-' + width)
    assert(await page.locator('#topbar').evaluate((h) => h.scrollWidth <= h.clientWidth + 2))
    await key('x')
    assert(!(await page.isVisible('#tool-popover')))
  }
  assert.deepEqual(errors, [])
  console.log('OK overflow, no browser or GPU errors')
} catch (e) {
  if (browser)
    await browser
      .contexts()[0]
      ?.pages()[0]
      ?.screenshot({ path: output + 'ui-error.jpg' })
      .catch(() => {})
  throw e
} finally {
  await browser?.close()
  await server?.close()
}
