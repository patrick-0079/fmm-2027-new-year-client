// Run after build:multiplayer with two isolated test accounts, never normal players.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { preview } from 'vite'
import { launch, watch, output } from '../../tests/browser-support.mjs'
import { Decoder } from '../src/wire.ts'
import { driver } from './driver.mjs'
const root = fileURLToPath(new URL('../../', import.meta.url))
const outDir = join(root, 'tmp/workers/multiplayer')
const { FMM_TEST_A, FMM_PASS_A, FMM_TEST_B, FMM_PASS_B, FMM_SITE } = process.env
const actors = [],
  extras = []
let server, browser
const screen = (p, name) => p.screenshot({ path: join(output, 'snow-' + name + '.png'), timeout: 18000 })
async function eventually(check, label, ms = 15000) {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > ms) throw Error('Timed out: ' + label)
    await wait(60)
  }
}
async function visit(account, password, width, height) {
  const page = await browser.newPage({ viewport: { width, height } })
  const c = { page, errors: watch(page), frames: 0, starts: [], done: [], leaves: 0, welcomes: 0 }
  actors.push(c)
  page.setDefaultTimeout(18000)
  page.on('websocket', (ws) => {
    const decoder = new Decoder()
    ws.on('framereceived', ({ payload }) => {
      const v = decoder.read(payload).value
      if (!v) return
      if (v.type === 'welcome') {
        c.welcome = v
        c.welcomes++
      }
      if (v.type === 'zone' && v.fromSnow) c.leaves++
      if (v.type !== 'snow') return
      if (v.op === 'frame') {
        c.frame = v
        c.frames++
      }
      if (v.op === 'start') c.starts.push(v)
      if (v.op === 'result') c.done.push(v)
    })
  })
  if (!FMM_SITE)
    await page.addInitScript(() => {
      const Native = WebSocket
      window.WebSocket = class extends Native {
        constructor(...args) {
          super(...args)
          window.dropSnowTest = () => this.close(4010)
        }
      }
    })
  await page.goto(FMM_SITE || 'http://127.0.0.1:4390')
  assert.equal(await page.locator('#snow-open').count(), 0)
  await page.fill('[name=account]', account)
  await page.fill('[name=password]', password)
  await page.click('#room-submit')
  await page.waitForSelector('#snow-open:visible', { timeout: 30000 })
  assert(c.welcome.snow)
  assert.equal(await page.evaluate(() => !!window.game), false)
  return c
}
const back = async (c) => {
  const n = c.leaves
  const p = c.page
  if (!(await p.locator('.ice-dialog').isVisible())) await p.click('[data-play=exit]')
  await p.click('[data-play=leave]')
  await eventually(() => c.leaves > n, 'return')
  await p.waitForSelector('#snow-open:visible')
}
try {
  if (!FMM_SITE) {
    const headers = readFileSync(join(outDir, '_headers'), 'utf8').match(
      /Content-Security-Policy: ([^\r\n]+)/
    )[1]
    server = await preview({
      root,
      configFile: false,
      build: { outDir },
      preview: {
        host: '127.0.0.1',
        port: 4390,
        strictPort: true,
        headers: { 'Content-Security-Policy': headers },
      },
      logLevel: 'error',
    })
  }
  browser = await launch()
  const a = await visit(FMM_TEST_A, FMM_PASS_A, 1280, 750)
  const b = await visit(FMM_TEST_B, FMM_PASS_B, 1024, 640)
  const p = a.page,
    q = b.page
  await wait(800)
  await p.keyboard.press('r')
  await p.waitForSelector('.ice-mode:visible')
  await p.waitForSelector('.ice-loading', { state: 'hidden' })
  const invite = p.locator('.ice-near [data-id="' + b.welcome.id + '"]')
  await invite.waitFor({ state: 'visible' })
  await p.click('[data-mode=team]')
  assert.deepEqual(
    await p.locator('[data-team-size]').evaluateAll((nodes) => nodes.map((btn) => btn.dataset.teamSize)),
    ['2', '3', '4', '5']
  )
  await screen(p, 'team-picker')
  await p.click('[data-ice=back]')
  if (!FMM_SITE) {
    await q.click('#snow-open')
    await q.uncheck('.frost-lobby input')
    await invite.waitFor({ state: 'hidden' })
    await q.check('.frost-lobby input')
    await q.click('[data-ice=back]')
    await invite.waitFor({ state: 'visible' })
    await p.uncheck('.frost-lobby input')
    await q.setViewportSize({ width: 856, height: 568 })
    await q.click('#snow-open')
    await q.waitForSelector('.ice-loading', { state: 'hidden' })
    await screen(q, 'compact')
    const boxes = await q.evaluate(() =>
      ['.frost-select', '.frost-friends', '.ice-near-heading', '.ice-near'].map((s) => {
        const { left, top, bottom, right } = document.querySelector(s).getBoundingClientRect()
        return { left, top, bottom, right }
      })
    )
    assert(boxes.every((b) => b.left >= 0 && b.top >= 0 && b.right <= 856 && b.bottom <= 568))
    assert(boxes[0].right < boxes[1].left && boxes[2].bottom < boxes[3].top)
    await q.click('[data-ice=back]')
    await q.setViewportSize({ width: 1024, height: 640 })
  }
  await screen(p, 'menu')
  await invite.click()
  await q.click('[data-ice=yes]')
  await eventually(() => a.frame?.phase === 1 && b.frame?.phase === 1, 'both ready')
  assert.equal(a.frame.key, b.frame.key)
  assert.equal(a.frame.players.length, 2)
  await screen(p, 'duel')
  await screen(q, 'blue')
  await eventually(() => a.frame.phase === 2, 'start')
  await p.keyboard.press('F3')
  assert.match(await p.locator('#network-monitor').innerText(), /霜糖雪堡/)
  await p.keyboard.press('F3')
  for (let hit = 1; hit <= 5; hit++) {
    if (hit > 1) await wait(380)
    await p.keyboard.press('q')
    await eventually(
      () => a.frame.players[0].hits === hit && b.frame.players[1].hp === 5 - hit,
      'hit ' + hit,
      4000
    )
    if (hit === 1) {
      await screen(q, 'shield')
      if (!FMM_SITE) {
        await q.evaluate(() => window.dropSnowTest())
        await eventually(() => a.frame.phase === 3, 'pause')
        await eventually(
          () => b.welcomes === 2 && a.frame.phase === 2 && b.frame.phase === 2,
          'resume',
          12000
        )
        assert.equal(b.welcome.inSnow, true)
        assert.equal(b.frame.players[1].hp, 4)
      }
    }
  }
  await eventually(() => a.done.length && b.done.length, 'finish')
  assert.deepEqual(a.done[0], b.done[0])
  assert.deepEqual(a.done[0].winners, [a.welcome.id])
  await p.waitForSelector('.ice-battle.ended .ice-dialog:visible')
  await wait(320)
  await screen(p, 'result')
  await screen(q, 'snowman')
  await p.click('[data-play=again]')
  await q.click('[data-play=again]')
  await eventually(
    () => a.frame.key !== a.done[0].key && a.frame.phase === 1 && a.frame.key === b.frame.key,
    'both agreed'
  )
  assert(a.frame.players.every((f) => f.hp === 5 && f.ammo === 3))
  await back(a)
  await back(b)
  console.log(
    'OK real browsers: invite, damage, health agreement, score, rematch, home' +
      (FMM_SITE ? '' : ' and reconnect')
  )
  if (!FMM_SITE) {
    await p.click('#snow-open')
    await p.click('[data-mode=free]')
    await eventually(() => a.frame?.phase === 5, 'practice while empty')
    await screen(p, 'warm')
    await q.click('#snow-open')
    await q.click('[data-mode=free]')
    await eventually(
      () => b.frame?.phase === 2 && a.frame?.phase === 2 && a.frame.key === b.frame.key,
      'free-for-all'
    )
    await p.keyboard.down('d')
    await p.keyboard.down('Shift')
    await wait(230)
    await p.keyboard.press('Space')
    await p.keyboard.press('q')
    await eventually(() => a.frame.players[0].ammo === 2 && a.frame.players[0].z > 0.1, 'moving throw')
    await p.keyboard.up('d')
    await p.keyboard.up('Shift')
    await screen(p, 'free')
    await back(b)
    await back(a)
    await p.click('#snow-open')
    await p.click('[data-mode=team]')
    await p.click('[data-team-size="5"]')
    await p.waitForFunction(() => document.querySelector('.ice-queue span')?.textContent.includes('1 / 10'))
    await q.click('#snow-open')
    await q.click('[data-mode=team]')
    await q.click('[data-team-size="3"]')
    await q.waitForFunction(() => document.querySelector('.ice-queue span')?.textContent.includes('1 / 6'))
    await p.waitForSelector('[data-team-size="3"][data-count="1"]')
    assert.equal(await p.locator('.is-queued').getAttribute('data-team-size'), '5')
    await screen(p, 'queue')
    for (const page of [p, q]) {
      await page.click('[data-ice=cancel]')
      await page.waitForSelector('.ice-queue', { state: 'hidden' })
    }
    await q.keyboard.press('Escape')
    await q.waitForSelector('[data-mode=team]:visible')
    await q.click('[data-mode=team]')
    await p.click('[data-team-size="5"]')
    await q.click('[data-team-size="5"]')
    await p.waitForFunction(() => document.querySelector('.ice-queue span')?.textContent.includes('2 / 10'))
    if (process.env.FMM_CROWD_PASS) {
      const d = driver(process.env.FMM_API_ORIGIN, 'http://127.0.0.1:4390')
      const previous = a.starts.length
      for (let i = 0; i < 8; i++) {
        if (i === 7) {
          await p.waitForFunction(() =>
            document.querySelector('.ice-queue span')?.textContent.includes('9 / 10')
          )
          assert.equal(a.starts.length, previous)
          assert.equal(await p.locator('.is-queued .taken').count(), 9)
          await screen(p, 'five-waiting')
        }
        const extra = await d.connect(await d.login('crowd_' + (i + 2), process.env.FMM_CROWD_PASS))
        extras.push(extra)
        extra.send({ type: 'snow', cmd: { op: 'options', allow: true, busy: false } })
        extra.send({ type: 'snow', cmd: { op: 'queue', mode: 'team', teamSize: 5 } })
      }
      for (const extra of extras) {
        const { key } = await extra.wait((v) => v.op === 'start')
        extra.send({ type: 'snow', cmd: { op: 'ready', key } })
      }
      await eventually(() => a.frame.players.length === 10 && a.frame.phase === 1, 'ten ready')
      assert.deepEqual(
        a.starts.at(-1).players.map((p) => p.team),
        [1, 2, 1, 2, 1, 2, 1, 2, 1, 2]
      )
      await p.waitForFunction(() => document.querySelector('.ice-center small')?.textContent.includes('5v5'))
      await screen(p, 'team')
      await p.keyboard.down('Tab')
      await p.waitForFunction(() => document.querySelectorAll('.ice-scores tr[data-side]').length === 10)
      assert.equal(await p.locator('.ice-scores tr[data-side="1"]').count(), 5)
      await screen(p, 'five-scores')
      await p.keyboard.up('Tab')
      await back(a)
      await back(b)
      for (const extra of extras) extra.send({ type: 'snow', cmd: { op: 'quit', key: a.frame.key } })
    } else {
      for (const page of [p, q]) {
        await page.click('[data-ice=back]')
        await page.click('[data-ice=back]')
      }
    }
    await p.click('#snow-open')
    assert.equal(await p.isChecked('.frost-lobby input'), false)
    const joined = a.welcomes
    await p.evaluate(() => window.dropSnowTest())
    await eventually(() => a.welcomes === joined + 1, 'restore invite preference')
    await p.click('#snow-open')
    assert.equal(await p.isChecked('.frost-lobby input'), false)
    await p.click('[data-mode=practice]')
    await eventually(() => a.starts.at(-1)?.mode === 'practice' && a.frame.phase === 2, 'bot')
    await p.keyboard.press('v')
    await p.keyboard.press('q')
    await screen(p, 'practice')
    await back(a)
    console.log('OK warmup, free-for-all, sprint and shoot, team queue, practice')
    if (a.welcome.profile.collection.pieces?.length === 3) {
      await p.bringToFront()
      await p.keyboard.press('l')
      await p.waitForSelector('body.in-field', { state: 'attached' })
      await p.waitForSelector('#crossfade.active', { state: 'hidden' })
      await wait(400)
      await p.click('#snow-open')
      const last = a.starts.length
      await p.click('[data-mode=duel]')
      await eventually(() => a.starts.length > last && a.frame?.phase === 5, 'new duel in meadow')
      await p.keyboard.press('q')
      await eventually(() => a.frame.players[0].ammo === 2, 'warmup throw')
      await back(a)
      assert.equal(await p.locator('body.in-field').count(), 1)
      await p.keyboard.press('F3')
      await p.waitForFunction(() =>
        document.querySelector('#network-monitor')?.textContent.includes('花海 ·')
      )
      await p.keyboard.press('F3')
      await p.keyboard.press('l')
      await p.waitForSelector('body:not(.in-field)', { state: 'attached' })
      await p.waitForSelector('#crossfade.active', { state: 'hidden' })
      console.log('OK 1v1 solo warmup and return to meadow')
    }
  }
  for (const c of actors) {
    await c.page.click('#leave-room')
    await c.page.waitForSelector('#snow-open', { state: 'detached' })
    await c.page.waitForSelector('#room-state[data-ready]')
    assert(await c.page.isVisible('#room-dialog'))
    assert(!(await c.page.isVisible('#hud')))
    assert.equal(await c.page.locator('.frost-game,.ice-invite').count(), 0)
    assert.deepEqual(c.errors, [])
  }
  console.log('OK logout returns to login with no battle UI or hooks')
} catch (e) {
  for (const [i, c] of actors.entries()) {
    console.log(
      'At failure',
      i,
      c.starts.map((x) => x.mode),
      c.frame?.phase,
      c.frame?.players.map((p) => [p.hp, p.ammo, p.ack]),
      c.errors.slice(0, 2)
    )
    await screen(c.page, 'failure-' + i).catch(() => {})
  }
  throw e
} finally {
  for (const c of extras) await c.close().catch(() => {})
  await browser?.close()
  await server?.close()
}
