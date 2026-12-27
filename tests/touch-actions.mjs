import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { checkCameraLayout, launch, output, watch } from './browser-support.mjs'
import { touchLayout } from './touch-layout.mjs'

export const tablet = {
  hasTouch: true,
  isMobile: true,
  viewport: { width: 1024, height: 768 },
  screen: { width: 1024, height: 768 },
  deviceScaleFactor: 1.5,
}

// CDP sends the changed contacts with stable IDs. An empty touchEnd would
// release *every* finger, hiding bugs in independent pointer capture.
export async function fingers(page) {
  const cdp = await page.context().newCDPSession(page)
  const active = new Map()
  const send = (type, point) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
  async function down(id, target, dx = 0, dy = 0) {
    assert(!active.has(id))
    let { x, y } = target
    if (typeof target === 'string') {
      const box = await page.locator(target).boundingBox()
      assert(box, target + ' must be visible')
      x = box.x + box.width / 2
      y = box.y + box.height / 2
      assert(
        await page.evaluate(
          ([x, y, selector]) => !!document.elementFromPoint(x, y)?.closest(selector),
          [x + dx, y + dy, target]
        ),
        target + ' must be reachable by touch'
      )
    }
    const point = { id, x: x + dx, y: y + dy }
    active.set(id, point)
    await send('touchStart', point)
  }
  async function up(id) {
    assert(active.has(id))
    await send('touchEnd', active.get(id))
    active.delete(id)
  }
  return {
    down,
    up,
    async move(id, dx, dy) {
      const point = active.get(id)
      assert(point)
      point.x += dx
      point.y += dy
      await send('touchMove', point)
    },
    async tap(id, selector) {
      await down(id, selector)
      await up(id)
    },
    async cancel() {
      await send('touchCancel')
      active.clear()
    },
  }
}

