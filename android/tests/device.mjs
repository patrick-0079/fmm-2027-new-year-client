import { _android as android } from 'playwright'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { choose, getHome, journey, accountCount, takePhoto, returnHome } from '../../app/tests/journey.mjs'
import { watch } from '../../tests/browser-support.mjs'
import spec from '../../protocol/version.json' with { type: 'json' }
import { zoneKeys } from '../../src/rules.ts'

const serial = process.env.ANDROID_SERIAL || ''
const port = Number(process.env.ANDROID_ADB_SERVER_PORT || 5037)
const pkg = 'org.fmm.garden2027.debug'
const component = pkg + '/org.fmm.garden2027.GardenActivity'
assert(/^emulator-\d+$/.test(serial), 'Set ANDROID_SERIAL to a disposable Android emulator')
assert(Number.isInteger(port) && port > 0 && port <= 65535)
const devices = await android.devices({ port, omitDriverInstall: true })
const device = devices.find((d) => d.serial() === serial)
const online = !!process.env.FMM_TEST_A
const adb = (...args) =>
  execFileSync('adb', ['-P', String(port), '-s', serial, ...args], {
    windowsHide: true,
    timeout: 20000,
  }).toString()
const rotate = (portrait) =>
  adb('emu', 'sensor', 'set', 'acceleration', portrait ? '0:9.78:0.8' : '9.78:0:0.8')
