import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { fixture, hostess, room } from './fixture.mjs'
mkdirSync('.test-results', { recursive: true })
const user = hostess()
const game = await fixture([user])
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 780 } })
  const errors = [],
    requests = []
  p.on('pageerror', (error) => {
    errors.push(error.message)
    console.error(error.message)
  })
  // Solo may still stream its own zone packs or start blob workers. Returning
  // must not fetch another document, game script, artwork or stylesheet.
  p.on('request', (req) => {
    const url = new URL(req.url())
    if (url.protocol !== 'blob:' && !url.pathname.startsWith('/packs/')) requests.push(url.pathname)
  })
  p.setDefaultTimeout(16000)
  await p.goto(game.site)
  await p.waitForSelector('#garden-link')
  assert.deepEqual(
    requests.filter((x) => x.startsWith('/api')),
    []
  )
  const original = await p.locator('#world').elementHandle()
  await p.evaluate(() =>
    localStorage.setItem(
      'fufu2027.inventory',
      JSON.stringify({ suit: 'forest', selected: 2, slots: [null, 'sakura', 'camera'] })
    )
  )
  await p.click('#garden-link')
  const online = await room(p)
  await online.fill('#account', user.account)
  await online.fill('#password', user.password)
  await online.click('#submit')
  await online.waitForSelector('#hud')
  assert.equal(await online.innerText('#belt [data-item=sakura] b'), '80')
  await online.click('#use')
  await online.waitForFunction(
    () => document.querySelector('#belt [data-item=sakura] b').textContent === '79'
  )
  await game.stopBackend()
  await online.waitForSelector('#solo')
  await p.screenshot({ path: '.test-results/disconnected.png' })
  requests.length = 0
  await online.click('#solo')
  await p.waitForSelector('#garden-session', { state: 'detached' })
  await p.waitForSelector('#hud')
  assert.ok(await original.evaluate((el) => el === document.querySelector('#world')))
  assert.deepEqual(
    await p.evaluate(() => {
      const { suit, selected, slots } = JSON.parse(localStorage.getItem('fufu2027.inventory'))
      return [suit, selected, slots[2]]
    }),
    ['forest', 2, 'camera']
  )
  assert.equal(p.url(), game.site)
  assert.deepEqual(
    requests.filter((path) => !path.startsWith('/api/')),
    []
  )
  await p.click('#garden-link')
  await p.waitForSelector('#garden-status:visible')
  assert.equal(await p.isVisible('#hud'), true)
  requests.length = 0
  await p.keyboard.down('w')
  await p.waitForTimeout(650)
  await p.keyboard.up('w')
  await p.keyboard.press('b')
  await p.waitForSelector('#backpack:not([hidden])')
  await p.screenshot({ path: '.test-results/offline-bag.png' })
  await p.click('#back')
  await p.click('#map')
  await p.waitForSelector('#map-page:not([hidden])')
  await p.click('#map-close')
  await p.waitForTimeout(1550)
  assert.deepEqual(
    requests.filter((path) => !path.startsWith('/api/')),
    []
  )
  assert.deepEqual(errors, [])
  console.log(
    'Server stopped, full solo UI, local inventory, movement, bag, map, no navigation or new client downloads'
  )
} finally {
  await browser.close()
  await game.close()
}
