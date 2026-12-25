// Run against two disposable local accounts. Use real turns and bills.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { launch, watch } from '../../tests/browser-support.mjs'
import { Decoder } from '../src/protocol/wire.ts'

const { FMM_SITE, FMM_API_ORIGIN, FMM_TEST_A, FMM_TEST_B, FMM_PASS_A } = process.env
for (const source of [FMM_SITE, FMM_API_ORIGIN]) assert.equal(new URL(source).hostname, '127.0.0.1')
assert(FMM_TEST_A && FMM_TEST_B && FMM_PASS_A && FMM_TEST_A !== FMM_TEST_B)
const output = process.env.FMM_SCREEN_DIR || 'artifacts/property-dialog'
await mkdir(output, { recursive: true })
const browser = await launch()
const clients = []
const failures = []
const dialog = '.property .st-dialog'
const tool = (action) => '.property [data-mj="' + action + '"]'
async function until(test, label, ms = 16000) {
  const stop = Date.now() + ms
  while (!test()) {
    if (Date.now() >= stop) throw Error('Timeout waiting for ' + label)
    await delay(40)
  }
}
async function login(account, watchOnly) {
  const page = await browser.newPage({ viewport: { width: 960, height: 460 } })
  const c = { page, watchOnly, errors: watch(page), kind: watchOnly ? 'spectator' : 'player' }
  clients.push(c)
  page.setDefaultTimeout(20000)
  await page.addInitScript(() => localStorage.setItem('winter.guide.1.property', 'read'))
  page.on('websocket', (ws) => {
    if (new URL(ws.url()).pathname !== '/ws') return
    assert.equal(new URL(ws.url()).host, new URL(FMM_API_ORIGIN).host)
    const d = new Decoder()
    ws.on('framereceived', ({ payload }) => {
      const m = d.read(payload).value
      if (m?.type === 'property' && m.op === 'table') {
        c.table = m
        c.play = m.play
      }
    })
  })
  await page.goto(FMM_SITE)
  await page.waitForSelector('#room-state[data-ready]')
  await page.fill('[name=account]', account)
  await page.fill('[name=password]', FMM_PASS_A)
  await page.click('#room-submit')
  await page.click('#games-open')
  await page.click('#games-menu [data-game=property]')
  await page.waitForSelector(tool('create'))
  return c
}
async function start() {
  const host = await login(FMM_TEST_A, false)
  const guest = await login(FMM_TEST_B, true)
  const p = host.page,
    q = guest.page
  await p.bringToFront()
  await p.click(tool('create'))
  for (const [key, value] of [
    ['map', 'town'],
    ['seats', 6],
    ['fill', true],
  ]) {
    await p.click('.property [data-option=' + key + '][data-value="' + value + '"]')
  }
  await p.click(tool('build'))
  await p.click(tool('ready'))
  await p.waitForSelector('.st-person')
  await p.waitForSelector('.property .st-roll', { timeout: 60000 })
  const previous = host.play.motion.seq
  await p.click(tool('scores'))
  await p.keyboard.press('1')
  assert(await p.isVisible(dialog + '[open][data-panel=scores]'))
  await p.keyboard.press('x')
  await p.keyboard.press('Space')
  await until(
    () =>
      host.play.motion.seq !== previous &&
      host.play.motion.who === host.table.self &&
      host.play.motion.dice.length,
    'manual roll',
    4000
  )
  console.log('manual roll accepted', host.play.motion.dice)
  await p.click(tool('settings'))
  const auto = await p.waitForSelector(dialog + ' [data-option=auto]')
  await auto.click()
  await p.waitForSelector(dialog + ' [data-option=auto][aria-checked=true]')
  assert(await auto.evaluate((el) => el === document.activeElement))
  await p.keyboard.press('x')
  await nextTurn(host)
  const slot = p.locator(dialog + '[open][data-panel=slot], .property .st-aim')
  const step = host.play.step
  await p.keyboard.press('1')
  await slot.waitFor({ timeout: 2000 })
  await slot.waitFor({ state: 'hidden' })
  assert(host.play.step > step, 'stale action closes on the next step')
  console.log('card panel expired', step, host.play.step)
  await q.bringToFront()
  await q.click(tool('code'))
  await q.fill('#st-number', String(host.table.code))
  await q.click('.property [data-arc=code]')
  await q.waitForSelector('.st-person')
  assert.equal(guest.table.watch, true)
  for (const c of clients) {
    await c.page.bringToFront()
    await c.page.waitForSelector('.st-preparing', { state: 'hidden' })
    await c.page.click(tool('overview'))
  }
  await delay(550)
}
async function nextTurn(c) {
  const { turn, step } = c.play
  await until(() => c.play?.turn !== turn && c.play?.step > step, 'next turn')
  await c.page.waitForTimeout(220)
}
function check(c, ok, label) {
  if (!ok) failures.push(c.kind + ' ' + label)
}
async function shot(c, name) {
  await c.page.screenshot({ path: join(output, c.kind + '-' + name + '.png') })
}
async function inspect(c) {
  const p = c.page
  await p.bringToFront()
  // Ask the live scene for its hover target, then click through the browser.
  const at = await p.evaluate(() => {
    const surface = document.querySelector('.st-surface')
    const hover = surface.querySelector('.st-hover')
    for (let y = innerHeight * 0.2; y < innerHeight * 0.78; y += 12) {
      for (let x = innerWidth * 0.24; x < innerWidth * 0.74; x += 13) {
        if (document.elementFromPoint(x, y) !== surface) continue
        surface.dispatchEvent(
          new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse' })
        )
        if (!hover.hidden && hover.textContent.endsWith('街')) return { x, y }
      }
    }
  })
  assert(at, 'visible property required')
  await p.mouse.click(at.x, at.y)
  const tile = p.locator(dialog + '[open][data-panel=tile]')
  const title = await tile.locator('small').first().textContent({ timeout: 2500 })
  const close = await tile.locator('[data-mj=close]').elementHandle()
  await nextTurn(c)
  await shot(c, 'tile')
  const stayed = await tile.isVisible()
  check(c, stayed, 'tile closed when turn changed')
  if (stayed) {
    assert.equal(await tile.locator('small').first().textContent(), title)
    check(c, await close.evaluate((el) => el === document.activeElement), 'lost tile close focus')
    await p.keyboard.press('x')
    assert(!(await tile.isVisible()))
  }
  assert(await p.isVisible('.property[data-view=board]'))
}
async function bills(c) {
  const p = c.page
  await p.bringToFront()
  const opener = await p.waitForSelector(tool('scores'))
  const startRound = c.play.round
  await opener.click()
  const box = p.locator(dialog + '[open][data-panel=scores]')
  await box.locator('details.st-bill summary').first().waitFor({ timeout: 180000 })
  await p.setViewportSize({ width: 620, height: 270 })
  const summary = box.locator('details.st-bill summary').first()
  const node = await summary.elementHandle()
  await node.click()
  const scroll = await box.evaluate((el) => {
    el.scrollTop = el.scrollHeight
    return el.scrollTop
  })
  assert(scroll > 0, 'the compact viewport must test nonzero scrolling')
  await nextTurn(c)
  await shot(c, 'bills')
  check(c, await node.evaluate((s) => s.isConnected && s.parentElement.open), 'bill lost expansion')
  check(c, await node.evaluate((s) => s === document.activeElement), 'bill lost focus')
  check(c, await box.evaluate((el, y) => Math.abs(el.scrollTop - y) < 2, scroll), 'lost scroll')
  const values = await box.locator('.st-standing > b, .st-funds > span').allTextContents()
  assert.deepEqual(
    values,
    c.play.players
      .map((v) => v.assets)
      .sort((x, y) => y - x)
      .map((v) => v.toLocaleString('zh-CN'))
  )
  if (c.watchOnly) {
    assert.equal(
      await box.locator('.st-all-hands [data-turn=true]').getAttribute('data-dealt'),
      String(c.play.actor)
    )
    assert.equal(await box.locator('.st-show-cards .st-held').count(), c.play.visibleHands.flat().length)
  }
  if (await node.evaluate((s) => s.isConnected && s.parentElement.open)) {
    await node.click()
    await nextTurn(c)
    assert(await node.evaluate((s) => s.isConnected && !s.parentElement.open))
  }
  if (!c.watchOnly) await until(() => c.play.round > startRound, 'next round', 60000)
  assert.equal(await p.locator('.property .st-area small').textContent(), `第 ${c.play.round} 轮`)
  await box.locator('[data-mj=close]').click()
  assert(await opener.evaluate((el) => el === document.activeElement))
  await p.setViewportSize({ width: 960, height: 460 })
  await p.keyboard.down('Tab')
  await box.waitFor()
  await p.keyboard.up('Tab')
  await box.waitFor({ state: 'hidden' })
  if (c.watchOnly) assert.equal(await p.locator('.property .st-command button').count(), 0)
  assert.deepEqual(c.errors, [])
  console.log(c.kind, 'bill scroll offset', scroll, 'step', c.play.step)
}
try {
  await start()
  for (const c of clients) await inspect(c)
  for (const c of clients) await bills(c)
  assert.deepEqual(failures, [])
  console.log('OK property dialogs, player and spectator across real turns')
} catch (e) {
  console.error(failures)
  for (const c of clients) await shot(c, 'error').catch(() => {})
  throw e
} finally {
  await browser.close()
}
