import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launch, watch } from '../../tests/browser-support.mjs'
import { addServer, journey, shot, getHome } from './journey.mjs'

const server = await preview({
  configFile: false,
  build: { outDir: 'tmp/app' },
  preview: { host: '127.0.0.1', port: 4394, strictPort: true },
  logLevel: 'error',
})
const browser = await launch()
let page
try {
  for (const [width, height] of [
    [360, 740],
    [640, 320],
    [812, 375],
    [1280, 720],
  ]) {
    page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900 })
    await page.goto(server.resolvedUrls.local[0])
    await getHome(page)
    await page.click('#choose-online')
    await page.waitForSelector('#server-form')
    const metrics = await page.evaluate(() => {
      const r = (selector) => document.querySelector(selector).getBoundingClientRect()
      return [
        r('.welcome-panel-header').bottom <= r('#server-form').top,
        r('#welcome-panel').right <= innerWidth,
        r('#server-form button').width > 150,
        r('#server-form button').bottom <= innerHeight,
      ]
    })
    assert(metrics.every(Boolean), 'layout collision ' + width)
    await shot(page, 'form-' + width)
    if (width === 812) {
      await page.focus('#server-form [name=origin]')
      await page.setViewportSize({ width, height: 151 })
      await page.fill('#server-form [name=origin]', 'invalid')
      await page.press('#server-form [name=origin]', 'Enter')
      await page.waitForSelector('#welcome-status')
      for (const selector of [
        '#welcome-back',
        '#server-form input',
        '#server-form button',
        '#welcome-status',
      ]) {
        for (const el of await page.locator(selector).all()) {
          const box = await el.boundingBox()
          assert(box && box.y >= 0 && box.y + box.height <= 151, selector + ' covered by keyboard')
        }
      }
      await shot(page, 'server-keyboard')
      await page.setViewportSize({ width, height })
      const origin = new URL(server.resolvedUrls.local[0]).origin
      await page.route('**/api/login', (route) => route.fulfill({ status: 503 }))
      await addServer(page, origin, '本机测试')
      await page.click('#welcome-list .welcome-action')
      await page.waitForSelector('#room-error')
      await page.focus('#room-login [name=account]')
      await page.setViewportSize({ width: 568, height: 151 })
      assert.equal(await page.innerText('#room-sub'), origin)
      for (const selector of [
        '#room-sub',
        '#room-login input',
        '#room-back',
        '#room-submit',
        '#room-error',
      ]) {
        for (const el of await page.locator(selector).all()) {
          const box = await el.boundingBox()
          assert(box && box.y >= 0 && box.y + box.height <= 151, selector + ' covered by keyboard')
        }
      }
      const submit = await page.locator('#room-submit').boundingBox()
      const back = await page.locator('#room-back').boundingBox()
      assert(submit.y + submit.height <= back.y, 'login overlaps the Back button')
      await page.tap('#room-back')
      await getHome(page)
    }
    await page.close()
  }
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(page)
  await page.route('**/*', (route) => {
    const host = new URL(route.request().url()).hostname
    return host === '127.0.0.1' ? route.continue() : route.abort()
  })
  await page.goto(server.resolvedUrls.local[0])
  await journey(page, 'browser', { two: true, offlineOnly: !process.env.FMM_TEST_A })
  assert.deepEqual(errors, [])
} catch (e) {
  if (page && !page.isClosed()) await shot(page, 'failed-browser')
  throw e
} finally {
  await browser.close()
  await server.close()
}