async function landscape(page) {
  const tool = async (selector) => {
    if (!(await page.isVisible(selector))) await page.tap('#more-tools')
    await page.tap(selector)
  }
  await page.tap('#belt .slot:first-child')
  for (const [width, height] of [
    [866, 412],
    [640, 320],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height })
    for (const [button, section] of [
      ['#menu', '#options'],
      ['#bag', '#backpack'],
      ['#dress-up', '#wardrobe'],
      ['#show-emotes', '#emote-page'],
      ['#pictures', '#photo-empty'],
    ]) {
      await tool(button)
      await page.waitForSelector(section)
      const overflow = await page
        .locator('#panel')
        .evaluate((p) => Math.max(p.scrollWidth - p.clientWidth, p.scrollHeight - p.clientHeight))
      assert(overflow <= 2, section + ' should fit at ' + width + '×' + height + ', overflow ' + overflow)
      if (button === '#menu') {
        await page.tap('#guide')
        await page.waitForSelector('#touch-groups')
        await page.waitForSelector('#guide-scroll')
        assert.equal(await page.innerText('#panel-title'), '触控指南')
        assert.match(await page.innerText('#touch-groups'), /摇杆[\s\S]*自拍[\s\S]*下载 PNG/)
        assert.doesNotMatch(await page.innerText('#key-page'), /左键|滚轮|WASD/)
        assert.equal(await page.locator('#key-page kbd:visible').count(), 0)
        const fits = () =>
          page.locator('#guide-body').evaluate((body) => {
            const panel = body.closest('dialog')
            return (
              body.clientHeight > 100 &&
              body.scrollWidth <= body.clientWidth + 1 &&
              panel.scrollHeight <= panel.clientHeight + 1 &&
              [...panel.querySelectorAll('#back, #key-page button')].every((btn) => {
                const r = btn.getBoundingClientRect()
                return btn.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
              })
            )
          })
        assert(await fits(), 'touch guide at ' + width)
        await page.tap('#guide-switch')
        await page.waitForSelector('#key-groups')
        await page.waitForSelector('#guide-scroll', { state: 'hidden' })
        assert.match(await page.innerText('#key-groups'), /左键/)
        assert(await fits(), 'key guide at ' + width)
        await page.keyboard.press('PageDown')
        await page.waitForFunction(() => document.getElementById('guide-body').scrollTop > 0)
        await page.tap('#guide-switch')
        await page.waitForSelector('#touch-groups')
        assert.equal(await page.locator('#guide-body').evaluate((el) => el.scrollTop), 0)
        await page.tap('#guide-settings')
        await page.waitForSelector('#options')
      }
      if (button === '#bag') {
        assert.doesNotMatch(await page.innerText('#item-info'), /按 Y/)
        const picked = page.locator('#storage .slot[data-item]:not([data-item=""])').last()
        const offset = () => page.locator('#storage').evaluate((grid) => grid.scrollTop)
        for (const finish of ['#back', '#save-look']) {
          await picked.tap()
          const before = await offset()
          assert(before > 0, 'scroll to lower inventory rows')
          await page.tap('#bag-wardrobe')
          await page.waitForSelector('#wardrobe')
          await page.tap(finish)
          await page.waitForSelector('#backpack')
          assert.equal(await picked.getAttribute('aria-current'), 'true')
          assert(await picked.evaluate((b) => document.activeElement === b))
          assert(Math.abs((await offset()) - before) < 1, 'restore inventory scroll after ' + finish)
        }
        if (width === 866) {
          const visible = async () => {
            // Let the browser deliver this resize before changing size again.
            await page.evaluate(
              () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
            )
            const inView = await page.evaluate(() => {
              const grid = document.querySelector('#storage').getBoundingClientRect()
              const item = document.querySelector('#storage .picked').getBoundingClientRect()
              return item.top >= grid.top - 1 && item.bottom <= grid.bottom + 1
            })
            assert(inView, 'full selected row after resize')
          }
          await page.tap('#bag-wardrobe')
          await page.setViewportSize({ width: 740, height: 360 })
          await page.tap('#back')
          await visible()
          assert.equal(await picked.getAttribute('aria-current'), 'true')
          await page.setViewportSize({ width, height })
          await visible()
          await page.setViewportSize({ width: 740, height: 360 })
          await visible()
          await page.locator('#storage').evaluate((grid) => grid.scrollTo(0, 0))
          await page.tap('#bag-wardrobe')
          await page.tap('#save-look')
          assert.equal(await offset(), 0, 'keep a deliberate scroll away from the inspected item')
          await page.setViewportSize({ width, height })
          await visible()
          const hot = page.locator('#hotbar [data-slot="4"]')
          await hot.tap()
          await page.keyboard.press('Space')
          assert(await page.isVisible('#bag-status'))
          assert(await hot.evaluate((b) => b.classList.contains('carried')))
          await page.keyboard.press('x')
          assert(await page.isHidden('#bag-status'))
          assert(await page.isVisible('#backpack'))
        }
        await page.tap('#back')
        await tool('#bag')
        await page.waitForSelector('#backpack')
        assert.equal(await offset(), 0)
        assert.equal(await page.locator('#hotbar .slot.picked').count(), 1)
      }
      if (button === '#show-emotes') assert.equal(await page.locator('#emote-page kbd:visible').count(), 0)
      if (button === '#pictures') assert.doesNotMatch(await page.innerText(section), /按 P|左键/)
      await page.tap('#back')
    }
  }
  await tool('#equip-camera')
  await page.waitForSelector('#shutter')
  assert.doesNotMatch(await page.innerText('#camera-guide'), /滚轮|左键/)
  await page.tap('#zoom-in')
  await page.tap('#zoom-out')
  assert.equal(await page.innerText('#zoom-level'), '1×')
  await page.tap('#tripod')
  await page.waitForSelector('#tripod[aria-pressed=true]')
  assert.doesNotMatch(await page.innerText('#tip'), /方向键|WASD/)
  await checkCameraLayout(page, '#tip')
  await page.setViewportSize({ width: 480, height: 320 })
  await page.waitForSelector('#tip', { state: 'hidden' })
  if (await page.isVisible('#notice')) {
    assert.match(await page.innerText('#notice'), /720p/)
    await page.tap('#accept')
  }
  await checkCameraLayout(page, '#camera-guide')
  await page.tap('#shutter')
  await page.waitForSelector('#last-shot')
  await checkCameraLayout(page, '#last-shot')
  await page.setViewportSize({ width: 568, height: 320 })
  await checkCameraLayout(page, '#last-shot')
  await page.tap('#last-shot')
  await page.waitForSelector('#photo-sheet')
}

async function postcard(page) {
  await page.reload()
  await page.waitForFunction(() => window.game?.worldLoaded)
  await page.evaluate(() => game.teleport(15.6, 27.6, -0.5094, -0.106, 0.0695))
  await page.waitForFunction(() => game.near()?.id === 'post')
  await page.tap('#action')
  await page.waitForSelector('#mailbox')
  const check = async (width, height) => {
    await page.setViewportSize({ width, height })
    const clipped = await page.evaluate(() => {
      const controls = document.querySelectorAll(
        document.querySelector('#wish-text').readOnly
          ? '#wish-text, #card-close'
          : '#wish-text, #choose-stamp button, #leave-post, #seal'
      )
      return [...controls]
        .filter((el) => {
          if (!el.offsetWidth) return true
          const r = el.getBoundingClientRect()
          return (
            r.top < 0 ||
            r.bottom > innerHeight ||
            r.left < 0 ||
            r.right > innerWidth ||
            !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          )
        })
        .map((el) => el.id || el.title)
    })
    assert.deepEqual(clipped, [], 'postcard controls at ' + width + '×' + height)
  }
  for (const width of [866, 674, 568, 480]) {
    for (const height of [320, 151, 83]) await check(width, height)
  }
  await page.fill('#wish-text', '元旦快乐！'.repeat(20))
  await check(568, 83)
  await page.tap('#choose-stamp button:last-child')
  await check(568, 320)
  await page.tap('#seal')
  await page.waitForSelector('#mailbox', { state: 'hidden' })
  if (!(await page.isVisible('#open-card'))) await page.tap('#more-tools')
  await page.tap('#open-card')
  await page.waitForSelector('#card-close')
  await check(480, 320)
  await check(568, 320)
  assert.equal(await page.getAttribute('#stationery', 'data-stamp'), '3')
  assert.equal(await page.inputValue('#wish-text'), '元旦快乐！'.repeat(20))
  await page.tap('#card-close')
}

