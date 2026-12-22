import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { fixture, identity, hostess, enter, room } from './tests/fixture.mjs'
import { mkdirSync } from 'node:fs'

const dir = '.test-results'
mkdirSync(dir, { recursive: true })
const accounts = [hostess(), { ...identity(2), nickname: '小狐狸' }]
const server = await fixture(accounts)
const errors = []
let browser
try {
  browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    args: [
      '--enable-unsafe-swiftshader',
      '--disable-backgrounding-occluded-windows',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
    ],
  })
  async function page() {
    const p = await browser.newPage({ viewport: { width: 1080, height: 700 } })
    p.setDefaultTimeout(25000)
    p.on('pageerror', (err) => {
      errors.push(err.message)
      console.error(err.message)
    })
    return enter(p, server.site)
  }
  async function auth(p, user) {
    assert.equal(await p.locator('#register,#nickname').count(), 0)
    await p.fill('#account', user.account)
    await p.fill('#password', user.password)
    await p.click('#submit')
    await p.waitForSelector('#hud')
    assert.equal(await p.innerText('#name'), user.nickname)
  }
  let a = await page()
  await a.waitForTimeout(1300)
  await a.page().screenshot({ path: dir + '/login.png' })
  await auth(a, accounts[0])
  console.log('Provisioned account entered')
  const b = await page()
  await auth(b, accounts[1])
  for (const p of [a, b]) {
    await p.getByText('2 人在线').waitFor()
    await p.waitForSelector('.player-label')
    assert.equal(await p.innerText('#belt [data-item=sakura] b'), p === a ? '80' : '8')
    assert.equal(await p.locator('#suits button').count(), p === a ? 7 : 1)
  }
  await a.page().screenshot({ path: dir + '/pair.png' })
  await a.click('#openMap')
  await a.selectOption('#findPlayer', { label: accounts[1].nickname })
  await b.click('#editName')
  await b.waitForSelector('#nameDialog[open]')
  assert.equal(await b.inputValue('#displayName'), accounts[1].nickname)
  await b.page().keyboard.type('bGpemhrF2027')
  assert.equal(await b.isVisible('#backpack'), false)
  assert.equal(await b.isVisible('#gardenMap'), false)
  assert.equal(await b.isDisabled('#show'), false)
  await b.fill('#displayName', '7'.repeat(9))
  await b.click('#saveName')
  await b.getByText('昵称不能包含', { exact: false }).waitFor()
  await b.fill('#displayName', '芙芙')
  await b.page().keyboard.press('Enter')
  await b.locator('#nameError').filter({ hasText: '已有人使用' }).waitFor()
  await b.fill('#displayName', '霜月小熊')
  await b.page().screenshot({ path: dir + '/edit-name.png' })
  await b.click('#saveName')
  await b.locator('#name').filter({ hasText: '霜月小熊' }).waitFor()
  await a.waitForFunction(
    () => document.querySelector('#findPlayer').selectedOptions[0].textContent === '霜月小熊'
  )
  await a.waitForFunction(() => document.querySelector('.player-label').textContent === '霜月小熊')
  await a.getByText('霜月小熊 离你约', { exact: false }).waitFor()
  await a.click('#closeMap')
  await b.page().keyboard.press('n')
  await b.waitForSelector('#nameDialog[open]')
  await b.fill('#displayName', '取消修改')
  await b.page().keyboard.press('Escape')
  await b.waitForSelector('#nameDialog', { state: 'hidden' })
  assert.equal(await b.textContent('#name'), '霜月小熊')
  await b.page().screenshot({ path: dir + '/renamed.png' })
  console.log(
    'Display name, rejected duplicates, protected QQ number, keyboard isolation, player label and map verified'
  )
  for (const p of [a, b]) {
    assert.equal(await p.locator('#belt .slot:visible').count(), 7)
    assert.equal(await p.locator('#items button').count(), 14)
    assert.equal(await p.evaluate(() => !!(window.game || window.audio)), false)
  }
  await a.page().keyboard.press('q')
  await a.page().keyboard.press('1')
  await a.waitForSelector('#belt [data-item=willow][aria-pressed=true]')
  await a.page().screenshot({ path: dir + '/belt2.png' })
  for (const [i, [item, title, count]] of [
    ['willow', '鎏金垂柳', 4],
    ['frost', '六角冰花', 4],
    ['peony', '锦绣牡丹', 4],
    ['rosette', '双喜盘炮', 3],
    ['thunder', '步步高双响', 3],
    ['wheel', '流光风车', 2],
  ].entries()) {
    await a.page().keyboard.press(String(i + 1))
    await a.page().keyboard.press('r')
    await b.getByText('芙芙 使用了' + title).waitFor({ timeout: 5600 })
    await a.waitForFunction(
      ([item, n]) => document.querySelector('#belt [data-item=' + item + '] b').textContent === String(n),
      [item, count * 10 - 1]
    )
    assert.equal(await b.textContent('#belt [data-item=' + item + '] b'), String(count))
    await a.waitForTimeout(640)
  }
  console.log('Both pages of the belt and six new shared fireworks verified')
  await a.click('#more')
  await a.page().keyboard.press('1')
  await a.waitForSelector('#belt [data-item=sakura][aria-pressed=true]')
  await a.page().keyboard.press('h')
  await b.getByText('芙芙 向大家挥了挥手').waitFor()
  await b.page().keyboard.press('g')
  await b.waitForSelector('#gardenMap[open]')
  await b.selectOption('#findPlayer', { label: '芙芙' })
  await b.getByText('芙芙 离你约', { exact: false }).waitFor()
  await b.page().screenshot({ path: dir + '/map.png' })
  await b.click('#closeMap')
  await b.click('#bag')
  await b.page().screenshot({ path: dir + '/visitor.png' })
  await b.click('#closeBag')
  await a.click('#sound')
  assert.equal(await a.getAttribute('#sound', 'aria-pressed'), 'true')
  await a.click('#sound')
  await a.page().keyboard.press('Space')
  await a.waitForTimeout(1250)
  const observer = b.locator('.player-label')
  const before = await observer.boundingBox()
  await a.click('#bag')
  await a.click('#suits [data-item=bunny]')
  await b.getByText('芙芙 换上了月白雪兔').waitFor()
  await a.waitForSelector('#suits [data-item=bunny][aria-pressed=true]')
  await a.page().screenshot({ path: dir + '/bag.png' })
  await a.click('#closeBag')
  await a.click('#use')
  await a.waitForFunction(() => document.querySelector('#belt [data-item=sakura] b').textContent === '79')
  await b.getByText('芙芙 使用了樱心礼花').waitFor()
  assert.equal(await b.innerText('#belt [data-item=sakura] b'), '8')
  const direction = before.x > 540 ? 'a' : 'd'
  await a.page().keyboard.down(direction)
  await a.waitForTimeout(450)
  await a.page().keyboard.up(direction)
  await b.waitForFunction(
    (left) => Math.abs(document.querySelector('.player-label').getBoundingClientRect().left - left) > 7,
    before.x
  )
  console.log('Two players see each other, movement, dress, and firework without shared inventory')
  await b.page().screenshot({ path: dir + '/remote.png' })
  await b.click('#show')
  for (const p of [a, b]) await p.waitForSelector('#show:disabled')
  await a.page().screenshot({ path: dir + '/show.png' })
  const tab = a.page()
  await a.click('#leave')
  await tab.waitForSelector('#garden-session', { state: 'detached' })
  await tab.keyboard.press('n')
  a = await room(tab)
  await b.getByText('1 人在线').waitFor()
  await auth(a, accounts[0])
  assert.equal(await a.innerText('#belt [data-item=sakura] b'), '79')
  assert.equal(await a.getAttribute('#suits [data-item=bunny]', 'aria-pressed'), 'true')
  await a.waitForSelector('#show:disabled')
  await a.waitForFunction(() => document.querySelector('#showClock').hidden)
  await a.waitForTimeout(2000)
  await a.page().screenshot({ path: dir + '/finale.png' })
  assert.deepEqual(errors, [])
  console.log('Shared countdown, late join, restored outfit and remaining stock verified')
} finally {
  await browser?.close()
  await server.close()
}
