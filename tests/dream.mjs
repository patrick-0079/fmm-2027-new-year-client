import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'
import { survey, loadWorld } from './routes.mjs'
import { dreamLocations, dreamNames } from '../src/dream-layout.ts'
import { dreamRides } from '../src/dream-routes.ts'

// Use only the local debug build and an empty browser profile. Survey gives
// standing spots, but every book action goes through the normal key binding.
const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4695, strictPort: true, watch: null, hmr: false },
})
let browser, page
try {
  const { paths } = survey(loadWorld())
  await server.listen()
  browser = await launch()
  page = await browser.newPage({ viewport: { width: 1120, height: 680 } })
  const errors = watch(page)
  page.setDefaultTimeout(50000)
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(url).origin ? r.continue() : r.abort()
  )
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  const ready = async () => {
    await page.waitForFunction(() => window.game?.sources.has('town'))
    await page.evaluate(() => {
      game.clock.pause(true, Date.now())
      game.clock.set(Date.parse('2026-12-30T22:45:00+08:00'), Date.now())
      game.quality = 'low'
      game.resize()
      game.reduced = false
    })
  }
  await ready()
  const snap = async (name) => {
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    )
    await page.screenshot({ path: output + 'dream-' + name + '.png' })
  }
  const use = () => page.keyboard.press('e')
  const at = async (id) => {
    const point = paths.get(id)
    assert.ok(point, id)
    await page.evaluate(({ x, y, z, yaw }) => game.teleport(x, z, yaw, -0.18, y), point)
    await page.waitForFunction((id) => game.near()?.id === id, id)
  }
  const visit = async (id) => {
    await at(id)
    await use()
  }
  const pose = () => page.evaluate(() => [...game.pos.toArray(), game.yaw, game.pitch])
  const settled = () => page.waitForFunction(() => !game.dreamBook.busy)
  const here = async (n) => {
    await settled()
    assert.equal(await page.evaluate(() => game.location), dreamNames[n])
  }
  // Advance the same simulation as the frame loop for the long rides.
  const advance = async (seconds) => page.evaluate((dt) => game.dreamBook.step(game, {}, dt), seconds)
  const board = async (id) => {
    await visit(id)
    await page.waitForFunction(() => game.near()?.id === 'dreamDismount')
    await advance(dreamRides[id].seconds * 0.48)
    await snap(id)
  }
  const layers = () =>
    page.evaluate(
      () => game.scene.children.filter((m) => m.renderOrder >= 10002 && m.renderOrder <= 10004).length
    )
  await at('bayBook')
  await use()
  await page.waitForFunction(() => game.dreamBook.save().taken)
  await page.evaluate(() => {
    game.pitch = -0.47
  })
  await advance(1)
  await snap('pickup')
  const origin = await pose()
  await use()
  await page.waitForFunction(() => game.dreamBook.turning)
  await page.waitForFunction(() => game.scene.children.some((m) => m.renderOrder === 10004))
  assert.equal(await layers(), 3)
  await snap('turn')
  await here(1)
  assert.equal(await layers(), 0)
  await snap('house')
  await visit('dreamFold')
  await settled()
  await page.waitForFunction(() => game.dreamBook.save().folded)
  await board('dreamTrain')
  await use()
  await settled()
  await board('dreamBoat')
  await advance(8)
  await visit('dreamLight')
  await visit('dreamWindow')
  await here(2)
  await snap('tree')
  await visit('dreamWind')
  await visit('dreamNest')
  await board('dreamLeaf')
  await advance(6)
  await board('dreamSeed')
  await advance(5)
  await board('dreamWheel')
  assert.ok(await page.evaluate(() => Math.abs(game.camera.rotation.z) > 2.7))
  await advance(10)
  await visit('dreamSea')
  await here(3)
  await snap('sea')
  await visit('dreamJelly')
  await visit('dreamEcho')
  await board('dreamBubble')
  await advance(6)
  await board('dreamWhale')
  await advance(15)
  await settled()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('fufu2027.dream'))?.completed)
  assert.deepEqual(await pose(), origin)
  await snap('return')
  const data = await page.evaluate(() => game.dreamBook.save())
  assert.deepEqual(data, {
    version: 1,
    taken: true,
    folded: true,
    lamp: true,
    page: 3,
    star: true,
    completed: true,
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await ready()
  assert.deepEqual(await page.evaluate(() => game.dreamBook.save()), data)
  await page.setViewportSize({ width: 390, height: 780 })
  await page.evaluate(() => {
    game.reduced = true
  })
  await at('bayBook')
  const restored = await pose()
  await use()
  await here(1)
  assert.equal(await layers(), 0)
  await visit('dreamIndex3')
  await here(3)
  await snap('mobile')
  await visit('dreamBack2')
  await here(2)
  await visit('dreamBack1')
  await here(1)
  await visit('dreamIndex2')
  await here(2)
  await visit('dreamSeed')
  await page.keyboard.press('Home')
  await settled()
  assert.deepEqual(await pose(), restored)
  assert.deepEqual(errors, [])
  console.log(
    'OK dream book, ' +
      dreamLocations.length +
      ' accessible actions, all rides, GPU, return, saved progress and mobile display'
  )
} catch (e) {
  await page?.screenshot({ path: output + 'dream-error.png' }).catch(() => {})
  throw e
} finally {
  await browser?.close()
  await server.close()
}
