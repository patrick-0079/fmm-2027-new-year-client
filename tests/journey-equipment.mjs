import assert from 'node:assert/strict'
import { join } from 'node:path'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'
import { BELT, journeyItems, travelToy } from '../src/core/items.ts'
import { journeyMarks } from '../src/core/passport.ts'
import { fableUses } from '../src/fable-plan.ts'

// Only the initial collection and standing position are supplied. All
// arrangement, selection, use and travel after that go through real controls.
const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4684, strictPort: true, watch: null, hmr: false },
})
let browser
try {
  await server.listen()
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1040, height: 664 } })
  page.setDefaultTimeout(15000)
  const errors = watch(page)
  const url = server.resolvedUrls.local[0]
  const key = (code) => page.keyboard.press(code)
  const frame = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    )
  const snap = (name) =>
    page.screenshot({ path: join(process.env.FMM_SCREEN_DIR || output, 'equipment-' + name + '.png') })
  const hand = () => page.evaluate(() => game.pack.hand)
  const belt = (id) => page.locator('#belt .slot[data-item="' + id + '"]')
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort()
  )
  // Avoid overlapping the calendar's automatic midnight parade.
  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00Z'))
  await page.addInitScript(() => {
    localStorage.setItem('fufu2027.sound', 'off')
    window.addEventListener('fmm:ready', ({ detail: api }) => {
      window.port = api
      window.flares = []
      api.on('own', (event) => {
        if (event.type === 'fable') flares.push(event.id)
      })
    })
  })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(
    () => window.port && window.game?.worldLoaded && game.sources.has('dream'),
    null,
    { timeout: 75000 }
  )
  await page.evaluate(async (marks) => {
    game.quality = 'low'
    game.reduced = true
    game.resize()
    game.passport.restore({ version: 1, marks })
    game.dreamBook.restore(game.passport.bookmark())
    await document.fonts.ready
  }, journeyMarks)
  if (await page.isVisible('#notice')) await page.click('#accept')
  if (!(await page.evaluate(() => game.first))) await key('v')
  const coast = { x: 0, y: 0, z: 114.7, yaw: Math.PI, pitch: 0, crouching: false, grounded: true }
  assert.ok(await page.evaluate((pose) => port.correctPose(pose), coast))
  await frame()
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  assert.equal(journeyItems.length, 30)
  assert.equal(await page.evaluate(() => game.passport.complete), true)
  const seen = new Set()
  let fireworks = 0
  async function arrange(ids) {
    await key('b')
    await page.waitForSelector('#backpack:visible')
    await page.click('#bag-journey')
    assert.equal(await page.innerText('#bag-journey small'), '30/30')
    for (const [i, id] of ids.entries()) {
      const slot = page.locator('#storage .slot[data-item="' + id + '"]')
      await slot.click()
      assert.equal(await page.locator('#backpack .picked').getAttribute('data-item'), id)
      assert.equal(await slot.locator('i canvas').count(), 1)
      await key(String(i + 1))
      assert.equal(await page.evaluate((i) => game.pack.slots[i], i), id)
    }
    if (!seen.size) await snap('backpack')
    await key('x')
    await page.waitForSelector('#backpack', { state: 'hidden' })
    await frame()
  }
  async function check(id, n) {
    const toy = travelToy(id)
    if (toy) {
      assert.deepEqual(
        await page.evaluate(() => [
          game.passport.equipped,
          game.trinkets.toy?.id,
          game.trinkets.toy?.sequence,
        ]),
        [toy, toy, n],
        id
      )
    } else if (Object.hasOwn(fableUses, id)) {
      fireworks++
      await page.waitForFunction((id) => game.ownFable?.active?.id === id && game.ownFable.mesh.visible, id)
      assert.deepEqual(
        await page.evaluate(() => [
          game.passport.pinned,
          game.ownFable.active.mini,
          flares.length,
          flares.at(-1),
        ]),
        [id, false, fireworks, id],
        id
      )
    } else if (id === 'parade') {
      await page.waitForFunction(() => game.gala.show?.root.visible === true)
      assert.equal(
        await page.evaluate(
          () => game.scene.children.filter((o) => o.name === 'star-whale-procession').length
        ),
        1
      )
      if (n > 1) assert.match(await page.innerText('#tip'), /还在夜空/)
    } else {
      assert.deepEqual(
        await page.evaluate(() => [game.passport.pinned, game.charms.act?.id, game.charms.act?.taps]),
        [id, id, n],
        id
      )
      if (id === 'keepsakeHare1') {
        // The new physical bell replaces the old floating copy. Keep the
        // summoned family in the world as the player taps again.
        assert.deepEqual(
          await page.evaluate(() => {
            const { palm, icon, parts } = game.charms.act
            return [palm.visible && icon.visible, parts.filter((o) => o.visible).length]
          }),
          [false, Math.min(n, 3)],
          id
        )
      }
      if (id === 'keepsakeWheel1') {
        // The race track itself is an interactive overlay.
        assert.ok(await page.evaluate(() => game.charms.act.palm.visible && game.charms.act.parts[1].visible))
      }
    }
    assert.equal(await hand(), id)
  }
  async function button(id) {
    await key('b')
    await page.waitForSelector('#backpack:visible')
    assert.equal(await page.locator('#hotbar .picked').getAttribute('data-item'), id)
    await page.click('#use-slot')
    await page.waitForSelector('#backpack', { state: 'hidden' })
    await frame()
  }
  async function readBook(id) {
    const where = () =>
      page.evaluate(() => [game.zone, game.pos.x, game.pos.y, game.pos.z, game.yaw, game.pitch])
    const start = await where()
    assert.ok(start[0] !== 'dream' && Math.abs(start[3] - coast.z) < 0.05)
    for (let i = 0; i < 3; i++) {
      if (i === 0) await key('q')
      else if (i === 1) await belt(id).click({ button: 'right' })
      else {
        await page.evaluate(() => {
          game.reduced = false
        })
        await button(id)
      }
      await page.waitForFunction(() => game.zone === 'dream' && !game.dreamBook.busy && game.grounded)
      assert.equal(await page.evaluate(() => game.dreamBook.save().page), 3)
      if (!i) await snap('dream')
      if (i === 0) await page.mouse.click(520, 332, { button: 'right' })
      else await key('q')
      await page.waitForFunction(() => game.zone !== 'dream' && !game.dreamBook.busy && game.grounded)
      const end = await where()
      assert.equal(end[0], start[0])
      for (let j = 1; j < end.length; j++)
        assert.ok(Math.abs(end[j] - start[j]) < 0.002, JSON.stringify({ start, end }))
      assert.equal(await hand(), id)
    }
  }
  for (let from = 0; from < journeyItems.length; from += BELT) {
    const ids = journeyItems.slice(from, from + BELT)
    await arrange(ids)
    for (const [i, id] of ids.entries()) {
      await key(String(i + 1))
      await frame()
      assert.equal(await hand(), id)
      assert.equal(await belt(id).getAttribute('aria-pressed'), 'true')
      assert.equal(await belt(id).locator('i canvas').count(), 1)
      assert.ok(
        await page.evaluate(() => game.hero.toolFirst.visible && game.hero.toolFirst.children.length === 1),
        id
      )
      if (id === 'bookTaken') await readBook(id)
      else {
        await button(id)
        await check(id, 1)
        await key('q')
        await frame()
        await check(id, 2)
        await page.mouse.click(520, 332, { button: 'right' })
        await frame()
        await check(id, 3)
        await belt(id).click({ button: 'right' })
        await frame()
        await check(id, 4)
        if (id === 'keepsakeFish3') {
          await page.waitForFunction(() => game.ownFable.active?.age > 0.8)
          await snap(id)
        }
        if (id === 'craft.jelly') await snap(id)
      }
      seen.add(id)
    }
    assert.deepEqual(errors, [])
    console.log('PASS actual backpack, digits and repeated input', seen.size, '/', journeyItems.length)
  }
  assert.equal(fireworks, 28)
  assert.equal(seen.size, 30)
  const retained = await page.evaluate((ids) => game.pack.slots.filter((x) => ids.includes(x)), journeyItems)
  assert.deepEqual(retained.sort(), [...journeyItems].sort())
  assert.deepEqual(errors, [])
  console.log('PASS 14 keepsakes, 7 fireworks, 7 companions, one parade and three round trips to the book')
} finally {
  await browser?.close()
  await server.close()
}
