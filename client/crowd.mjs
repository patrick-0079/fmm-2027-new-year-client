import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { fixture, joinGame, identity, origin, enter } from './tests/fixture.mjs'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const players = []
const users = Array.from({ length: 100 }, (_, i) => identity(i))
const server = await fixture(users, 100)
const base = origin(server.port)
const errors = []
let browser
try {
  mkdirSync('.test-results', { recursive: true })
  browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    args: ['--enable-unsafe-swiftshader'],
  })
  const tab = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  tab.on('pageerror', (e) => errors.push(e.message))
  const page = await enter(tab, server.site)
  await page.fill('#account', users[0].account)
  await page.fill('#password', users[0].password)
  await page.click('#submit')
  await page.waitForSelector('#hud')
  for (let i = 1; i < 100; i += 3) {
    await Promise.all(
      Array.from({ length: 3 }, async (_, k) => {
        players.push(await joinGame(base, users[i + k], server.front))
      })
    )
  }
  await page.getByText('100 人在线').waitFor()
  await page.waitForTimeout(1000)
  assert.equal(await page.locator('[data-player]').count(), 99)
  await tab.screenshot({ path: '.test-results/crowd.png' })
  await page.click('#show')
  await page.waitForSelector('#show:disabled')
  await tab.mouse.move(770, 515)
  await tab.mouse.down()
  await tab.mouse.move(770, 443, { steps: 4 })
  await tab.mouse.up()
  await page.waitForFunction(() => document.getElementById('showClock').textContent === '3')
  for (const p of players) p.ws.send(JSON.stringify({ type: 'use', item: 'sakura', key: randomUUID() }))
  await page.click('#use')
  await page.waitForFunction(() => document.querySelector('#belt [data-item=sakura] b').textContent === '7')
  await page.waitForTimeout(4400)
  await tab.screenshot({ path: '.test-results/crowd-night.png' })
  assert.equal(server.stats().online, 100)
  assert.deepEqual(errors, [])
  console.log(
    '100 in the garden with one browser, 99 bots, shared rehearsal and 100 fireworks',
    server.stats()
  )
} finally {
  for (const p of players) p.ws.terminate()
  await browser?.close()
  await server.close()
}