let page
// WebView debugging screenshots can omit the hardware-composited game canvas.
async function shot(view, name) {
  const folder = process.env.FMM_SCREEN_DIR || 'artifacts/android'
  await mkdir(folder, { recursive: true })
  await view.waitForTimeout(400)
  const png = await device.screenshot({ timeout: 15000 })
  await writeFile(join(folder, name + '.png'), png)
}
async function open() {
  await device.shell('am start -W -S -n ' + component)
  const web = await device.webView({ pkg }, { timeout: 30000 })
  page = await web.page()
  page.setDefaultTimeout(24000)
  const errors = watch(page)
  await getHome(page)
  assert.equal(page.url(), 'https://appassets.androidplatform.net/index.html')
  assert.match(await page.innerText('#welcome-version'), /Android/)
  assert(
    await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .every(
          (entry) => !/\/(?:three|landscape|start)-[^/]+\.js$|\.pack$/.test(new URL(entry.name).pathname)
        )
    ),
    'The launcher must not load the 3D world before a mode is chosen'
  )
  assert(
    await page.evaluate(
      () => isSecureContext && navigator.maxTouchPoints > 0 && !!window.FmmSystem && !window.fmmNative
    )
  )
  return errors
}
async function back() {
  await device.shell('input keyevent KEYCODE_BACK')
}
async function message(action, options = {}) {
  return page.evaluate(
    ({ action, options }) =>
      new Promise((resolve, reject) => {
        const bridge = window.FmmSystem
        const prev = bridge.onmessage
        const id = 1000000
        const timeout = setTimeout(() => {
          bridge.onmessage = prev
          reject(Error('system timeout'))
        }, 20000)
        bridge.onmessage = (event) => {
          const payload = JSON.parse(event.data)
          if (payload.id !== id) {
            prev?.(event)
            return
          }
          clearTimeout(timeout)
          bridge.onmessage = prev
          resolve(payload.ok === true ? payload.value : null)
        }
        bridge.postMessage(JSON.stringify({ ...options, id, action }))
      }),
    { action, options }
  )
}
// Bring up the Android IME with a real tap, before entering any credentials.
// Insets should shrink the WebView and Back should close only the keyboard.
async function softKeyboard() {
  await page.click('#choose-online')
  await page.waitForSelector('#add-server:visible, #server-form:visible')
  if (await page.isVisible('#add-server')) await page.click('#add-server')
  const field = page.locator('#server-form [name=origin]')
  await field.scrollIntoViewIfNeeded()
  const height = await page.evaluate(() => innerHeight)
  const { x, y, width, height: h } = await field.boundingBox()
  const cdp = await page.context().newCDPSession(page)
  try {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: x + width / 2, y: y + h / 2, id: 0 }],
    })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForFunction(
      (h) => document.activeElement?.getAttribute('name') === 'origin' && innerHeight < h - 30,
      height
    )
    await page.keyboard.insertText('http://127.0.0.1')
    assert.equal(await field.inputValue(), 'http://127.0.0.1')
    await back()
    await page.waitForFunction((h) => innerHeight >= h - 1, height)
    assert(await field.isVisible())
    await back()
    if (await page.isVisible('#add-server')) await back()
    await getHome(page)
  } finally {
    await cdp.detach()
  }
  console.log('PASS Android keyboard insets, URL entry and Back without submitting the form')
}
async function native() {
  const info = JSON.parse(await message('info'))
  assert(info.runtime === 'android' && info.fullscreen && !info.suspended)
  assert.equal(await message('unknown'), null)
  const input = crypto.randomUUID()
  const sealed = await message('protect', { value: input })
  assert(sealed && sealed !== input)
  assert.notEqual(await message('protect', { value: input }), sealed)
  assert.equal(await message('unprotect', { value: sealed }), input)
  assert.equal(await message('unprotect', { value: 'invalid' }), null)
  const value = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 16
    return canvas.toDataURL().split(',')[1]
  })
  assert.equal(await message('photo', { name: 'Garden-test.png', value: 'broken' }), null)
  assert.equal(await message('photo', { name: 'Garden-test.png', value }), 'true')
  await page.click('#window-mode')
  await page.waitForSelector('#window-mode[aria-label="进入全屏"]')
  await page.click('#window-mode')
  await page.waitForSelector('#window-mode[aria-label="退出全屏"]')
  await page.click('#about-app')
  assert((await page.innerText('#welcome-about strong')).includes(spec.protocol))
  await page.click('#welcome-about summary')
  await page.waitForFunction(() => {
    const text = document.querySelector('#welcome-about pre')?.textContent ?? ''
    return (
      text.includes('LXGW') &&
      text.includes('Cyano Hao') &&
      text.includes('Apache License') &&
      text.includes('MITNC') &&
      (text.match(/SIL Open Font License, Version 1\.1/g) ?? []).length >= 2
    )
  })
  console.log('PASS Android offline licenses for both typefaces and bundled components, ' + spec.protocol)
  await back()
  await page.waitForSelector('#welcome-about', { state: 'hidden' })
  await page.evaluate(() => {
    window.gardenEvents = []
    addEventListener('fmm-device', (e) => window.gardenEvents.push(e.detail))
  })
  await device.shell('input keyevent KEYCODE_HOME')
  await page.waitForTimeout(950)
  await device.shell('am start -W -n ' + component)
  await page.waitForFunction(
    () => window.gardenEvents?.includes('pause') && window.gardenEvents.includes('resume')
  )
  console.log('PASS Android Keystore, album export, system Back, full screen, pause and resume')
}
async function starbay(view) {
  await view.waitForFunction(() =>
    ['Starbay Script', 'Starbay Round'].every((family) =>
      [...document.fonts].some(
        (face) => face.status === 'loaded' && (face.family === family || face.family === `"${family}"`)
      )
    )
  )
  const result = await view.evaluate(async () => {
    const index = await fetch('./game-packs.json')
    const { packs } = await index.json()
    const verified = []
    for (const [zone, entry] of Object.entries(packs)) {
      const asset = await fetch('./packs/' + entry.file)
      const bytes = await asset.arrayBuffer()
      const sum = await crypto.subtle.digest('SHA-256', bytes)
      const hash = [...new Uint8Array(sum)].map((n) => n.toString(16).padStart(2, '0')).join('')
      if (
        asset.ok &&
        asset.headers.get('content-type') === 'application/octet-stream' &&
        bytes.byteLength === entry.size &&
        hash === entry.hash
      )
        verified.push(zone)
    }
    return { verified, policy: index.headers.get('content-security-policy') }
  })
  assert.deepEqual(result.verified.sort(), [...zoneKeys].sort())
  assert(result.policy?.includes("font-src 'self';"))
  const tool = async (id) => {
    if (!(await view.isVisible(id))) await view.click('#more-tools')
    await view.click(id)
  }
  // A previous smoke test may have saved the camera in hand. Its finder
  // intentionally hides the route cue until the camera is put away.
  if (await view.evaluate(() => document.body.classList.contains('photographing'))) {
    await tool('#equip-camera')
    await view.waitForFunction(() => !document.body.classList.contains('photographing'))
  }
  await tool('#map')
  await view.waitForSelector('#atlas-view')
  await view.selectOption('#atlas-site', { label: '相册书屋' })
  await view.waitForFunction(() => document.querySelector('#atlas-name')?.textContent === '相册书屋')
  await view.click('#atlas-follow')
  await view.waitForSelector('#atlas-fit')
  await view.click('#atlas-fit')
  await shot(view, 'android-atlas')
  await back()
  await view.waitForSelector('#atlas-guide')
  await view.click('#atlas-guide button')
  await tool('#open-passport')
  await view.click('#pass-whale')
  await view.click('[data-goal="keepsakeWhale3"]')
  assert.match(await view.innerText('#pass-group'), /梦境之书/)
  assert.match(await view.innerText('[data-goal="keepsakeWhale3"][aria-pressed="true"]'), /螺纹珍珠/)
  assert((await view.innerText('#pass-clue span')).length > 4)
  assert(await view.locator('#panel').evaluate((panel) => panel.scrollWidth <= panel.clientWidth + 1))
  await shot(view, 'android-passport')
  await back()
  await view.waitForSelector('#passport', { state: 'hidden' })
  console.log('PASS bundled Starbay fonts, ' + result.verified.length + ' verified packs, atlas and passport')
}
function gardenPhotos() {
  return adb(
    'shell',
    'content',
    'query',
    '--uri',
    'content://media/external/images/media',
    '--projection',
    '_id:width:height:_size:relative_path:is_pending:mime_type'
  )
    .split(/\r?\n/)
    .filter((line) => line.includes('relative_path=Pictures/芙芙的跨年夜/') && line.includes('is_pending=0'))
    .map((line) => line.slice(line.indexOf('_id=')))
}
async function customize(view, cdp) {
  const box = (selector) => view.locator(selector).boundingBox()
  const previous = await box('#joystick')
  await view.click('#menu')
  await view.click('#edit-touch')
  assert.equal(await view.locator('[data-pad]').count(), 5)
  await view.click('#layout-mirror')
  await back()
  await view.waitForSelector('#options:visible')
  assert.deepEqual(await box('#joystick'), previous, 'Back must discard unsaved changes')
  await view.click('#edit-touch')
  await view.click('#layout-reset')
  await view.click('#layout-mirror')
  const stick = '[data-pad=joystick]'
  const jump = '[data-pad=jump]'
  const start = await box(jump)
  const finger = { id: 0, x: start.x + start.width / 2, y: start.y + start.height / 2 }
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ ...finger, x: finger.x + 165, y: finger.y - 48 }],
    })
  } finally {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await view.waitForFunction(
    (x) => document.querySelector('[data-pad=jump]').getBoundingClientRect().x > x + 80,
    start.x
  )
  const expected = [await box(stick), await box(jump)]
  await shot(view, 'android-editor')
  await view.click('#layout-save')
  await view.click('#resume')
  assert.deepEqual([await box('#joystick'), await box('#jump')], expected)
  rotate(true)
  await view.waitForFunction(() => innerHeight > innerWidth)
  await view.waitForFunction(() => {
    const controls = ['joystick', 'crouch', 'jump', 'use', 'belt'].map((id) =>
      document.getElementById(id).getBoundingClientRect()
    )
    return controls.every(
      (a, i) =>
        a.width &&
        a.x >= 0 &&
        a.y >= 0 &&
        a.right <= innerWidth &&
        a.bottom <= innerHeight &&
        controls
          .slice(0, i)
          .every((b) => a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y)
    )
  })
  rotate(false)
  await view.waitForFunction(() => innerWidth > innerHeight)
  await view.waitForFunction(
    (x) => document.querySelector('#joystick').getBoundingClientRect().x === x,
    expected[0].x
  )
  assert.deepEqual([await box('#joystick'), await box('#jump')], expected)
  await shot(view, 'android-custom')
  console.log('PASS Android touch editor, Back, drag, mirror, save and rotation')
}
async function touchGame(view) {
  await view.waitForSelector('#joystick')
  await view.waitForSelector('#jump')
  assert(await view.isHidden('#notice'))
  await starbay(view)
  // A previous run may have saved the camera in hand. Back stows it first.
  if (await view.isVisible('#viewfinder')) {
    await back()
    await view.waitForSelector('#viewfinder', { state: 'hidden' })
  }
  const cdp = await view.context().newCDPSession(view)
  await customize(view, cdp)
  const stick = await view.locator('#joystick').boundingBox()
  const jump = await view.locator('#jump').boundingBox()
  const left = { id: 0, x: stick.x + stick.width / 2, y: stick.y + stick.height / 2 - 22 }
  const right = { id: 1, x: jump.x + jump.width / 2, y: jump.y + jump.height / 2 }
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  await view.evaluate(() => {
    window.touched = []
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (event.pointerType === 'touch') window.touched.push(event.target.closest('#jump,#joystick')?.id)
      },
      true
    )
  })
  try {
    await send('touchStart', [left])
    await send('touchStart', [left, right])
    await send('touchMove', [{ ...left, x: left.x + 14 }, right])
    await view.waitForFunction(() => document.querySelector('#knob').style.transform.includes('translate'))
    assert.deepEqual(await view.evaluate(() => window.touched.slice(-2)), ['joystick', 'jump'])
    await send('touchEnd', [])
    await view.waitForFunction(() => !document.querySelector('#knob').style.transform)
    console.log('PASS two-finger movement and jump, touch release')
    await send('touchStart', [left])
    await view.waitForFunction(() => document.querySelector('#knob').style.transform.includes('translate'))
    await back()
    await view.waitForSelector('#confirm-no:focus')
    assert.equal(await view.locator('#knob').evaluate((el) => el.style.transform), '')
  } finally {
    await send('touchEnd', [])
    await cdp.detach()
  }
  const before = gardenPhotos()
  for (const key of ['p', 'q', 'b']) await view.keyboard.press(key)
  assert(await view.isVisible('#welcome-confirm'))
  assert(await view.isHidden('#viewfinder'))
  assert(await view.isHidden('#panel'))
  await back()
  await view.waitForSelector('#welcome-confirm', { state: 'hidden' })
  assert.deepEqual(gardenPhotos(), before)
  console.log('PASS system Back releases held movement and isolates shortcuts until cancellation')
  const [width, height] = await takePhoto(view)
  const added = gardenPhotos().filter((line) => !before.includes(line))
  assert.equal(added.length, 1)
  assert(added[0].includes('width=' + width + ', height=' + height + ','))
  assert(added[0].includes('mime_type=image/png'))
  assert(Number(added[0].match(/_size=(\d+)/)?.[1]) > 0)
  console.log('PASS shutter writes one full-resolution PNG to the system photo album')
}
async function exitGame() {
  await back()
  await page.waitForSelector('#welcome-confirm[open]')
  const close = page.waitForEvent('close', { timeout: 12000 })
  await page.click('#confirm-yes', { noWaitAfter: true }).catch(() => {})
  await close
}
try {
  assert(device, 'No matching emulator')
  assert.equal((await device.shell('getprop ro.kernel.qemu')).toString().trim(), '1')
  rotate(true)
  const errors = await open()
  await page.waitForFunction(() => innerWidth < innerHeight)
  await shot(page, 'android-portrait')
  rotate(false)
  await page.waitForFunction(() => innerWidth > innerHeight)
  await page.waitForTimeout(800)
  await native()
  await softKeyboard()
  await journey(page, 'android', {
    offlineOnly: !online,
    two: !!process.env.FMM_TEST_B,
    onSolo: touchGame,
    back,
    capture: shot,
  })
  assert.deepEqual(errors, [])
  if (online) {
    await exitGame()
    const nextErrors = await open()
    await choose(page, '花园')
    await choose(page, process.env.FMM_TEST_A)
    await page.waitForSelector('#room-remember:checked')
    assert((await page.inputValue('[name=password]')) === process.env.FMM_PASS_A)
    await page.click('#room-forget')
    await page.waitForSelector('#room-forget', { state: 'hidden' })
    assert.equal(await accountCount(page), 0)
    await page.click('#room-back')
    await getHome(page)
    await page.click('#choose-online')
    await page.locator('.welcome-row').filter({ hasText: '花园' }).locator('.welcome-remove').click()
    await page.click('#confirm-yes')
    await page.waitForSelector('#server-form')
    await back()
    await getHome(page)
    assert.deepEqual(nextErrors, [])
    console.log('PASS Android process restart, gated prefill and local credential removal')
  }
  await exitGame()
  const coldErrors = await open()
  await page.click('#choose-solo')
  await page.waitForSelector('#joystick[data-positioned]')
  assert(await page.locator('#joystick').evaluate((el) => el.getBoundingClientRect().x > innerWidth / 2))
  await page.click('#menu')
  await page.click('#edit-touch')
  await page.click('#layout-reset')
  await page.click('#layout-save')
  await page.click('#resume')
  assert.equal(await page.locator('#joystick[data-positioned]').count(), 0)
  await returnHome(page)
  assert.deepEqual(coldErrors, [])
  await exitGame()
  console.log('PASS Android cold-start layout restoration and reset')
  console.log('PASS system exit')
} catch (error) {
  if (page && !page.isClosed()) await shot(page, 'android-failure').catch(() => {})
  throw error
} finally {
  await Promise.all(devices.map((d) => d.close()))
}
