import assert from 'node:assert/strict'
import { launch, watch } from './browser-support.mjs'

const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, offline: true })
  const errors = watch(page)
  const attempts = []
  page.on('request', (request) => {
    if (/^https?:/.test(request.url())) attempts.push(request.resourceType())
  })
  page.on('websocket', () => attempts.push('socket'))
  await page.addInitScript(() => {
    window.addEventListener('fmm:ready', ({ detail }) => {
      window.gamePort = detail
    })
  })
  await page.goto(new URL('../artifacts/fmm-offline.html', import.meta.url).href)
  await page.waitForSelector('#hud:visible')
  await page.waitForFunction(() => window.gamePort?.districts().length === 5)
  await page.keyboard.press('F3')
  assert.equal(await page.locator('#debug,#debug-open,#enter-room,#room-login').count(), 0)
  assert.deepEqual(attempts, [])
  assert.deepEqual(errors, [])
  console.log('离线文件启动成功，五个区域就绪，无网络访问')
} finally {
  await browser.close()
}
