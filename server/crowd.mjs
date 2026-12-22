import { chromium } from 'playwright'
import { randomUUID } from 'node:crypto'
import { fixture, joinGame, identity, origin } from './tests/fixture.mjs'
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(base + '/login?mode=online')
  await page.fill('#account', users[0].account)
  await page.fill('#password', users[0].password)
  await page.click('#submit')
  await page.waitForSelector('#hud')
  for (let i = 1; i < 100; i += 3) {
    await Promise.all(
      Array.from({ length: 3 }, async (_, k) => {
        players.push(await joinGame(base, users[i + k]))
      })
    )
  }
  await page.getByText('100 人在线').waitFor()
  await page.waitForTimeout(1000)
  assert.equal(await page.locator('[data-player]').count(), 99)
  await page.screenshot({ path: '.test-results/crowd.png' })
  await page.click('#show')
  await page.waitForSelector('#show:disabled')
  await page.mouse.move(770, 515)
  await page.mouse.down()
  await page.mouse.move(770, 443, { steps: 4 })
  await page.mouse.up()
  await page.waitForFunction(() => document.getElementById('showClock').textContent === '3')
  for (const p of players) p.ws.send(JSON.stringify({ type: 'use', item: 'sakura', key: randomUUID() }))
  await page.click('#use')
  await page.waitForFunction(() => document.querySelector('#belt [data-item=sakura] b').textContent === '7')
  await page.waitForTimeout(4400)
  await page.screenshot({ path: '.test-results/crowd-night.png' })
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
