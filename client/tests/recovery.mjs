import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { strict as assert } from 'node:assert'
import { fixture, identity, room } from './fixture.mjs'

const user = identity(36)
const game = await fixture([user])
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
mkdirSync('.test-results', { recursive: true })
try {
  const tab = await browser.newPage({
    viewport: { width: 1024, height: 768 },
    screen: { width: 1024, height: 768 },
    hasTouch: true,
    isMobile: true,
  })
  tab.setDefaultTimeout(18000)
  let tickets = 0,
    sockets = 0,
    mute = false
  const poses = [],
    errors = []
  tab.on('pageerror', (err) => errors.push(err.message))
  await tab.route('**/api/ticket', async (route) => {
    if (++tickets === 2) await delay(1200)
    await route.continue()
  })
  await tab.routeWebSocket('**/ws', (client) => {
    const n = ++sockets
    const server = client.connectToServer()
    client.onMessage((data) => {
      const message = JSON.parse(data.toString())
      if (message.type === 'pose') poses.push(message)
      server.send(data)
    })
    server.onMessage((data) => {
      if (!mute || n > 1) client.send(data)
    })
  })
  await tab.goto(game.site)
  await tab.tap('#garden-link')
  const page = await room(tab)
  await page.fill('#account', user.account)
  await page.fill('#password', user.password)
  await page.tap('#submit')
  await page.waitForSelector('#pad')
  await page.tap('#use')
  await page.waitForFunction(() => document.querySelector('#belt [data-item=sakura] b').textContent === '7')
  await page.tap('#crouch')
  await page.waitForTimeout(530)
  await page.tap('#crouch')
  await page.tap('#jump')
  await page.waitForTimeout(1150)
  const bounds = await page.locator('#pad').boundingBox()
  await tab.mouse.move(bounds.x + bounds.width / 2, bounds.y + 20)
  await tab.mouse.down()
  await page.waitForTimeout(670)
  await tab.mouse.up()
  await page.waitForTimeout(420)
  assert.ok(poses.some((p) => p.crouching))
  assert.ok(poses.some((p) => !p.grounded))
  assert.ok(poses[0].z - poses.at(-1).z > 0.28)
  await tab.screenshot({ path: '.test-results/tablet.png' })
  console.log('Tablet controls sent run, crouch and jump poses')
  mute = true
  await page.waitForSelector('#solo:visible')
  assert.ok((await page.innerText('#state')).includes('重连'))
  await page.waitForSelector('#hud')
  assert.equal(await page.innerText('#belt [data-item=sakura] b'), '7')
  assert.equal(sockets, 2)
  assert.equal(tickets, 2)
  assert.deepEqual(errors, [])
  console.log('Silent connection recovered through one replacement ticket without replenishing stock')
} finally {
  await browser.close()
  await game.close()
}
