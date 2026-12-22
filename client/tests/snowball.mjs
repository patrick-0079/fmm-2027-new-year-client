import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { fixture, identity, hostess, place, enter } from './fixture.mjs'
import { beijing, MIDNIGHT } from '../.engine/src/rules.ts'

// Inspect the same shader inputs and particle buffers that the renderer draws.
// The two independent browser contexts disagree on both date and time zone.
function observe() {
  const inspector = (window.__THREE_DEVTOOLS__ = new EventTarget())
  inspector.addEventListener('observe', ({ detail: scene }) => {
    if (!scene.isScene) return
    let sky, particles
    const frame = () => {
      requestAnimationFrame(frame)
      if (!scene.children.some((o) => o.name.startsWith('remote-player-'))) return
      if (!sky)
        scene.traverse((o) => {
          const u = o.material?.uniforms
          if (u?.uTime && u?.uHour && u?.uDay && u?.uHero) sky = u
        })
      particles ??= scene.children.find(
        (o) => o.isPoints && o.renderOrder === 6 && o.geometry.attributes.style && o.geometry.attributes.ink
      )
      if (!particles || !sky) return
      const clock = document.getElementById('showClock')
      window.timeline = {
        sky: sky.uTime.value,
        hour: sky.uHour.value,
        wall: Date.now(),
        clock: clock.hidden ? null : clock.textContent,
        label: document.getElementById('showLabel').textContent,
      }
      const {
        attributes: a,
        drawRange: { count },
      } = particles.geometry
      let x = 0,
        y = 0,
        z = 0,
        n = 0
      for (let i = 0; i < Math.min(count, a.position.count); i++) {
        if (a.style.getY(i) !== 3 || a.ink.getX(i) < 0.65 || a.ink.getZ(i) < 0.6) continue
        x += a.position.getX(i)
        y += a.position.getY(i)
        z += a.position.getZ(i)
        n++
      }
      if (n >= 35) window.burst ??= { x: x / n, y: y / n, z: z / n, n }
    }
    requestAnimationFrame(frame)
  })
}

const users = [hostess(), identity(41)]
const app = await fixture(users)
const players = [],
  errors = []
let browser
mkdirSync('.test-results', { recursive: true })
async function join(i) {
  const tab = await browser.newPage({
    viewport: { width: 1152, height: 720 },
    reducedMotion: 'no-preference',
    timezoneId: i ? 'Pacific/Auckland' : 'America/New_York',
  })
  const player = { tab, wall: i ? Date.parse('2035-05-02T10:00:00Z') : MIDNIGHT - 1000 }
  tab.setDefaultTimeout(20000)
  tab.on('pageerror', (e) => errors.push(e.message))
  tab.on('websocket', (ws) =>
    ws.on('framereceived', ({ payload }) => {
      if (typeof payload !== 'string') return
      const msg = JSON.parse(payload)
      if (msg.type === 'show') player.showAt = msg.showAt
      if (msg.type === 'effect' && msg.item === 'snowball') player.flight = msg.flight
    })
  )
  await tab.clock.setFixedTime(player.wall)
  await tab.addInitScript(observe)
  await place(tab, app, 0, 0, i ? 5.4 : 11.09, i ? -Math.PI + Math.asin(1.17 / 5.69) : 0)
  const f = (player.f = await enter(tab, app.site))
  await f.fill('#account', users[i].account)
  await f.fill('#password', users[i].password)
  await f.click('#submit')
  await f.waitForSelector('#hud:visible')
  await tab.keyboard.press('7')
  await f.waitForSelector('#crosshair:visible')
  if (!i) await tab.keyboard.press('v')
  players.push(player)
  return player
}
const both = (fn) => Promise.all(players.map(fn))
async function throwAt(shooter, z) {
  await both((p) =>
    p.f.evaluate(() => {
      window.burst = null
    })
  )
  await shooter.tab.keyboard.press('r')
  await both((p) => p.f.waitForFunction(() => window.burst, undefined, { timeout: 6000 }))
  const hits = await both((p) => p.f.evaluate(() => window.burst))
  console.log('Powder on both screens near z=' + z, hits)
  for (const hit of hits) {
    assert.ok(
      Math.abs(hit.x) < 0.2 && Math.abs(hit.z - z) < 0.2 && hit.y > 0.35 && hit.y < 2.3,
      JSON.stringify(hit)
    )
  }
  await shooter.tab.waitForTimeout(125)
  await shooter.tab.screenshot({ path: '.test-results/snow-player-' + z + '.png' })
  await shooter.tab.waitForTimeout(850)
}
const difference = (a, b, period) => Math.abs(((a - b + period * 1.5) % period) - period / 2)
try {
  browser = await chromium.launch({
    channel: process.env.PW_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    args: [
      '--enable-unsafe-swiftshader',
      '--disable-backgrounding-occluded-windows',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
    ],
  })
  const a = await join(0),
    b = await join(1)
  await both((p) =>
    p.f.waitForFunction(() => window.timeline && document.getElementById('ping').textContent.includes('ms'))
  )
  await both(async (p) => {
    const state = await p.f.evaluate(() => window.timeline)
    assert.equal(state.wall, p.wall)
    const now = Date.now()
    assert.ok(difference(state.sky, (now / 1000) % 86400, 86400) < 1, JSON.stringify(state))
    assert.ok(difference(state.hour, beijing(now).hour, 24) < 0.001, JSON.stringify(state))
    assert.equal(state.clock, null)
    console.log('Device date', new Date(state.wall).toISOString(), 'scene time', state.hour, 'sky', state.sky)
  })
  await throwAt(a, 6.005)
  await throwAt(b, 10.485)
  const requested = Date.now()
  await a.tab.keyboard.press('f')
  await both((p) => p.f.waitForFunction(() => window.timeline.clock !== null))
  assert.ok(a.showAt >= requested + 10000 && a.showAt <= Date.now() + 10000)
  assert.equal(a.showAt, b.showAt)
  await both(async (p) => {
    const state = await p.f.evaluate(() => window.timeline)
    assert.equal(state.label, '全服预演中')
    assert.ok(Math.abs(Number(state.clock) - Math.ceil((p.showAt - Date.now()) / 1000)) <= 1)
    assert.ok(state.hour > 23.99)
  })
  await both((p) => p.f.waitForFunction(() => window.timeline.clock === '2027'))
  assert.ok(Math.abs(Date.now() - a.showAt) < 1200)
  await both(async (p) => {
    const state = await p.f.evaluate(() => window.timeline)
    assert.ok(state.hour < 0.001)
  })
  assert.deepEqual(errors, [])
  console.log('The server started the same countdown and midnight show on both clocks.')
} catch (err) {
  console.error(
    errors,
    players.map((p) => p.flight)
  )
  await both(async (p, i) => {
    console.log(await p.f.evaluate(() => window.timeline))
    await p.tab.screenshot({ path: '.test-results/snow-fail-' + i + '.png' })
  })
  throw err
} finally {
  await browser?.close()
  await app.close()
}
