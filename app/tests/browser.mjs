import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launch, watch } from '../../tests/browser-support.mjs'
import { addServer, journey, shot, getHome } from './journey.mjs'

const server = await preview({
  configFile: false,
  build: { outDir: 'tmp/app' },
  preview: { host: '127.0.0.1', port: 4394, strictPort: true },
  logLevel: 'error',
})
const browser = await launch()
let page
async function aboveKeyboard(width, height, selectors) {
  await page.setViewportSize({ width, height })
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  for (const selector of selectors) {
    const elements = await page.locator(selector).all()
    assert(elements.length, selector)
    for (const el of elements) {
      const fits = await el.evaluate((node) => {
        const r = node.getBoundingClientRect()
        return (
          r.y >= 0 &&
          r.bottom <= innerHeight + 0.5 &&
          r.x >= 0 &&
          r.right <= innerWidth + 0.5 &&
          node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        )
      })
      assert(fits, selector + ' covered by keyboard at ' + width + 'x' + height)
    }
  }
}
async function testPhotoDestination(runtime) {
  const mobile = runtime === 'android'
  page = await browser.newPage({
    viewport: mobile ? { width: 812, height: 375 } : { width: 1280, height: 720 },
    hasTouch: mobile,
    isMobile: mobile,
  })
  const errors = watch(page)
  await page.addInitScript((runtime) => {
    window.copies = []
    window.fmmNative = {
      listen: () => () => {},
      async request(command) {
        if (command.action === 'info') return JSON.stringify({ runtime, version: '1.0.0' })
        if (command.action !== 'photo') throw Error('Unexpected command')
        window.copies.push(command)
        if (window.copies.length === 1) throw Error('Storage unavailable')
        if (window.copies.length === 4)
          await new Promise((resolve) => {
            window.finishWriting = resolve
          })
        return 'true'
      },
    }
  }, runtime)
  await page.goto(server.resolvedUrls.local[0])
  await page.click('#choose-solo')
  await page.waitForSelector('#hud')
  if (!(await page.isVisible('#equip-camera'))) await page.click('#more-tools')
  await page.click('#equip-camera')
  await page.click('#shutter')
  await page.waitForSelector('#last-shot')
  assert.match(await page.innerText('#last-shot'), /手动导出/)
  await page.click('#last-shot')
  await page.waitForSelector('#remove-photo:enabled')
  assert.match(await page.innerText('#photo-message'), /自动保存失败/)
  await page.click('#download-photo')
  await page.waitForFunction(() => document.getElementById('photo-message').textContent.includes('已导出'))
  assert(await page.evaluate(() => window.copies[0].value === window.copies[1].value))
  await page.click('#continue-photo')
  await page.click('#shutter')
  await page.waitForSelector('#last-shot')
  assert.match(await page.innerText('#last-shot'), mobile ? /系统相册/ : /图片/)
  await page.click('#last-shot')
  await page.waitForSelector('#remove-photo:enabled')
  assert.match(await page.innerText('#photo-message'), /删除只移除游戏内副本/)
  assert.equal(await page.innerText('#photo-count'), '2 / 2')
  await page.click('#remove-photo')
  await page.click('#remove-photo')
  await page.waitForFunction(() => document.getElementById('photo-count').textContent === '1 / 1')
  assert.deepEqual(
    await page.evaluate(() =>
      window.copies.map((x) => [x.automatic, x.value.startsWith('iVBOR'), x.name.endsWith('.png')])
    ),
    [
      [true, true, true],
      [false, true, true],
      [true, true, true],
    ]
  )
  await page.click('#continue-photo')
  await page.click('#shutter')
  await page.waitForFunction(() => !!window.finishWriting)
  await page.click('#menu')
  await page.click('#return-home')
  await page.click('#confirm-yes')
  await page.waitForSelector('#welcome-confirm', { state: 'hidden' })
  await page.evaluate(() => window.finishWriting())
  await getHome(page)
  await page.click('#choose-solo')
  await page.waitForSelector('#hud')
  if (!(await page.isVisible('#pictures'))) await page.click('#more-tools')
  await page.click('#pictures')
  await page.waitForFunction(() => document.getElementById('photo-count').textContent === '2 / 2')
  assert.match(await page.innerText('#photo-message'), /删除只移除游戏内副本/)
  assert.deepEqual(errors, [])
  await page.close()
  console.log('PASS', runtime, 'automatic photo, local failure, manual recovery and game-only deletion')
}
async function mockDevice(runtime) {
  await page.addInitScript((runtime) => {
    window.fmmNative = {
      listen: () => () => {},
      async request({ action }) {
        if (action === 'info') return JSON.stringify({ runtime, version: '1.0.0' })
        throw Error('Unexpected command')
      },
    }
  }, runtime)
}

