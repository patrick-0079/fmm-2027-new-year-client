import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { fixture, identity, hostess, enter, joinGame } from './fixture.mjs'
import { clearance } from '../src/contacts.ts'

// Observe the production bundle through Three's scene inspector. A packet
// alone cannot prove that what both players actually see is the same.
function observe() {
  const inspector = (window.__THREE_DEVTOOLS__ = new EventTarget())
  inspector.addEventListener('observe', ({ detail: scene }) => {
    if (!scene.isScene) return
    const point = (o) => ({ x: o.position.x, z: o.position.z, yaw: o.rotation.y })
    const frame = () => {
      requestAnimationFrame(frame)
      const local = scene.children.find((o) => o.name === 'local-player')
      if (!local) return
      const peers = scene.children.filter((o) => o.name.startsWith('remote-player-'))
      const peer = peers[0]
      const camera = scene.children.find((o) => o.isPerspectiveCamera)
      if (!peer || !camera) return
      const gap = Math.hypot(local.position.x - peer.position.x, local.position.z - peer.position.z)
      window.motion = {
        self: point(local),
        other: point(peer),
        guests: peers.map(point),
        view: camera.rotation.y,
        gap,
      }
      window.closest = Math.min(window.closest ?? Infinity, gap)
    }
    requestAnimationFrame(frame)
  })
}
const diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
const users = [hostess(), identity(21), identity(22), identity(23)]
const app = await fixture(users)
const errors = [],
  players = []
