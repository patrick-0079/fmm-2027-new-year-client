import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { launch, watch } from '../../tests/browser-support.mjs'
import { compatibilityHeaders } from '../src/network/version.ts'

async function aboveKeyboard(page, selectors, minHeight = 0) {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  const controls = await page.locator(selectors).all()
  assert(controls.length, 'missing form: ' + selectors)
  for (const el of controls) {
    const issue = await el.evaluate((element, min) => {
      const r = element.getBoundingClientRect()
      const center = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      const fits =
        r.top >= 0 &&
        r.bottom <= innerHeight + 0.5 &&
        r.left >= 0 &&
        r.right <= innerWidth + 0.5 &&
        r.height >= min &&
        element.contains(center)
      return fits
        ? null
        : {
            tag: element.tagName,
            size: [r.x, r.y, r.width, r.height],
            coveredBy: center?.id || center?.tagName,
          }
    }, minHeight)
    assert.equal(issue, null, 'control too small or covered by landscape keyboard: ' + selectors)
  }
}

async function tap(page, input, selector) {
  const target = page.locator(selector)
  await target.waitFor({ state: 'visible' })
  const r = await target.boundingBox()
  await input.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }],
  })
  await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function roomCodes(page, input) {
  for (const game of ['mahjong', 'doudizhu', 'property', 'snow']) {
    await tap(page, input, '#games-open')
    await page.click('.game-choice[data-game=' + game + ']')
    const snow = game === 'snow'
    const section = snow ? '.frost-lobby' : '.mj.' + game
    const manual = page.locator('.winter-book[open]')
    await manual.waitFor()
    const pages = await manual.locator('.wb-dots i').count()
    assert(pages > 1)
    for (let i = 0; i < pages; i++) {
      assert.doesNotMatch(await manual.innerText(), /WASD|鼠标|[左右]键|滚轮|按住 Tab|空格/)
      await manual.locator('[data-wb=next]').click()
    }
    await page.click(section + (snow ? ' [data-ice=help]' : ' [data-mj=rules]'))
    await manual.getByText('触屏操作', { exact: true }).click()
    assert.equal(await manual.locator('kbd').count(), 0)
    assert.match(
      await manual.locator('article').innerText(),
      { snow: /摇杆/, property: /双指/ }[game] ?? /计分按钮/
    )
    await manual.locator('[data-wb=close]').click()
    if (snow) await page.click('[data-mode=duel]')
    if (game === 'mahjong') {
      await page.click(section + ' [data-arc=browse]')
      await page.focus('#arc-rooms input')
      await page.setViewportSize({ width: 568, height: 151 })
      await aboveKeyboard(
        page,
        '#arc-rooms .arc-search :is(input, button), #arc-rooms .arc-heading [data-arc=back]',
        40
      )
      await page.setViewportSize({ width: 1280, height: 720 })
      await page.click('#arc-rooms [data-arc=back]')
    }
    await page.click(section + (snow ? ' [data-path=code]' : ' [data-mj=code]'))
    const form = section + (snow ? ' .ice-code' : ' .mj-join')
    await page.fill(form + ' input', '123')
    for (const [width, height] of [
      [866, 192],
      [568, 151],
    ]) {
      await page.setViewportSize({ width, height })
      await aboveKeyboard(page, form + ' :is(input, button)', 40)
      assert(await page.isHidden('#screen-shape'))
      assert.equal(await page.inputValue(form + ' input'), '123')
    }
    await page.setViewportSize({ width: 1280, height: 720 })
    if (snow) {
      for (let i = 0; i < 3; i++) await page.click('[data-ice=back]')
    } else {
      await page.click(form + ' [data-mj=back]')
      await page.click(section + ' [data-mj=back]')
    }
    await page.click('#games-menu [data-games=back]')
  }
  console.log('PASS all four room code forms and the room directory fit above the keyboard')
}

