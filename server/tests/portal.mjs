import { preview } from 'vite'
import { chromium } from 'playwright'
import { fixture, identity } from './fixture.mjs'
import { buildSite } from '../ops/site.mjs'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import assert from 'node:assert/strict'
mkdirSync('.test-results', { recursive: true })
const tmp = await mkdtempDisposable(join(tmpdir(), 'fmm-site-'))
const guest = identity(2)
const game = await fixture([guest])
let page,
  server,
  browser,
  stopped = false
try {
  const duplicate = await promisify(execFile)(process.execPath, ['src/launch.mjs', '--no-browser'], {
    env: { ...process.env, PORT: String(game.port), FMM_DB: game.dbPath },
    timeout: 10000,
  })
  assert.match(duplicate.stdout, /本机联机已在运行/)
  const outDir = buildSite(game.base, join(tmp.path, 'web'))
  server = await preview({
    configFile: false,
    root: tmp.path,
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0 },
  })
  const site = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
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
  await page.click('#garden-link')
  await page.waitForSelector('#auth')
  assert.equal(page.context().pages().length, 1)
  assert.equal(page.url(), game.base + '/login?mode=online&from=solo')
  assert.equal(await page.evaluate(() => document.referrer), '')
  assert.equal(sockets, 0)
  assert.deepEqual(contacts, ['HEAD', 'GET'])
  await page.screenshot({ path: '.test-results/entry-login.png' })
  await page.click('#returnSolo')
  await checkSolo()
  assert.equal(page.url(), site)
  contacts.length = 0
  await page.keyboard.press('n')
  await page.waitForSelector('#auth')
  await page.fill('#account', guest.account)
  await page.fill('#password', guest.password)
  await page.click('#submit')
  await page.waitForSelector('#online:visible')
  assert.equal(await page.innerText('#name'), guest.nickname)
  assert.equal(sockets, 1)
  const parallel = await page.context().newPage()
  parallel.on('websocket', () => sockets++)
  const requests = []
  parallel.on('request', (r) => requests.push(new URL(r.url()).pathname))
  for (const path of ['/', '/login']) {
    await parallel.goto(game.base + path)
    await parallel.waitForSelector('#garden-link:visible')
    await parallel.keyboard.press('Tab')
    await parallel.waitForSelector('#garden-menu:visible')
    await parallel.keyboard.press('Escape')
    assert.equal(await parallel.locator('#auth,#online').count(), 0)
  }
  assert.deepEqual(requests, ['/', '/login'])
  assert.equal(sockets, 1)
  await parallel.close()
  await page.bringToFront()
  console.log(
    'A second tab with an active login cookie still starts solo and leaves the first session connected'
  )
  await page.click('#leave')
  await checkSolo()
  assert.equal(page.url(), site)
  assert.equal(
    (await page.context().cookies(game.base)).some((c) => c.name === 'fmm_local'),
    false
  )
  console.log(
    'Same-tab login, cancellation, N shortcut, WebSocket join, logout and return to original site verified'
  )
  contacts.length = 0
  await page.route(game.base + '/login', (r) => r.fulfill({ status: 200, body: 'other site' }), { times: 1 })
  await page.click('#garden-link')
  await page.waitForSelector('#garden-status:visible')
  assert.equal(page.url(), site)
  await page.route(game.base + '/login', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4600))
    await route.abort().catch(() => {})
  })
  const start = Date.now()
  await page.click('#garden-link')
  await page.waitForSelector('#garden-status:visible')
  assert.ok(Date.now() - start < 4500)
  assert.equal(await page.isEnabled('#garden-link'), true)
  await page.unroute(game.base + '/login')
  await page.keyboard.press('n')
  await page.waitForSelector('#auth')
  await page.keyboard.press('Escape')
  await checkSolo()
  assert.equal(page.url(), site)
  await game.close()
  stopped = true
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
  if (server) {
    const done = once(server.httpServer, 'close')
    server.httpServer.close()
    server.httpServer.closeAllConnections()
    await done
  }
  if (!stopped) await game.close()
  await tmp.remove()
}
