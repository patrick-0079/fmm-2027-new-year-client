import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'

// Use a single local browser profile and one real game. Exercise both touch
// and keyboard on that page, including switching between the two mid-drag.
const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4708, strictPort: true, watch: null, hmr: false },
})
let browser
try {
  await server.listen()
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1180, height: 744 }, hasTouch: true })
  const errors = watch(p)
  const url = server.resolvedUrls.local[0]
  await p.route('**/*', (route) =>
    new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort()
  )
  p.setDefaultTimeout(15000)
  const frame = () =>
    p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const key = (k) => p.keyboard.press(k)
  const click = (selector) => p.click(selector)
  const snap = (name) => p.screenshot({ path: output + 'journey-bag-' + name + '.png' })
  const item = (id) => '#backpack .slot[data-item="' + id + '"]'
  const slot = (i) => '#backpack .slot[data-slot="' + i + '"]'
  const selected = () => p.locator('#backpack .picked').getAttribute('data-item')
  const contents = () => p.evaluate(() => game.pack.slots)
  const scroll = () => p.locator('#storage').evaluate((grid) => grid.scrollTop)
  const show = async () => {
    await key('b')
    await p.waitForSelector('#backpack')
  }
  const ready = async () => {
    await p.goto(url)
    await p.waitForFunction(() => window.game?.worldLoaded, null, { timeout: 60000 })
    await p.evaluate(async () => {
      game.quality = 'low'
      game.reduced = true
      game.resize()
      await document.fonts.ready
    })
    if (await p.isVisible('#notice')) await click('#accept')
  }
  const bounds = async () => {
    await frame()
    const problems = await p.evaluate(() => {
      const panel = document.querySelector('#panel')
      const issues = []
      if (panel.scrollHeight > panel.clientHeight + 2 || panel.scrollWidth > panel.clientWidth + 2)
        issues.push('panel overflow')
      for (const button of document.querySelectorAll(
        '#backpack button:not(.slot), #hotbar .slot, #back, #item-info, #item-name'
      )) {
        const r = button.getBoundingClientRect()
        if (!r.width) continue
        if (
          r.top < 0 ||
          r.bottom > innerHeight ||
          r.left < 0 ||
          r.right > innerWidth ||
          button.scrollWidth > button.clientWidth + 1
        )
          issues.push(button.id + ' clipped')
        if (
          button.tagName === 'BUTTON' &&
          !button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        )
          issues.push(button.id + ' covered')
      }
      const grid = document.querySelector('#storage').getBoundingClientRect()
      const mark = document.querySelector('#storage .picked')?.getBoundingClientRect()
      if (mark && (mark.top < grid.top - 1 || mark.bottom > grid.bottom + 1))
        issues.push('selected row clipped')
      return issues
    })
    assert.deepEqual(problems, [], JSON.stringify(p.viewportSize()))
  }
  await ready()
  await show()
  assert.equal(await p.locator('#storage .slot:visible').count(), 90)
  assert.equal(await p.locator('#hotbar .slot:visible').count(), 9)
  assert.match(await p.innerText('#capacity'), /\/99$/)
  const initial = await contents()
  await click('#bag-journey')
  assert.match(await p.innerText('#bag-empty'), /书屋.*游园册/)
  assert.equal(await p.locator('#storage .slot:visible').count(), 0)
  await key('PageDown')
  await key('ArrowUp')
  await click('#bag-all')
  await key('PageDown')
  await key('PageDown')
  assert.ok((await scroll()) > 0)
  await key('Home')
  assert.equal(await selected(), 'camera')
  await key('ArrowRight')
  await key('Space')
  await key('ArrowRight')
  await key('x')
  assert.equal(await selected(), 'willow')
  assert.deepEqual(await contents(), initial)
  console.log('PASS legacy items, 99 slots, empty journey hints and cancel')

  // Grant all seven chapters via the same marks as a returning player.
  await p.evaluate(async () => {
    const { journeyMarks } = await import('/src/core/passport.ts')
    game.passport.restore({ version: 1, marks: journeyMarks, equipped: 'hare' })
    game.dreamBook.restore(game.passport.bookmark())
  })
  await p.waitForFunction(() => document.querySelector('#bag-journey small').innerText === '30/30')
  await click('#bag-journey')
  const ids = await p.evaluate(async () => (await import('/src/core/items.ts')).journeyItems)
  const visible = await p
    .locator('#storage .slot:visible')
    .evaluateAll((buttons) => buttons.map((b) => b.dataset.item))
  assert.equal(ids.length, 30)
  assert.deepEqual(visible.sort(), [...ids].sort())
  assert.equal(await p.locator('#storage [data-kind="奇异烟花"]').count(), 7)
  assert.equal(await p.locator('#storage [data-kind="合成玩具"]').count(), 7)
  const bell = 'keepsakeHare1',
    fire = 'keepsakeHare3',
    toy = 'craft.hare'
  await click(item(bell))
  await key('2')
  assert.equal((await contents())[1], bell)
  assert.equal(await p.locator('#storage .slot:visible').count(), 29)
  await key('Shift+Enter')
  assert.equal(await selected(), bell)
  assert.ok(await p.isVisible('#storage .slot.picked'))
  await p.tap(item(fire))
  assert.match(await p.innerText('#use-slot'), /燃放/)
  await p.tap('#choose-slot')
  assert(await p.isVisible('#bag-status'))
  await p.tap(slot(3))
  assert.equal((await contents())[3], fire)
  assert(await p.isHidden('#bag-status'))
  await p.tap('#move-slot')
  assert.equal(await selected(), fire)
  assert(await p.isVisible('#storage .slot.picked'))
  await p.tap('#choose-slot')
  await p.tap('#choose-slot')
  assert.equal(await selected(), fire)
  assert(await p.isHidden('#bag-status'))
  await p.tap(item(toy))
  assert(await p.isVisible('#stow-slot'))
  await snap('complete')
  console.log('PASS 30 journey items, remapping occupied keys, tap to swap and quick return')

  for (const [width, height] of [
    [1024, 768],
    [866, 412],
    [740, 360],
    [640, 320],
    [568, 320],
    [550, 320],
    [390, 844],
    [360, 640],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    await frame()
    await p.tap(item(toy))
    await bounds()
    if (width === 568 || width === 390) await snap(width)
    await p.tap(item('bookTaken'))
    await bounds()
    await p.tap(item(fire))
    await bounds()
  }
  await p.setViewportSize({ width: 740, height: 360 })
  await frame()
  await p.tap(item(toy))
  const offset = await scroll()
  assert.ok(offset > 0)
  await p.tap('#bag-wardrobe')
  await p.waitForSelector('#wardrobe')
  await p.tap('#back')
  await p.waitForSelector('#backpack')
  assert.equal(await selected(), toy)
  assert.equal(await p.getAttribute('#bag-journey', 'aria-pressed'), 'true')
  assert(Math.abs((await scroll()) - offset) < 1)
  await p.tap('#stow-slot')
  assert.equal(await p.evaluate(() => game.passport.equipped), null)
  assert(await p.isHidden('#stow-slot'))
  await p.setViewportSize({ width: 1180, height: 744 })
  await click('#bag-all')
  await frame()
  const before = await contents()
  const source = await p.locator(slot(2)).boundingBox()
  const grid = await p.locator('#storage').boundingBox()
  await p.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await p.mouse.down()
  await p.mouse.move(grid.x + grid.width / 2, grid.y + grid.height - 6, { steps: 4 })
  await p.waitForSelector('#drag-item:visible')
  await p.waitForFunction(() => {
    const el = document.querySelector('#storage')
    return el.scrollTop + el.clientHeight >= el.scrollHeight - 1
  })
  const destination = await p.locator(slot(98)).boundingBox()
  await p.mouse.move(destination.x + destination.width / 2, destination.y + destination.height / 2)
  await p.mouse.up()
  const after = await contents()
  assert.equal(after[98], before[2])
  assert.equal(after[2], before[98])
  assert.deepEqual(after.filter(Boolean).sort(), before.filter(Boolean).sort())
  assert.equal(await p.locator('#backpack .slot.picked:focus').count(), 1)
  await key('Tab')
  assert.equal(await p.locator('#move-slot:focus').count(), 1)
  await key('x')
  console.log('PASS touch layout, wardrobe return, unwear toy, long drag to slot 99 and keyboard focus')
  await p.evaluate(() => {
    game.clock.pause(true, Date.now())
    game.clock.set(Date.parse('2026-12-30T22:45:00+08:00'), Date.now())
    game.go('garden', 0, 11.09)
  })
  const fromAlbum = async (id) => {
    await key('End')
    await p.waitForSelector('#passport')
    if (id === 'parade') await click('#pass-parade')
    else {
      await click('#pass-hare')
      if (id === toy) await click('#pass-prize button')
      else {
        await click('#pass-items [data-goal="' + id + '"]')
        await click('#pass-play')
      }
    }
    await p.waitForSelector('#backpack')
    assert.equal(await selected(), id)
    assert.equal(await p.locator(item(id) + ':focus').count(), 1)
    assert.equal(await p.getAttribute('#bag-journey', 'aria-pressed'), 'true')
    await bounds()
  }
  await fromAlbum(bell)
  await p.click(item(bell), { button: 'right' })
  await p.waitForFunction((id) => game.pack.hand === id && game.charms.act?.id === id, bell)
  await fromAlbum(bell)
  assert.equal(await p.locator('#hotbar .picked').count(), 1)
  await key('x')
  await fromAlbum(fire)
  await key('q')
  await p.waitForFunction((id) => game.pack.hand === id && game.ownFable?.mesh.visible, fire)
  await fromAlbum(toy)
  await p.tap('#use-slot')
  await p.waitForFunction(
    (id) => game.pack.hand === id && game.passport.equipped === 'hare' && game.trinkets.toy?.age < 2,
    toy
  )
  await fromAlbum('parade')
  await click('#use-slot')
  await p.waitForFunction(() => game.pack.hand === 'parade' && game.celebrationAge < 4)
  await p.waitForFunction(() => game.grounded)
  const anchor = await p.evaluate(() => [game.pos.x, game.pos.z])
  await show()
  await click('#bag-journey')
  await click(item('bookTaken'))
  await key('Enter')
  await p.waitForFunction(
    () => game.pack.hand === 'bookTaken' && game.zone === 'dream' && !game.dreamBook.busy
  )
  assert.match(await p.innerText('#bookmark'), /回到出发地/)
  await key('q')
  await p.waitForFunction(() => game.zone !== 'dream' && !game.dreamBook.busy)
  assert.deepEqual(await p.evaluate(() => [game.pos.x, game.pos.z]), anchor)
  const assembled = await contents()
  await ready()
  assert.deepEqual(await contents(), assembled)
  await show()
  assert.equal(await selected(), 'bookTaken')
  assert.equal(await p.getAttribute('#bag-all', 'aria-pressed'), 'true')
  assert.equal(await p.innerText('#bag-journey small'), '30/30')
  console.log('PASS passport links, hotbar reuse, right-click, Q, toy, parade, return from book and reload')
  // Return with all materials and the default layout. Fill the last free
  // slot so equipping a book would displace the bell from slot nine.
  await p.evaluate(() => {
    localStorage.setItem('fufu2027.pieces', 'ribbon,silver,stone')
    localStorage.removeItem('fufu2027.inventory')
  })
  await ready()
  await show()
  await click(item('camera'))
  await key('1')
  await key('x')
  await key('9')
  await key('q')
  await p.waitForFunction(() => game.away && !document.querySelector('#crossfade.active'))
  const packed = await contents()
  assert(packed.slice(0, 9).every(Boolean))
  assert.equal(packed[8], 'moonbell')
  assert(packed.indexOf('bookTaken') >= 9)
  await show()
  await click('#bag-journey')
  await click(item('bookTaken'))
  await p.tap('#use-slot')
  await p.waitForSelector('#tip:visible')
  assert.match(await p.innerText('#tip'), /离开花海/)
  assert.deepEqual(await contents(), packed)
  assert.equal(await p.evaluate(() => game.pack.hand), 'moonbell')
  await key('q')
  await p.waitForFunction(() => !game.away && !document.querySelector('#crossfade.active'))
  console.log('PASS a refused book leaves the full hotbar intact and the return bell ready')
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
