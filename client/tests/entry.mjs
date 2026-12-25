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
  const errors = watch(page)
  const api = []
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return route.abort()
    if (url.pathname.startsWith('/api/')) api.push(route.request().method())
    return route.continue()
  })
  const site = server.resolvedUrls.local[0]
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
