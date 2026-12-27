import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const shown = async (page, selector) => page.waitForSelector(selector, { state: 'visible', timeout: 35000 })
export async function shot(page, name) {
  const dir = process.env.FMM_SCREEN_DIR || 'artifacts/app'
  await mkdir(dir, { recursive: true })
  await page.screenshot({ path: join(dir, name + '.png'), timeout: 20000 })
}
export async function getHome(page) {
  await shown(page, '#choose-solo')
  await shown(page, '#choose-online')
  assert(await page.isHidden('#hud'))
}
export async function returnHome(page) {
  if (await page.isVisible('#menu')) await page.click('#menu')
  else await page.keyboard.press('o')
  await page.click('#return-home')
  await page.click('#confirm-yes')
  await getHome(page)
}
export async function takePhoto(page) {
  if (!(await page.isVisible('#equip-camera'))) await page.click('#more-tools')
  await page.click('#equip-camera')
  await page.click('#shutter')
  await page.waitForFunction(() => document.querySelector('#last-shot img').naturalWidth > 0)
  assert.match(await page.innerText('#last-shot'), /已存入/)
  const dimensions = await page
    .locator('#last-shot img')
    .evaluate((image) => [image.naturalWidth, image.naturalHeight])
  await page.click('#last-shot')
  await page.waitForSelector('#remove-photo:enabled')
  assert.match(await page.innerText('#photo-message'), /删除只移除游戏内副本/)
  await page.click('#back')
  return dimensions
}
export async function addServer(page, target, label) {
  await shown(page, '#add-server:visible, #server-form:visible')
  if (await page.isVisible('#add-server')) await page.click('#add-server')
  await page.fill('#server-form [name=name]', label)
  await page.fill('#server-form [name=origin]', target)
  await page.click('#server-form button')
  await shown(page, '#welcome-panel:not([inert])')
}
export async function enter(page, name, pass, remember = false) {
  await shown(page, '#room-state[data-ready]')
  await page.fill('[name=account]', name)
  await page.fill('[name=password]', pass)
  await page.setChecked('#room-remember', remember)
  await page.click('#room-submit')
  // Compact displays deliberately hide the nickname after authentication.
  await page.waitForSelector('#room-identity strong:not(:empty)', { state: 'attached', timeout: 35000 })
  await page.waitForSelector('#room-dialog', { state: 'hidden' })
  await shown(page, '#hud')
}
export async function choose(page, label) {
  if (await page.isVisible('#choose-online')) await page.click('#choose-online')
  const entry = page.locator('.welcome-primary').filter({ hasText: label })
  await entry.click()
}
export async function accountCount(page) {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('fmm-device-accounts')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          const count = db.transaction('accounts').objectStore('accounts').count()
          count.onsuccess = () => resolve(count.result)
          count.onerror = () => reject(count.error)
          db.close()
        }
      })
  )
}
async function nativeBack(page, back) {
  await page.click('#room-identity')
  await page.click('#online-network')
  await shown(page, '#network-monitor')
  await back()
  await page.waitForSelector('#network-monitor', { state: 'hidden' })
  if (!(await page.isVisible('#games-open'))) await page.click('#more-tools')
  await page.click('#games-open')
  await page.click('.game-choice[data-game=mahjong]')
  await shown(page, '.winter-book[open]')
  await back()
  await page.waitForSelector('.winter-book', { state: 'hidden' })
  await page.click('[data-arc=browse][data-kind=mahjong]')
  await shown(page, '#arc-rooms[open]')
  await back()
  await page.waitForSelector('#arc-rooms', { state: 'hidden' })
  await shown(page, '.mahjong [data-mj=create]')
  await back()
  await shown(page, '#games-menu[open]')
  await back()
  await page.waitForSelector('#games-menu', { state: 'hidden' })
  assert(await page.isHidden('#welcome-confirm'))
  console.log('PASS system Back closes the status, guide, room list, lobby and game picker in order')
}

