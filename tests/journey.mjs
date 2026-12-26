import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch, output } from './browser-support.mjs'
import { loadWorld, survey } from './routes.mjs'
import { avatarModels, preset } from '../src/avatar-models.ts'
import { ensemble } from '../src/wardrobe.ts'
import { keepsakeItems } from '../src/keepsake-plan.ts'
import { chapters } from '../src/core/passport.ts'

// A fresh local browser. The public hooks move us to surveyed standing
// positions, supply temporary profiles, and relay another player's events.
// Inputs and the workshop drive all new progress. The debug build lets the
// assertions also inspect book state and the actual rendered effects.
const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4691, strictPort: true, watch: null, hmr: false },
})
const profile = (badge) => ({
  dress: { form: preset(), look: ensemble('spring'), badge },
  suits: ['spring', 'plum'],
  items: ['snowball', 'lantern'],
})
const chapter = chapters.find((a) => a.id === 'hare')
const hare = chapter.goals.flatMap((g) => g.marks)
const bell = 'keepsakeHare1',
  mitten = 'keepsakeHare3'
const coast = { x: 0, y: 0, z: 114.7, yaw: Math.PI }
let browser, page
try {
  const { paths } = survey(loadWorld(), 0.2, avatarModels.lumi)
  await server.listen()
  browser = await launch()
  page = await browser.newPage({ viewport: { width: 1160, height: 744 }, hasTouch: true })
  page.setDefaultTimeout(20000)
  const errors = watch(page)
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === new URL(url).origin ? route.continue() : route.abort()
  )
  await page.addInitScript(() => {
    window.addEventListener('fmm:ready', ({ detail: api }) => {
      window.port = api
      window.finds = []
      window.shared = []
      api.on('collection', (m, ctx) => {
        if (m.category === 'journey') finds.push({ id: m.id, scope: ctx.scope })
      })
      api.on('own', (e) => shared.push(e))
    })
  })
  const key = (k) => page.keyboard.press(k)
  const frame = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const progress = () => page.evaluate(() => port.readCollection().journey ?? [])
  const book = () => page.evaluate(() => game.dreamBook.save())
  const stored = () =>
    page.evaluate(() =>
      ['passport', 'dream', 'inventory'].map((k) => JSON.parse(localStorage.getItem('fufu2027.' + k)))
    )
  const state = () =>
    page.evaluate(() => ({
      journal: game.passport.save(),
      dream: game.dreamBook.save(),
      dress: port.readSelf().dress,
    }))
  const ready = async () => {
    await page.waitForFunction(() => window.port && window.game?.worldLoaded, null, { timeout: 75000 })
    await page.evaluate(() => {
      game.quality = 'low'
      game.resize()
      game.reduced = true
    })
    if (!(await page.evaluate(() => game.first))) await key('v')
    await frame()
  }
  const stand = async (pose) => {
    assert.ok(pose)
    assert.ok(
      await page.evaluate((p) => port.correctPose(p), { ...pose, crouching: false, grounded: true }),
      JSON.stringify(pose)
    )
    await frame()
  }
  const visit = async (id, touch = false) => {
    await stand(paths.get(id))
    assert.equal(await page.evaluate(() => game.near()?.id), id)
    const name = keepsakeItems.find((i) => i.id === id)?.name
    if (name) {
      await page.waitForSelector('#action:visible')
      assert.ok((await page.innerText('#action span')).includes(name), id)
    }
    if (touch) await page.tap('#action')
    else await key('e')
    await frame()
    if (name) {
      assert.ok((await progress()).includes(id), id)
      assert.notEqual(await page.evaluate(() => game.near()?.id), id)
      assert.ok(await page.isVisible('#speech'))
      assert.equal(await page.innerText('#speech strong'), '拾到' + name)
      assert.equal(await page.evaluate(() => game.passport.pinned), id)
    }
  }
  const tapTool = async (selector) => {
    if (await page.isHidden(selector)) await page.tap('#more-tools')
    await page.tap(selector)
    await frame()
  }
  const phone = async (width, height) => {
    await page.setViewportSize({ width, height })
    await frame()
    if (await page.isVisible('#notice')) await page.tap('#accept')
  }
  const mount = async (data) => {
    await page.evaluate((profile) => {
      window.quit = port.useProfile(profile)
      finds.length = shared.length = 0
    }, data)
    await frame()
  }
  const release = async () => {
    await page.evaluate(() => quit())
    await frame()
  }
  const enterBook = async () => {
    await visit('bayBook')
    await page.waitForFunction(() => game.zone === 'dream' && !game.dreamBook.busy)
  }
  const exitBook = async () => {
    await visit('dreamHome2')
    await page.waitForFunction(() => game.zone === 'town' && !game.dreamBook.busy)
    assert.equal(await page.evaluate(() => game.near()?.id), 'bayBook')
  }
  const craft = async () => {
    await key('End')
    await page.click('#pass-hare')
    assert.equal(await page.innerText('#pass-prize button'), '合成')
    await page.click('#pass-prize button')
    const dials = page.locator('.craft-dials button')
    await page.waitForSelector('#star-workshop:visible')
    for (let i = 0; i < 3; i++) {
      const dial = dials.nth(i)
      for (let j = 0; j < 3 && (await dial.getAttribute('aria-pressed')) !== 'true'; j++) await dial.click()
      assert.equal(await dial.getAttribute('aria-pressed'), 'true')
    }
    await page.click('.craft-actions .accent')
    await page.waitForSelector('#passport', { state: 'hidden' })
    await frame()
    assert.equal(await page.evaluate(() => game.passport.equipped), 'hare')
    for (const n of [1, 2]) {
      await key('Quote')
      await frame()
      assert.equal(await page.evaluate(() => game.trinkets.toy.sequence), n)
    }
  }

  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await ready()
  await visit(mitten)
  await key('PageUp')
  await page.waitForFunction(() => game.ownFable?.active?.mini && game.ownFable.mesh.visible)
  await visit('bayBook')
  assert.ok((await book()).taken)
  await enterBook()
  await visit('dreamFold')
  await page.waitForFunction(() => game.dreamBook.save().folded)
  await visit('dreamWindow')
  await page.waitForFunction(() => game.dreamBook.save().page === 2)
  await exitBook()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('fufu2027.dream'))?.page === 2)
  const solo = await state()
  assert.deepEqual(solo.journal.marks, [mitten, 'bookTaken', 'paperStairs', 'bookPage2'])
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready()
  assert.deepEqual(await state(), solo)
  assert.deepEqual(await page.evaluate(() => finds), [])
  await enterBook()
  await visit('dreamIndex2')
  await page.waitForFunction(() => game.location === '树梢乐园')
  await exitBook()
  console.log('PASS 单机拾取、袖珍灯影、折信翻页、红书签返回、刷新恢复及目录重访')

  await stand(coast)
  const before = await stored()
  await page.evaluate(() => port.handle('action', () => true))
  const scores = () =>
    page.evaluate(() => [game.rides.ski.best, game.rides.ski.signals.length, game.trail.bestMs])
  await page.evaluate(() => {
    game.rides.ski.best = 3
    game.rides.ski.signals.push(1)
    game.trail.bestMs = 13200
  })
  await mount(profile(0))
  assert.deepEqual(await scores(), [0, 0, 0])
  await page.evaluate(() => {
    game.rides.ski.best = 6
    game.trail.bestMs = 11700
  })
  assert.deepEqual(await progress(), [])
  assert.ok(!(await book()).taken)
  assert.equal((await state()).journal.pinned, null)
  await visit(bell, true)
  for (const n of [1, 2]) {
    await key('PageUp')
    await frame()
    assert.equal(await page.evaluate(() => game.charms.act?.taps), n)
  }
  await visit('keepsakeHare2')
  await visit(mitten)
  for (const id of hare.slice(3)) {
    await visit(id)
    assert.ok((await progress()).includes(id), id)
  }
  await stand(coast)
  await craft()
  const complete = [...hare, 'craft.hare']
  assert.deepEqual(await progress(), complete)
  for (const n of [1, 2]) {
    await key('PageUp')
    await page.waitForFunction((n) => shared.filter((e) => e.type === 'fable').length === n, n)
    await page.waitForFunction(() => game.ownFable?.mesh.visible)
    assert.equal(await page.evaluate(() => game.ownFable.active.mini), false)
    assert.match(await page.innerText('#tip'), /雪灯兔/)
  }
  assert.deepEqual(
    await page.evaluate(() => finds),
    complete.map((id) => ({ id, scope: 'private' }))
  )
  assert.ok(
    await page.evaluate(() => shared.every((e) => e.type !== 'collection' && !Object.hasOwn(e, 'journey')))
  )
  await page.waitForFunction(() => game.ownFable?.active?.age > 1.053)
  await page.screenshot({ path: output + 'journey-sky.jpg', quality: 88 })

  await key('y')
  await page.waitForSelector('#wardrobe:visible')
  const pick = (part, choice) => page.click('[data-part="' + part + '"][data-choice="' + choice + '"]')
  await key('4')
  await pick('category', 'charm')
  await pick('charm', 'star')
  await key('5')
  await pick('model', 'mugi')
  await page.click('#save-look')
  await page.waitForSelector('#wardrobe', { state: 'hidden' })
  await frame()
  const a = await page.evaluate(() => ({
    remote: { ...port.readSelf(), pose: port.readPose() },
    collection: port.readCollection(),
    stamp: shared.find((e) => e.type === 'interact' && e.target === 'pineHare'),
    fable: shared.find((e) => e.type === 'fable'),
  }))
  assert.ok(a.stamp && a.fable)
  assert.equal(a.remote.dress.form.model, 'mugi')
  assert.equal(a.remote.dress.look.charm, 'star')
  assert.equal((await state()).journal.equipped, 'hare')
  assert.deepEqual(a.collection.journey, complete)
  assert.deepEqual(await stored(), before)

  // A held interaction may be confirmed after logout. Its continuation must
  // expire with the old profile, even when the next visitor is already here.
  await page.evaluate(() => {
    window.stopHolding = port.handle('interact', (_, finish) => {
      window.held = finish
    })
  })
  await visit('bayBerry')
  assert.ok(await page.evaluate(() => !!window.held))
  await release()
  assert.deepEqual(await scores(), [3, 1, 13200])
  assert.deepEqual(await state(), solo)
  assert.ok(await page.evaluate(() => !game.ownFable.mesh.visible && !game.charms.act && !game.trinkets.toy))
  console.log('PASS 临时角色用触摸和按键拾取，六处实地互动，合成与反复使用，换装和模型互不干扰')

  await mount(profile(1))
  assert.equal(await page.evaluate(() => held.accept()), false)
  await page.evaluate(() => stopHolding())
  assert.deepEqual(await progress(), [])
  assert.equal((await state()).journal.equipped, null)
  assert.equal((await state()).dress.form.model, preset().model)
  assert.ok(!(await book()).taken)
  assert.ok(await page.evaluate((data) => port.setPeer('visitor', data), a.remote))
  assert.deepEqual(await scores(), [0, 0, 0])
  for (const event of [a.stamp, a.fable])
    assert.ok(await page.evaluate((e) => port.apply('visitor', e), event))
  await page.waitForFunction(() => game.guestFable?.mesh.visible)
  assert.equal(await page.evaluate(() => game.guestFable.active.id), mitten)
  assert.deepEqual(await progress(), [])
  assert.deepEqual(await page.evaluate(() => finds), [])
  assert.ok(
    await page.evaluate(() =>
      [port.readSelf(), port.readPeer('visitor')].every((p) => !('journey' in p) && !('collection' in p))
    )
  )
  assert.ok(await page.evaluate(() => port.remove('visitor')))
  await visit(mitten)
  await visit(bell)
  await visit('pineHare')
  await visit('bayBook')
  assert.deepEqual(await progress(), [mitten, bell, 'pineHare', 'bookTaken'])
  assert.ok(!(await book()).folded)
  const b = await page.evaluate(() => port.readCollection())
  await enterBook()
  await release()
  assert.deepEqual(await state(), solo)
  assert.equal(await page.evaluate(() => game.zone), 'town')
  assert.deepEqual(await stored(), before)
  console.log('PASS 同设备换号独立拾取同一件，远端互动和烟花不代盖章，书中退出恢复单机角色')

  await mount({ ...profile(0), dress: a.remote.dress, collection: a.collection })
  assert.deepEqual(await progress(), complete)
  assert.ok(await page.evaluate(() => game.passport.unlocked('hare')))
  await phone(390, 780)
  await tapTool('#open-passport')
  await page.tap('#pass-hare')
  await page.tap('#pass-prize button')
  await page.waitForSelector('#passport', { state: 'hidden' })
  assert.equal(await page.innerText('#item-name'), chapter.reward)
  await page.tap('#use-slot')
  await frame()
  assert.equal(await page.evaluate(() => game.pack.hand), 'craft.hare')
  assert.equal(await page.evaluate(() => game.trinkets.toy.sequence), 1)
  await tapTool('#open-passport')
  await page.tap('#pass-hare')
  await page.tap('[data-goal="keepsakeHare3"]')
  await page.tap('#pass-play')
  await page.tap('#use-slot')
  await frame()
  assert.equal(await page.evaluate(() => game.pack.hand), mitten)
  assert.equal((await state()).journal.pinned, mitten)
  await phone(844, 390)
  await page.tap('#belt [data-item="craft.hare"]')
  await page.tap('#use')
  await frame()
  assert.equal(await page.evaluate(() => game.trinkets.toy.sequence), 2)
  await page.tap('#belt [data-item="' + mitten + '"]')
  await page.tap('#use')
  await page.waitForFunction(() => game.ownFable?.active?.age > 1.257)
  assert.equal(await page.evaluate(() => game.ownFable.active.id), mitten)
  await page.screenshot({ path: output + 'journey-touch.jpg', quality: 88 })
  await phone(1160, 744)
  console.log('PASS 竖屏经背包佩戴、横屏经快捷栏触摸逗玩具和点亮奇异烟花')
  await stand(paths.get(mitten))
  assert.notEqual(await page.evaluate(() => game.near()?.id), mitten)
  assert.equal(await page.evaluate(() => port.restoreCollection({ journey: ['invalid'] })), false)
  assert.ok(await page.evaluate((c) => port.restoreCollection(c), a.collection))
  assert.deepEqual(await progress(), complete)
  assert.deepEqual(await page.evaluate(() => finds), [])
  await release()
  await mount({ ...profile(1), collection: b })
  assert.deepEqual(await progress(), b.journey)
  assert.ok((await book()).taken && !(await book()).folded)
  assert.ok(
    await page.evaluate(() => port.restoreCollection({ journey: ['paperStairs', 'bookPage2', 'bookPage2'] }))
  )
  assert.deepEqual(await progress(), [...b.journey, 'paperStairs', 'bookPage2'])
  assert.equal((await book()).page, 2)
  assert.deepEqual(await page.evaluate(() => finds), [])
  await release()
  assert.deepEqual(await state(), solo)
  assert.deepEqual(await stored(), before)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready()
  assert.deepEqual(await state(), solo)
  assert.deepEqual(errors, [])
  console.log('PASS 重新挂载、迟到书签合并、畸形进度拒绝、单机存档恢复，不产生重复收集通知')
} catch (error) {
  await page?.screenshot({ path: output + 'journey-error.jpg', quality: 87 }).catch(() => {})
  throw error
} finally {
  await browser?.close()
  await server.close()
}