const server = await preview({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  configFile: false,
  build: { outDir: 'tmp/workers/multiplayer' },
  preview: { host: '127.0.0.1', port: 4390, strictPort: true },
  logLevel: 'error',
})
let browser
try {
  browser = await launch()
  const page = await browser.newPage()
  // Reproduce a hybrid laptop even on a test host without a touchscreen.
  await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { value: 10 }))
  const errors = watch(page)
  const api = []
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return route.abort()
    if (url.pathname.startsWith('/api/')) api.push(route.request().method())
    return route.continue()
  })
  const site = server.resolvedUrls.local[0]
  const display = { width: 866, height: 412 }
  const mobile = await browser.newPage({ hasTouch: true, viewport: display, screen: display })
  const earlyWorld = []
  await mobile.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (/\/(?:three|landscape|start)-[^/]+\.js$|\.pack$/.test(url.pathname)) earlyWorld.push(url.pathname)
    return url.origin === new URL(site).origin || url.hostname === '127.0.0.1'
      ? route.continue()
      : route.abort()
  })
  await mobile.goto(site)
  await mobile.waitForSelector('#room-state[data-ready]')
  assert.deepEqual(earlyWorld, [], '登录前不应下载三维引擎或场景')
  await mobile.focus('[name=account]')
  const emulation = await mobile.context().newCDPSession(mobile)
  await emulation.send('Emulation.setDeviceMetricsOverride', {
    width: 866,
    height: 151,
    screenWidth: 866,
    screenHeight: 412,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await mobile.waitForFunction(() => innerHeight === 151 && screen.height === 412)
  await mobile.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  await mobile.keyboard.type('keyboard_test')
  assert.equal(await mobile.inputValue('[name=account]'), 'keyboard_test')
  assert(await mobile.isHidden('#screen-shape'))
  await aboveKeyboard(mobile, '#room-login input:visible, #room-submit')
  await emulation.send('Emulation.setDeviceMetricsOverride', {
    width: 568,
    height: 83,
    screenWidth: 568,
    screenHeight: 320,
    deviceScaleFactor: 1,
    mobile: false,
  })
  await mobile.waitForFunction(() => innerHeight === 83)
  await aboveKeyboard(mobile, '#room-login input:visible, #room-submit, #room-state, #room-device:visible')
  assert(await mobile.isHidden('#screen-shape'))
  await emulation.detach()
  await mobile.setViewportSize({ width: 412, height: 866 })
  await mobile.waitForSelector('#screen-shape[open][data-shape=portrait]')
  await mobile.setViewportSize(display)
  await mobile.waitForSelector('#screen-shape', { state: 'hidden' })
  await mobile.close()
  console.log('PASS soft keyboard keeps input focus, portrait notice follows rotation')
  for (const mismatch of ['protocol', 'catalog', 'rink', 'missing']) {
    await page.route('**/api/login', (route) => {
      assert.equal(route.request().method(), 'HEAD')
      const headers = { ...compatibilityHeaders }
      if (mismatch === 'missing') delete headers['X-FMM-Catalog']
      else headers['X-FMM-' + mismatch[0].toUpperCase() + mismatch.slice(1)] = 'unknown'
      return route.fulfill({
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': Object.keys(compatibilityHeaders).join(', '),
          ...headers,
        },
      })
    })
    await page.goto(site)
    await page.waitForSelector('#room-submit[type=button]')
    assert.match(await page.innerText('#room-error'), mismatch === 'protocol' ? /协议/ : /游戏数据/)
    assert(await page.isHidden('#hud'))
    await page.unroute('**/api/login')
  }
  await page.goto(site)
  await page.waitForSelector('#room-state[data-ready]')
  assert.deepEqual(api, ['HEAD'])
  await page.focus('[name=account]')
  assert(await page.evaluate(() => navigator.maxTouchPoints === 10 && matchMedia('(pointer: fine)').matches))
  for (const [shape, width, height] of [
    ['narrow', 1300, 1100],
    ['wide', 1590, 581],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForSelector('#screen-shape[open][data-shape=' + shape + ']')
    await page.click('#screen-shape button')
    await page.waitForSelector('#screen-shape', { state: 'hidden' })
    await page.setViewportSize({ width: 1280, height: 720 })
  }
  console.log('PASS hybrid laptop shows narrow and wide notices while login is focused')
  const { FMM_TEST_A, FMM_PASS_A } = process.env
  if (FMM_TEST_A && FMM_PASS_A) {
    await page.fill('[name=account]', FMM_TEST_A)
    await page.fill('[name=password]', FMM_PASS_A)
    await page.click('#room-submit')
    await page.waitForSelector('#room-identity strong:not(:empty)')
    await page.waitForSelector('#hud:visible')
    await page.setViewportSize({ width: 960, height: 800 })
    await page.waitForSelector('#screen-shape[open][data-shape=narrow]')
    await page.click('#screen-shape button')
    await page.waitForSelector('#screen-shape', { state: 'hidden' })
    await page.keyboard.press('h')
    await page.waitForSelector('#hud', { state: 'hidden' })
    await page.keyboard.press('x')
    assert(await page.isVisible('#hud'), 'one Back must restore the HUD after dismissing the window warning')
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.click('#room-identity')
    await page.waitForSelector('#online-list[data-pinned] tr.me')
    assert.equal(await page.getAttribute('#room-identity', 'aria-expanded'), 'true')
    await page.click('#online-close')
    assert(await page.isHidden('#online-list'))
    await page.click('#room-identity')
    await page.click('#online-network')
    assert(await page.isHidden('#online-list'))
    assert.equal(await page.getAttribute('#room-identity', 'aria-expanded'), 'false')
    assert.equal(await page.locator('#network-monitor :is(button,input,select,textarea,a)').count(), 0)
    const saveStatus = page.locator('#network-monitor span:text-is("个人存档") + b')
    assert.match(await saveStatus.innerText(), /^(无待存项|[1-9]\d* 项待保存)$/)
    await page.click('#network-monitor')
    assert(await page.isHidden('#network-monitor'))
    await page.keyboard.down('Tab')
    await page.waitForSelector('#online-list:visible')
    await page.keyboard.up('Tab')
    assert(await page.isHidden('#online-list'))
    console.log('PASS player list by tap or held Tab, read-only status and dismissal')
    const keyboard = await page.context().newCDPSession(page)
    await keyboard.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    await page.setViewportSize({ width: 568, height: 320 })
    await page.keyboard.press('v')
    await page.waitForSelector('#tip:visible')
    const tip = await page.locator('#tip').boundingBox()
    const belt = await page.locator('#belt').boundingBox()
    assert(tip.y + tip.height <= belt.y, 'view message must not cover the hotbar on a phone')
    await page.keyboard.press('v')
    await page.setViewportSize(display)
    await tap(page, keyboard, '#menu')
    await tap(page, keyboard, '#guide')
    await page.waitForSelector('#guide-scroll')
    assert.equal(await page.locator('#touch-groups > div:visible').count(), 9)
    const help = await page.innerText('#key-page')
    for (const text of ['网络状态', '房间号', '花灯雀舍', '花火斗地主', '星愿大富翁', '雪球对战', '下载 PNG'])
      assert(help.includes(text), text)
    assert.doesNotMatch(help, /鼠标|左键|滚轮|按住 Tab|F3/)
    await tap(page, keyboard, '#guide-switch')
    await page.waitForSelector('#room-help')
    assert.match(await page.innerText('#room-help'), /全服玩家[\s\S]*网络面板/)
    await tap(page, keyboard, '#guide-return')
    await page.waitForSelector('#panel', { state: 'hidden' })
    await page.setViewportSize({ width: 1280, height: 720 })
    console.log('PASS online touch guide, all four games and keyboard switch on a hybrid display')
    await page.click('#enter-room')
    await page.waitForSelector('#room-rename input:focus')
    assert.match(await page.innerText('#room-sub'), /连续 5 位数字/)
    await page.setViewportSize({ width: 866, height: 151 })
    for (const [input, hint] of [
      ['', /输入昵称/],
      ['   ', /输入昵称/],
      ['花'.repeat(13), /最多 12/],
      ['雪12345', /连续 5 位数字/],
      ['!!', /不支持的字符/],
    ]) {
      await page.fill('#room-rename input', input)
      await page.press('#room-rename input', 'Enter')
      await page.waitForSelector('#room-error')
      assert.match(await page.innerText('#room-error'), hint)
      assert(await page.isEnabled('#room-submit'))
    }
    assert(await page.isHidden('#screen-shape'))
    await aboveKeyboard(page, '#room-rename input, #room-error, #room-submit, #room-cancel')
    await page.setViewportSize({ width: 568, height: 83 })
    await aboveKeyboard(page, '#room-rename input, #room-error, #room-submit, #room-cancel')
    await page.setViewportSize({ width: 1280, height: 720 })
    await page.click('#room-cancel')
    console.log('PASS nickname field, validation and actions fit above landscape keyboard')
    await roomCodes(page, keyboard)
    await keyboard.detach()
    await page.keyboard.press('F3')
    await page.waitForSelector('#network-monitor:visible')
    assert.match(await saveStatus.innerText(), /^(无待存项|[1-9]\d* 项待保存)$/)
    await page.evaluate(() => document.querySelector('#leave-room').click())
    await page.waitForSelector('#room-state[data-ready]')
    assert(api.includes('POST'))
    assert.equal(await page.inputValue('[name=password]'), '')
    console.log('PASS local login, HUD, F3 and logout')
  }
  assert.deepEqual(errors, [])
  console.log('PASS protocol and catalog mismatch block login')
} finally {
  await browser?.close()
  await server.close()
}
