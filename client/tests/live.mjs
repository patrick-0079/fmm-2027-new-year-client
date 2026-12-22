// Public checks are read-only. No real player's account is needed.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { sites } from '../../scripts/pack-policy.ts'

const origin = process.argv[2] || process.env.FMM_API_ORIGIN
assert.ok(
  origin && new URL(origin).origin === origin && origin.startsWith('https://'),
  '请提供 HTTPS API 源地址'
)
mkdirSync('.test-results', { recursive: true })
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  args: ['--enable-unsafe-swiftshader', '--no-proxy-server'],
})
try {
  for (const channel of ['main', 'preview']) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    const errors = [],
      contacts = [],
      navigations = []
    page.setDefaultTimeout(30000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' && /content security policy/i.test(m.text())) errors.push(m.text())
    })
    page.on('websocket', (s) => contacts.push(s.url()))
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations.push(f.url())
    })
    page.on('request', (r) => {
      if (new URL(r.url()).origin === origin) contacts.push(r.method() + ' ' + r.url())
    })
    const site = sites[channel] + '/'
    const res = await page.goto(site, { waitUntil: 'domcontentloaded' })
    assert.equal(res.status(), 200)
    assert.equal(res.headers()['x-robots-tag']?.includes('noindex') ?? false, channel === 'preview')
    await page.waitForSelector('#hud:visible')
    assert.equal(await page.locator('#garden-link').count(), channel === 'preview' ? 1 : 0)
    assert.deepEqual(contacts, [])
    if (channel === 'preview') {
      assert.equal(await page.locator('script[data-garden]').getAttribute('data-garden'), origin)
      const original = await page.locator('#world').elementHandle()
      await page.screenshot({ path: '.test-results/public-solo.png' })
      await page.click('#garden-link')
      const login = page.frameLocator('iframe[name="garden"]')
      await login.locator('#auth').waitFor()
      assert.equal(await login.locator('#serverType').innerText(), '加密连接')
      assert.equal(await login.locator('#password').getAttribute('type'), 'password')
      assert.deepEqual(contacts, ['HEAD ' + origin + '/api/login'])
      await page.screenshot({ path: '.test-results/public-login.png' })
      await login.locator('#returnSolo').click()
      await page.waitForSelector('#garden-session', { state: 'detached' })
      assert.ok(await original.evaluate((el) => el === document.querySelector('#world')))
      await page.click('#menu')
      await page.click('#garden-menu')
      await login.locator('#account').waitFor()
      await page.keyboard.press('Escape')
      await page.waitForSelector('#garden-session', { state: 'detached' })
      await page.click('#resume')
    }
    await page.keyboard.press('b')
    await page.waitForSelector('#backpack:visible')
    assert.deepEqual(errors, [])
    assert.deepEqual(navigations, [site])
    assert.equal(page.context().pages().length, 1)
    console.log(channel, 'solo, entry policy and unchanged URL verified, API requests', contacts.length)
    await page.close()
  }
} finally {
  await browser.close()
}
