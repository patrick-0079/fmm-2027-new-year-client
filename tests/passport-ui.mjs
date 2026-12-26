import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'

const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4697, strictPort: true, watch: null, hmr: false },
})
let browser, page
try {
  await server.listen()
  browser = await launch()
  page = await browser.newPage({ viewport: { width: 1240, height: 820 }, hasTouch: true })
  const errors = watch(page)
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(url).origin ? r.continue() : r.abort()
  )
  page.setDefaultTimeout(30000)
  page.on('pageerror', (err) => console.error(String(err)))
  const enter = async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.game?.sources.has('town'))
    await page.evaluate(async () => {
      game.quality = 'low'
      game.resize()
      game.reduced = true
      await document.fonts.ready
    })
  }
  const key = (k) => page.keyboard.press(k)
  const click = (selector) => page.click(selector)
  const open = async () => {
    await key('End')
    await page.waitForSelector('#passport:visible')
  }
  const closed = async () => {
    await page.waitForSelector('#passport', { state: 'hidden' })
    assert.equal(await page.locator('#star-workshop').count(), 0)
    assert.equal(await page.locator('#panel.passport-mode').count(), 0)
  }
  const snap = async (name) => page.screenshot({ path: output + 'pass-' + name + '.png' })
  const bounds = async () => {
    const data = await page.evaluate(() => {
      const panel = document.querySelector('#panel')
      const book = document.querySelector('#star-workshop') ?? document.querySelector('#pass-paper')
      return {
        x: panel.scrollWidth - panel.clientWidth,
        y: panel.scrollHeight - panel.clientHeight,
        paper: book.scrollWidth - book.clientWidth,
        buttons: [...book.querySelectorAll('button')]
          .filter((b) => {
            if (!b.clientWidth) return false
            const box = b.getBoundingClientRect()
            // The dials' stars intentionally overhang the brass rings.
            return (
              box.left < 0 ||
              box.right > innerWidth ||
              (!b.closest('.craft-dials') && b.scrollWidth > b.clientWidth + 1)
            )
          })
          .map((b) => b.innerText),
      }
    })
    assert.ok(data.x < 2 && data.y < 90 && data.paper < 2 && !data.buttons.length, JSON.stringify(data))
  }
  const goal = (id) => 'button[data-goal="' + id + '"]'
  const prize = '#pass-prize button'
  const workshops = async (prefix) => {
    await click(prize)
    await page.waitForSelector('#star-workshop:visible')
    await bounds()
    await snap(prefix)
    assert.equal(await page.locator('.craft-dials button').count(), 3)
    assert.ok(await page.isDisabled('.craft-actions .accent'))
  }
  const steps = async () => {
    const dial = page.locator('.craft-dials button')
    for (let i = 0; i < 3; i++) {
      const d = dial.nth(i)
      for (let j = 0; j < 3 && (await d.getAttribute('aria-pressed')) !== 'true'; j++) await d.click()
      assert.equal(await d.getAttribute('aria-pressed'), 'true')
    }
    assert.ok(await page.isEnabled('.craft-actions .accent'))
    await key('Enter')
    await closed()
  }
  await enter()
  const chapters = await page.evaluate(async () => (await import('/src/core/passport.ts')).chapters)
  assert.equal(chapters.length, 7)
  await open()
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pass-hare')
  assert.ok(await page.isDisabled(prize))
  assert.ok(await page.isHidden('#pass-parade'))
  assert.equal(await page.locator('#pass-items button').count(), 3)
  assert.equal(await page.locator('#pass-challenges button').count(), 3)
  assert.equal(await page.innerText('#pass-clue span'), chapters[0].goals[0].hint)
  assert.ok(await page.isHidden('#pass-use'))
  await snap('album')
  await key('ArrowRight')
  assert.equal(await page.evaluate(() => document.activeElement.id), 'pass-kite')
  await key('End')
  await closed()
  await open()
  const first = chapters[1]
  await click(goal(first.goals[3].id))
  assert.equal(await page.innerText('#pass-clue span'), first.goals[3].hint)
  await page.evaluate(() => game.passport.collect('bayBerry', true))
  await page.waitForFunction(
    () => document.querySelector('[data-goal="fairDinner"] small').innerText.trim() === '1/3'
  )
  await page.evaluate((groups) => {
    for (const chapter of groups)
      for (const goal of chapter.goals) for (const mark of goal.marks) game.passport.collect(mark, true)
  }, chapters)
  await page.waitForFunction(() => document.querySelector('#pass-prize button').innerText === '合成')
  assert.equal(await page.innerText('#pass-summary span:first-child strong'), '21/21')
  await click(goal(first.goals[2].id))
  assert.equal(await page.innerText('#pass-clue b'), '奇异烟花')
  assert.ok((await page.innerText('#pass-clue span')).length > 5)
  await snap('complete-page')
  await page.evaluate(() => {
    const use = game.useSouvenir
    window.souvenirCount = 0
    game.useSouvenir = () => {
      window.souvenirCount++
      use.call(game)
    }
  })
  await click('#pass-play')
  assert.equal(await page.innerText('#item-name'), first.goals[2].name)
  assert.equal(await page.evaluate(() => window.souvenirCount), 0)
  await click('#use-slot')
  await closed()
  assert.equal(await page.evaluate(() => game.passport.pinned), first.goals[2].id)
  assert.equal(await page.evaluate(() => window.souvenirCount), 1)
  await key('PageUp')
  assert.equal(await page.evaluate(() => window.souvenirCount), 2)
  await open()
  assert.ok(await page.isVisible('#pass-unpin'))
  await click('#pass-unpin')
  assert.equal(await page.evaluate(() => game.passport.pinned), null)
  await workshops('bench')
  await key('End')
  await closed()
  await open()
  await workshops('bench-cancel')
  await click('.craft-actions button:first-child')
  assert.ok(await page.isHidden('#star-workshop'))
  assert.equal(await page.innerText(prize), '合成')
  assert.equal(await page.evaluate(() => document.activeElement.closest('#pass-prize') !== null), true)
  for (const [i, chapter] of chapters.entries()) {
    const [width, height] = [
      [1240, 820],
      [390, 780],
      [360, 640],
      [667, 375],
      [550, 320],
      [844, 390],
      [1024, 768],
    ][i]
    await page.setViewportSize({ width, height })
    await page.tap('#pass-' + chapter.id)
    for (const item of chapter.goals.filter((g) => g.kind === 'find')) {
      await page.tap(goal(item.id))
      assert.ok(await page.isVisible('#pass-play'))
      const hint = await page.innerText('#pass-clue span')
      assert.ok(hint.length > 5 && hint !== item.hint)
    }
    await bounds()
    await snap('page-' + width)
    await workshops('bench-' + width)
    await steps()
    assert.equal(await page.evaluate(() => game.passport.equipped), chapter.id)
    await key('Quote')
    await open()
    assert.equal(await page.innerText(prize), '看背包')
  }
  assert.ok(await page.evaluate(() => game.passport.complete))
  for (const [width, height] of [
    [1024, 768],
    [360, 640],
    [667, 375],
    [550, 320],
  ]) {
    await page.setViewportSize({ width, height })
    assert.ok(await page.isVisible('#pass-parade'))
    await bounds()
    await snap('collected-' + width)
  }
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.evaluate(() => {
    game.clock.pause(true, Date.now())
    game.clock.set(Date.parse('2026-12-30T22:45:00+08:00'), Date.now())
    game.pitch = 0.26
  })
  await page.tap('#pass-parade')
  assert.equal(await page.innerText('#item-name'), '星鲸巡游')
  await page.tap('#use-slot')
  await closed()
  await page.waitForFunction(() => game.celebrationAge < 4)
  await page.waitForFunction(
    () => game.celebrationAge > 1.86 && game.scene.getObjectByName('star-whale-procession')?.visible
  )
  await snap('parade')
  await key('PageDown')
  assert.ok(await page.evaluate(() => game.celebrationAge >= 1.86))
  await open()
  await click(prize)
  assert.equal(await page.innerText('#item-name'), chapters.at(-1).reward)
  await click('#stow-slot')
  assert.equal(await page.evaluate(() => game.passport.equipped), null)
  await click('#use-slot')
  await closed()
  await open()
  await click('#pass-hare')
  await click(goal(chapters[0].goals[0].id))
  await click('#pass-play')
  await click('#use-slot')
  await closed()
  await page.waitForFunction(() => !!JSON.parse(localStorage.getItem('fufu2027.passport'))?.pinned)
  await enter()
  assert.equal(await page.evaluate(() => game.passport.pinned), chapters[0].goals[0].id)
  assert.equal(await page.evaluate(() => game.passport.equipped), chapters.at(-1).id)
  assert.ok(await page.evaluate(() => game.passport.complete))
  assert.deepEqual(errors, [])
  console.log(
    'OK 21 item previews, pins, keyboard and touch, progress, seven workshops, equipment, parade and reload'
  )
} catch (e) {
  await page?.screenshot({ path: output + 'pass-error.png' }).catch(() => {})
  throw e
} finally {
  await browser?.close()
  await server.close()
}
