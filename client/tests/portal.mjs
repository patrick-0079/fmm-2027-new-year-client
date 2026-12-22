import { chromium } from 'playwright'
import { fixture, identity, room } from './fixture.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('.test-results', { recursive: true })
const guest = identity(2)
const game = await fixture([guest])
const { site } = game
let page, browser
try {
  browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    args: ['--enable-unsafe-swiftshader'],
  })
  const context = await browser.newContext({ viewport: { width: 1280, height: 780 } })
  page = await context.newPage()
  const errors = [],
    contacts = []
  page.setDefaultTimeout(15000)
  page.on('pageerror', (err) => errors.push(err.message))
  page.context().on('request', (r) => {
    if (r.url().startsWith(game.base + '/')) contacts.push(r.method())
  })

  let sockets = 0
  page.on('websocket', () => sockets++)
  async function checkSolo() {
    await page.waitForSelector('#hud:not([hidden]) #garden-link:visible')
    assert.equal(await page.locator('#auth').count(), 0)
    assert.equal(await page.isVisible('#bag'), true)
    assert.equal(await page.locator('#garden-link').getAttribute('aria-label'), '进入联机模式')
  }
  await page.goto(site)
  await checkSolo()
  await page.screenshot({ path: '.test-results/solo-front.png' })
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1024, 768],
    [960, 540],
    [800, 600],
    [768, 576],
    [640, 720],
    [591, 740],
    [540, 796],
    [461, 796],
    [460, 844],
    [390, 844],
    [355, 700],
  ]) {
    await page.setViewportSize({ width, height })
    await page.keyboard.press('v')
    await page.waitForTimeout(120)
    const conflicts = await page.evaluate(() => {
      const nodes = [
        ...document.querySelectorAll('#hud header button,#hud-tools button,#bell,#tip,#notice'),
      ].filter((b) => b.getClientRects().length)
      const target = document.querySelector('#garden-link').getBoundingClientRect()
      return nodes
        .filter((b) => {
          const r = b.getBoundingClientRect()
          if (b.id === 'garden-link')
            return (
              r.left < 0 ||
              r.right > innerWidth ||
              r.bottom > innerHeight ||
              b.scrollWidth > b.clientWidth + 1
            )
          return (
            r.left < target.right && r.right > target.left && r.top < target.bottom && r.bottom > target.top
          )
        })
        .map((b) => b.id)
    })
    if (conflicts.length || width === 768)
      await page.screenshot({ path: '.test-results/front-' + width + '.png' })
    assert.deepEqual(conflicts, [], 'Button overlap at ' + width + 'x' + height)
    await page.keyboard.press('Tab')
    await page.waitForSelector('#garden-menu:visible')
    assert.ok(
      await page.locator('#panel').evaluate((p) => p.scrollWidth <= p.clientWidth + 1),
      'menu overflow at ' + width + 'x' + height
    )
    await page.keyboard.press('Escape')
    await page.waitForSelector('#panel', { state: 'hidden' })
  }
  await page.setViewportSize({ width: 1280, height: 780 })
  await page.keyboard.press('b')
  await page.waitForSelector('#backpack:visible')
  await page.keyboard.press('n')
  assert.equal(await page.isVisible('#backpack'), true)
  await page.keyboard.press('Escape')
  await page.keyboard.press('j')
  await page.waitForSelector('#album:visible')
  await page.keyboard.press('n')
  assert.equal(await page.isVisible('#album'), true)
  await page.keyboard.press('Escape')
  assert.deepEqual(contacts, [])
  assert.equal(sockets, 0)
  console.log('Solo first with zero relay requests on boot, keyboard actions and settings in thirteen sizes')
  const original = await page.locator('#world').elementHandle()
  const length = await page.evaluate(() => history.length)
  await page.click('#garden-link')
  const login = await room(page)
  assert.equal(await login.evaluate(() => window.origin), game.front)
  assert.ok(await login.evaluate(() => document.activeElement.id === 'account'))
  assert.equal(page.context().pages().length, 1)
  assert.equal(page.url(), site)
  assert.equal(await page.evaluate(() => document.referrer), '')
  assert.equal(sockets, 0)
  assert.deepEqual(contacts, ['HEAD'])
  await page.screenshot({ path: '.test-results/entry-login.png' })
  // Provisioning policy is enforced by the server-side account tool. The
  // sign-in form also accepts previously issued eight-character credentials.
  const field = login.locator('#password')
  await field.pressSequentially('x'.repeat(7))
  assert.ok(await field.evaluate((el) => el.validity.tooShort))
  await field.pressSequentially('x')
  assert.ok(await field.evaluate((el) => el.checkValidity()))
  await login.click('#returnSolo')
  await page.waitForSelector('#garden-session', { state: 'detached' })
  await checkSolo()
  assert.equal(page.url(), site)
  contacts.length = 0
  await page.keyboard.press('n')
  const online = await room(page)
  await online.fill('#account', guest.account)
  await online.fill('#password', guest.password)
  await online.click('#submit')
  await online.waitForSelector('#online:visible')
  assert.equal(await online.innerText('#name'), guest.nickname)
  assert.equal(page.url(), site)
  assert.equal(sockets, 1)
  assert.deepEqual(contacts, ['HEAD', 'POST', 'POST', 'POST'])
  assert.deepEqual(await page.context().cookies(game.base), [])
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href]))
  assert.ok(!stored.includes(guest.account) && !stored.includes(guest.password))
  const parallel = await page.context().newPage()
  parallel.on('websocket', () => sockets++)
  await parallel.goto(site)
  await parallel.waitForSelector('#garden-link:visible')
  assert.equal(await parallel.locator('#garden-session').count(), 0)
  assert.equal(sockets, 1)
  await parallel.close()
  await page.bringToFront()
  console.log('Second tab starts solo without carrying credentials')
  const revoke = page.waitForResponse((r) => r.url() === game.base + '/api/logout')
  await online.click('#leave')
  await page.waitForSelector('#garden-session', { state: 'detached' })
  assert.ok((await revoke).ok())
  await checkSolo()
  assert.equal(page.url(), site)
  assert.equal(await page.evaluate(() => history.length), length)
  assert.ok(await original.evaluate((el) => el === document.querySelector('#world')))
  console.log(
    'In-page login, cancellation, WSS admission and logout leave URL, history and solo scene intact'
  )
  contacts.length = 0
  await page.route(game.base + '/api/login', (r) => r.fulfill({ status: 200, body: 'other site' }), {
    times: 1,
  })
  await page.click('#garden-link')
  await page.waitForSelector('#garden-status:visible')
  assert.equal(page.url(), site)
  await page.route(game.base + '/api/login', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4600))
    await route.abort().catch(() => {})
  })
  const start = Date.now()
  await page.click('#garden-link')
  await page.waitForSelector('#garden-status:visible')
  assert.ok(Date.now() - start < 4500)
  assert.equal(await page.isEnabled('#garden-link'), true)
  await page.unroute(game.base + '/api/login')
  await page.keyboard.press('n')
  await room(page)
  await page.keyboard.press('Escape')
  await checkSolo()
  assert.equal(page.url(), site)
  await game.stopBackend()
  contacts.length = 0
  await page.reload()
  await checkSolo()
  assert.deepEqual(contacts, [])
  await page.click('#menu')
  assert.deepEqual(contacts, [])
  await page.click('#garden-menu')
  await page.waitForSelector('#garden-menu-status:visible')
  await page.screenshot({ path: '.test-results/portal-offline.png' })
  await page.click('#resume')
  await page.click('#bag')
  await page.waitForSelector('#backpack:not([hidden])')
  assert.equal(page.url(), site)
  assert.deepEqual(errors, [])
  console.log('Timeout, retry, stopped server, old static frontend and working local backpack verified')
} catch (e) {
  if (page && !page.isClosed()) await page.screenshot({ path: '.test-results/portal-error.png' })
  throw e
} finally {
  await browser?.close()
  await game.close()
}
