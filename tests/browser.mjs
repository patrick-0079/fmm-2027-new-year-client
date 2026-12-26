import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { launch, output, watch } from './browser-support.mjs'
import { loadWorld, survey } from './routes.mjs'
import { arrival } from '../src/wild.ts'
import { MIDNIGHT } from '../src/rules.ts'
import { isRide } from '../src/rides.ts'
import { isDreamAction } from '../src/dream-layout.ts'
import { isKeepsake } from '../src/keepsake-plan.ts'

const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5207, hmr: false },
  logLevel: 'error',
})
await server.listen()
const url = server.resolvedUrls.local[0]
let browser
try {
  const { paths } = survey(loadWorld())
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = watch(page)
  await page.addInitScript(() => {
    localStorage.setItem('fufu2027.seed', '2027')
  })
  const ready = () => page.waitForFunction(() => window.game?.worldLoaded)
  const shot = async (name) => {
    await page.waitForTimeout(210)
    await page.screenshot({ path: output + name + '.png' })
  }
  const key = (k) => page.keyboard.press(k)
  const click = (id) => page.click('#' + id)
  const waitForTravel = async (away) => {
    await page.waitForFunction(
      (flag) => game.away === flag && !document.getElementById('crossfade').classList.contains('active'),
      away
    )
    await page.waitForTimeout(385)
  }
  await page.goto(url)
  await ready()
  await shot('garden')
  assert.equal(await page.evaluate(() => game.ready || game.away || !audio.enabled || game.first), false)
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'true')
  await key('g')
  await shot('map')
  assert(await page.isVisible('#atlas-view'))
  await key('x')
  await key('F3')
  await click('trial')
  await waitForTravel(true)
  await key('F3')
  await shot('camp')
  await page.evaluate(() => game.teleport(4.166, 12.22))
  await page.waitForFunction(() => game.near()?.id === 'camp')
  await key('e')
  assert.equal(await page.evaluate(() => game.pack.stamps.size), 0)
  await key('F3')
  await click('trial')
  await waitForTravel(false)
  await click('debug-close')
  assert.equal(await page.evaluate(() => game.pieces.size), 0)
  await page.waitForFunction(() => audio.synth?.ctx.state === 'running')
  await page.evaluate(() => {
    const s = audio.synth
    window.analyser = s.ctx.createAnalyser()
    analyser.fftSize = 4096
    s.main.connect(analyser)
    window.audioPeak = () => {
      const data = new Float32Array(analyser.fftSize)
      analyser.getFloatTimeDomainData(data)
      return Math.max(...data.map(Math.abs))
    }
  })
  await page.waitForFunction(() => audioPeak() > 0.001)
  await click('menu')
  await page.evaluate(() => {
    for (const id of ['music', 'sfx']) {
      const slider = document.getElementById(id)
      slider.value = '0'
      slider.dispatchEvent(new Event('input'))
    }
  })
  await page.waitForFunction(() => audioPeak() < 0.0001, null, { timeout: 6000 })
  await page.evaluate(() => {
    for (const id of ['music', 'sfx']) {
      const slider = document.getElementById(id)
      slider.value = id === 'music' ? '45' : '70'
      slider.dispatchEvent(new Event('input'))
    }
  })
  await page.click('[data-value=low]')
  await click('resume')
  await page.waitForFunction(() => !game.u.uDepth.value)
  await key('v')
  assert.ok(await page.evaluate(() => game.first))
  await key('v')
  await key('Space')
  await page.waitForFunction(() => game.pos.y > 0.32)
  await page.waitForFunction(() => game.grounded)
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await page.waitForFunction(() => game.indoors, null, { timeout: 15000 })
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await key('v')
  await shot('cottage')
  assert.ok(await page.evaluate(() => game.pos.y > 1 && game.indoors))
  await key('v')
  console.log('PASS 音量、视角、跳跃、进屋、月光铃试用')
  await key('F3')
  await click('wire')
  await click('swap')
  await click('pause')
  await page.click('[data-t="-3"]')
  await page.waitForFunction(() => game.clock.paused && game.clockView.input === '2026-12-31T23:59:57')
  assert.deepEqual(await page.evaluate(() => game.screens.map((s) => s.last.slice(0, -1))), [
    '00:00:03',
    '00:00:03',
  ])
  await page.click('[data-t="0"]')
  await page.waitForFunction(() => game.clockView.input === '2027-01-01T00:00:00')
  assert.deepEqual(await page.evaluate(() => game.screens.map((s) => s.last.slice(0, -1))), ['2027', '2027'])
  await page.click('[data-t="32"]')
  await page.waitForFunction(() => game.clockView.input === '2027-01-01T00:00:32' && game.u.uDim.value === 1)
  await page.click('[data-t="60"]')
  await page.waitForFunction(() => game.clockView.input === '2027-01-01T00:01:00' && game.u.uDim.value === 0)
  await click('wire')
  await click('swap')
  await click('restore')
  await click('dg')
  await shot('debug')
  await click('debug-close')
  assert.equal(await page.locator('#preview, #show').count(), 0)
  assert.equal(await page.evaluate(() => 'festival' in game), false)
  console.log('PASS 调试时钟、双屏零点同步、碰撞线、零点烟花没有手动入口')
  const setView = async (x, z, yaw, pitch, seconds = -10, first = false) => {
    await page.evaluate(
      ({ x, z, yaw, pitch, ms, first }) => {
        document.getElementById('tip').hidden = true
        game.quality = 'high'
        game.first = first
        game.resize()
        game.clock.set(ms, Date.now())
        game.clock.pause(true, Date.now())
        game.teleport(x, z, yaw, pitch)
      },
      { x, z, yaw, pitch, ms: MIDNIGHT + seconds * 1000, first }
    )
  }
  await setView(0, 4, -0.773, 0.285, 1.58, true)
  await shot('fireworks')
  await setView(0, 11.09, 0, -0.106, -43200)
  await shot('day')
  await setView(0, 25, Math.PI, -0.103, -4890)
  await shot('town')
  await setView(46, 10, 0.351, -0.123, -23600)
  await shot('courage')
  await setView(-35, 10, 0, -0.115)
  await shot('hill')
  await setView(-1.13, -15.756, 0.013, -0.421, -11, true)
  await shot('fox')
  await page.evaluate(() => {
    game.clock.reset()
    game.first = false
    game.quality = 'auto'
    game.resize()
  })

  // Each input is dispatched through the real HUD/keyboard handler after
  // positioning the player on a reachable point found by the route survey.
  const actions = await page.evaluate(
    (points) => {
      const failed = []
      const act = game.play.act
      let accepted
      game.play.act = function (a) {
        const ok = act.call(this, a)
        if (ok) accepted = a.id
        return ok
      }
      for (const [id, { x, y, z, yaw }, ride, dream, keepsake] of points) {
        game.teleport(x, z, yaw, -0.17, y)
        game.watchAction = ''
        accepted = undefined
        const a = game.near()
        if (a?.id !== id) {
          failed.push([id, a?.id])
          continue
        }
        document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true }))
        if (['tailor', 'wardrobe'].includes(id)) {
          if (!document.getElementById('panel').open || document.getElementById('wardrobe').hidden)
            failed.push([id, 'wardrobe did not open'])
          else document.getElementById('back').click()
          continue
        }
        if (id === 'post') {
          if (!document.getElementById('panel').open) failed.push([id, 'postcard did not open'])
          document.getElementById('leave-post').click()
          continue
        }
        if (ride) {
          if (!game.seated || game.rides.active !== id) failed.push([id, 'not riding'])
          game.stand()
        } else if (keepsake) {
          if (!game.passport.collected.has(id)) failed.push([id, 'not pocketed'])
        } else if (dream || id === 'bayBook') {
          if (accepted !== id) failed.push([id, 'book did not respond'])
        } else if (id === 'bayMine' || id === 'ridgeStation') {
          if (game.zone !== (id === 'bayMine' ? 'ridge' : 'town')) failed.push([id, 'wrong station'])
        } else if (/^(seat|bed|bench)/.test(id)) {
          if (!game.seated) failed.push([id, 'not seated'])
          game.stand()
        } else if (!game.pieces.has(id) && !game.motion.state.count(id)) failed.push([id, 'not triggered'])
      }
      game.play.act = act
      return failed
    },
    [...paths].map(([id, pose]) => [id, pose, isRide(id), isDreamAction(id), isKeepsake(id)])
  )
  assert.deepEqual(actions, [])
  assert.ok(await page.evaluate(() => game.ready))
  assert.equal(await page.evaluate(() => game.pack.stamps.size), 9)
  const card = '踩过小镇的第一场雪，\n把勇气留给明天的自己。'
  await page.evaluate(({ x, z, yaw }) => game.teleport(x, z, yaw), paths.get('post'))
  await page.waitForFunction(() => game.near()?.id === 'post')
  await key('e')
  await page.fill('#wish-text', ' ')
  assert.ok(await page.isDisabled('#seal'))
  await page.fill('#wish-text', card)
  await page.click('#choose-stamp button:nth-child(2)')
  await shot('postcard')
  await click('seal')
  assert.equal(await page.evaluate(() => game.pack.stamps.size), 10)
  assert.equal(await page.evaluate(() => game.motion.state.count('post')), 1)
  assert.equal(await page.locator('#journal').count(), 0)
  await key('9')
  console.log('PASS 主地图全部 ' + paths.size + ' 个互动')
  await setView(36.485, 3.554, 0.52, -0.175, -17280)
  const pose = () => page.evaluate(() => [game.worldX, game.worldZ, game.yaw, game.pitch])
  const before = await pose()
  await key('q')
  await waitForTravel(true)
  assert.deepEqual((await pose()).slice(0, 2), [arrival.x, arrival.z])
  await page.evaluate(() => {
    game.clock.reset()
    game.quality = 'auto'
    game.resize()
  })
  await key('g')
  await shot('field-map')
  await key('g')
  await setView(4.166, 12.22, 0, -0.289, -10)
  await page.waitForFunction(() => game.near()?.id === 'camp')
  await key('e')
  await setView(8.668, 4.901, 0, -0.294, -10)
  await page.waitForFunction(() => game.near()?.id === 'wreath')
  await key('e')
  assert.equal(await page.evaluate(() => game.pack.stamps.size), 12)
  const animals = await page.evaluate(() => {
    const hits = []
    for (const kind of ['jelly', 'lamb']) {
      const a = game.build.actions.find((a) => a.id.startsWith(kind + '0_0_'))
      if (!a) continue
      game.teleport(a.x, a.z + 1.235)
      if (game.near()?.id === a.id) {
        document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true }))
        if (game.motion.state.count(a.id) > 0) hits.push(kind)
      }
    }
    return hits
  })
  assert.deepEqual(animals, ['jelly', 'lamb'])
  await page.evaluate(() => {
    game.teleport(8, 12.5)
    game.quality = 'auto'
    game.resize()
  })
  const stats = await page.evaluate(async () => {
    const sample = []
    const run = (x, z) =>
      new Promise((done) => {
        game.teleport(x, z)
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            sample.push({
              x: game.worldX,
              z: game.worldZ,
              chunks: game.field.tiles.size,
              geometries: game.renderer.info.memory.geometries,
            })
            done()
          })
        )
      })
    for (let i = 0; i < 38; i++) await run(8.2 + i * 16, 12.5)
    await run(1000023.83, -627327.5)
    await run(-672714.7, 1582321.7)
    return sample
  })
  assert.ok(stats.every((s) => s.chunks === 49))
  assert.ok(stats.at(-1).geometries < stats[0].geometries + 95)
  assert.ok(Math.abs(stats.at(-1).x + 672714.7) < 0.8)
  await shot('field-far')
  await page.mouse.click(600, 365, { button: 'right' })
  await waitForTravel(false)
  assert.deepEqual(await pose(), before)
  await page.mouse.click(600, 365, { button: 'right' })
  await waitForTravel(true)
  assert.deepEqual((await pose()).slice(0, 2), [arrival.x, arrival.z])
  await key('q')
  await waitForTravel(false)
  assert.equal(await page.evaluate(() => game.field.tiles.size), 0)
  console.log(
    'PASS 固定营地、往返、38 次跨区、正负百万米定位、12 枚印章',
    stats[0].geometries,
    stats.at(-1).geometries
  )
  // Interrupt a sprint at the precise input frame. Key repeats between
  // worlds must not carry the avatar away from the camp or departure site.
  await page.evaluate(() => game.home())
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await page.waitForFunction(() => game.speed > 5.13)
  const movingPose = await page.evaluate(() => {
    const p = [game.worldX, game.worldZ, game.yaw, game.pitch]
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' }))
    return p
  })
  await waitForTravel(true)
  await page.keyboard.down('w')
  await page.waitForTimeout(145)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  assert.deepEqual((await pose()).slice(0, 2), [arrival.x, arrival.z])
  await key('q')
  await waitForTravel(false)
  assert.deepEqual(await pose(), movingPose)
  // Land on the raised planter along the east walk before ringing the bell.
  await page.evaluate(() => game.teleport(15.06, 2, 0, -0.1, 0.88))
  await page.waitForFunction(() => game.grounded && Math.abs(game.pos.y - 0.567 * 0.98) < 0.0001)
  await key('q')
  await waitForTravel(true)
  await key('q')
  await waitForTravel(false)
  assert.deepEqual(await page.evaluate(() => game.pos.toArray()), [15.06, 0.567 * 0.98, 2])
  console.log('PASS 快跑摇铃、落点停稳、返回矮花箱顶面')
  await key('v')
  await page.reload()
  await ready()
  assert.ok(await page.evaluate(() => game.ready && game.first && !game.away && audio.enabled))
  await click('open-card')
  assert.equal(await page.inputValue('#wish-text'), card)
  assert.equal(await page.getAttribute('#frank', 'data-icon'), 'fox')
  assert.ok(await page.evaluate(() => document.querySelector('#wish-text').readOnly))
  await click('card-close')
  console.log('PASS 本机贺卡取消、投递、重载和重读')
  assert.equal(await page.evaluate(() => game.pack.stamps.size), 12)
  // A lantern pole used to hide the leading hour digit from the spawn camera.
  await page.evaluate(async () => {
    const { CINEMA, cameraLimit } = await import('/src/rules.ts')
    const { clockFace } = await import('/src/cinema.ts')
    const { width, height, digitCenter, digitHeight, digitWidth } = clockFace
    const middle = clockFace.y + (0.5 - digitCenter) * height
    const { preset } = await import('/src/avatar-models.ts')
    const c = Math.cos(CINEMA.angle),
      s = Math.sin(CINEMA.angle)
    for (const form of [
      { ...preset('mugi'), stature: 95, head: 107 },
      preset('mugi'),
      preset(),
      preset('lumi'),
      { ...preset('lumi'), stature: 105, head: 93 },
    ]) {
      const problem = game.tryDress({ ...game.wardrobe.state, form })
      if (problem) throw Error(problem)
      for (const first of [false, true]) {
        game.first = first
        game.home()
        game.present(0, Date.now())
        const { x, y, z } = game.camera.position
        // Sample across the entire digit band, stopping just before the screen's own collider.
        for (let i = -30; i <= 30; i++) {
          const u = (width * digitWidth * i) / 60
          const dx = CINEMA.x + c * u + s * clockFace.z - x
          const dz = CINEMA.z - s * u + c * clockFace.z - z
          for (const edge of [-0.5, 0, 0.5]) {
            const dy = middle + edge * height * digitHeight - y
            const d = Math.hypot(dx, dy, dz)
            const hit = cameraLimit(x, y, z, dx / d, dy / d, dz / d, d - 0.48, game.build.blocks, 'aim')
            if (hit < d - 0.48) throw Error('跨年钟遮挡 ' + [form.model, form.stature, first, i, edge])
          }
        }
      }
    }
  })
  console.log('PASS 花拱门五种身高的第一和第三人称均能看到完整跨年钟数字')
  assert.deepEqual(errors, [])
  await page.close()

  const tablet = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 1024, height: 768 },
    screen: { width: 1024, height: 768 },
    deviceScaleFactor: 1.5,
  })
  const touchErrors = watch(tablet)
  await tablet.goto(url)
  await tablet.waitForFunction(() => window.game?.worldLoaded)
  assert.ok(!(await tablet.isVisible('#notice')) && (await tablet.isVisible('#joystick')))
  const cdp = await tablet.context().newCDPSession(tablet)
  const box = await tablet.locator('#joystick').boundingBox()
  const left = { id: 0, x: box.x + box.width / 2, y: box.y + box.height / 2 - 37 }
  const right = { id: 1, x: 861, y: 485 }
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  await send('touchStart', [left])
  await send('touchStart', [left, right])
  await send('touchMove', [left, { ...right, x: 756, y: 423 }])
  await tablet.waitForFunction(() => game.pos.z < 10.28 && game.yaw > 0.24 && game.pitch > 0.035)
  await send('touchEnd', [])
  await tablet.tap('#camera')
  assert.ok(await tablet.evaluate(() => game.first))
  await tablet.tap('#crouch')
  await tablet.waitForFunction(() => game.crouching)
  await tablet.tap('#belt [data-item="lantern"]')
  await tablet.tap('#use')
  await tablet.waitForFunction(() => game.lamp)
  await tablet.tap('#crouch')
  await tablet.waitForFunction(() => !game.crouching)
  await tablet.tap('#bag')
  await tablet.tap('#bag-wardrobe')
  await tablet.tap('#ensemble-list [data-choice="bunny"]')
  await tablet.tap('#save-look')
  await tablet.waitForFunction(() => game.wardrobe.suit === 'bunny')
  const slot = async (i) => {
    const b = await tablet.locator('#backpack [data-slot="' + i + '"]').boundingBox()
    return { id: 0, x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }
  const slots = () => tablet.evaluate(() => game.pack.slots)
  const checkBagTab = async () => {
    const picked = tablet.locator('#backpack .slot.picked:focus')
    assert.equal(await picked.count(), 1)
    await tablet.keyboard.press('Tab')
    assert.equal(await tablet.locator('#move-slot:focus').count(), 1)
    await tablet.keyboard.press('Shift+Tab')
    assert.equal(await picked.count(), 1)
  }
  const packed = await slots()
  // A captured drag can end with a delayed click on the source or with
  // a double click when the player just selected the item before dragging.
  for (const [source, target, clickCount] of [
    [4, 5, 1],
    [5, 4, 2],
  ]) {
    const a = await slot(source),
      b = await slot(target)
    await tablet.mouse.click(a.x, a.y)
    await tablet.mouse.down({ clickCount })
    await tablet.mouse.move(b.x, b.y, { steps: 4 })
    await tablet.waitForSelector('#drag-item:visible')
    await tablet.mouse.up({ clickCount })
    if (clickCount === 1) {
      await tablet.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)))
      await tablet.locator('#hotbar [data-slot="4"]').dispatchEvent('click', { detail: 1 })
    }
    assert(await tablet.isVisible('#backpack'))
    assert.equal((await slots())[target], packed[4])
    await checkBagTab()
  }
  assert.deepEqual(await slots(), packed)
  const from = await slot(7),
    to = await slot(25)
  for (const keys of [['y', 'x'], ['x']]) {
    await send('touchStart', [from])
    await send('touchMove', [to])
    await tablet.waitForSelector('#drag-item:visible')
    for (const key of keys) await tablet.keyboard.press(key)
    await tablet.waitForSelector('#backpack:visible')
    assert(await tablet.isHidden('#drag-item'))
    assert.equal(await tablet.locator('#backpack .dragging, #backpack .target').count(), 0)
    await send('touchEnd', [])
    assert.deepEqual(await slots(), packed)
    await checkBagTab()
  }
  await send('touchStart', [from])
  await send('touchMove', [to])
  await send('touchEnd', [])
  await tablet.waitForFunction(() => game.pack.slots[25] === 'snowball')
  await tablet.screenshot({ path: output + 'tablet-bag.png' })
  await checkBagTab()
  await tablet.locator('#backpack [data-slot="25"]').click({ modifiers: ['Shift'] })
  await tablet.waitForFunction(() => game.pack.slots[25] !== 'snowball')
  await checkBagTab()
  await tablet.tap('#back')
  await tablet.waitForFunction(() => !document.querySelector('#panel').open)
  await tablet.tap('#belt [data-item="fountain"]')
  await tablet.waitForFunction(() => game.hero.lampFirst.visible)
  await tablet.screenshot({ path: output + 'tablet.png' })
  await tablet.setViewportSize({ width: 768, height: 1024 })
  await tablet.waitForSelector('#notice')
  assert.match(await tablet.innerText('#notice'), /横屏/)
  await tablet.tap('#accept')
  await tablet.setViewportSize({ width: 1024, height: 768 })
  assert.ok(!(await tablet.isVisible('#notice')))
  assert.ok(await tablet.isHidden('#menu kbd'))
  await tablet.keyboard.press('o')
  await tablet.waitForSelector('#options:visible')
  await tablet.keyboard.press('x')
  await tablet.waitForSelector('body:not(.touch)', { state: 'attached' })
  assert.equal(await tablet.locator('#tool-strip kbd').count(), 0)
  await tablet.touchscreen.tap(704, 427)
  await tablet.waitForSelector('#joystick:visible')
  assert.ok(await tablet.isHidden('#menu kbd'))
  assert.deepEqual(touchErrors, [])
  await tablet.close()
  const phone = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 393, height: 852 },
    screen: { width: 393, height: 852 },
    deviceScaleFactor: 3,
  })
  await phone.goto(url)
  await phone.waitForSelector('#notice')
  assert.match(await phone.innerText('#notice'), /电脑或平板/)
  await phone.tap('#accept')
  assert.ok(!(await phone.isVisible('#notice')))
  await phone.close()
  const low = await browser.newPage({ viewport: { width: 520, height: 320 }, hasTouch: true, isMobile: true })
  await low.goto(url)
  await low.waitForSelector('#notice')
  assert.match(await low.innerText('#notice'), /低于 720p/)
  await low.tap('#accept')
  await low.setViewportSize({ width: 320, height: 520 })
  await low.waitForFunction(() => innerWidth === 320)
  assert(await low.isHidden('#notice'))
  await low.tap('#menu')
  await low.waitForSelector('#options:visible')
  await low.close()
  const compact = await browser.newPage({ viewport: { width: 1024, height: 685 } })
  const restoreErrors = watch(compact)
  await compact.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', { value: 2 })
  })
  await compact.goto(url)
  await compact.waitForFunction(() => window.game?.worldLoaded)
  await compact.evaluate(() => game.travel(true))
  await compact.waitForFunction(() => game.field.tiles.size === 25)
  assert.ok(await compact.evaluate(() => game.compact && game.u.uDepth.value?.image?.width === 1024))
  // A graphics driver can be suspended in the middle of a visit. Exercise
  // both reacquisition and later disposal of each resident chunk.
  const canRestore = await compact.evaluate(() => {
    window.restoreTest = game.renderer.getContext().getExtension('WEBGL_lose_context')
    return !!restoreTest
  })
  if (canRestore) {
    for (const field of [true, false]) {
      await compact.keyboard.press('o')
      await compact.waitForSelector('#options:visible')
      await compact.evaluate(() => restoreTest.loseContext())
      await compact.waitForSelector('#boot:visible')
      await compact.waitForSelector('#reload:focus')
      assert.ok(await compact.isHidden('#panel'))
      await compact.waitForTimeout(230)
      await compact.evaluate(() => restoreTest.restoreContext())
      await compact.waitForSelector('#boot', { state: 'hidden' })
      await compact.waitForFunction(
        () => game.renderer.info.render.triangles > 4500 && !game.renderer.getContext().isContextLost()
      )
      assert.equal(await compact.evaluate(() => game.away), field)
      if (field) await compact.evaluate(() => game.travel())
    }
    await compact.waitForFunction(() => game.field.tiles.size === 0 && !!game.u.uDepth.value)
    await compact.keyboard.down('w')
    await compact.waitForFunction(() => game.pos.z < 10.6)
    await compact.keyboard.up('w')
    console.log('PASS 低内存模式和两张地图的图形上下文恢复')
  } else console.warn('浏览器未提供 WebGL 中断测试接口，跳过中断模拟')
  assert.deepEqual(restoreErrors, [])
  await compact.close()
  const blocked = await browser.newPage()
  await blocked.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === 'webgl2' ? null : get.call(this, type, ...args)
    }
  })
  await blocked.goto(url)
  await blocked.waitForSelector('#reload')
  assert.equal(await blocked.innerText('#reload kbd'), 'Enter')
  assert.ok(await blocked.isVisible('#reload:focus'))
  assert.match(await blocked.innerText('#loading'), /WebGL 2/)
  await blocked.close()
  console.log('PASS 平板双指、旋转、手机提示、无 WebGL 2 提示')
} finally {
  await browser?.close()
  await server.close()
}
