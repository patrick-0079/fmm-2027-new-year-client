import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch, output } from './browser-support.mjs'
import { MIDNIGHT, SHOW } from '../src/rules.ts'
import { journeyMarks } from '../src/core/passport.ts'

const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 4693, hmr: false, watch: null },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1192, height: 670 }, hasTouch: true })
  const errors = watch(page)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.game?.worldLoaded)
  const key = (k) => page.keyboard.press(k)
  const visible = (active) =>
    page.waitForFunction(
      (flag) =>
        game.gala.active === flag && document.querySelector('#hud').classList.contains('overlook') === flag,
      active
    )
  const pose = () => page.evaluate(() => [...game.pos.toArray(), game.yaw, game.pitch, game.first, game.zone])
  const shot = async (name) => {
    await page.waitForTimeout(220)
    await page.screenshot({ path: output + 'gala-' + name + '.jpg', quality: 93 })
  }
  const scene = async (seconds, place) => {
    await page.evaluate(
      ({ time, place }) => {
        game.clock.set(time, Date.now())
        game.clock.pause(true, Date.now())
        if (place) {
          game.teleport(...place)
          game.first = true
        }
      },
      { time: MIDNIGHT + Math.round(seconds * 1000), place }
    )
    await page.waitForFunction(
      ([x, last]) => game.grounded && document.querySelector('#watch-sky').hidden === !(x >= -10 && x < last),
      [seconds, SHOW]
    )
    await page.waitForTimeout(140)
  }
  const cellar = [2.5, -39.4, 0.603, -0.11, -3.4],
    glass = [-18, 158, Math.PI, 0.128, -11.953]
  await scene(-12, cellar)
  await key('Insert')
  await visible(false)
  assert.match(await page.innerText('#tip'), /跨年倒数开始后/)
  await scene(-8)
  await shot('invitation')
  const ticket = await pose()
  await key('Insert')
  await visible(true)
  assert.equal(await page.innerText('#sky-count b'), '8')
  await shot('countdown')
  await scene(1.56)
  assert.ok(await page.isHidden('#sky-count'))
  await shot('garden')
  await key('x')
  await visible(false)
  assert.deepEqual(await pose(), ticket)
  console.log('PASS cellar countdown and key exit preserve position and heading')
  await scene(6, [0, 11.09, 0, -0.106, 0])
  await page.evaluate(() => {
    game.first = false
    window.shots = []
    const render = game.renderer.render.bind(game.renderer)
    game.renderer.render = (scene, camera) => {
      if (game.takingPhoto && scene === game.scene && !game.renderer.getRenderTarget())
        shots.push(camera === game.gala.camera)
      return render(scene, camera)
    }
  })
  await key('p')
  await key('Insert')
  await visible(true)
  const origin = await pose()
  for (const hidden of [true, false]) {
    await key('h')
    await page.waitForFunction((flag) => document.querySelector('#hud').hidden === flag, hidden)
    assert(await page.evaluate(() => game.gala.active))
  }
  for (const shutter of [
    () => key('q'),
    () => page.mouse.click(596, 335, { button: 'right' }),
    () => page.tap('#shutter'),
  ]) {
    const previous = await page.getAttribute('#last-shot img', 'src')
    await shutter()
    await page.waitForFunction((prior) => {
      const img = document.querySelector('#last-shot img')
      return img.src !== prior && img.naturalWidth > 0
    }, previous)
    await visible(true)
    assert.deepEqual(await pose(), origin)
  }
  assert.deepEqual(await page.evaluate(() => shots), [true, true, true])
  await key('k')
  await page.waitForFunction(() => document.querySelector('#photo-count').textContent === '3 / 3')
  await key('k')
  await key('p')
  console.log('PASS switching HUD visibility and taking photos keep the fireworks lens')
  for (const [name, clock, point] of [
    ['tide', 3.98, glass],
    ['valley', 10.1, [94.61, -3.47, -0.67, 0.087, -8.4]],
    ['summit', 15.27, [106, 41, 0, 0.23, 15]],
    ['wheel', 20.07, [85, 85, 0, 0.3, 0]],
    ['town', 26.95, [0, 46, 0, 0.11, 0]],
    ['bay', 39.94, [0, 98, Math.PI, 0.426, 0]],
    ['sky', 46.89, [96, 139.2, Math.PI, -0.36, 19]],
    ['book1', 47.1, [-86, 190, 0, 0.1, 0]],
    ['book2', 47.1, [-86, 246, 0, 0.1, 0]],
    ['book3', 47.1, [-86, 301, 0, 0.1, 0]],
  ]) {
    await scene(clock, point)
    const start = await pose()
    await page.tap('#watch-sky')
    await visible(true)
    const view = await page.evaluate(() => [
      ...game.gala.camera.position.toArray(),
      game.u.uSea.value,
      game.scene.getObjectByName('star-whale-procession')?.visible ?? false,
    ])
    assert.equal(view[3], 0)
    if (name.startsWith('book')) assert.ok(view[0] < -50 && Math.abs(view[2] - point[1]) < 14)
    if (name === 'town') assert.equal(view[4], true)
    await shot(name)
    await page.tap('#watch-sky')
    await visible(false)
    assert.deepEqual(await pose(), start)
    if (name === 'tide') assert.ok(await page.evaluate(() => game.u.uSea.value > 0.9))
    console.log(name, view)
  }
  await page.setViewportSize({ width: 390, height: 780 })
  await scene(47, glass)
  await shot('touch')
  await page.tap('#watch-sky')
  await visible(true)
  await shot('portrait')
  await scene(SHOW)
  await visible(false)
  assert.ok(await page.evaluate(() => game.u.uSea.value > 0.9))
  for (const seconds of [SHOW, 86400]) {
    await scene(seconds)
    await key('Insert')
    await page.waitForSelector('#tip:visible')
    assert.match(await page.innerText('#tip'), /演出已结束/)
    assert.equal(await page.evaluate(() => game.gala.active), false)
  }
  await page.setViewportSize({ width: 1088, height: 612 })
  await scene(28.7, [0, 49, Math.PI, 0.36, 0])
  await key('Insert')
  await visible(true)
  await shot('flyby')
  await page.keyboard.down('w')
  await visible(false)
  await page.keyboard.up('w')
  await scene(72, cellar)
  await key('PageDown')
  assert.ok(await page.evaluate(() => !Number.isFinite(game.celebrationAge)))
  await page.evaluate((marks) => game.passport.restore({ version: 1, marks }), journeyMarks)
  for (const [name, where] of [
    ['mini', cellar],
    ['summon', [0, 99, Math.PI, 0.29, 0]],
  ]) {
    await scene(73, where)
    await page.evaluate(() => {
      game.celebrationAge = Infinity
    })
    await key('PageDown')
    await page.waitForFunction(() => game.celebrationAge < 1)
    await page.evaluate(() => {
      game.celebrationAge = 13
    })
    await page.waitForFunction(() => game.scene.getObjectByName('star-whale-procession')?.visible)
    await shot(name)
    await key('PageDown')
    assert.ok(await page.evaluate(() => game.celebrationAge >= 13))
    await page.evaluate(() => {
      game.celebrationAge = 34
    })
    await page.waitForFunction(() => !game.scene.getObjectByName('star-whale-procession')?.visible)
  }
  assert.deepEqual(errors, [])
  console.log('PASS 10 galleries, touch, automatic return, limited summons and miniature')
} finally {
  await browser?.close()
  await server.close()
}