export async function journey(
  page,
  platform,
  { offlineOnly = false, two = false, onSolo, onOnline, back, capture = shot } = {}
) {
  page.setDefaultTimeout(22000)
  const api = process.env.FMM_API_ORIGIN || 'http://127.0.0.1:15790'
  const { FMM_TEST_A, FMM_PASS_A, FMM_TEST_B, FMM_PASS_B } = process.env
  assert.equal(new URL(api).hostname, '127.0.0.1', 'use a disposable loopback server')
  const requests = [],
    sockets = []
  page.on('request', (r) => requests.push(new URL(r.url())))
  page.on('websocket', (ws) => sockets.push(ws.url()))
  await getHome(page)
  const origin = new URL(page.url()).origin
  await capture(page, platform + '-start')
  await page.click('#about-app')
  await shown(page, '#welcome-about')
  await page.click('#welcome-about button')
  await page.click('#choose-solo')
  await shown(page, '#hud')
  await page.waitForTimeout(1100)
  assert.equal(sockets.length, 0)
  assert(requests.every((r) => r.origin === origin || r.protocol === 'data:' || r.protocol === 'blob:'))
  assert(
    !requests.some(
      (r) => r.pathname.startsWith('/api/') || /\/(channel|multiplayer)-.*\.js$/.test(r.pathname)
    )
  )
  await page.evaluate(() => localStorage.setItem('fufu2027.profile.solo.test', 'untouched'))
  await capture(page, platform + '-solo')
  await onSolo?.(page)
  await returnHome(page)
  console.log('PASS offline game, no server traffic and clean return')
  if (offlineOnly) return
  assert(FMM_TEST_A && FMM_PASS_A)
  await page.click('#choose-online')
  await addServer(page, 'http://remote.invalid', '花园')
  await shown(page, '#welcome-status')
  assert((await page.innerText('#welcome-status')).includes('HTTPS'))
  await addServer(page, api, '花园')
  await page.click('#welcome-list .welcome-action')
  await shown(page, '#room-state[data-ready]')
  await capture(page, platform + '-login')
  await enter(page, FMM_TEST_A, FMM_PASS_A, true)
  await page.waitForTimeout(1600)
  assert.equal(await accountCount(page), 1)
  await capture(page, platform + '-online')
  await onOnline?.(page)
  if (back) await nativeBack(page, back)
  await page.click('#menu')
  const touch = await page.isVisible('#edit-touch')
  if (touch) {
    assert.equal(await page.locator('#joystick[data-positioned]').count(), 0)
    await page.click('#edit-touch')
    await page.click('#layout-mirror')
    await page.click('[data-scene=snow]')
    await page.click('#layout-mirror')
    await page.click('#layout-save')
    await shown(page, '#options')
    assert.equal(await page.locator('#joystick[data-positioned]').count(), 1)
  }
  await page.click('#customize')
  await page.click('[data-bind=bag]')
  if (back) {
    await back()
    await page.waitForSelector('#bindings-cancel', { state: 'hidden' })
    assert(await page.isVisible('#bindings'))
    await page.click('[data-bind=bag]')
  }
  await page.keyboard.press('F8')
  assert.equal(await page.getAttribute('#bag', 'data-shortcut'), 'F8')
  await page.click('#back')
  await page.click('#back')
  assert.equal(await page.evaluate(() => localStorage.getItem('fufu2027.profile.solo.test')), 'untouched')
  assert(
    await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('fufu2027.profile.room_')))
  )
  await returnHome(page)
  console.log('PASS login, profile scope, credential commit and logout')
  await choose(page, '花园')
  await choose(page, FMM_TEST_A)
  await shown(page, '#room-remember:checked')
  assert((await page.inputValue('[name=account]')) === FMM_TEST_A)
  assert((await page.inputValue('[name=password]')) === FMM_PASS_A)
  assert.equal(sockets.length, 1)
  assert(!JSON.stringify(await page.evaluate(() => [localStorage, sessionStorage])).includes(FMM_PASS_A))
  await shown(page, '#room-state[data-ready]')
  await page.click('#room-submit')
  await shown(page, '#hud')
  await page.waitForSelector('#room-identity strong:not(:empty)', { state: 'attached' })
  assert.equal(await page.getAttribute('#bag', 'data-shortcut'), 'F8')
  if (touch) {
    await page.click('#menu')
    await page.click('#edit-touch')
    for (const [scene, pad] of [
      ['garden', 'joystick'],
      ['snow', 'stick'],
    ]) {
      await page.click('[data-scene=' + scene + ']')
      assert(
        await page
          .locator('[data-pad=' + pad + ']')
          .evaluate((el) => el.getBoundingClientRect().x > innerWidth / 2)
      )
    }
    await page.click('#layout-cancel')
    await page.click('#resume')
    console.log('PASS garden and snow layouts restored after signing in again')
  }
  await page.keyboard.press('F8')
  await shown(page, '#backpack')
  await page.click('#back')
  await returnHome(page)
  console.log('PASS the same account restores a working custom shortcut after sign-in')
  if (two) {
    assert(FMM_TEST_B && FMM_PASS_B && FMM_TEST_B !== FMM_TEST_A)
    await choose(page, '花园')
    await page.click('#welcome-list .welcome-action')
    await enter(page, FMM_TEST_B, FMM_PASS_B, true)
    assert.equal(await page.getAttribute('#bag', 'data-shortcut'), 'B')
    if (touch) {
      assert.equal(await page.locator('#joystick[data-positioned]').count(), 0)
      await page.click('#menu')
      await page.click('#edit-touch')
      await page.click('[data-scene=snow]')
      assert(
        await page.locator('[data-pad=stick]').evaluate((el) => el.getBoundingClientRect().x < innerWidth / 2)
      )
      await page.click('#layout-cancel')
      await page.click('#resume')
      console.log('PASS another account keeps both default layouts')
    }
    await page.waitForTimeout(1000)
    assert.equal(await accountCount(page), 2)
    await returnHome(page)
    await choose(page, '花园')
    await shown(page, '.welcome-row:nth-child(2)')
    assert.equal(await page.locator('.welcome-primary').count(), 2)
    await capture(page, platform + '-accounts')
    await page.locator('.welcome-row').filter({ hasText: FMM_TEST_B }).locator('.welcome-remove').click()
    await page.click('#confirm-yes')
    await page.waitForFunction(() => document.querySelectorAll('.welcome-row').length === 1)
    await page.click('#welcome-back')
    await addServer(page, 'https://second.invalid', '同名花园')
    await page.waitForTimeout(300)
    assert.equal(await page.locator('.welcome-row').count(), 0)
    await page.click('#welcome-back')
    await page.locator('.welcome-row').first().locator('.welcome-remove').click()
    await page.click('#confirm-yes')
    await page.waitForFunction(() => document.querySelectorAll('.welcome-row').length === 1)
    assert.equal(await accountCount(page), 1)
    await page.click('#welcome-back')
    await getHome(page)
    console.log('PASS two users, second origin, selective removal and no automatic login')
  }
  console.log('PASS encrypted prefill only, no plaintext in local or session storage')
}
