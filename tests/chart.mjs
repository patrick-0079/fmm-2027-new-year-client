import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'

const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4696, strictPort: true, watch: null, hmr: false },
})
let browser, page
try {
  await server.listen()
  browser = await launch()
  page = await browser.newPage({ viewport: { width: 1240, height: 820 }, hasTouch: true })
  const errors = watch(page)
  page.on('pageerror', (e) => console.error(String(e)))
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(url).origin ? r.continue() : r.abort()
  )
  page.setDefaultTimeout(40000)
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.game?.sources.has('town'))
  await page.evaluate(() => {
    game.quality = 'low'
    game.resize()
    game.reduced = true
  })
  const key = (k) => page.keyboard.press(k)
  const react = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const open = async () => {
    await key('g')
    await page.waitForSelector('#atlas-view:visible')
    await react()
  }
  const close = async () => {
    await key('x')
    await page.waitForSelector('#atlas-view', { state: 'hidden' })
  }
  const area = async (name) => {
    await page.selectOption('#atlas-area', { label: name })
    await react()
  }
  const site = async (name) => {
    await page.selectOption('#atlas-site', { label: name })
    await react()
    assert.equal(await page.innerText('#atlas-name'), name)
  }
  const snap = async (name) => {
    await react()
    await page.screenshot({ path: output + 'chart-' + name + '.png' })
  }
  const bounds = async () => {
    const data = await page.evaluate(() => {
      const panel = document.getElementById('panel')
      const box = document.getElementById('atlas-view').getBoundingClientRect()
      const controls = document.getElementById('atlas-selectors').getBoundingClientRect()
      return {
        width: box.width,
        height: box.height,
        x: box.x,
        y: box.y,
        controlsRight: controls.right,
        overflow: panel.scrollWidth - panel.clientWidth,
        vertical: panel.scrollHeight - panel.clientHeight,
        vw: innerWidth,
        vh: innerHeight,
      }
    })
    console.log(data.vw, data.vh, 'map', Math.round(data.width), 'scroll', data.overflow, data.vertical)
    assert.ok(Math.abs(data.width - data.height) < 2)
    assert.ok(data.overflow < 3 && data.x > 0 && data.controlsRight <= data.vw)
    return data
  }
  await open()
  await bounds()
  await snap('world')
  await area('迎新小镇')
  await snap('town')
  await site('相册书屋')
  await snap('book')
  // A slow rendering frame must never expose a bare close button or the
  // last route between selecting a guide and closing the map.
  await page.evaluate(() => {
    document.getElementById('atlas-follow').addEventListener(
      'click',
      () => {
        const guide = document.getElementById('atlas-guide')
        window.firstGuide = [
          guide.hidden,
          guide.querySelector('strong').textContent,
          guide.querySelector('span').textContent.length > 0,
        ]
      },
      { once: true }
    )
  })
  await page.click('#atlas-follow')
  assert.deepEqual(await page.evaluate(() => window.firstGuide), [false, '相册书屋', true])
  await close()
  await page.waitForSelector('#atlas-guide:visible')
  assert.match(await page.innerText('#atlas-guide'), /相册书屋/)
  await page.waitForSelector('#atlas-guide[data-route="walking"]')
  await snap('guide')
  await open()
  assert.equal(await page.getAttribute('#atlas-follow', 'aria-pressed'), 'true')
  await page.click('#atlas-fit')
  await snap('full-route')
  await page.click('#atlas-center')
  await snap('path')
  await close()
  await page.click('#atlas-guide button')
  await page.waitForSelector('#atlas-guide', { state: 'hidden' })
  await open()
  for (const [district, title] of [
    ['星轨游乐园', 'park'],
    ['矿洞地下层', 'mine'],
    ['地下灯河', 'grotto'],
    ['潮汐湾', 'tide'],
    ['潮汐湾海底', 'reef'],
    ['云上航线', 'sky'],
  ]) {
    await area(district)
    await snap(title)
  }
  await area('全境总览')
  const { x, y, width } = await bounds()
  const old = await page.innerText('#map-scale')
  await page.mouse.move(x + width * 0.5, y + width * 0.5)
  await page.mouse.wheel(0, -120)
  await page.click('#atlas-plus')
  await page.click('#atlas-center')
  await react()
  assert.notEqual(await page.innerText('#map-scale'), old)
  const snapshot = () =>
    page.evaluate(() => {
      const ctx = document.querySelector('#atlas-view').getContext('2d')
      return ctx.canvas.toDataURL().slice(0, 20000)
    })
  const zoomed = await snapshot()
  await page.mouse.move(x + width * 0.5, y + width * 0.5)
  await page.mouse.down()
  await page.mouse.move(x + width * 0.23, y + width * 0.7, { steps: 6 })
  await page.mouse.up()
  await react()
  assert.notEqual(await snapshot(), zoomed)
  await area('全境总览')
  const beforePinch = await page.innerText('#map-scale')
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  const pair = (separation) =>
    [-1, 1].map((s, id) => ({ id, x: x + width * (0.5 + separation * s), y: y + width * 0.5 }))
  await touch('touchStart', pair(0.09))
  await touch('touchMove', pair(0.19))
  await touch('touchMove', pair(0.29))
  await touch('touchEnd', [])
  await cdp.detach()
  await react()
  assert.notEqual(await page.innerText('#map-scale'), beforePinch)
  for (const [w, h] of [
    [390, 780],
    [360, 640],
    [667, 375],
    [844, 390],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width: w, height: h })
    await area('全境总览')
    await bounds()
    await snap('world-' + w)
    await site('星环摩天轮')
    await bounds()
    await snap('park-' + w)
  }
  await close()
  await page.evaluate(() => game.travel(true))
  await open()
  assert.equal(await page.inputValue('#atlas-area'), '花海')
  await site('云上花屿')
  await snap('meadow')
  await close()
  await page.evaluate(() => game.travel())
  for (const [name, x, y, z] of [
    ['灯火小屋', -86, 0, 191.7],
    ['树梢乐园', -86, 0, 251.7],
    ['倒悬鲸海', -86, 0, 311.7],
  ]) {
    await page.evaluate(
      ({ x, y, z }) => {
        game.addDistrict('dream')
        game.teleport(x, z, 0, 0, y)
      },
      { x, y, z }
    )
    await open()
    assert.equal(await page.inputValue('#atlas-area'), name)
    await snap('page-' + z)
    await close()
  }
  assert.deepEqual(errors, [])
  console.log('OK desktop, touch viewport, zoom, wayfinding, islands, cave and three book layers')
} catch (e) {
  await page?.screenshot({ path: output + 'chart-error.png' }).catch(() => {})
  throw e
} finally {
  await browser?.close()
  await server.close()
}
