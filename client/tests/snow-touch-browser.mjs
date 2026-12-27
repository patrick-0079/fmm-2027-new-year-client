// Run on a loopback site and API with two independent, temporary accounts.
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { launch, output, watch } from '../../tests/browser-support.mjs'
import { fingers, tablet } from '../../tests/touch-actions.mjs'
import { Decoder } from '../src/protocol/wire.ts'
import { driver } from './driver.mjs'

const { FMM_SITE, FMM_API_ORIGIN, FMM_TEST_A, FMM_PASS_A, FMM_TEST_B, FMM_PASS_B } = process.env
for (const url of [FMM_SITE, FMM_API_ORIGIN])
  assert(['localhost', '127.0.0.1'].includes(new URL(url).hostname))
assert(FMM_TEST_A && FMM_TEST_B && FMM_TEST_A !== FMM_TEST_B && FMM_PASS_A && FMM_PASS_B)
const { login, connect } = driver(FMM_API_ORIGIN, new URL(FMM_SITE).origin)
async function until(check, label, ms = 4000) {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() >= end) throw Error('Timeout: ' + label)
    await wait(30)
  }
}

const browser = await launch()
let other
try {
  const page = await browser.newPage(tablet)
  const errors = watch(page)
  let id, start, frame
  const seen = [],
    inputs = []
  const self = () => frame?.players.find((p) => p.id === id)
  page.on('websocket', (ws) => {
    if (new URL(ws.url()).pathname !== '/ws') return
    const decoder = new Decoder()
    ws.on('framereceived', ({ payload }) => {
      const m = decoder.read(payload).value
      if (m?.type === 'welcome') id = m.id
      if (m?.type !== 'snow') return
      if (m.op === 'start') start = m
      if (m.op === 'frame') {
        frame = m
        if (frame.phase === 2 && self()) seen.push(self())
      }
    })
    ws.on('framesent', ({ payload }) => {
      if (payload[0] === 0x71) inputs.push(payload[7])
    })
  })
  await page.addInitScript(() => localStorage.setItem('winter.guide.1.snow', 'read'))
  await page.goto(FMM_SITE)
  await page.fill('[name=account]', FMM_TEST_A)
  await page.fill('[name=password]', FMM_PASS_A)
  await page.tap('#room-submit')
  await page.waitForSelector('#games-open:visible')

  // Edit both scenes before a match. Switching tabs must preserve the
  // unsaved changes, including the four independent targets in the arena.
  const touch = await fingers(page)
  await page.tap('#menu')
  await page.tap('#edit-touch')
  await page.tap('#layout-mirror')
  const gardenStick = await page.locator('[data-pad=joystick]').boundingBox()
  assert(gardenStick.x > tablet.viewport.width / 2)
  await page.tap('[data-scene=snow]')
  const expected = new Map()
  for (const [id, dx, dy] of [
    ['stick', 46, -94],
    ['sneak', -53, -31],
    ['jump', -26, -100],
    ['shot', 26, -45],
  ]) {
    const pad = '[data-pad=' + id + ']'
    const before = await page.locator(pad).boundingBox()
    await touch.down(0, pad)
    await touch.move(0, dx, dy)
    await touch.up(0)
    await page.waitForFunction(
      ([selector, x]) => document.querySelector(selector).getBoundingClientRect().x !== x,
      [pad, before.x]
    )
  }
  await page.tap('#layout-mirror')
  for (const id of ['stick', 'sneak', 'jump', 'shot'])
    expected.set(id, await page.locator('[data-pad=' + id + ']').boundingBox())
  await page.tap('[data-scene=garden]')
  assert.deepEqual(await page.locator('[data-pad=joystick]').boundingBox(), gardenStick)
  await page.tap('#layout-save')
  await page.tap('#resume')
  assert.deepEqual(await page.locator('#joystick').boundingBox(), gardenStick)

  // Check what the other player actually sees over the local server.
  const lamps = []
  let remote
  other = await connect(await login(FMM_TEST_B, FMM_PASS_B), (m) => {
    if (m.type === 'positions') {
      const p = m.positions.find((p) => p.id === id)
      if (p) remote = p.pose
    }
    if (m.type === 'event' && m.id === id && m.event.type === 'use' && m.event.item === 'lantern')
      lamps.push(m.event.carry.lamp)
  })
  other.pose({ x: 2, y: 0, z: 10, yaw: 0, grounded: true, crouching: false })
  await touch.down(0, '#joystick', 0, -24)
  await touch.tap(1, '#belt [data-item="lantern"]')
  await page.waitForSelector('#belt [data-item="lantern"][aria-pressed=true]')
  await touch.tap(1, '#crouch')
  await until(() => remote?.crouching, 'peer sees crouch')
  const origin = remote
  await touch.tap(2, '#use')
  await until(() => lamps[0] === true, 'peer sees lantern')
  await until(
    () => remote.crouching && Math.hypot(remote.x - origin.x, remote.z - origin.z) > 0.12,
    'peer sees continuous movement while crouched'
  )
  await page.screenshot({ path: output + 'touch-room-actions.png' })
  await touch.tap(1, '#use')
  await touch.tap(1, '#crouch')
  await until(() => lamps.length === 2 && !remote.crouching, 'peer sees actions reset')
  await touch.up(0)
  assert.deepEqual(lamps, [true, false])
  console.log('OK multiplayer touch: other client sees crouched movement + lantern on/off')

  await page.tap('#games-open')
  assert.equal(await page.locator('#games-menu .game-choice kbd:visible').count(), 0)
  for (const target of [
    '#games-menu [data-game=snow]',
    '[data-mode=duel]',
    '[data-path=create]',
    '[data-rink="0"]',
    '[data-rounds="1"]',
    '[data-ice=create]',
  ])
    await page.tap(target)
  await page.waitForSelector('.ice-stick:visible')
  for (const [id, rect] of expected) {
    const selector = id === 'stick' ? '.ice-stick' : '[data-play=' + id + ']'
    assert.deepEqual(await page.locator(selector).boundingBox(), rect, 'custom arena position: ' + id)
  }
  assert.equal(
    await page
      .locator('.ice-actions [data-play=view]')
      .evaluate((el) => getComputedStyle(el, '::after').content),
    'none'
  )
  const order = (op, data) => other.send({ type: 'snow', cmd: { op, ...data } })
  order('options', { allow: true, busy: false })
  order('join', { mode: 'duel', code: start.code })
  const joined = await other.wait((m) => m.type === 'snow' && m.op === 'start')
  assert.equal(start.key, joined.key)
  order('ready', { key: start.key })
  await until(() => frame?.phase === 2 && self()?.ready, 'duel ready', 15000)

  const moving = async () => {
    const { x, z } = self()
    await until(() => Math.hypot(self().x - x, self().z - z) > 0.12, 'moving on server')
  }
  assert.equal(self().ammo, 3)
  assert.equal(self().crouched, false)
  await touch.down(0, '.ice-stick', 24, 0)
  await moving()
  await touch.tap(1, '[data-play=sneak]')
  await moving()
  await touch.tap(2, '[data-play=shot]')
  await moving()
  await page.screenshot({ path: output + 'touch-snow-actions.png' })
  assert.deepEqual(
    [seen.some((p) => p.crouched), seen.some((p) => p.ammo === 2)],
    [true, true],
    'server acknowledged crouch + throw while moving'
  )
  assert.equal(inputs.filter((f) => f & 128).length, 1)
  assert(inputs.some((f) => (f & (8 | 32 | 128)) === (8 | 32 | 128)))
  await touch.down(1, { x: 752, y: 374 })
  await touch.move(1, -28, 0)
  await touch.tap(2, '[data-play=sneak]')
  await until(() => !self().crouched, 'uncrouch with third finger')
  await touch.tap(2, '[data-play=jump]')
  await until(() => seen.some((p) => p.vy > 0), 'jump with third finger')
  await moving()
  await touch.up(0)
  await until(() => !(inputs.at(-1) & 15), 'release stick while aiming')
  const yaw = self().yaw
  await touch.move(1, -44, 0)
  await until(() => Math.abs(self().yaw - yaw) > 0.05, 'aim after releasing stick')
  await touch.up(1)
  await page.tap('[data-play=sneak]')
  await until(() => self().crouched, 'single finger sneak')
  await wait(150)
  assert(self().crouched)
  assert.equal(inputs.filter((f) => f & 128).length, 1, 'one throw and no shots from dragging')
  assert.deepEqual(errors, [])
  console.log('OK snow duel touch: move, crouch, throw, aim, jump, independent release, single tap')
} finally {
  await other?.close()
  await browser.close()
}
