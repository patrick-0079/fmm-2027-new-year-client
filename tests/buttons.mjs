import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'

// Only web content is observable. Do not change the user's browser settings
// or rely on whether the browser shell implements any particular gesture.
const live = process.env.SITE_URL
const server = live
  ? null
  : await createServer({
      mode: 'debug',
      server: { host: '127.0.0.1', port: 5292, hmr: false, watch: null },
      logLevel: 'error',
    })
let browser
try {
  await server?.listen()
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(p)
  p.setDefaultTimeout(live ? 25000 : 7000)
  const key = async (...codes) => {
    for (const code of codes) await p.keyboard.press(code)
  }
  const ready = async () => {
    await p.waitForSelector('#hud:visible')
    if (!live) await p.waitForFunction(() => window.game?.sources.size === 5)
    else assert.equal(await p.evaluate(() => typeof window.game), 'undefined')
  }
  const lamp = async (on) =>
    assert.equal(await p.locator('#belt [data-item="lantern"].equipped').count(), Number(on))
  const left = () => p.mouse.click(624, 341)
  const right = { button: 'right' }
  const warning = () => p.locator('#tip:visible').filter({ hasText: '浏览器手势' })
  const lock = () => p.waitForSelector('body.aiming', { state: 'attached' })
  const unlock = async () => {
    await key('q')
    await p.waitForSelector('body.aiming', { state: 'detached' })
  }
  const shot = async (name) =>
    p.screenshot({ path: output + 'mouse-' + (live ? 'main-' : '') + name + '.jpg', quality: 92 })
  await p.goto(live || server.resolvedUrls.local[0])
  await ready()
  assert.equal(await p.isChecked('#left-use'), false)
  await key('7')
  await left()
  await lock()
  await lamp(false)
  if (!live) assert.ok(await p.evaluate(() => game.punch > 0))
  await p.mouse.click(624, 341, right)
  await lamp(true)
  await p.waitForTimeout(420)
  assert.equal(await warning().count(), 0)
  await p.mouse.down(right)
  await p.mouse.move(652, 352, { steps: 2 })
  await warning().waitFor()
  await p.mouse.up(right)
  await lamp(false)
  assert.match(await warning().innerText(), /按 R.*设置/)
  await shot('gesture')
  await p.mouse.down(right)
  await p.waitForTimeout(480)
  await p.mouse.up(right)
  await lamp(true)
  assert.equal(await warning().count(), 0)
  console.log('PASS 默认左键挥手、右键点按一次使用、锁定中拖动提醒且不重复')

  const locked = () =>
    p.waitForFunction(
      () =>
        document.pointerLockElement === document.querySelector('#world') &&
        document.body.classList.contains('aiming')
    )
  const released = () =>
    p.waitForFunction(() => !document.pointerLockElement && !document.body.classList.contains('aiming'))
  for (const [hotkey, page] of [
    ['b', 'backpack'],
    ['o', 'options'],
    ['g', 'map-page'],
    ['j', 'album'],
    ['k', 'photo-page'],
    ['l', 'bell-page'],
    ['/', 'key-page'],
    ['y', 'wardrobe'],
  ]) {
    await key(hotkey)
    await released()
    await p.waitForSelector('#' + page + ':visible')
    if (hotkey === 'b') {
      await key('y', 'f')
      await p.waitForSelector('#backpack:visible')
      assert.equal(await p.evaluate(() => document.pointerLockElement), null)
      await key('b')
    } else if (hotkey === 'g') await p.locator('#back').click()
    else await key('f')
    await locked()
  }
  if (!live) {
    await key('F3')
    await released()
    await key('F3')
    await locked()
  }
  await key('b')
  await released()
  await key('Escape')
  assert.ok(await p.isVisible('#backpack'))
  await key('f')
  await locked()
  await unlock()
  await key('b', 'b')
  await released()
  assert.ok(await p.isHidden('#panel'))
  assert.equal(await p.locator('[data-key=Escape], [aria-keyshortcuts=Escape]').count(), 0)
  console.log('PASS 八个面板、嵌套衣橱和点击关闭均恢复原生锁定，主动释放后保持自由')
  await key('o', 'ArrowUp', 'Space')
  assert.equal(await p.isChecked('#left-use'), true)
  await shot('settings')
  await key('f', '/')
  assert.match(await p.innerText('#mouse-guide'), /左键或 R/)
  await key('f')
  await p.reload()
  await ready()
  assert.equal(await p.isChecked('#left-use'), true)
  await key('7')
  await lamp(false)
  await p.mouse.move(498, 365)
  await p.mouse.down()
  await p.mouse.move(578, 360, { steps: 3 })
  await p.mouse.up()
  await lamp(false)
  assert.equal(await p.locator('body.aiming').count(), 0)
  await left()
  await lock()
  await lamp(true)
  await left()
  await lamp(false)
  await key('r', 'x')
  await lamp(true)
  await key('1')
  if (!live) await p.waitForFunction(() => game.punch === 0)
  await left()
  if (!live) assert.ok(await p.evaluate(() => game.punch > 0))
  await lamp(true)
  await unlock()
  console.log('PASS 左键使用持久化、拖动只转向、锁定前后单次触发、空手挥手与 R / X')

  await key('7')
  await p.mouse.move(623, 340)
  await p.mouse.down(right)
  await key('o')
  await p.waitForTimeout(450)
  await p.mouse.up(right)
  await key('f')
  assert.equal(await warning().count(), 0)
  await p.mouse.down(right)
  await warning().waitFor()
  await p.mouse.up(right)
  assert.match(await warning().innerText(), /左键或 R/)
  for (const [width, height] of [
    [1231, 694],
    [1100, 640],
    [1024, 768],
    [960, 540],
    [768, 576],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height })
    await warning().waitFor()
    const overlaps = await p.evaluate(() => {
      const tip = document.querySelector('#tip').getBoundingClientRect()
      return [...document.querySelectorAll('#hud header button,#bell,#hud-tools button,#notice')]
        .filter((el) => {
          const b = el.getBoundingClientRect()
          return b.left < tip.right && b.right > tip.left && b.top < tip.bottom && b.bottom > tip.top
        })
        .map((el) => el.id)
    })
    assert.deepEqual(overlaps, [], 'gesture warning overlaps at ' + width)
  }
  await key('o', 'ArrowUp', 'Enter', 'f')
  assert.equal(await p.isChecked('#left-use'), false)
  await key('b')
  const wand = p.locator('#backpack [data-item=stardust]')
  await wand.click()
  assert.match(await p.innerText('#use-slot'), /拿在手上/)
  await p.locator('#use-slot').click()
  await p.waitForSelector('body.throwing #crosshair:visible')
  assert.equal(await p.getAttribute('#belt [data-item=stardust]', 'aria-pressed'), 'true')
  if (!live) assert.equal(await p.evaluate(() => game.toys.active.length), 0)
  await key('r')
  if (!live) await p.waitForFunction(() => game.toys.active.some((t) => t.id === 'stardust'))
  assert.deepEqual(errors, [])
  console.log('PASS 菜单取消待发提醒、未锁定时长按提醒、恢复默认操作和手持礼花先瞄准再发射')
} finally {
  await browser?.close()
  await server?.close()
}