async function testUnreadableServers(runtime) {
  page = await browser.newPage()
  const errors = watch(page)
  await mockDevice(runtime)
  await page.goto(server.resolvedUrls.local[0])
  const key = 'fmm.launcher.servers.1'
  const valid = JSON.stringify([{ origin: 'https://first.invalid', label: '原地址' }])
  for (const value of ['[{', valid]) {
    await page.evaluate(
      ([k, v, deny]) => {
        localStorage.setItem(k, v)
        if (!deny) return
        const read = Storage.prototype.getItem
        Storage.prototype.getItem = function (id) {
          if (id !== k) return read.call(this, id)
          Storage.prototype.getItem = read
          throw new DOMException('Storage unavailable', 'SecurityError')
        }
      },
      [key, value, value === valid]
    )
    await page.click('#choose-online')
    await page.waitForSelector('#welcome-status')
    assert(await page.isVisible('#server-form'))
    assert.match(await page.innerText('#welcome-status'), /不会保存/)
    assert.equal(await page.innerText('#server-form button'), '临时使用')
    await addServer(page, 'https://other.invalid', '不写入列表')
    await page.waitForSelector('#welcome-list .welcome-action')
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), value)
    await page.click('#welcome-back')
    await page.click('#welcome-back')
    await getHome(page)
  }
  await page.click('#choose-online')
  await page.waitForSelector('.welcome-row')
  assert.match(await page.innerText('.welcome-row'), /原地址/)
  assert.deepEqual(errors, [])
  await page.close()
  console.log('PASS', runtime, 'unreadable server list left intact, temporary entry and recovery')
}

