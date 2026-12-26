// Two independent players and an optional third inviter on a loopback server.
// Use only disposable test accounts.
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { launch, watch, output } from '../../tests/browser-support.mjs'
import { join } from 'node:path'
import { Decoder } from '../src/protocol/wire.ts'
import { decode } from '@msgpack/msgpack'

const { FMM_TEST_A, FMM_PASS_A, FMM_TEST_B, FMM_PASS_B, FMM_TEST_C, FMM_PASS_C, FMM_SITE } = process.env
assert(FMM_TEST_A && FMM_PASS_A && FMM_TEST_B && FMM_PASS_B && FMM_TEST_A !== FMM_TEST_B)
assert(FMM_SITE && ['localhost', '127.0.0.1'].includes(new URL(FMM_SITE).hostname))
const browser = await launch()
const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
const list = '#room-invites[open]',
  offer = '#room-offer:visible',
  direct = '.ice-invite:not([hidden]) [data-ice=yes]',
  hall = '#games-menu[open]'
const screen = (p, name) => p.screenshot({ path: join(output, 'room-invites-' + name + '.png') })
const see = async (p, selector) => {
  await p.bringToFront()
  await p.waitForSelector(selector)
}
const enter = async (account, password) => {
  const page = await ctx.newPage()
  page.setDefaultTimeout(16000)
  const errors = watch(page)
  const offers = [],
    replies = [],
    starts = []
  let me
  page.on('websocket', (ws) => {
    const decoder = new Decoder()
    ws.on('framesent', ({ payload }) => {
      if (payload[0] !== 0x60) return
      const m = decode(payload.subarray(1, -4))
      if ((m.type === 'roomInvite' && m.cmd.op === 'reply') || (m.type === 'snow' && m.cmd.op === 'answer'))
        replies.push(m.cmd)
    })
    ws.on('framereceived', ({ payload }) => {
      if (typeof payload === 'string') return // Vite HMR on the dev server
      const m = decoder.read(payload).value
      if (m?.type === 'welcome') me = m
      if (m?.type === 'roomInvite' && m.op === 'offer') offers.push(m)
      if (m?.type === 'snow' && m.op === 'invite') offers.push(m)
      if (m?.type === 'snow' && m.op === 'start') starts.push(m)
    })
  })
  await page.addInitScript(() => {
    for (const g of ['mahjong', 'doudizhu', 'property', 'snow'])
      localStorage.setItem('winter.guide.1.' + g, 'read')
  })
  await page.goto(FMM_SITE)
  await page.waitForSelector('#room-state[data-ready]')
  await page.fill('[name=account]', account)
  await page.fill('[name=password]', password)
  await page.click('#room-submit')
  await see(page, '#games-open')
  assert(me.roomInvites)
  return { page, errors, me, offers, replies, starts }
}
async function checkKeycap(page, selector, key) {
  const btn = page.locator(selector)
  assert.equal(await btn.getAttribute('aria-keyshortcuts'), key)
  assert.equal(await btn.locator('kbd').innerText(), key)
  assert((await btn.getAttribute('title')).includes(key))
  // Compare both rectangles in one frame, even while a new invitation
  // or the countdown moves the whole stack.
  const [button, cap] = await btn.evaluate((el) =>
    [el, el.querySelector('kbd')].map((node) => node.getBoundingClientRect().toJSON())
  )
  assert(cap.x > button.x + button.width / 2 && cap.x + cap.width <= button.x + button.width)
  assert(
    cap.y + cap.height / 2 > button.y + button.height / 2 && cap.y + cap.height <= button.y + button.height
  )
}
async function remap(page, reset = false) {
  await page.bringToFront()
  await page.keyboard.press('o')
  await page.click('#customize')
  const shortcut = '[data-bind=acceptInvite]'
  if (reset) await page.click('#bindings-reset')
  else {
    await page.click(shortcut)
    await page.keyboard.press('w')
    assert.match(await page.innerText('#bindings-status'), /已用于.*向前/)
    await page.keyboard.press('r')
    assert.match(await page.innerText('#bindings-status'), /已用于.*雪球/)
    await page.keyboard.press('F8')
  }
  const key = reset ? '0' : 'F8'
  assert.equal(await page.textContent(shortcut + ' kbd'), key)
  assert((await page.textContent('#room-help')).includes(key + '接受房间邀请或雪球约战'))
  await page.keyboard.press('x')
  await page.keyboard.press('x')
  await page.waitForSelector('#panel', { state: 'hidden' })
}
async function leave(p, game) {
  await p.bringToFront()
  if (await p.isVisible(list)) await p.keyboard.press('x')
  if (game === 'snow') {
    if (!(await p.isVisible('.ice-dialog'))) await p.keyboard.press('x')
    await p.click('[data-play=leave]')
  } else {
    await p.click('.mj.' + game + ' [data-mj=back]')
    await p.click('.mj.' + game + ' [data-mj=leave]')
  }
  await see(p, '#games-open')
  assert(!(await p.isVisible(list)) && !(await p.isVisible(offer)))
}
async function checkStale(b) {
  assert(FMM_PASS_C && ![FMM_TEST_A, FMM_TEST_B].includes(FMM_TEST_C))
  const c = await enter(FMM_TEST_C, FMM_PASS_C)
  const p = c.page,
    q = b.page
  await p.keyboard.press('r')
  await p.click('[data-ice=invite][data-id="' + b.me.id + '"]')
  await see(q, direct)
  await q.waitForSelector(direct, { state: 'hidden' })
  await q.keyboard.press('0')
  assert.equal(b.replies.length, 0)
  await p.bringToFront()
  await p.keyboard.press('x')
  await see(p, '#games-open')
  await p.keyboard.press('l')
  await p.click('.doudizhu [data-mj=create]')
  await p.click('.doudizhu [data-mj=build]')
  await p.click('.doudizhu [data-mj=invite]')
  const row = p.locator(list + ' li[data-id="' + b.me.id + '"]')
  await row.locator('[data-invite=send]').click()
  await see(q, offer)
  assert((await q.innerText(offer)).includes(c.me.name))
  await p.bringToFront()
  await wait(320)
  await row.locator('[data-invite=cancel]').click()
  await q.bringToFront()
  await q.waitForSelector(offer, { state: 'hidden' })
  await q.keyboard.press('0')
  assert.equal(b.replies.length, 0)
  assert.deepEqual(c.errors, [])
  await p.close()
  console.log('OK expired snow and withdrawn room offers do not accept')
}
try {
  const a = await enter(FMM_TEST_A, FMM_PASS_A)
  const b = await enter(FMM_TEST_B, FMM_PASS_B)
  const p = a.page,
    q = b.page
  const row = p.locator(list + ' li[data-id="' + b.me.id + '"]')
  if (FMM_TEST_C) await checkStale(b)
  for (const [game, other] of [
    ['mahjong', 'hall'],
    ['doudizhu', 'snow'],
    ['property', 'hall'],
    ['snow', 'mahjong'],
    ['duel', 'garden'],
  ]) {
    const snow = game === 'snow' || game === 'duel'
    const code = snow ? '.ice-details strong' : '.mj.' + game + ' .mj-code b'
    const invitation = snow ? '.ice-dialog [data-play=invite]' : '.mj.' + game + ' [data-mj=invite]'
    const holder = snow ? 'snow' : game
    await see(q, '#games-open')
    if (game === 'doudizhu') await remap(q)
    if (game === 'snow') await remap(q, true)
    const key = game === 'doudizhu' || game === 'property' ? 'F8' : '0'
    const before = b.replies.length
    if (other === 'hall') await q.click('#games-open')
    if (game === 'mahjong') await q.keyboard.down('0')
    if (other === 'snow') {
      await q.keyboard.press('r')
      await q.click('[data-mode=team]')
      await q.waitForSelector('[data-path=code]')
    }
    if (other === 'mahjong') {
      await q.keyboard.press('j')
      await q.click('.mahjong [data-mj=code]')
      await q.fill('#mj-code', '123')
    }
    await see(p, '#games-open')
    await p.click('#games-open')
    await p.click('.game-choice[data-game=' + holder + ']')
    if (snow) {
      await p.click('[data-mode=' + (game === 'duel' ? 'duel' : 'team') + ']')
      await p.click('[data-path=create]')
      if (game !== 'duel') await p.click('[data-team-size="2"]')
      await p.click('[data-rink="1"]')
      await p.click('[data-rounds="1"]')
      await p.click('[data-ice=create]')
      await p.waitForSelector('[data-play=nearby]:visible')
      await p.keyboard.press('x')
    } else {
      await p.click('.mj.' + game + ' [data-mj=create]')
      await p.click('.mj.' + game + ' [data-mj=build]')
    }
    await p.waitForSelector(invitation)
    const number = (await p.textContent(code)).match(/\d{6}/)[0]
    await p.click(invitation)
    await p.waitForSelector(list)
    if (other === 'mahjong') {
      await p.waitForSelector(list + ' .inv-summary b:not(:empty)')
      assert.equal(await row.count(), 0, 'do not interrupt room code input')
      await q.bringToFront()
      await q.keyboard.press('0')
      assert.equal(await q.inputValue('#mj-code'), '1230')
      await q.click('.mahjong .mj-join [data-mj=back]')
      await p.bringToFront()
    }
    await row.waitFor()
    await p.keyboard.press('x')
    assert.equal(await p.isVisible(list), false)
    assert(await p.isVisible(invitation))
    await p.click(invitation)
    await row.locator('[data-invite=send]').click()
    await row.locator('[data-invite=cancel]').waitFor()
    if (game === 'duel') {
      // The list can disappear before the joining player's first snapshot.
      await p.keyboard.press('x')
      await p.waitForSelector(list, { state: 'hidden' })
      assert(await p.isVisible('.ice-dialog'))
    }
    await see(q, offer)
    assert((await q.innerText(offer)).includes(a.me.name))
    assert((await q.innerText(offer)).includes(number))
    if (other === 'hall') assert(await q.isVisible(hall + ' ' + offer))
    const accept = '[data-invite=accept]'
    await checkKeycap(q, accept, key)
    if (game === 'mahjong') {
      // A held key from before the offer must not accept it on auto-repeat.
      await q.keyboard.down('0')
      await q.keyboard.up('0')
      assert(await q.isVisible(offer))
    }
    await q.keyboard.press(key === 'F8' ? '0' : 'F8')
    await q.keyboard.press('Shift+' + key)
    await q.keyboard.down('Control')
    await q.keyboard.press(key)
    await q.keyboard.up('Control')
    assert(await q.isVisible(offer))
    assert.equal(b.replies.length, before)
    await screen(q, game + '-offer')
    if (game === 'duel') await q.click(accept)
    else {
      await q.keyboard.down(key)
      await q.keyboard.down(key)
      await q.keyboard.up(key)
    }
    await q.waitForSelector(code)
    assert.deepEqual(b.replies.slice(before), [{ op: 'reply', token: b.offers.at(-1).token, yes: true }])
    assert.equal((await q.textContent(code)).match(/\d{6}/)[0], number)
    assert(!(await q.isVisible(offer)) && !(await q.isVisible(hall)))
    assert.equal(await q.locator('.mj:visible,.frost-game:visible').count(), 1)
    if (snow) {
      if (game === 'duel') {
        await p.waitForSelector(list, { state: 'hidden' })
        await p.waitForSelector('.ice-dialog', { state: 'hidden' })
      } else await q.waitForSelector('[data-play=nearby]:visible')
    } else if (game === 'property') {
      assert.equal(await q.locator('.property .st-seats > div:not(.free)').count(), 2)
      assert.equal(await q.locator('.property .st-seats > .ok').count(), 0)
    } else {
      assert.equal(await q.locator('.mj.' + game + ' .mj-seat:not(.empty)').count(), 2)
      assert.equal(await q.locator('.mj.' + game + ' .mj-seat.ok').count(), 0)
    }
    await leave(p, holder)
    await leave(q, holder)
    console.log('OK invited to', game, 'from', other, 'same code, single active UI, back to world')
    await wait(350)
  }
  // Challenge directly from the snow lobby, outside the numbered-room flow.
  await remap(q)
  await p.bringToFront()
  await p.keyboard.press('r')
  await p.click('[data-ice=invite][data-id="' + b.me.id + '"]')
  await see(q, direct)
  await checkKeycap(q, direct, 'F8')
  const before = b.replies.length
  await q.keyboard.press('0')
  assert(await q.isVisible(direct))
  await screen(q, 'direct-duel')
  await q.keyboard.press('F8')
  await see(q, '.ice-battle:not([hidden])')
  await see(p, '.ice-battle:not([hidden])')
  assert.deepEqual(b.replies.slice(before), [{ op: 'answer', key: b.offers.at(-1).key, yes: true }])
  assert.equal(a.starts.at(-1).key, b.starts.at(-1).key)
  console.log('OK direct snow duel via remapped key, matching invitation and match')
  assert.deepEqual(a.errors, [])
  assert.deepEqual(b.errors, [])
} catch (e) {
  for (const [i, p] of ctx.pages().entries()) await screen(p, 'failure' + i)
  throw e
} finally {
  await browser.close()
}
