// Public runtime only. Move to the lane once, then turn, walk and jump with
// keyboard events. A pose correction between gifts would defeat this test.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launch, watch, output } from './browser-support.mjs'
import { MIDNIGHT, SHOW } from '../src/rules.ts'

let server, browser
try {
  if (!process.env.SITE_URL)
    server = await preview({ preview: { host: '127.0.0.1', port: 4197 }, logLevel: 'warn' })
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = watch(page)
  await page.addInitScript(() => {
    window.addEventListener('fmm:ready', ({ detail }) => {
      window.port = detail
      window.steps = []
      detail.on('challenge', (e) => window.steps.push(e))
    })
  })
  await page.goto(process.env.SITE_URL || server.resolvedUrls.local[0])
  await page.waitForSelector('#hud:visible')
  await page.waitForFunction(() => window.port?.districts().length === 5)
  assert.equal(await page.locator('#debug,#debug-open').count(), 0)
  assert.equal(await page.evaluate(() => !!window.game), false)
  assert.deepEqual(
    await page.evaluate(() => {
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id)
      return ids.filter((v, i) => ids.indexOf(v) !== i)
    }),
    []
  )
  await page.keyboard.press('v')
  const run = await page.evaluate(async () => {
    const api = window.port
    const course = api.catalog().challenges.trail
    const first = course[0]
    if (
      !api.correctPose({
        x: first.x,
        y: 0,
        z: first.z - 2.39,
        yaw: Math.PI,
        grounded: true,
        crouching: false,
      })
    )
      throw Error('起点不可站立')
    const held = new Set()
    function toggle(code, on) {
      if (held.has(code) === on) return
      if (on) held.add(code)
      else held.delete(code)
      window.dispatchEvent(
        new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true })
      )
    }
    window.toggle = toggle
    const landed = []
    for (const [i, goal] of course.entries()) {
      await new Promise((resolve, reject) => {
        let jumping = false,
          braking = false,
          elapsed = 0,
          settled = 0
        const off = api.on('frame', ({ dt }) => {
          const p = api.readPose()
          elapsed += dt
          if (elapsed > 5) {
            off()
            reject(Error(JSON.stringify({ i, goal, p, steps: window.steps, held: [...held] })))
            return
          }
          const dx = p.x - goal.x,
            dz = p.z - goal.z
          const delta = Math.atan2(dx, dz) - p.yaw
          const err = Math.atan2(Math.sin(delta), Math.cos(delta))
          const aim = Math.max(0.035, dt * 1.21)
          toggle('ArrowLeft', !jumping && err > aim)
          toggle('ArrowRight', !jumping && err < -aim)
          if (!jumping && Math.abs(err) <= aim) {
            jumping = true
            toggle('KeyW', true)
            if (i) toggle('Space', true)
          } else toggle('Space', false)
          if (jumping && Math.hypot(dx, dz) < 0.26) {
            braking = true
            toggle('KeyW', false)
          }
          if (braking && p.grounded && (settled += dt) > 0.17) {
            off()
            landed.push([i + 1, p.y, window.steps.at(-1)?.current])
            resolve()
          }
        })
      })
    }
    return { landed, expected: course.map(({ y }, i) => [i + 1, y, i + 1]), events: window.steps }
  })
  assert.deepEqual(run.landed, run.expected)
  assert.deepEqual(
    run.events.map((x) => x.phase),
    ['start', ...run.expected.slice(2).map(() => 'step'), 'finish']
  )
  assert.ok(run.events.every((e) => e.game === 'trail'))
  assert.ok(run.events.at(-1).bestMs > 0)
  await page.screenshot({ path: output + 'trail-finish.jpg', quality: 90 })
  console.log('PASS 正式版通过公开接口和键盘完成雪夜踏星', run.events.at(-1))
  // Place at a station, then aim through the controls alone. Accept neither a
  // direct hit on a lamp nor an impact event injected by the host.
  async function place({ x, z }, yaw) {
    assert.ok(
      await page.evaluate(
        ({ x, z, yaw }) =>
          window.port.correctPose({
            x,
            z,
            y: 0.35,
            yaw,
            grounded: false,
            crouching: false,
          }),
        { x, z, yaw }
      ),
      '不可到达的游戏机位 ' + [x, z]
    )
    await page.waitForFunction(() => port.readPose().grounded)
  }
  async function aim(target) {
    await page.evaluate(
      (target) =>
        new Promise((resolve, reject) => {
          const { port, toggle } = window
          const p = port.readPose()
          const direction = Math.atan2(p.x - target.x, p.z - target.z)
          const elevation = Math.atan2(target.y - p.y - 1.53, Math.hypot(p.x - target.x, p.z - target.z))
          let elapsed = 0
          const stop = port.on('input', ({ dt, yaw, pitch }) => {
            const d = direction - yaw
            const h = Math.atan2(Math.sin(d), Math.cos(d)),
              v = elevation - pitch
            const limit = Math.max(0.025, dt * 1.14)
            toggle('ArrowLeft', h > limit)
            toggle('ArrowRight', h < -limit)
            toggle('ArrowUp', v > limit)
            toggle('ArrowDown', v < -limit)
            if (Math.max(Math.abs(h), Math.abs(v)) <= limit) {
              stop()
              resolve()
            } else if ((elapsed += dt) > 4) {
              stop()
              reject(Error(JSON.stringify({ target, h, v, pitch, yaw })))
            }
          })
        }),
      target
    )
  }
  const { hoops, focus } = await page.evaluate(() => port.catalog().challenges)
  await page.keyboard.press('8')
  await place(hoops.spot, 0)
  for (const [i, ring] of hoops.rings.entries()) {
    await aim(ring)
    await page.keyboard.press('q')
    await page.waitForFunction((i) => steps.some((e) => e.game === 'hoops' && e.current === i + 1), i, {
      timeout: 6000,
    })
  }
  assert.equal(await page.evaluate(() => steps.at(-1).phase), 'finish')
  await page.screenshot({ path: output + 'hoops-finish.jpg', quality: 90 })
  console.log('PASS 正式版从金圈对准三座光环并投掷雪球')
  await page.keyboard.press('p')
  await page.waitForSelector('#shutter:visible')
  for (const [i, lamp] of focus.lamps.entries()) {
    await place(lamp.spot, 0)
    await aim(lamp.star)
    await page.waitForFunction((i) => steps.some((e) => e.game === 'focus' && e.current === i + 1), i, {
      timeout: 6000,
    })
  }
  const events = await page.evaluate(() =>
    steps.filter((e) => e.game !== 'trail').map(({ game, phase, current }) => [game, phase, current])
  )
  assert.deepEqual(
    events,
    ['hoops', 'focus'].flatMap((game) => [
      [game, 'step', 1],
      [game, 'step', 2],
      [game, 'finish', 3],
    ])
  )
  assert.equal(await page.locator('#last-shot:visible').count(), 0)
  await page.screenshot({ path: output + 'focus-finish.jpg', quality: 90 })
  assert.deepEqual(errors, [])
  console.log('PASS 正式版三处机位实景对焦，逐个点亮花灯且不自动存照片')
  // Exercise the same optional clock and event callbacks a host can install.
  // Stepping across a boundary must give one notice, even when time then stalls.
  await page.keyboard.press('1')
  await place({ x: 8.97, z: 3.784 }, -0.23)
  await aim({ x: 16, y: 13, z: -26 })
  const items = await page.evaluate(() => {
    const { supplies, lanterns, hangable, tendables, routing } = port.catalog()
    return [supplies.length, lanterns.length, hangable.length, tendables.includes('milkfrog'), routing.tend]
  })
  assert.deepEqual(items, [44, 7, 4, true, 'action'])
  await page.evaluate((ms) => {
    window.phases = []
    window.testTime = ms
    window.stopTime = port.clock(() => window.testTime)
    port.on('festival', ({ phase }) => phases.push(phase))
    port.on('launch', ({ flight }) => phases.push(flight.item))
  }, MIDNIGHT - 12000)
  for (const t of [-12, -9.9, -0.1, 0.1, 1.6, 48, SHOW - 0.1, SHOW + 0.1, SHOW + 2]) {
    await page.evaluate(
      (ms) => {
        window.testTime = ms
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
      },
      MIDNIGHT + t * 1000
    )
    if (t === 48) await page.screenshot({ path: output + 'release-greeting.jpg', quality: 94 })
    if (t < SHOW) assert.ok(!(await page.evaluate(() => phases.includes('finish'))))
  }
  assert.deepEqual(await page.evaluate(() => phases), ['countdown', 'midnight', 'finish'])
  await page.evaluate(() => window.stopTime())
  assert.deepEqual(errors, [])
  console.log('PASS 正式版 44 款烟花目录和跨年时钟接口，倒数、零点及散场各通知一次')
} finally {
  await browser?.close()
  await server?.close()
}