async function testAndroidServers() {
  page = await browser.newPage({ viewport: { width: 812, height: 375 }, hasTouch: true, isMobile: true })
  const errors = watch(page)
  await mockDevice('android')
  await page.goto(server.resolvedUrls.local[0])
  const first = 'https://first.invalid'
  const other = 'https://other.invalid'
  const key = 'fmm.launcher.servers.1'
  const legacy = JSON.stringify([{ origin: first, label: '原列表' }])
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, legacy])
  const rows = page.locator('.welcome-row')
  const reopen = async (n) => {
    await page.reload()
    await getHome(page)
    await page.click('#choose-online')
    await page.waitForSelector('.welcome-row:nth-child(' + n + ')')
    assert.equal(await rows.count(), n)
  }
  await reopen(1)
  assert.match(await rows.innerText(), /原列表/)
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const req = put.apply(this, args)
      if (this.name === 'servers') {
        window.durable = this.transaction.durability
        IDBObjectStore.prototype.put = put
        this.transaction.abort()
      }
      return req
    }
  })
  await addServer(page, other, '第二间')
  await page.waitForSelector('#welcome-status')
  assert.match(await page.innerText('#welcome-status'), /无法保存/)
  assert(await page.isVisible('#server-form'))
  assert.equal(await page.evaluate(() => window.durable), 'strict')
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), legacy)
  // A completed transaction can still leave the previous value on disk in
  // a WebView. Reproduce that result without altering any existing record.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== 'servers') return put.apply(this, args)
      IDBObjectStore.prototype.put = put
      return this.get(args[0].id)
    }
  })
  await page.click('#server-form button')
  await page.waitForSelector('#welcome-status:has-text("未能确认")')
  assert(await page.isVisible('#server-form'))
  assert.equal(await page.inputValue('#server-form [name=name]'), '第二间')
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), legacy)
  await page.click('#server-form button')
  await page.waitForSelector('#welcome-list .welcome-action')
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), null)
  // Reproduce an immediate force stop before WebView flushed the removal.
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, legacy])
  await reopen(2)
  assert.equal(await page.evaluate((k) => localStorage.getItem(k), key), null)
  assert.match(await rows.first().innerText(), /第二间/)
  assert.match(await rows.last().innerText(), /原列表/)
  await rows.first().locator('.welcome-remove').click()
  await page.click('#confirm-yes')
  await page.waitForFunction(() => document.querySelectorAll('.welcome-row').length === 1)
  await reopen(1)
  assert.match(await rows.innerText(), /原列表/)
  await page.click('#welcome-back')
  await page.evaluate(() => {
    const open = IDBFactory.prototype.open
    IDBFactory.prototype.open = function (name, ...args) {
      if (name === 'fmm-device-servers') throw new DOMException('unavailable', 'SecurityError')
      return open.call(this, name, ...args)
    }
  })
  await page.click('#choose-online')
  await page.waitForSelector('#server-form')
  assert.match(await page.innerText('#welcome-status'), /不会保存/)
  await addServer(page, other, '临时')
  await page.waitForSelector('#welcome-list .welcome-action')
  await reopen(1)
  assert.match(await rows.innerText(), /原列表/)
  assert.deepEqual(errors, [])
  await page.close()
  console.log(
    'PASS Android durable server list, migration, aborted write, retry, removal and temporary login'
  )
}
try {
  await testUnreadableServers('android')
  await testUnreadableServers('windows')
  await testAndroidServers()
  await testPhotoDestination('android')
  await testPhotoDestination('windows')
  for (const [width, height] of [
    [360, 740],
    [640, 320],
    [812, 375],
    [1280, 720],
  ]) {
    page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 900 })
    await page.goto(server.resolvedUrls.local[0])
    await getHome(page)
    await page.click('#choose-online')
    await page.waitForSelector('#server-form')
    const metrics = await page.evaluate(() => {
      const r = (selector) => document.querySelector(selector).getBoundingClientRect()
      return [
        r('.welcome-panel-header').bottom <= r('#server-form').top,
        r('#welcome-panel').right <= innerWidth,
        r('#server-form button').width > 150,
        r('#server-form button').bottom <= innerHeight,
      ]
    })
    assert(metrics.every(Boolean), 'layout collision ' + width)
    await shot(page, 'form-' + width)
    if (width === 812) {
      await page.focus('#server-form [name=origin]')
      await page.setViewportSize({ width, height: 151 })
      await page.fill('#server-form [name=origin]', 'invalid')
      await page.press('#server-form [name=origin]', 'Enter')
      await page.waitForSelector('#welcome-status')
      const serverControls = ['#welcome-back', '#server-form input', '#server-form button', '#welcome-status']
      await aboveKeyboard(width, 151, serverControls)
      await shot(page, 'server-keyboard')
      await aboveKeyboard(568, 83, serverControls)
      await page.setViewportSize({ width, height })
      const origin = new URL(server.resolvedUrls.local[0]).origin
      await page.route('**/api/login', (route) => route.fulfill({ status: 503 }))
      await addServer(page, origin, '本机测试')
      await page.click('#welcome-list .welcome-action')
      await page.waitForSelector('#room-error')
      await page.focus('#room-login [name=account]')
      assert.equal(await page.innerText('#room-sub'), origin)
      const loginControls = [
        '#room-sub',
        '#room-login input',
        '#room-back',
        '#room-submit',
        '#room-error',
        '#room-device',
      ]
      await aboveKeyboard(568, 151, loginControls)
      const submit = await page.locator('#room-submit').boundingBox()
      const back = await page.locator('#room-back').boundingBox()
      assert(submit.y + submit.height <= back.y, 'login overlaps the Back button')
      await aboveKeyboard(568, 83, loginControls)
      await page.tap('#room-back')
      await getHome(page)
    }
    await page.close()
  }
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(page)
  await page.route('**/*', (route) => {
    const host = new URL(route.request().url()).hostname
    return host === '127.0.0.1' ? route.continue() : route.abort()
  })
  await page.goto(server.resolvedUrls.local[0])
  await journey(page, 'browser', { two: true, offlineOnly: !process.env.FMM_TEST_A })
  assert.deepEqual(errors, [])
} catch (e) {
  if (page && !page.isClosed()) await shot(page, 'failed-browser')
  throw e
} finally {
  await browser.close()
  await server.close()
}