async function world() {
  const server = await createServer({
    mode: 'debug',
    server: { host: '127.0.0.1', port: 5297, hmr: false, watch: null },
    logLevel: 'error',
  })
  let browser
  try {
    await server.listen()
    browser = await launch()
    const page = await browser.newPage(tablet)
    const errors = watch(page)
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForFunction(() => window.game?.worldLoaded)
    const keycap = () => page.locator('#bag').evaluate((b) => getComputedStyle(b, '::after').content)
    assert.equal(await keycap(), 'none')
    await page.evaluate(() => {
      const input = document.createElement('input')
      input.id = 'typing'
      document.body.append(input)
      input.focus()
    })
    await page.keyboard.type('bg')
    assert(await page.isVisible('#joystick'), 'typing must not hide the movement controls')
    assert(await page.isHidden('#panel'))
    await page.evaluate(() => document.getElementById('typing').remove())
    await page.keyboard.press('o')
    assert.equal(await keycap(), '"B"')
    await page.keyboard.press('x')
    await page.tap('#bag')
    await page.waitForSelector('#backpack')
    await page.tap('#back')
    assert(await page.isVisible('#joystick'), 'a tap on the HUD restores touch controls after a shortcut')
    assert.equal(await keycap(), 'none')
    await page.touchscreen.tap(735, 378)
    await page.waitForSelector('#joystick')
    const touch = await fingers(page)
    const pose = () => page.evaluate(() => ({ x: game.pos.x, z: game.pos.z, yaw: game.yaw }))
    const moving = async () =>
      page.waitForFunction(({ x, z }) => Math.hypot(game.pos.x - x, game.pos.z - z) > 0.12, await pose(), {
        timeout: 3000,
      })
    const state = () => page.evaluate(() => [game.crouching, game.lamp])
    await page.tap('#belt [data-item="lantern"]')
    await page.waitForFunction(() => game.pack.hand === 'lantern')
    assert.deepEqual(await state(), [false, false])
    await touch.down(0, '#joystick', 0, -24)
    await moving()
    await touch.tap(1, '#crouch')
    await moving()
    await touch.tap(2, '#use')
    await moving()
    await page.screenshot({ path: output + 'touch-moving-actions.png' })
    assert.deepEqual(await state(), [true, true], 'walking + crouching + lit lantern')
    await touch.tap(1, '#belt [data-item="sakura"]')
    await moving()
    assert.equal(await page.evaluate(() => game.pack.hand), 'sakura', 'change item while moving')
    await touch.tap(1, '#belt [data-item="lantern"]')
    await moving()
    assert.equal(await page.evaluate(() => game.pack.hand), 'lantern')
    await touch.down(1, { x: 810, y: 372 })
    await touch.move(1, -36, 0)
    await touch.tap(2, '#use')
    await touch.tap(2, '#crouch')
    await moving()
    assert.deepEqual(await state(), [false, false], 'third finger can toggle both actions off')
    const yaw = (await pose()).yaw
    await touch.up(0)
    await page.waitForFunction(() => document.querySelector('#knob').style.transform === '')
    await touch.move(1, -44, 0)
    await page.waitForFunction((before) => Math.abs(game.yaw - before) > 0.05, yaw)
    await touch.up(1)
    await touch.down(0, '#joystick', 0, -25)
    await touch.tap(1, '#jump')
    await page.waitForFunction(() => !game.grounded)
    await moving()
    await touch.cancel()
    await page.waitForFunction(() => game.grounded && document.querySelector('#knob').style.transform === '')
    await page.tap('#crouch')
    await page.tap('#use')
    await page.waitForFunction(() => game.crouching && game.lamp)
    await page.waitForTimeout(150)
    assert.deepEqual(await state(), [true, true], 'single taps must not trigger twice')
    await page.click('#use')
    await page.click('#crouch')
    await page.waitForFunction(() => !game.crouching && !game.lamp)
    await page.click('#belt [data-item="sakura"]')
    assert.equal(await page.evaluate(() => game.pack.hand), 'sakura', 'mouse still works after touch')
    await landscape(page)
    await postcard(page)
    await touchLayout(page, touch)
    assert.deepEqual(errors, [])
    console.log(
      'OK world touch: joystick, crouch, lantern, slots, camera, jump, independent release, cancel, single taps, mouse'
    )
  } finally {
    await browser?.close()
    await server.close()
  }
}

if (import.meta.main) await world()
