// Public runtime only. Move to the lane once, then turn, walk and jump with
// keyboard events. A pose correction between gifts would defeat this test.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { launch, watch, output } from './browser-support.mjs'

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
  assert.deepEqual(errors, [])
  console.log('PASS 正式版通过公开接口和键盘完成雪夜踏星', run.events.at(-1))
} finally {
  await browser?.close()
  await server?.close()
}
