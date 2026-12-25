import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { launch, watch } from '../../tests/browser-support.mjs'

const server = await preview({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  configFile: false,
  build: { outDir: 'tmp/workers/multiplayer' },
  preview: { host: '127.0.0.1', port: 4390, strictPort: true },
  logLevel: 'error',
})
let browser
try {
  browser = await launch()
  const page = await browser.newPage()
  // Reproduce a hybrid laptop even on a test host without a touchscreen.
  await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { value: 10 }))
  const errors = watch(page)
  const api = []
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return route.abort()
    if (url.pathname.startsWith('/api/')) api.push(route.request().method())
    return route.continue()
  })
  const site = server.resolvedUrls.local[0]
  const display = { width: 866, height: 412 }
  const mobile = await browser.newPage({ hasTouch: true, viewport: display, screen: display })
  await mobile.route('**/*', (route) => {
    const url = new URL(route.request().url())
    return url.origin === new URL(site).origin || url.hostname === '127.0.0.1'
      ? route.continue()
      : route.abort()
  })
  await mobile.goto(site)
  await mobile.waitForSelector('#room-state[data-ready]')
  await mobile.focus('[name=account]')
  const emulation = await mobile.context().newCDPSession(mobile)
  await emulation.send('Emulation.setDeviceMetricsOverride', {
    width: 866,
    height: 151,
    screenWidth: 866,
    screenHeight: 412,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await mobile.waitForFunction(() => innerHeight === 151 && screen.height === 412)
  await mobile.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await mobile.keyboard.type('keyboard_test')
  assert.equal(await mobile.inputValue('[name=account]'), 'keyboard_test')
  assert(await mobile.isHidden('#screen-shape'))
  await emulation.detach()
  await mobile.setViewportSize({ width: 412, height: 866 })
  await mobile.waitForSelector('#screen-shape[open][data-shape=portrait]')
  await mobile.setViewportSize(display)
  await mobile.waitForSelector('#screen-shape', { state: 'hidden' })
  await mobile.close()
  console.log('PASS soft keyboard keeps input focus, portrait notice follows rotation')
  for (const mismatch of ['protocol', 'catalog']) {
    await page.route('**/api/login', (route) =>
      route.fulfill({
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'X-FMM-Protocol, X-FMM-Catalog',
          'X-FMM-Protocol': mismatch === 'protocol' ? 'unknown' : 'fmm-v5',
          'X-FMM-Catalog': 'bad',
        },
      })
    )
    await page.goto(site)
    await page.waitForSelector('#room-submit[type=button]')
    assert.match(await page.innerText('#room-error'), mismatch === 'protocol' ? /协议/ : /游戏数据/)
    assert(await page.isHidden('#hud'))
    await page.unroute('**/api/login')
  }
  await page.goto(site)
  await page.waitForSelector('#room-state[data-ready]')
  assert.deepEqual(api, ['HEAD'])
  await page.focus('[name=account]')
  assert(await page.evaluate(() => navigator.maxTouchPoints === 10 && matchMedia('(pointer: fine)').matches))
  for (const [shape, width, height] of [['narrow', 1300, 1100], ['wide', 1590, 581]]) {
    await page.setViewportSize({ width, height })
    await page.waitForSelector('#screen-shape[open][data-shape=' + shape + ']')
    await page.click('#screen-shape button')
    await page.waitForSelector('#screen-shape', { state: 'hidden' })
    await page.setViewportSize({ width: 1280, height: 720 })
  }
  console.log('PASS hybrid laptop shows narrow and wide notices while login is focused')
  const { FMM_TEST_A, FMM_PASS_A } = process.env
  if (FMM_TEST_A && FMM_PASS_A) {
    await page.fill('[name=account]', FMM_TEST_A)
    await page.fill('[name=password]', FMM_PASS_A)
    await page.click('#room-submit')
    await page.waitForSelector('#room-identity strong:not(:empty)')
    await page.waitForSelector('#hud:visible')
    await page.keyboard.press('F3')
    await page.waitForSelector('#network-monitor:visible')
    await page.evaluate(() => document.querySelector('#leave-room').click())
    await page.waitForSelector('#room-state[data-ready]')
    assert(api.includes('POST'))
    assert.equal(await page.inputValue('[name=password]'), '')
    console.log('PASS local login, HUD, F3 and logout')
  }
  assert.deepEqual(errors, [])
  console.log('PASS protocol and catalog mismatch block login')
} finally {
  await browser?.close()
  await server.close()
}
