// Local Vite only. Observe the actual rendered camera; never expose stage state in a shipped build.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { launch, watch, output } from '../../tests/browser-support.mjs'

const { FMM_SITE, FMM_TEST_A, FMM_PASS_A } = process.env
assert(FMM_SITE && ['127.0.0.1', 'localhost'].includes(new URL(FMM_SITE).hostname))
assert(FMM_TEST_A && FMM_PASS_A, 'use an isolated snow test account')
const browser = await launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = watch(page)
const capture = (name) => page.screenshot({ path: join(output, 'snow-camera-' + name + '.png') })
const last = () => page.evaluate(() => window.cameraSamples.at(-1))
const shots = []
page.on('websocket', (ws) => {
  if (new URL(ws.url()).pathname !== '/ws') return
  ws.on('framesent', ({ payload: p }) => {
    if (p[0] === 0x71 && p[7] & 128)
      shots.push({ yaw: p.readInt16LE(8) / 1e4, pitch: p.readInt16LE(10) / 1e4 })
  })
})

await page.route('**/client/src/snow/stage.ts*', async (route) => {
  const response = await route.fetch()
  const body =
    (await response.text()) +
    `
  window.cameraSamples = []
  const observe = SnowStage.prototype.draw
  SnowStage.prototype.draw = function (dt) {
    observe.call(this, dt)
    if (!this.hud || !this.me?.ready) return
    const {yaw,pitch,first,cb} = this.hud.keys
    const p = origin(this.predict.point ?? this.me)
    const target = aim(p,yaw,pitch,this.foes)
    const center = new T.Vector3().copy(target.point).project(this.camera)
    const mesh = this.heroes.get(this.me.id)?.hero
    window.cameraSamples.push({
      x:this.me.x, z:this.me.z, yaw,pitch,first, fov:this.camera.fov,
      body:mesh?.root.visible,hand:mesh?.hand.visible, sensitivity:cb.sensitivity(),
      distance:this.camera.position.distanceTo(p), error:Math.hypot(center.x,center.y),
      throwPitch:target.pitch, ammo:this.me.ammo, dt
    })
  }`
  await route.fulfill({ response, body })
})
await page.addInitScript(() => localStorage.setItem('winter.guide.1.snow', 'read'))
try {
  await page.goto(FMM_SITE)
  await page.fill('[name=account]', FMM_TEST_A)
  await page.fill('[name=password]', FMM_PASS_A)
  await page.click('#room-submit')
  await page.waitForSelector('#games-open:visible')
  await page.keyboard.press('r')
  for (const selector of [
    '[data-mode=duel]',
    '[data-path=create]',
    '[data-rink="1"]',
    '[data-rounds="1"]',
    '[data-ice=create]',
  ])
    await page.click(selector)
  await page.waitForFunction(() => window.cameraSamples?.length > 2)
  assert((await last()).distance > 5)
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.cameraSamples.at(-1).x >= -3.45)
  await page.keyboard.up('w')
  await page.waitForTimeout(300)
  await page.evaluate(() => {
    const { yaw, sensitivity } = window.cameraSamples.at(-1)
    const arena = document.querySelector('.ice-battle')
    const movementX = Math.round((Math.PI - yaw) / (0.00283 * sensitivity))
    if (document.pointerLockElement === arena)
      document.dispatchEvent(new MouseEvent('mousemove', { movementX }))
    else arena.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', movementX }))
  })
  await page.waitForFunction(() => Math.abs(window.cameraSamples.at(-1).yaw) > 3.13)
  await page.keyboard.down('s')
  await page.waitForFunction(() => window.cameraSamples.at(-1).z <= -1)
  await page.keyboard.up('s')
  await page.waitForTimeout(400)
  const wall = await last()
  assert(Math.abs(wall.x + 3) < 1 && Math.abs(wall.z + 1.02) < 0.03)
  assert(wall.distance < 0.05 && wall.hand && !wall.body && !wall.first)
  await capture('wall')
  await page.keyboard.press('q')
  await page.waitForFunction(() => window.cameraSamples.at(-1).ammo < 3)
  assert.equal(shots.length, 1)
  assert(Math.abs(shots[0].yaw - wall.yaw) < 0.001)
  assert(Math.abs(shots[0].pitch - wall.throwPitch) < 0.001)
  await page.keyboard.press('v')
  await page.waitForFunction(() => window.cameraSamples.at(-1).fov === 67)
  await page.keyboard.press('v')
  await page.waitForFunction(() => window.cameraSamples.at(-1).fov === 59)
  await page.evaluate(() => {
    window.cameraSamples.length = 0
  })
  await page.keyboard.down('d')
  await page.waitForFunction(() => window.cameraSamples.at(-1)?.x <= -6)
  await page.keyboard.up('d')
  await page.waitForFunction(() => window.cameraSamples.at(-1).distance > 5)
  const open = await last()
  assert(!open.hand && open.body)
  await capture('clear')
  await page.keyboard.down('a')
  await page.waitForFunction(() => window.cameraSamples.at(-1).x >= -3.6)
  await page.keyboard.up('a')
  await page.waitForTimeout(350)
  const samples = await page.evaluate(() => window.cameraSamples)
  assert(samples.every((s) => s.fov === 59 && !s.first && s.error < 0.00001))
  assert(samples.at(-1).distance < 0.05)
  const changes = samples.slice(1).filter((s, i) => samples[i].body !== s.body)
  assert.equal(changes.length, 2)
  const peak = Math.max(...samples.slice(1).map((s, i) => (s.distance - samples[i].distance) / s.dt))
  assert(peak < 11)
  await page.keyboard.press('x')
  await page.click('[data-play=leave]')
  await page.waitForSelector('#games-open:visible')
  assert.deepEqual(errors, [])
  console.log(
    'OK snow wall and corner, shot, V and return',
    JSON.stringify({
      frames: samples.length,
      switches: changes.length,
      maxReleaseMps: peak,
      maxReticleError: Math.max(...samples.map((s) => s.error)),
      wall: wall.distance,
      open: open.distance,
    })
  )
} catch (error) {
  console.log('snow camera observed', await last().catch(() => null), errors.slice(0, 2))
  await capture('failure').catch(() => {})
  throw error
} finally {
  await browser.close()
}
