import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { launch, watch, output } from '../../tests/browser-support.mjs'
import { Decoder } from '../src/wire.ts'
import { decode } from '@msgpack/msgpack'

const root = fileURLToPath(new URL('../../', import.meta.url))
const outDir = join(root, 'tmp/workers/multiplayer')
const { FMM_SITE, FMM_TEST_A, FMM_TEST_B, FMM_PASS_A, FMM_PASS_B } = process.env
let browser, server
const capture = (p, name) => p.screenshot({ path: join(output, 'room-' + name + '.png'), timeout: 20000 })
const wait = async (predicate, label) => {
  for (let n = 0; n < 100; n++) {
    if (predicate()) return
    await new Promise((r) => setTimeout(r, 100))
  }
  throw Error('Timeout ' + label)
}
const errors = []
const pages = []
async function create(width, height) {
  const page = await browser.newPage({ viewport: { width, height } })
  pages.push(page)
  page.setDefaultTimeout(25000)
  errors.push(watch(page))
  const traffic = { three: 0, auth: 0, packs: 0, probes: 0, out: [], in: [], poses: 0, streams: 0 }
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (path.includes('/three-')) traffic.three++
    if (path.endsWith('.pack')) traffic.packs++
    if (path.startsWith('/api/')) {
      if (req.method() === 'HEAD') traffic.probes++
      else traffic.auth++
    }
  })
  page.on('websocket', (ws) => {
    const decoder = new Decoder()
    traffic.streams++
    ws.on('framesent', ({ payload: p }) => {
      assert.notEqual(typeof p, 'string')
      let offset = p[0] === 0x61 ? 1 + (p[1] & 4 ? 23 : 13) : 0
      if (p[offset] === 0x62) {
        offset++
        for (let i = 0; i < 5; i++) {
          const n = p.readUInt16LE(offset)
          offset += 2 + (n === 65535 ? 0 : n)
        }
      }
      if (p[offset] === 0x60) traffic.out.push(decode(p.subarray(offset + 1, -4)))
    })
    ws.on('framereceived', ({ payload: p }) => {
      assert.notEqual(typeof p, 'string')
      const msg = decoder.read(p)
      if (msg.type === 'control') traffic.in.push(msg.value)
      else traffic.poses += msg.positions.length
    })
  })
  if (!FMM_SITE)
    await page.addInitScript(() => {
      const Native = WebSocket
      window.WebSocket = class extends Native {
        constructor(...args) {
          super(...args)
          window.breakTestConnection = () => this.close(4010)
        }
      }
    })
  await page.goto(FMM_SITE || server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
  await page.locator('#room-state[data-ready]').waitFor({ state: 'visible' })
  assert(await page.locator('#room-dialog').isVisible())
  assert.equal(await page.locator('#hud').isVisible(), false)
  assert.equal(traffic.packs, 0)
  assert.equal(traffic.three, 0)
  await page.evaluate(async () => {
    const url = getComputedStyle(document.getElementById('lobby-scene')).backgroundImage.match(
      /url\("(.+?)"\)/
    )?.[1]
    if (!url) throw Error('No lobby image')
    const image = new Image()
    image.src = url
    await image.decode()
  })
  assert(traffic.probes >= 1)
  assert.equal(traffic.auth, 0)
  assert.equal(traffic.streams, 0)
  assert.equal(await page.locator('#debug,#debug-open').count(), 0)
  assert.equal(await page.evaluate(() => !!window.game), false)
  assert.equal(await page.locator('#network-monitor').isVisible(), false)
  await page.keyboard.press('F3')
  const panel = page.locator('#network-monitor')
  await panel.waitFor({ state: 'visible' })
  assert.equal(await panel.locator('button,input,textarea,select,a,[contenteditable]').count(), 0)
  assert((await panel.textContent()).includes('服务器在线'))
  await page.keyboard.press('F3')
  await panel.waitFor({ state: 'hidden' })
  return { page, traffic }
}
async function enter({ page, traffic }, account, pass, shot) {
  const url = page.url()
  if (!(await page.locator('#room-dialog').isVisible())) await page.click('#enter-room')
  await page.locator('#room-dialog').waitFor({ state: 'visible' })
  if (shot) await capture(page, 'login')
  await page.fill('#room-login input[name=account]', account)
  await page.fill('#room-login input[name=password]', pass)
  await page.click('#room-submit')
  await page.waitForSelector('#leave-room:visible, #room-error:visible')
  if (await page.locator('#room-error').isVisible())
    throw Error('Login failed: ' + (await page.locator('#room-error').innerText()))
  assert.equal(page.url(), url)
  assert.equal(await page.inputValue('[name=password]'), '')
  assert(!JSON.stringify(await page.evaluate(() => [localStorage, sessionStorage])).includes(pass))
  assert.equal(traffic.in[0].type, 'welcome')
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
  const a = await create(1280, 800)
  const p = a.page
  await capture(p, 'lobby')
  if (!FMM_SITE) {
    await p.keyboard.press('Escape')
    assert(await p.locator('#room-dialog').isVisible())
    await p.fill('[name=account]', 'unallocated_demo')
    await p.fill('[name=password]', 'unused')
    await p.click('#room-submit')
    await p.waitForSelector('#room-error:visible')
    assert.equal(await p.locator('#hud').isVisible(), false)
    assert.equal(await p.inputValue('[name=password]'), '')
    assert.equal(a.traffic.packs, 0)
    assert.equal(a.traffic.streams, 0)
    console.log('OK failed login stays at the door')
  }
  const beforeSolo = a.traffic.auth
  await p.click('#room-cancel')
  await p.waitForSelector('#enter-room:visible')
  await capture(p, 'solo')
  assert.equal(a.traffic.auth, beforeSolo)
  console.log('OK login first, HEAD only, no 3D assets, read-only F3, enter solo')
  if (FMM_TEST_A && FMM_PASS_A) {
    await enter(a, FMM_TEST_A, FMM_PASS_A, true)
    await p.keyboard.press('F3')
    await wait(() => a.traffic.in.some((m) => m.type === 'pong'), 'pong')
    await p.waitForTimeout(1200)
    await capture(p, 'network')
    await p.keyboard.press('F3')
    if (FMM_TEST_B && FMM_PASS_B) {
      const b = await create(1050, 730)
      await enter(b, FMM_TEST_B, FMM_PASS_B, false)
      await wait(() => a.traffic.in.some((m) => m.type === 'join') && a.traffic.poses > 1, 'peer')
      await p.bringToFront()
      await p.keyboard.down('w')
      await p.waitForTimeout(680)
      await p.keyboard.up('w')
      await p.waitForTimeout(320)
      await p.keyboard.press('x')
      await wait(() => b.traffic.in.some((m) => m.type === 'event' && m.event.type === 'gesture'), 'wave')
      if (!FMM_SITE) {
        await p.keyboard.press('2')
        await p.keyboard.press('q')
        await p.waitForTimeout(380)
        await p.keyboard.press('6')
        await p.keyboard.press('q')
        await p.waitForTimeout(500)
        const launches = a.traffic.out.filter(
          (m) => m.command?.type === 'launch' || (m.command?.type === 'use' && m.command.item === 'sparkler')
        )
        console.log(
          'actions',
          a.traffic.out
            .map((m) => m.command?.type)
            .filter(Boolean)
            .slice(-10)
        )
        assert.equal(launches.length, 1, 'cooldown must block second firework before transmission')
        await wait(() => b.traffic.in.some((m) => m.type === 'event' && m.event.type === 'launch'), 'launch')
        await p.keyboard.down('ArrowLeft')
        await p.waitForTimeout(300)
        await p.keyboard.up('ArrowLeft')
        await capture(p, 'together')
        // Only exercise writes with the disposable local fixtures.
        await p.keyboard.press('y')
        await p.click('#wardrobe [data-page=studio]')
        const grid = p.locator('#fabric-grid')
        await grid.click({ position: { x: 33, y: 33 } })
        const cursor = b.traffic.in.length
        await p.click('#save-look')
        await wait(
          () => b.traffic.in.slice(cursor).some((m) => m.type === 'picture'),
          'visible outfit pixels'
        )
        const update = b.traffic.in.slice(cursor).find((m) => m.type === 'event' && m.event.type === 'dress')
        assert(update.art.some(Boolean))
        const requestCount = () => a.traffic.out.filter((q) => q.command?.type === 'dress').length
        assert.equal(requestCount(), 1)
        await p.keyboard.press('y')
        await p.click('#wardrobe [data-page=studio]')
        const pattern = (await p.inputValue('#fabric-pattern')) === 'wave' ? 'heart' : 'wave'
        await p.selectOption('#fabric-pattern', pattern)
        await p.waitForSelector('#save-look:disabled')
        assert.match(await p.innerText('#fitting-feedback'), /秒/)
        await p.keyboard.press('Enter')
        assert.equal(requestCount(), 1)
        await p.waitForSelector('#save-look:enabled')
        assert.equal(await p.inputValue('#fabric-pattern'), pattern)
        assert.equal(requestCount(), 1)
        const after = b.traffic.in.length
        await p.click('#save-look')
        await wait(
          () => b.traffic.in.slice(after).some((m) => m.type === 'event' && m.event.type === 'dress'),
          'outfit change'
        )
        const revised = b.traffic.in.slice(after).find((m) => m.type === 'event' && m.event.type === 'dress')
        assert.deepEqual(revised.art, update.art)
        await p.waitForTimeout(230)
        assert(!b.traffic.in.slice(after).some((m) => m.type === 'picture'))
        await b.page.keyboard.press('F3')
        await b.page.waitForFunction(() =>
          document.querySelector('#network-monitor').textContent.includes('50%')
        )
        await b.page.keyboard.press('F3')
        console.log('OK custom pixels, 5 second cooldown preserves draft and reuses the unchanged texture')
        await p.bringToFront()
        await p.keyboard.press('y')
        await p.click('#wardrobe [data-page=studio]')
        await grid.click({ position: { x: 68, y: 68 } })
        await p.waitForSelector('#save-look:enabled')
        const painting = b.traffic.in.length
        await p.click('#save-look')
        await wait(() => b.traffic.in.slice(painting).some((m) => m.type === 'picture'), 'changed painting')
        const delta = b.traffic.in.slice(painting)
        const changed = delta.find((m) => m.type === 'pattern')
        assert(changed && !changed.event)
        assert(!delta.some((m) => m.type === 'event' && m.event.type === 'dress'))
        assert.equal(changed.art.filter((v, i) => v !== revised.art[i]).length, 1)
        assert.equal(delta.find((m) => m.type === 'picture').blocks.filter((b) => b.length).length, 1)
        console.log('OK paint-only delta sends one changed surface')
        if (
          a.traffic.in[0].profile.collection.pieces?.length === 3 &&
          b.traffic.in[0].profile.collection.pieces?.length === 3
        ) {
          const changeZone = async (client, field) => {
            const { page, traffic } = client
            const before = traffic.in.length
            await page.bringToFront()
            await page.keyboard.press('l')
            await wait(
              () => traffic.in.slice(before).some((m) => m.type === 'zone' && m.meadow === field),
              'zone response'
            )
            await page.waitForSelector(field ? 'body.in-field' : 'body:not(.in-field)', { state: 'attached' })
            await page.waitForSelector('#crossfade.active', { state: 'hidden' })
          }
          await changeZone(a, true)
          assert.equal(await p.locator('.guest-tag').count(), 0)
          await b.page.waitForSelector('.guest-tag', { state: 'detached' })
          const gate = a.traffic.in.length
          await changeZone(b, true)
          await wait(
            () => a.traffic.in.slice(gate).some((m) => m.type === 'join' && m.peer.pose),
            'meadow join'
          )
          await p.bringToFront()
          await p.waitForTimeout(900)
          assert.equal(await p.locator('.guest-tag').count(), 1)
          await p.keyboard.press('F3')
          await p.waitForFunction(() =>
            document.querySelector('#network-monitor').textContent.includes('花海 · 1 人')
          )
          await capture(p, 'meadow')
          await p.keyboard.press('F3')
          await p.keyboard.press('x')
          // The arrival faces the camp table. Back away to clear ground.
          await p.keyboard.down('s')
          await p.waitForTimeout(1500)
          await p.keyboard.up('s')
          await p.waitForTimeout(280)
          const cursor = b.traffic.in.length
          await p.keyboard.press('2')
          await p.keyboard.press('q')
          await wait(
            () => b.traffic.in.slice(cursor).some((m) => m.type === 'event' && m.event.type === 'launch'),
            'meadow firework'
          )
          const snapshot = b.traffic.in.length
          await b.page.bringToFront()
          await b.page.evaluate(() => window.breakTestConnection())
          await wait(
            () => b.traffic.in.slice(snapshot).some((m) => m.type === 'zone' && m.meadow),
            'reconnect in field'
          )
          await b.page.waitForSelector('body.in-field .guest-tag', { state: 'attached' })
          await b.page.waitForTimeout(450)
          await changeZone(b, false)
          await p.waitForSelector('.guest-tag', { state: 'detached' })
          await changeZone(a, false)
          await p.waitForSelector('.guest-tag', { state: 'attached' })
          console.log('OK two clients enter meadow, event, restore location on reconnect and return')
        }
        await p.click('#enter-room')
        const initial = await p.inputValue('[name=nickname]')
        const name = '星' + Math.floor(Math.random() * 9000 + 1000)
        for (const value of [name, initial]) {
          await p.fill('[name=nickname]', value)
          await p.click('#room-submit')
          await wait(() => b.traffic.in.some((m) => m.type === 'renamed' && m.name === value), 'rename')
          await p.waitForSelector('#room-dialog', { state: 'hidden' })
          if (value === name) await p.click('#enter-room')
        }
      } else {
        // Never edit an online archive or spend real stock during a live check.
        assert.equal(a.traffic.in[0].first, false)
        assert.equal(b.traffic.in[0].first, false)
        assert(a.traffic.in[0].profile.dress.badge !== b.traffic.in[0].profile.dress.badge)
        assert(
          !a.traffic.out.some((m) => ['rename', 'find'].includes(m.type) || m.command?.type === 'launch')
        )
        await capture(p, 'together')
      }
      await b.page.click('#leave-room')
      await wait(() => a.traffic.in.some((m) => m.type === 'leave'), 'leave')
      console.log(
        FMM_SITE
          ? 'OK WSS two clients, unique characters, wave and leave'
          : 'OK two clients, wave, single firework, rename and leave'
      )
    }
    if (!FMM_SITE) {
      const initialName = await p.textContent('#enter-room strong')
      await p.evaluate(() => window.breakTestConnection())
      await p.waitForSelector('#room-retry:visible')
      await wait(() => a.traffic.in.filter((m) => m.type === 'welcome').length === 2, 'reconnected')
      await p.waitForSelector('#room-retry', { state: 'hidden' })
      assert.equal(await p.textContent('#enter-room strong'), initialName)
      console.log('OK reconnect with a new ticket')
    }
    await p.click('#leave-room')
    await p.waitForSelector('#leave-room', { state: 'hidden' })
    assert.equal(await p.textContent('#enter-room strong'), '进入联机模式')
    console.log('OK return to solo')
  }
  if (!FMM_SITE) {
    await p.route('**/api/login', (r) =>
      r.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'offline' })
    )
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#enter-room:visible')
    assert(!(await p.locator('#room-dialog').isVisible()))
    await p.click('#enter-room')
    await p.fill('[name=account]', 'offline_user')
    await p.fill('[name=password]', 'unused')
    await p.click('#room-submit')
    await p.waitForSelector('#room-error:visible')
    await p.click('#room-cancel')
    assert.equal(await p.evaluate(() => document.getElementById('hud').inert), false)
    console.log('OK offline fallback')

    await p.unroute('**/api/login')
    await p.route('**/api/login', (r) =>
      r.fulfill({
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'x-fmm-protocol',
          'X-FMM-Protocol': 'outdated',
        },
      })
    )
    const logins = a.traffic.auth
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#room-submit[type=button]')
    assert.match(await p.innerText('#room-error'), /刷新页面/)
    assert.equal(await p.innerText('#room-submit'), '刷新页面')
    await p.click('#room-cancel')
    await p.waitForSelector('#enter-room:visible')
    assert.equal(a.traffic.auth, logins)
    console.log('OK version mismatch offers reload or solo without login')

    // Simulate an old HTML page asking for a chunk removed by a deploy.
    await p.unroute('**/api/login')
    await p.route('**/assets/start-*.js', (r) => r.abort('failed'))
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#room-state[data-ready]')
    await p.click('#room-cancel')
    await p.waitForSelector('#reload:visible')
    assert.match(await p.innerText('#loading'), /重新加载/)
    await p.unroute('**/assets/start-*.js')
    await p.click('#reload')
    await p.waitForSelector('#room-state[data-ready]')
    console.log('OK retry after lost game chunk')
  }
  assert.deepEqual(errors.flat(), [])
} catch (e) {
  console.log(
    errors
      .flat()
      .map((x) => x.replace(/https?:\/\/[^/ ]+/g, '[site]'))
      .slice(0, 4)
  )
  for (const [i, p] of pages.entries()) await capture(p, 'error-' + i).catch(() => {})
  throw e
} finally {
  await browser?.close()
  await server?.close()
}