let browser
mkdirSync('.test-results', { recursive: true })
async function join(user) {
  const tab = await browser.newPage({ viewport: { width: 1080, height: 720 } })
  tab.setDefaultTimeout(20000)
  tab.on('pageerror', (e) => errors.push(e.message))
  await tab.addInitScript(observe)
  const f = await enter(tab, app.site)
  await f.fill('#account', user.account)
  await f.fill('#password', user.password)
  await f.click('#submit')
  await f.waitForSelector('#hud')
  const player = {
    tab,
    f,
    key: tab.keyboard,
    state: () => f.evaluate(() => window.motion),
    shot: (name) => tab.screenshot({ path: '.test-results/' + name + '.png' }),
    wait: (fn) => f.waitForFunction(fn, undefined, { timeout: 8000 }),
  }
  players.push(player)
  return player
}
async function facing(a, b, expected) {
  const { self } = await a.state()
  const angle = expected ?? self.yaw
  await b.f.waitForFunction((yaw) => Math.cos(motion.other.yaw - yaw) > 0.9999, angle, { timeout: 5000 })
  const { other } = await b.state()
  assert.ok(diff(angle, other.yaw) < 0.015, JSON.stringify({ self, other, expected }))
}
async function hold(player, keys, until) {
  for (const key of keys) await player.key.down(key)
  try {
    await player.wait(until)
  } finally {
    for (const key of keys) await player.key.up(key)
  }
  // Sample only after the final keyup has reached the renderer.
  await player.f.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  )
}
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
  const a = await join(users[0]),
    b = await join(users[1])
  await Promise.all(players.map((p) => p.wait(() => window.motion?.gap > 1.5)))
  await facing(a, b)
  await facing(b, a)
  const initial = await b.state()
  await hold(a, ['Shift', 'a'], () => motion.gap < 1.05 && Math.sin(motion.self.yaw) < -0.9999)
  await facing(a, b)
  assert.ok(Math.abs((await b.state()).self.x - initial.self.x) < 0.02)
  await Promise.all([a.shot('contact-local'), b.shot('contact-peer')])
  console.log(
    'A sideways sprint stops at the other player. The rendered body stays sideways on both screens.'
  )
  await hold(a, ['d'], () => motion.self.x > 0.85)
  await a.f.waitForTimeout(400)
  await Promise.all(players.map((p) => p.key.down('Shift')))
  await Promise.all([a.key.down('a'), b.key.down('d')])
  await Promise.all(players.map((p) => p.wait(() => motion.gap < 1.08)))
  await a.f.waitForTimeout(800)
  await Promise.all([a.key.up('a'), b.key.up('d')])
  await Promise.all(players.map((p) => p.key.up('Shift')))
  await Promise.all([facing(a, b), facing(b, a)])
  const [left, right] = await Promise.all([b.state(), a.state()])
  assert.ok(right.self.x - left.self.x > 0.97 && right.self.x - left.self.x < 1.08)
  assert.ok(Math.cos(right.self.yaw - left.self.yaw) < -0.999)
  await a.shot('head-on')
  console.log(
    'Head-on sprints preserve opposite facings and stop at',
    (right.self.x - left.self.x).toFixed(3)
  )
  await hold(a, ['a', 'w'], () => motion.self.x < motion.other.x - 1.16)
  const past = await a.state()
  assert.ok(past.self.z < past.other.z - 1)
  await hold(a, ['s'], () => Math.cos(motion.self.yaw) > 0.99995)
  await facing(a, b)
  await Promise.all([a.shot('backwards-local'), b.shot('backwards-peer')])
  const before = await a.state()
  await hold(a, ['ArrowLeft'], () => motion.view > 0.74)
  await a.f.waitForTimeout(420)
  assert.ok(diff(before.self.yaw, (await a.state()).self.yaw) < 0.005)
  await facing(a, b)
  console.log('Sliding past, backing up and orbiting the camera retain the same world heading.')
  await a.key.press('v')
  await hold(a, ['ArrowRight'], () => motion.view < 0.1)
  await facing(a, b, (await a.state()).view + Math.PI)
  await a.key.press('v')
  await a.key.press('p')
  await a.f.waitForSelector('#selfie:visible')
  await a.key.press('t')
  await a.wait(() => Math.cos(motion.self.yaw - motion.view) > 0.9999)
  await facing(a, b)
  const gaps = await Promise.all(players.map((p) => p.f.evaluate(() => window.closest)))
  assert.ok(
    gaps.every((g) => g >= clearance - 0.0001),
    JSON.stringify(gaps)
  )
  console.log('First-person turn and selfie verified. Minimum rendered distances:', gaps)
  // Force two additional guests inside one another for both spectators.
  const guests = await Promise.all(users.slice(2).map((user) => joinGame(app.base, user, app.front)))
  try {
    for (const [i, guest] of guests.entries()) {
      guest.ws.send(
        JSON.stringify({
          type: 'pose',
          x: i ? 0.25 : -0.25,
          y: 0,
          z: 6.1,
          yaw: i ? Math.PI / 2 : -Math.PI / 2,
          grounded: true,
          crouching: false,
        })
      )
    }
    await Promise.all(
      players.map((p) => p.wait(() => motion.guests.filter((g) => Math.abs(g.z - 6.1) < 0.001).length === 2))
    )
    await b.f.waitForTimeout(350)
    for (const player of players) {
      const pair = (await player.state()).guests
        .filter((g) => Math.abs(g.z - 6.1) < 0.001)
        .sort((a, b) => a.x - b.x)
      assert.equal(pair.length, 2)
      assert.ok(Math.abs(pair[1].x - pair[0].x - clearance) < 0.001)
      assert.ok(Math.sin(pair[0].yaw) > 0.999 && Math.sin(pair[1].yaw) < -0.999)
    }
    await b.key.press('v')
    await b.f.waitForTimeout(250)
    await b.shot('contact-spectator')
    console.log('Two spectators see separate players even when the relay delivers overlapping poses.')
  } finally {
    for (const guest of guests) guest.ws.close()
  }
  assert.deepEqual(errors, [])
} catch (error) {
  console.error(errors, await Promise.all(players.map((p) => p.state().catch(() => null))))
  await Promise.all(players.map((p, i) => p.shot('motion-error-' + i).catch(() => {})))
  throw error
} finally {
  await browser?.close()
  await app.close()
}
