import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch } from './browser-support.mjs'
import { MIDNIGHT, SHOW } from '../src/rules.ts'

const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 4684, strictPort: true, hmr: false, watch: null },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await launch()
  const page = await browser.newPage({
    viewport: { width: 360, height: 640 },
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
  })
  const errors = watch(page)
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(url).origin ? r.continue() : r.abort()
  )
  page.setDefaultTimeout(30000)
  await page.addInitScript(() => window.addEventListener('fmm:ready', (e) => (window.testHooks = e.detail)))
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.game?.sources.has('town'))
  await page.evaluate(() => {
    game.quality = 'low'
    game.resize()
    game.reduced = true
  })
  await page.waitForFunction(() => game.worldLoaded)
  const react = () =>
    page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  async function scene(sec, spot) {
    await page.evaluate(
      ({ at, spot }) => {
        game.clock.set(at, Date.now())
        game.clock.pause(true, Date.now())
        if (spot) game.teleport(...spot)
      },
      { at: MIDNIGHT + Math.round(sec * 1000), spot }
    )
    await page.waitForFunction(
      (visible) => game.grounded && document.querySelector('#watch-sky').hidden !== visible,
      sec >= -10 && sec < SHOW
    )
    await react()
  }
  async function route(area, site) {
    if (!(await page.isVisible('#map'))) await page.tap('#more-tools')
    await page.tap('#map')
    await page.waitForSelector('#atlas-view:visible')
    if (await page.isEnabled('#atlas-area')) await page.selectOption('#atlas-area', { label: area })
    else assert.equal(await page.inputValue('#atlas-area'), area)
    await page.selectOption('#atlas-site', { label: site })
    await page.waitForFunction((name) => document.querySelector('#atlas-name').innerText === name, site)
    await page.tap('#atlas-follow')
    await page.tap('#back')
    await page.waitForSelector('#panel', { state: 'hidden' })
    await react()
  }
  async function view(width, height) {
    await page.setViewportSize({ width, height })
    await react()
  }
  async function clearNotice() {
    if (await page.isVisible('#accept')) await page.tap('#accept')
  }
  async function unobstructed(insets = {}) {
    const blocked = await page.evaluate(
      (insets) => {
        const button = document.getElementById('watch-sky')
        const r = button.getBoundingClientRect()
        const hits = []
        const controls = document.querySelectorAll(
          '#watch-sky, #camera-bar button, #last-shot, #tool-strip button, #bookmark, #accept, #jump, #crouch, #use'
        )
        for (const control of controls) {
          const box = control.getBoundingClientRect()
          // During a tabletop intermission only the borrowed sky control accepts input.
          if (
            control !== button &&
            (!box.width ||
              control.disabled ||
              control.closest('[inert]') ||
              getComputedStyle(control).visibility !== 'visible')
          )
            continue
          if (
            box.left < insets.left ||
            box.right > innerWidth - insets.right ||
            box.top < insets.top ||
            box.bottom > innerHeight - insets.bottom
          )
            hits.push(control.id + ' outside safe area')
          const cx = box.x + box.width / 2,
            cy = box.y + box.height / 2
          for (const [x, y] of [
            [cx, cy],
            [box.left + 4, cy],
            // The ribbon has a triangular 10px cutout on its right edge.
            [box.right - (control.id === 'bookmark' ? 14 : 4), cy],
            [cx, box.top + 4],
            [cx, box.bottom - 4],
          ]) {
            const target = document.elementFromPoint(x, y)
            if (!control.contains(target)) hits.push([control.id, target?.closest('button')?.id, x, y])
          }
        }
        for (const id of [
          'topbar',
          'camera-bar',
          'last-shot',
          'bookmark',
          'atlas-guide',
          'notice',
          'tip',
          'trail-cue',
          'ski-score',
        ]) {
          const node = document.getElementById(id)
          if (!node.getClientRects().length || getComputedStyle(node).visibility === 'hidden') continue
          const b = node.getBoundingClientRect()
          if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) hits.push(id)
        }
        return hits
      },
      { top: 0, left: 0, right: 0, bottom: 0, ...insets }
    )
    assert.deepEqual(blocked, [], JSON.stringify(page.viewportSize()))
  }
  async function tapSky(active) {
    await unobstructed()
    await page.tap('#watch-sky')
    await page.waitForFunction(
      (a) => game.gala.active === a && document.querySelector('#hud').classList.contains('overlook') === a,
      active
    )
  }
  const cdp = await page.context().newCDPSession(page)
  const toggleCamera = async () => {
    if (!(await page.isVisible('#equip-camera'))) await page.tap('#more-tools')
    await page.tap('#equip-camera')
    await react()
  }
  await scene(-8)
  await clearNotice()
  await toggleCamera()
  await page.waitForSelector('#camera-bar')
  for (const [w, h, insets] of [
    [520, 320, {}],
    [520, 320, { left: 41, right: 19, bottom: 20 }],
    [568, 320, { right: 44, bottom: 18 }],
    [360, 640, { top: 37, bottom: 22 }],
    [640, 360, {}],
    [844, 390, { left: 47, right: 47, bottom: 21 }],
    [1280, 720, {}],
  ]) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', {
      insets: { top: 0, left: 0, right: 0, bottom: 0, ...insets },
    })
    await view(w, h)
    await clearNotice()
    await unobstructed(insets)
  }
  await view(520, 320)
  await tapSky(true)
  assert.equal(await page.innerText('#sky-count b'), '8')
  assert(await page.isVisible('#shutter'))
  assert(await page.isHidden('#zoom-in'))
  await page.tap('#shutter')
  await page.waitForSelector('#last-shot:visible')
  await unobstructed()
  assert(await page.evaluate(() => game.gala.active))
  await tapSky(false)
  assert.equal(await page.evaluate(() => game.pack.hand), 'camera')
  await unobstructed()
  await page.tap('#open-photos')
  await page.waitForSelector('#photo-sheet:visible')
  await page.tap('#back')
  await page.waitForSelector('#panel', { state: 'hidden' })
  await toggleCamera()
  await page.waitForSelector('#camera-bar', { state: 'hidden' })
  console.log('PASS countdown while taking pictures, toolbar edges, cutouts, sky camera and album')
  await view(360, 640)
  const guide = page.locator('#atlas-guide')
  await scene(-12)
  await route('云上航线', '浮鲸空港')
  await clearNotice()
  await guide.waitFor({ state: 'visible' })
  const label = await guide.locator('strong').innerText()
  assert(label)
  await scene(-8)
  for (const [w, h] of [
    [360, 640],
    [390, 780],
    [550, 320],
    [667, 375],
    [844, 390],
    [1250, 700],
  ]) {
    await view(w, h)
    await clearNotice()
    if (w <= 390) assert(await guide.isHidden())
    if (w >= 844) assert(await guide.isVisible())
    await unobstructed()
  }
  await page.evaluate(() => game.fableNotice('游园册 · 已盖章'))
  await page.waitForSelector('#tip')
  await unobstructed()
  await view(390, 780)
  await clearNotice()
  await tapSky(true)
  assert.equal(await page.innerText('#sky-count b'), '8')
  await tapSky(false)

  // A game may lock the HUD, then lend only the sky button to an intermission.
  await page.evaluate(() => {
    window.resumeInput = window.testHooks.suspendInput()
  })
  await page.waitForSelector('#watch-sky', { state: 'hidden' })
  await page.evaluate(() => {
    game.gala.intermission = () => true
    document.body.append(document.getElementById('watch-sky'), document.getElementById('sky-count'))
  })
  await page.waitForSelector('body > #watch-sky:visible')
  assert(await guide.isHidden())
  await tapSky(true)
  await tapSky(false)
  await page.evaluate(() => {
    game.gala.intermission = undefined
    document
      .getElementById('hud')
      .prepend(document.getElementById('watch-sky'), document.getElementById('sky-count'))
    window.resumeInput()
  })
  await scene(SHOW)
  await guide.waitFor({ state: 'visible' })
  assert.equal(await guide.locator('strong').innerText(), label)
  await guide.locator('button').tap()
  console.log('PASS touch invitation, countdown, pause, controls and route restored')

  await view(360, 640)
  await scene(-12, [-86, 190, 0, 0, 0])
  await route('灯火小屋', '星光窗台')
  await clearNotice()
  await page.waitForSelector('#bookmark')
  await guide.waitFor({ state: 'visible' })
  const book = await guide.locator('strong').innerText()
  await scene(4)
  await unobstructed()
  await page.evaluate(() => game.fableNotice('游园册 · 第一个心愿'))
  await page.waitForSelector('#tip')
  await unobstructed()
  await tapSky(true)
  await scene(SHOW)
  await guide.waitFor({ state: 'visible' })
  assert.equal(await guide.locator('strong').innerText(), book)
  assert(await page.isVisible('#bookmark'))
  assert(!(await page.evaluate(() => game.gala.active)))
  console.log('PASS book ribbon, prompt, automatic camera return and navigation')
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
