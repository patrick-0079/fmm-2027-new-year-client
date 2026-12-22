import { chromium } from 'playwright'
import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { fixture, identity, joinGame, next } from './fixture.mjs'
import { groups } from '../client/seats.ts'

const users = Array.from({ length: 4 }, (_, i) => identity(124 + i))
const game = await fixture(users)
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  args: [
    '--enable-unsafe-swiftshader',
    '--disable-backgrounding-occluded-windows',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
  ],
})
const pages = [],
  errors = []
const bed = groups.find((g) => g.anchor.id === 'bed').anchor
mkdirSync('.test-results', { recursive: true })
async function visitor(user, n, target = 'bed', spot) {
  const [x, y, z, yaw] = spot ?? [bed.x + (n === 3 ? 1.43 : 0.86), bed.y - 0.889, bed.z, 1.571]
  // Place a local test client at the bed with a normal pose message, then
  // use its reconnect cookie in a real browser. No debug route or game patch.
  const bot = await joinGame(game.base, user)
  const received = next(bot.ws, 'pong')
  bot.ws.send(JSON.stringify({ type: 'pose', x, y, z, yaw, grounded: true, crouching: false }))
  bot.ws.send(JSON.stringify({ type: 'ping', sent: 1 }))
  await received
  const gone = once(bot.ws, 'close')
  bot.ws.close()
  await gone
  const page = await browser.newPage({ viewport: { width: 1040, height: 680 } })
  page.setDefaultTimeout(18000)
  page.on('pageerror', (e) => errors.push(e.message))
  pages.push(page)
  const [name, value] = bot.cookie.split('=')
  await page.context().addCookies([{ name, value, url: game.base, httpOnly: true, sameSite: 'Strict' }])
  await page.goto(game.base + '/index.html')
  await page.waitForSelector('#hud')
  if (target === 'snow1') await page.waitForSelector('#spot:not([hidden])')
  else await page.waitForSelector('#sit[data-target="' + target + '"]')
  return page
}
const check = (p, title, count) =>
  p.waitForFunction(
    ([title, count]) =>
      document.getElementById('seatLabel').textContent === title &&
      document.getElementById('seatCount').textContent === count,
    [title, count]
  )
