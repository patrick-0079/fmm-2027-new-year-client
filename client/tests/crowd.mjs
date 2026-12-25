// Optional local rendering test. This driver is intentionally locked to an
// isolated loopback game and the Vite preview compiled for that same game.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { arrival, meadowHeight } from '../../src/wild.ts'
import { launch, watch, output } from '../../tests/browser-support.mjs'
import { driver } from './driver.mjs'
import { Decoder } from '../src/protocol/wire.ts'
const root = fileURLToPath(new URL('../../', import.meta.url))
const outDir = join(root, 'tmp/workers/multiplayer')
const backend = 'http://127.0.0.1:18954'
const origin = 'http://127.0.0.1:4390'
const header = readFileSync(join(outDir, '_headers'), 'utf8').match(/Content-Security-Policy: ([^\r\n]+)/)[1]
assert(header.includes("connect-src 'self' " + backend + ' ws://127.0.0.1:18954;'))
const { FMM_CROWD_PASS: pass, FMM_TEST_A: account, FMM_PASS_A: password } = process.env
assert(pass && account && password && !process.env.FMM_SITE)
const host = driver(backend, origin)
const bots = []
let server, browser, page
try {
  for (let i = 1; i <= 49; i++) {
    const token = await host.login('crowd_' + i, pass)
    const c = await host.connect(token)
    bots.push(c)
    for (const id of ['ribbon', 'silver', 'stone']) {
      const r = await c.request({ type: 'find', category: 'pieces', id })
      assert(!r.error)
    }
    const dress = structuredClone(c.welcome.profile.dress)
    for (const key of ['top', 'bottom', 'shoes', 'head', 'back'])
      dress.look.designs[key] = {
        pattern: 'check',
        base: 0xf1d4c4,
        thread: 0xff8fa3,
        pixels: Object.fromEntries(
          Array.from({ length: 256 }, (_, k) => [k, (0x85b6e8 + 73 * i + k * 73) & 0xffffff])
        ),
      }
    if (!Object.keys(c.welcome.profile.dress.look.designs).length)
      assert(!(await c.go({ type: 'dress', dress })).error)
    const row = Math.floor((i - 1) / 7)
    const x = arrival.x + (((i - 1) % 7) - 3) * (1.35 + row * 0.49)
    const z = arrival.z - [4.5, 7.5, 11, 15, 22, 33, 48][row]
    const y = meadowHeight(x, z, c.welcome.meadowSeed)
    c.position = { x, y, z, yaw: Math.PI, grounded: true, crouching: false }
    c.pose(c.position, true)
    await c.wait((m) => m.type === 'zone' && m.meadow)
  }
  console.log('49 local players ready')
  server = await preview({
    root,
    configFile: false,
    build: { outDir },
    preview: {
      host: '127.0.0.1',
      port: 4390,
      strictPort: true,
      headers: { 'Content-Security-Policy': header },
    },
    logLevel: 'error',
  })
  browser = await launch()
  page = await browser.newPage({ viewport: { width: 1360, height: 830 } })
  const errors = watch(page),
    seen = new Set(),
    pictures = new Set(),
    effects = new Set()
  let streams = 0,
    frames = 0
  page.on('websocket', (ws) => {
    streams++
    const decoder = new Decoder()
    ws.on('framereceived', ({ payload }) => {
      const f = decoder.read(payload)
      if (f.type === 'positions' && f.meadow) {
        frames++
        for (const p of f.positions) seen.add(p.id)
      }
      if (f.type === 'control') {
        const m = f.value
        if (m.type === 'picture') {
          assert(m.blocks.every((b) => b.length === 769))
          pictures.add(m.id)
        }
        if (m.type === 'event' && m.event.type === 'launch') effects.add(m.id)
        if (m.type === 'volley') for (const [id] of m.shots) effects.add(id)
      }
    })
  })
  await page.goto(origin)
  await page.waitForSelector('#room-state[data-ready]')
  await page.fill('[name=account]', account)
  await page.fill('[name=password]', password)
  await page.click('#room-submit')
  await page.waitForSelector('#room-identity small:visible')
  await page.keyboard.down('Tab')
  await page.waitForFunction(
    () => document.querySelectorAll('#online-list:not([hidden]) tbody tr').length === 50
  )
  assert.equal(
    await page
      .locator('#online-list td:nth-child(2)')
      .allInnerTexts()
      .then((a) => a.filter((v) => v === '花海').length),
    49
  )
  await page.keyboard.press('PageDown')
  await page.waitForFunction(() => document.querySelector('.online-scroll').scrollTop > 0)
  await page.screenshot({ path: join(output, 'room-directory.png') })
  await page.keyboard.up('Tab')
  console.log('OK 50 in cross-map player list and scroll')
  await page.keyboard.press('9')
  await page.keyboard.press('q')
  await page.waitForSelector('body.in-field', { state: 'attached' })
  await page.waitForFunction(() => document.querySelectorAll('.guest-tag').length === 49)
  await page.waitForSelector('#crossfade.active', { state: 'hidden' })
  await page.waitForTimeout(1450)
  await page.screenshot({ path: join(output, 'room-crowd.png') })
  assert.equal(seen.size, 49)
  assert.equal(pictures.size, 49)
  await page.evaluate(() => {
    window.framesMs = []
    let previous = performance.now()
    function sample(t) {
      if (t > previous) window.framesMs.push(t - previous)
      previous = t
      if (window.framesMs.length < 2000) requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
  const labels = await page
    .locator('.guest-tag:visible')
    .evaluateAll((ls) => ls.map((l) => l.getBoundingClientRect().toJSON()))
  assert(labels.length > 0 && labels.length <= 12)
  for (const [i, a] of labels.entries())
    for (const b of labels.slice(i + 1))
      assert(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)
  await page.keyboard.press('F3')
  await page.waitForFunction(() =>
    document.querySelector('#network-monitor').textContent.includes('花海 · 49 人')
  )
  await page.keyboard.down('ArrowUp')
  await page.waitForTimeout(480)
  await page.keyboard.up('ArrowUp')
  const replies = await Promise.all(
    bots.map((c, seed) => {
      const { x, y, z, yaw } = c.position
      return c.go({
        type: 'launch',
        flight: {
          item: 'sakura',
          pos: { x, y: y + 0.013, z: z + 2.68 },
          velocity: { x: 0, y: 0, z: 0 },
          yaw,
          seed,
        },
      })
    })
  )
  assert(
    replies.every((r) => !r.error),
    JSON.stringify(
      replies
        .map((r) => r.error)
        .filter(Boolean)
        .slice(0, 3)
    )
  )
  const started = performance.now()
  let snapped = false,
    steps = 0
  while (performance.now() - started < 4400) {
    const t = (performance.now() - started) / 1000
    for (const [i, c] of bots.entries()) {
      c.pose(
        {
          ...c.position,
          x: c.position.x + 0.32 * Math.sin(2 * t + i),
          yaw: Math.PI + 0.38 * Math.sin(t + i),
        },
        true
      )
    }
    steps++
    if (t > 2.3 && !snapped) {
      snapped = true
      await page.screenshot({ path: join(output, 'room-crowd-fires.png') })
    }
    await page.waitForTimeout(55)
  }
  assert.equal(effects.size, 49)
  assert.equal(streams, 1)
  assert(frames > 12)
  assert.deepEqual(errors, [])
  const frameTimes = await page.evaluate(() => window.framesMs.slice().sort((x, y) => x - y))
  console.log({
    labels: labels.length,
    seen: seen.size,
    pictures: pictures.size,
    effects: effects.size,
    frames,
    steps,
    streams,
    frameP50: frameTimes[Math.floor(frameTimes.length * 0.5)],
    frameP95: frameTimes[Math.floor(frameTimes.length * 0.95)],
  })
  await page.keyboard.press('F3')
  await page.keyboard.down('ArrowDown')
  await page.waitForTimeout(430)
  await page.keyboard.up('ArrowDown')
  // All 49 avatars leave the AOI. Three rockets remain in range, and the
  // one at 160 metres must have neither an avatar nor a visible event.
  effects.clear()
  for (const [i, c] of bots.entries()) {
    const x = arrival.x + (i - 1) * 12,
      z = arrival.z - (i < 3 ? 100 : 160)
    c.position = { ...c.position, x, z, y: meadowHeight(x, z, c.welcome.meadowSeed) }
    c.pose(c.position, true)
  }
  await page.waitForFunction(() => !document.querySelector('.guest-tag'))
  for (const c of bots.slice(0, 4)) {
    const { x, y, z, yaw } = c.position
    const r = await c.go({
      type: 'launch',
      flight: {
        item: 'frost',
        pos: { x, y: y + 0.013, z: z + 2.68 },
        velocity: { x: 0, y: 0, z: 0 },
        yaw,
        seed: 5,
      },
    })
    assert(!r.error, r.error)
  }
  await page.waitForTimeout(2310)
  assert.deepEqual(effects, new Set(bots.slice(0, 3).map((c) => c.welcome.id)))
  assert.equal(await page.locator('.guest-tag').count(), 0)
  await page.screenshot({ path: join(output, 'room-crowd-far.png') })
  assert.equal(streams, 1)
  assert.deepEqual(errors, [])
  await page.keyboard.press('9')
  await page.keyboard.press('q')
  await page.waitForFunction(
    () => !document.body.classList.contains('in-field') && !document.querySelector('.guest-tag')
  )
  await page.keyboard.press('o')
  await page.click('#leave-room')
  await page.waitForSelector('#room-state[data-ready]')
  assert(!(await page.isVisible('#hud')))
  console.log('OK 50-player meadow, crowd movement, name tags, simultaneous effects, return')
} catch (err) {
  if (page) await page.screenshot({ path: join(output, 'room-crowd-error.png') }).catch(() => {})
  throw err
} finally {
  await browser?.close()
  await server?.close()
  await Promise.allSettled(
    bots.map(async (c) => {
      await c.close()
      await host.post('logout', {}, c.token)
    })
  )
}
