import { _android as android } from 'playwright'
import { execFileSync } from 'node:child_process'
import { strict as assert } from 'node:assert'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { choose, getHome, journey, accountCount, takePhoto } from '../../app/tests/journey.mjs'
import { watch } from '../../tests/browser-support.mjs'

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
async function touchGame(view) {
  await view.waitForSelector('#joystick')
  await view.waitForSelector('#jump')
  assert(await view.isHidden('#notice'))
  const cdp = await view.context().newCDPSession(view)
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
  } finally {
    await send('touchEnd', [])
    await cdp.detach()
  }
  await view.waitForFunction(() => !document.querySelector('#knob').style.transform)
  console.log('PASS two-finger movement and jump, touch release')
  const before = gardenPhotos()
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
  console.log('PASS system exit')
} catch (error) {
  if (page && !page.isClosed()) await shot(page, 'android-failure').catch(() => {})
  throw error
} finally {
  await Promise.all(devices.map((d) => d.close()))
}
