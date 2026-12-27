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
  const metric = () => page.innerText('#atlas-metric')
  const shown = () => page.locator('#atlas-guide span').textContent()
  const marked = () => page.locator('#atlas-guide strong').textContent()
  const ink = () => page.evaluate(() => document.querySelector('#atlas-view').toDataURL())
  const before = await ink()
  assert.equal(await page.innerText('#atlas-follow'), '标记目的地')
  assert.match(await metric(), /直线 \d+ m/)
  // Closing the map immediately must show the right pin, even on slow frames.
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
  await react()
  assert.equal(await page.innerText('#atlas-follow'), '取消标记')
  assert.equal(await shown(), await metric())
  assert.ok((await ink()) === before, 'marking a pin must not draw a route')
  await close()
  await page.waitForSelector('#atlas-guide:visible')
  assert.equal(await marked(), '相册书屋')
  await snap('guide')
  // #14. Sample every frame as the player walks past the old replanning
  // boundaries. Compare against the displayed fixed pin, not a path solver.
  await page.evaluate(() => {
    const hud = document.querySelector('#atlas-guide')
    const mark = hud.querySelector('strong'),
      text = hud.querySelector('span'),
      arrow = hud.querySelector('i')
    window.bookSamples = []
    const read = () => {
      if (!window.bookSamples) return
      const dx = -20.59 - game.worldX,
        dz = 53.1 - game.worldZ
      const angle = parseFloat(arrow.style.transform.slice(7))
      const delta = angle - (Math.atan2(dx, -dz) + game.yaw)
      window.bookSamples.push({
        z: game.worldZ,
        correct:
          !hud.hidden &&
          mark.textContent === '相册书屋' &&
          Math.abs(Math.sin(delta / 2)) < 0.0001 &&
          text.textContent.includes('直线 ' + Math.round(Math.hypot(dx, dz)) + ' m'),
      })
      requestAnimationFrame(read)
    }
    requestAnimationFrame(read)
  })
  await page.keyboard.down('s')
  try {
    await page.waitForTimeout(6000)
  } finally {
    await page.keyboard.up('s')
  }
  const samples = await page.evaluate(() => {
    const rows = window.bookSamples
    delete window.bookSamples
    return rows
  })
  assert.ok(samples.length > 30 && samples.at(-1).z > 32.3)
  assert.equal(samples.filter((s) => !s.correct).length, 0)
  const prior = await shown()
  await page.evaluate(() => {
    game.yaw += Math.PI / 2
  })
  await react()
  assert.equal(await shown(), prior)
  const error = await page.evaluate(() => {
    const turn = parseFloat(document.querySelector('#atlas-guide i').style.transform.slice(7))
    return Math.sin((turn - Math.atan2(-20.59 - game.worldX, game.worldZ - 53.1) - game.yaw) / 2)
  })
  assert.ok(Math.abs(error) < 0.0001)
  console.log('PASS bookshop bearing, six seconds of S, turn and straight-line distance', samples.length)

  await open()
  assert.equal(await page.getAttribute('#atlas-follow', 'aria-pressed'), 'true')
  await page.click('#atlas-fit')
  assert.equal(await metric(), await shown())
  assert.equal(await page.innerText('#atlas-fit'), '查看两点')
  await snap('both-points')
  await page.click('#atlas-center')
  await snap('path')
  await close()
  await page.click('#atlas-guide button')
  await page.waitForSelector('#atlas-guide', { state: 'hidden' })
  await key('Home')
  await page.waitForTimeout(750)
  await open()
  await area('迎新小镇')
  const town = await bounds()
  await page.touchscreen.tap(town.x + town.width * 0.4, town.y + town.height * 0.6)
  await react()
  assert.equal(await page.innerText('#atlas-name'), '我的标记')
  await page.tap('#atlas-follow')
  assert.equal(await marked(), '我的标记')
  assert.equal(await metric(), await shown())
  assert.match(await shown(), /直线 55 m/)
  await close()
  await open()
  assert.equal(await page.innerText('#atlas-name'), '我的标记')
  assert.equal(await metric(), await shown())
  await page.tap('#atlas-follow')
  assert.ok(await page.evaluate(() => document.getElementById('atlas-guide').hidden))
  await area('初雪花园')
  await site('爱心广场')
  await page.click('#atlas-follow')
  await close()
  await page.evaluate(() => game.teleport(0, 1))
  await page.waitForSelector('#atlas-guide.arrived:visible')
  assert.match(await shown(), /已到附近 · 直线 0 m/)
  await open()
  assert.equal(await shown(), await metric())
  await area('潮汐湾海底')
  await site('玻璃海廊')
  await page.click('#atlas-follow')
  assert.match(await shown(), /低处/)
  assert.equal(await shown(), await metric())
  assert.equal(await marked(), '玻璃海廊')
  assert.ok(await page.isHidden('#atlas-fit'))
  await close()
  await page.evaluate(() => {
    game.addDistrict('tide')
    game.teleport(-18, 158)
  })
  await react()
  assert.equal(await marked(), '玻璃海廊')
  assert.match(await shown(), /低处/)
  await open()
  await area('云上航线')
  await site('浮鲸空港')
  await page.click('#atlas-follow')
  assert.equal(await marked(), '浮鲸空港')
  assert.match(await shown(), /高处/)
  await close()
  await key('Home')
  await page.waitForTimeout(750)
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
    [320, 600],
    [520, 320],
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
    if (w === 390 || w === 520) {
      await page.tap('#atlas-follow')
      assert.equal(await marked(), '星环摩天轮')
      assert.equal(await metric(), await shown())
      await close()
      // On small screens the device notice takes priority over the compass.
      if (await page.isVisible('#notice')) await page.tap('#accept')
      await page.waitForSelector('#atlas-guide:visible')
      const box = await page.locator('#atlas-guide').boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= w && box.y >= 0 && box.y + box.height <= h)
      await snap('touch-' + w)
      await page.tap('#atlas-guide button')
      await page.waitForSelector('#atlas-guide', { state: 'hidden' })
      await open()
    }
  }
  await page.tap('#atlas-follow')
  assert.equal(await marked(), '星环摩天轮')
  await close()
  await page.evaluate(() => game.travel(true))
  await react()
  assert.ok(await page.isHidden('#atlas-guide'))
  await open()
  assert.equal(await page.inputValue('#atlas-area'), '花海')
  await site('云上花屿')
  await snap('meadow')
  await close()
  await page.evaluate(() => game.travel())
  await page.waitForSelector('#atlas-guide:visible')
  assert.equal(await marked(), '星环摩天轮')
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
    assert.ok(await page.evaluate(() => document.querySelector('#atlas-guide').hidden))
    const goal = { 灯火小屋: '星光窗台', 树梢乐园: '星星门', 倒悬鲸海: '白鲸码头' }[name]
    await site(goal)
    await page.tap('#atlas-follow')
    assert.equal(await marked(), goal)
    assert.equal(await metric(), await shown())
    await snap('page-' + z)
    await close()
    await page.waitForSelector('#atlas-guide:visible')
    assert.equal(await marked(), goal)
  }
  assert.deepEqual(errors, [])
  console.log('OK desktop, touch viewport, zoom, direct bearings, islands, cave and three book layers')
} catch (e) {
  await page?.screenshot({ path: output + 'chart-error.png' }).catch(() => {})
  throw e
} finally {
  await browser?.close()
  await server.close()
}
