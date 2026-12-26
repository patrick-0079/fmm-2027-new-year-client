import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { preset } from '../src/avatar-models.ts'
import { chapters } from '../src/core/passport.ts'
import { buds, sightDistance } from '../src/core/trials.ts'
import { ensemble } from '../src/wardrobe.ts'
import { launch, watch } from './browser-support.mjs'

// Deliberately use indistinguishable profiles. Only a live login, never the
// outfit, display name or collection, can link two mounts after a disconnect.
const profile = {
  dress: { form: preset(), look: ensemble('spring'), badge: 0 },
  suits: ['spring'],
  items: ['snowball', 'lantern'],
}
const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4691, strictPort: true, watch: null, hmr: false },
})
let browser
try {
  await server.listen()
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1040, height: 720 } })
  const errors = watch(page)
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(url).origin ? r.continue() : r.abort()
  )
  await page.addInitScript(() => {
    localStorage.setItem('fufu2027.quality', 'low')
    window.addEventListener('fmm:ready', ({ detail }) => {
      window.port = detail
      window.login = {}
    })
  })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.port?.districts().length === 8, null, { timeout: 60000 })
  const key = (k) => page.keyboard.press(k)
  const close = async () => {
    await key('x')
    await page.waitForSelector('#panel', { state: 'hidden' })
  }
  const mount = async (mode, journey = []) => {
    const before = await page.evaluate(
      ({ profile, mode }) => {
        window.quit?.()
        if (mode === 'login') window.login = {}
        if (mode !== 'solo')
          window.quit = port.useProfile(profile, mode === 'anonymous' ? undefined : window.login)
        return game.time
      },
      { profile: { ...profile, collection: { journey } }, mode }
    )
    // The route must be computed after the restored pose reaches a frame.
    await page.waitForFunction((before) => game.time > before, before)
  }
  const choose = async (site, chapter) => {
    await key('g')
    await page.selectOption('#atlas-site', { label: site })
    await page.click('#atlas-follow')
    await close()
    await page.waitForSelector('#atlas-guide:visible')
    await key('End')
    await page.click('#pass-' + chapter)
  }
  const view = async () => {
    await page.waitForSelector('#panel', { state: 'hidden' })
    await key('End')
    const tab = await page.locator('#passport [aria-selected=true]').getAttribute('id')
    await close()
    const guide = (await page.isVisible('#atlas-guide')) ? await page.innerText('#atlas-guide strong') : ''
    await key('g')
    const site = await page.inputValue('#atlas-site')
    const target = site ? await page.innerText('#atlas-site option:checked') : ''
    await close()
    return { guide, target, tab }
  }
  const blank = { guide: '', target: '', tab: 'pass-hare' }
  await mount('login')
  await choose('相册书屋', 'whale')
  await mount('reconnect')
  assert.deepEqual(await view(), { guide: '相册书屋', target: '相册书屋', tab: 'pass-whale' })
  await mount('login')
  assert.deepEqual(await view(), blank)
  await choose('海湾广场', 'jelly')
  await mount('anonymous')
  assert.deepEqual(await view(), blank)
  await choose('海湾广场', 'comet')
  await mount('anonymous')
  assert.deepEqual(await view(), blank)
  await mount('solo')
  await choose('海湾广场', 'kite')
  await mount('login')
  assert.deepEqual(await view(), blank)
  await mount('solo')
  assert.deepEqual(await view(), { guide: '海湾广场', target: '海湾广场', tab: 'pass-kite' })

  const stamps = chapters.find((c) => c.id === 'hare').goals.flatMap((goal) => goal.marks)
  const crafted = [...stamps, 'craft.hare']
  const pin = 'keepsakeHare3'
  const chooseTools = async () => {
    await key('End')
    await page.click('#pass-hare')
    await page.click('#pass-prize button')
    await page.click('#use-slot')
    await key('End')
    await page.click('[data-goal="' + pin + '"]')
    await page.click('#pass-play')
    await page.click('#use-slot')
  }
  const tools = () => page.evaluate(() => [game.passport.pinned, game.passport.equipped])
  await mount('login', crafted)
  await chooseTools()
  assert.deepEqual(await tools(), [pin, 'hare'])
  await mount('reconnect', crafted)
  assert.deepEqual(await tools(), [pin, 'hare'])
  // A partial snapshot invalidates selections even if it still has the
  // craft receipt. A later queued stamp must not auto-equip anything.
  await mount(
    'reconnect',
    crafted.filter((mark) => mark !== pin)
  )
  assert.deepEqual(await tools(), [null, null])
  await page.evaluate((pin) => port.restoreCollection({ journey: [pin] }), pin)
  assert.deepEqual(await tools(), [null, null])
  await chooseTools()
  await mount('reconnect', stamps)
  assert.deepEqual(await tools(), [pin, null])
  await key('End')
  await page.click('#pass-prize button')
  await page.waitForSelector('.craft-dials')
  await mount('login', crafted)
  assert.equal(await page.locator('.craft-dials').count(), 0)
  assert.deepEqual(await tools(), [null, null])

  // Nested settings normally go back to the previous section. A different
  // visitor should return directly to the world.
  for (const subpage of ['#customize', '#guide']) {
    await key('o')
    await page.click(subpage)
    await mount('login')
    assert.equal(await page.isVisible('#panel'), false)
  }

  // The external logout button closes the dialog directly, without going
  // through its normal Back handler. The next visitor can immediately focus.
  await page.evaluate(() => {
    game.time += 20
    port.clock(() => Date.UTC(2026, 11, 30))
  })
  await key('h')
  await mount('reconnect')
  assert.equal(await page.isVisible('#hud'), false)
  await key('o')
  await page.waitForSelector('#options:visible')
  await page.evaluate(() => document.querySelector('#panel').close())
  await mount('login')
  const display = await page.evaluate(() => [
    document.querySelector('#hud').hidden,
    document.querySelector('#restore-hud').hidden,
    document.querySelector('#hints').style.opacity,
  ])
  assert.deepEqual(display, [false, true, '1'])
  await page.evaluate(
    ({ b, d }) => {
      game.go('courage', b.x + b.sn * d, b.z + b.cs * d, b.angle, Math.atan2(b.starY - 1.53, d))
      game.pack.equip('camera')
      game.first = true
    },
    { b: buds[0], d: sightDistance }
  )
  await page.waitForFunction((key) => game.motion.state.count(key) === 1, buds[0].key, { timeout: 10000 })
  assert.deepEqual(errors, [])
  console.log('PASS 换号隔离导航、图鉴、常用藏品、佩戴和界面，重连复核新档，退出后相机可直接对焦')
} finally {
  await browser?.close()
  await server.close()
}