try {
  const first = await Promise.all(users.slice(0, 3).map((user, i) => visitor(user, i)))
  await Promise.all(first.map((p) => p.keyboard.press('e')))
  await Promise.all(first.map((p) => check(p, '起身', '3/3')))
  console.log('Three concurrent contenders found separate bed positions')
  const observer = await visitor(users[3], 3)
  await check(observer, '已坐满', '3/3')
  assert.equal(await observer.isDisabled('#sit'), true)
  await observer.keyboard.press('e')
  await observer.getByText('这里已经坐满啦').waitFor()
  await first[0].screenshot({ path: '.test-results/seated-bed.png' })
  await observer.keyboard.press('v')
  await observer.mouse.move(462, 343)
  await observer.mouse.down()
  await observer.mouse.move(462, 387, { steps: 4 })
  await observer.mouse.up()
  await observer.waitForTimeout(620)
  await observer.screenshot({ path: '.test-results/full-bed.png' })
  await first[0].click('#use')
  await first[0].getByText('先起身再使用吧').waitFor()
  assert.equal(await first[0].innerText('#belt [data-item=sakura] b'), '8')
  const photographer = first[0]
  const uploads = []
  photographer.on('request', (r) => {
    if (r.method() === 'POST') uploads.push(r.url())
  })
  await photographer.keyboard.press('p')
  await photographer.waitForSelector('#selfie:not([hidden])')
  await photographer.keyboard.press('t')
  await photographer.waitForSelector('#selfie[aria-pressed=true]')
  await photographer.waitForTimeout(450)
  await photographer.keyboard.press('p')
  await photographer.waitForSelector('#photo[open]')
  await photographer.waitForFunction(() => document.querySelector('#previewPhoto').naturalWidth > 300)
  assert.match(await photographer.getAttribute('#previewPhoto', 'src'), /^blob:/)
  await photographer.screenshot({ path: '.test-results/bed-photo.png' })
  const [file] = await Promise.all([photographer.waitForEvent('download'), photographer.click('#savePhoto')])
  assert.match(file.suggestedFilename(), /^跨年合影-.*\.png$/)
  await file.saveAs('.test-results/group.png')
  await photographer.click('#closePhoto')
  await photographer.waitForFunction(() => !document.getElementById('previewPhoto').hasAttribute('src'))
  assert.deepEqual(uploads, [])
  await check(photographer, '起身', '3/3')
  console.log('A seated selfie can be saved locally and keeps the three seats occupied')
  await first[0].keyboard.press('e')
  await check(observer, '坐在床边', '2/3')
  const contenders = [first[0], observer]
  await Promise.all(contenders.map((p) => check(p, '坐在床边', '2/3')))
  await Promise.all(contenders.map((p) => p.keyboard.press('e')))
  await Promise.all(
    contenders.map((p) =>
      p.waitForFunction(
        () =>
          ['起身', '已坐满'].includes(document.getElementById('seatLabel').textContent) &&
          document.getElementById('seatCount').textContent === '3/3'
      )
    )
  )
  const titles = await Promise.all(contenders.map((p) => p.innerText('#seatLabel')))
  assert.deepEqual(titles.slice().sort(), ['起身', '已坐满'].sort())
  await Promise.all(first.slice(1).map((p) => check(p, '起身', '3/3')))
  await contenders[titles.indexOf('起身')].keyboard.press('Space')
  await Promise.all(contenders.map((p) => check(p, '坐在床边', '2/3')))
  await observer.waitForTimeout(1150)
  await observer.click('#sit')
  await check(observer, '起身', '3/3')
  await check(first[0], '已坐满', '3/3')
  console.log('Exactly one winner for the last bed slot, jump release and observer counts verified')
  await first[1].context().close()
  await check(first[0], '坐在床边', '2/3')
  await observer.keyboard.down('d')
  await check(first[0], '坐在床边', '1/3')
  await observer.keyboard.up('d')
  await Promise.all(pages.filter((p) => !p.isClosed()).map((p) => p.context().close()))
  for (const [id, spot] of [
    ['benchSofa', [1.784, 1.12, -19.971, -1.571]],
    ['benchwest', [-11.872, 0, 1.826, 0.72]],
    ['benchDesk', [-5.919, 1.12, -17.437, 0]],
    ['benchTeaGarden-1', [-11.604, 0, -8.216, 0]],
    ['seat0-0', [9.218, 0.4, -1.753, -0.49]],
  ]) {
    const slots = groups.find((g) => g.anchor.id === id).slots.length
    const group = await Promise.all(users.slice(0, slots).map((u, n) => visitor(u, n, id, spot)))
    await Promise.all(group.map((p) => p.click('#sit')))
    await Promise.all(group.map((p) => check(p, '起身', slots + '/' + slots)))
    await group[0].waitForTimeout(450)
    await group[0].screenshot({ path: '.test-results/seated-' + id + '.png' })
    await Promise.all(group.map((p) => p.context().close()))
    console.log(id, slots, 'seated')
  }
  const snow = await visitor(users[0], 0, 'snow1', [-6.228, 0, 7.56, 0])
  const witness = await joinGame(game.base, users[1])
  const gesture = next(witness.ws, 'wave', (m) => m.gesture?.target === 'snow1')
  await snow.keyboard.press('e')
  await gesture
  await snow.getByText('围巾换成了', { exact: false }).waitFor()
  witness.ws.close()
  console.log('Local snowman interaction and relay to another player verified')
  assert.deepEqual(errors, [])
  console.log('Late join, full bed, no stock use, stand, reoccupy, leave and movement release verified')
} catch (e) {
  for (const [i, p] of pages.entries()) {
    if (p.isClosed()) continue
    console.log('visitor', i, await p.locator('#sit').textContent(), await p.innerText('#state'), errors)
    await p.screenshot({ path: '.test-results/seat-error-' + i + '.png' })
  }
  throw e
} finally {
  await browser.close()
  await game.close()
}
