import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { launch, watch, output } from '../../tests/browser-support.mjs'
import { Decoder } from '../../client/src/protocol/wire.ts'
import { unpackPixels } from '../../client/src/protocol/art.ts'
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
      if (p[offset] === 0x77)
        traffic.out.push({ type: 'go', seq: p.readUInt32LE(offset + 1), command: { type: 'launch' } })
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
  // Typing in the account field cannot trigger a game hotkey.
  assert(!(await page.isVisible('#network-monitor')))
  await page.focus('#room-submit')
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
  await page.waitForSelector('#room-state[data-ready]')
  await page.locator('#room-dialog').waitFor({ state: 'visible' })
  if (shot) {
    await capture(page, 'login')
    await page.check('#room-remember')
  }
  await page.fill('#room-login input[name=account]', account)
  await page.fill('#room-login input[name=password]', pass)
  await page.click('#room-submit')
  await page.waitForSelector('#room-identity small:visible, #room-error:visible')
  if (await page.locator('#room-error').isVisible())
    throw Error('Login failed: ' + (await page.locator('#room-error').innerText()))
  assert.equal(page.url(), url)
  assert.equal(await page.inputValue('[name=password]'), '')
  assert(!JSON.stringify(await page.evaluate(() => [localStorage, sessionStorage])).includes(pass))
  assert.equal(traffic.in[0].type, 'welcome')
}

async function atDoor(page) {
  await page.waitForSelector('#room-dialog:visible')
  await page.keyboard.press('Escape')
  assert(await page.locator('#room-dialog').isVisible())
  for (const id of ['room-cancel', 'room-back', 'leave-room', 'hud', 'world', 'room-retry'])
    assert(!(await page.locator('#' + id).isVisible()))
  assert.doesNotMatch(await page.innerText('#room-dialog'), /单机/)
  assert.equal(
    await page.locator('.guest-tag,#games-open,#games-menu,.frost-game,.ice-invite,.mj').count(),
    0
  )
}
async function signOut({ page, traffic }) {
  const url = page.url()
  const streams = traffic.streams
  const response = page.waitForResponse(
    (r) => r.url().endsWith('/api/logout') && r.request().method() === 'POST'
  )
  await page.bringToFront()
  assert(!(await page.isVisible('#leave-room')))
  await page.keyboard.press('o')
  await page.waitForSelector('#leave-room:visible')
  assert.equal(await page.innerText('#leave-room'), '退出登录')
  await page.click('#leave-room')
  await atDoor(page)
  assert.equal((await response).status(), 200)
  await page.waitForSelector('#room-state[data-ready]')
  assert.equal(page.url(), url)
  assert.equal(traffic.streams, streams)
  assert.equal(await page.textContent('#room-identity strong'), '')
}
async function prefilled(page) {
  await page.waitForSelector('#room-state[data-ready]')
  await page.waitForSelector('#room-remember:checked')
  await page.waitForSelector('#room-forget:visible')
  assert(await page.isChecked('#room-remember'))
  assert((await page.inputValue('[name=account]')) === FMM_TEST_A)
  assert((await page.inputValue('[name=password]')) === FMM_PASS_A)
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
  await atDoor(p)
  assert(!(await p.isChecked('#room-remember')))
  assert(!(await p.isVisible('#room-forget')))
  if (!FMM_SITE) {
    await p.keyboard.press('Escape')
    assert(await p.locator('#room-dialog').isVisible())
    await p.fill('[name=account]', 'unallocated_demo')
    await p.fill('[name=password]', 'unused')
    await p.check('#room-remember')
    await p.click('#room-submit')
    await p.waitForSelector('#room-error:visible')
    await atDoor(p)
    assert.equal(await p.inputValue('[name=password]'), '')
    assert.equal(a.traffic.packs, 0)
    assert.equal(a.traffic.streams, 0)
    console.log('OK failed login stays at the door')
  }
  await p.reload({ waitUntil: 'domcontentloaded' })
  await p.waitForSelector('#room-state[data-ready]')
  assert(!(await p.isChecked('#room-remember')))
  assert.equal(await p.inputValue('[name=password]'), '')
  assert.equal(a.traffic.packs, 0)
  console.log('OK login only, HEAD only, no 3D assets, read-only F3, failed login not saved')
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
      const seeList = async (page, places = []) => {
        await page.keyboard.down('Tab')
        await page.waitForFunction(
          ({ people, places }) => {
            const rows = Array.from(document.querySelectorAll('#online-list:not([hidden]) tbody tr'))
            return (
              people.every((name) => rows.some((row) => row.cells[0].textContent === name)) &&
              places.every((place) => rows.some((row) => row.cells[1].textContent === place))
            )
          },
          { people: [a.traffic.in[0].name, b.traffic.in[0].name], places }
        )
        const contents = await page.innerText('#online-list')
        assert(!contents.includes(FMM_TEST_A) && !contents.includes(FMM_TEST_B))
        assert(!(await page.isVisible('#panel')))
        await capture(page, places.length ? 'cross-map' : 'online')
        await page.keyboard.up('Tab')
        await page.waitForSelector('#online-list', { state: 'hidden' })
      }
      await seeList(p)
      if (!FMM_SITE) {
        await p.keyboard.down('s')
        const movement = await p.evaluate(async () => {
          const positions = []
          for (let i = 0; i < 18; i++) {
            await new Promise((resolve) => requestAnimationFrame(resolve))
            const node = document.querySelector('.guest-tag:not([hidden])')
            if (node) positions.push(node.style.transform)
          }
          return positions
        })
        await p.keyboard.up('s')
        assert(new Set(movement).size >= 5, 'visible guest tracks camera')
        assert(
          movement.some((text) => /\d\.\d+px/.test(text)),
          'sub-pixel labels'
        )
        await p.waitForTimeout(330)
        await capture(p, 'before-camera')
        await p.keyboard.press('p')
        await p.waitForSelector('body.photographing', { state: 'attached' })
        assert.equal(await p.locator('.guest-tag').count(), 1)
        assert.equal(await p.locator('.guest-tag').isVisible(), false)
        await p.mouse.move(635, 401)
        await p.mouse.wheel(0, 100)
        await p.waitForFunction(() => document.querySelector('#zoom-level').textContent === '0.9×')
        await capture(p, 'camera')
        await p.mouse.click(635, 401)
        await p.waitForFunction(() => document.querySelector('#last-shot img')?.naturalWidth > 200)
        await p.keyboard.press('p')
        await p.waitForSelector('.guest-tag:visible')
        if (await p.locator('body.aiming').count()) await p.keyboard.press('Backquote')
        await p.waitForSelector('body.aiming', { state: 'detached' })
        await p.keyboard.press('k')
        await p.waitForFunction(() => document.querySelector('#photo').naturalWidth > 260)
        const download = p.waitForEvent('download')
        await p.click('#download-photo')
        await (await download).saveAs(join(output, 'room-photo.png'))
        await p.keyboard.press('x')
        await p.keyboard.press('Home')
        await p.waitForTimeout(450)
        console.log('OK moving labels, hidden names in camera, zoom and stored group shot')
      }
      await p.keyboard.down('w')
      await p.waitForTimeout(680)
      await p.keyboard.up('w')
      await p.waitForTimeout(320)
      await p.keyboard.press('f')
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
        // A repeated local run can already have this pixel and the second
        // stroke saved. Always start with a fresh drawing and a metadata edit.
        const previous = await p.inputValue('#fabric-pattern')
        if (await p.isEnabled('#reset-fabric')) await p.click('#reset-fabric')
        await p.selectOption('#fabric-pattern', previous === 'wave' ? 'heart' : 'wave')
        const original = b.traffic.in.find((m) => m.type === 'picture' && m.id === a.traffic.in[0].id)
        const top = unpackPixels(original?.blocks[0] ?? new Uint8Array())
        // Pick an empty cell so even an interrupted previous run causes a new upload.
        const cell = top.findIndex((pixel, i) => !pixel && i >= 17 && i % 16 < 14)
        assert(cell >= 0)
        const size = await grid.boundingBox()
        await grid.click({
          position: {
            x: (((cell % 16) + 0.5) * size.width) / 16,
            y: ((Math.floor(cell / 16) + 0.5) * size.height) / 16,
          },
        })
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
        // A previously painted surface also misses the cache on login.
        const oldCount = original?.blocks.filter((block) => block?.length).length ?? 0
        const count = update.art.filter(Boolean).length
        const expectedRatio = Math.round((100 * (2 * count - 1)) / (oldCount + 2 * count)) + '%'
        await b.page.waitForFunction(
          (ratio) =>
            [...document.querySelectorAll('#network-monitor span')].some(
              (el) => el.textContent === '图案缓存命中率' && el.nextElementSibling.textContent === ratio
            ),
          expectedRatio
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
            await page.keyboard.press('9')
            await page.keyboard.press('q')
            await wait(
              () => traffic.in.slice(before).some((m) => m.type === 'zone' && m.meadow === field),
              'zone response'
            )
            await page.waitForSelector(field ? 'body.in-field' : 'body:not(.in-field)', { state: 'attached' })
            await page.waitForSelector('#crossfade.active', { state: 'hidden' })
          }
          await changeZone(a, true)
          await seeList(p, ['花海', '花园'])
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
          await p.keyboard.press('f')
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
      await signOut(b)
      assert.equal(await b.page.inputValue('[name=account]'), '')
      assert.equal(await b.page.inputValue('[name=password]'), '')
      assert(!(await b.page.isChecked('#room-remember')))
      await wait(() => a.traffic.in.some((m) => m.type === 'leave'), 'leave')
      console.log(
        FMM_SITE
          ? 'OK WSS two clients, unique characters, wave and leave'
          : 'OK two clients, wave, single firework, rename and leave'
      )
    }
    if (!FMM_SITE) {
      const initialName = await p.textContent('#room-identity strong')
      await p.evaluate(() => window.breakTestConnection())
      await p.waitForSelector('#room-retry:visible')
      await wait(() => a.traffic.in.filter((m) => m.type === 'welcome').length === 2, 'reconnected')
      await p.waitForSelector('#room-retry', { state: 'hidden' })
      assert.equal(await p.textContent('#room-identity strong'), initialName)
      console.log('OK reconnect with a new ticket')
    }
    await signOut(a)
    await prefilled(p)
    if (!FMM_SITE && FMM_TEST_B && FMM_PASS_B) {
      // Reuse the live WebGL engine for a different account, without inheriting A's password.
      await p.fill('[name=account]', FMM_TEST_B)
      assert.equal(await p.inputValue('[name=password]'), '')
      assert(!(await p.isChecked('#room-remember')))
      await enter(a, FMM_TEST_B, FMM_PASS_B, false)
      const welcomes = a.traffic.in.filter((m) => m.type === 'welcome')
      assert.notEqual(welcomes.at(-1).name, welcomes[0].name)
      assert.equal(await p.textContent('#room-identity strong'), welcomes.at(-1).name)
      const offline = (r) =>
        r.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'offline' })
      // Exercise the real production deadline. A simulated server outage
      // must retry with jitter and must never re-submit a saved password.
      const attempts = []
      const streams = a.traffic.streams
      let proofs = 0
      const countProofs = (r) => {
        if (r.method() === 'POST' && r.url().endsWith('/api/login')) proofs++
      }
      p.on('request', countProofs)
      await p.route('**/api/ticket', (r) => {
        attempts.push(performance.now())
        return offline(r)
      })
      const start = performance.now()
      await p.evaluate(() => window.breakTestConnection())
      await p.waitForSelector('#room-retry:visible')
      await p.waitForSelector('#room-error:visible', { timeout: 95_000 })
      const elapsedMs = Math.round(performance.now() - start)
      assert(elapsedMs >= 89_950 && elapsedMs < 95_000, 'reconnect window ' + elapsedMs)
      await atDoor(p)
      await prefilled(p)
      assert(attempts.length >= 11 && attempts.length <= 13, 'ticket attempts ' + attempts.length)
      const gaps = attempts.map((now, i) => Math.round(now - (attempts[i - 1] ?? start)))
      for (const [i, gap] of gaps.entries()) {
        const base = [1000, 2000, 4000, 8000][i] ?? 10000
        assert(gap >= base * 0.85 - 120 && gap <= Math.min(10000, base * 1.15) + 750, gaps.join(','))
      }
      assert.equal(a.traffic.streams, streams)
      assert.equal(proofs, 0)
      assert.match(await p.innerText('#room-error'), /90 秒.*重新登录/)
      p.off('request', countProofs)
      await p.unroute('**/api/ticket')
      console.log('OK account switch, 90s outage, prefill only', JSON.stringify({ elapsedMs, gaps }))
      await p.fill('[name=password]', 'unused')
      await p.click('#room-submit')
      await p.waitForSelector('#room-error:visible')
      assert.match(await p.innerText('#room-error'), /密码/)
    }
    const auth = a.traffic.auth
    await p.reload({ waitUntil: 'domcontentloaded' })
    await prefilled(p)
    await atDoor(p)
    assert.equal(a.traffic.auth, auth)
    assert(!JSON.stringify(await p.evaluate(() => [localStorage, sessionStorage])).includes(FMM_PASS_A))
    if (!FMM_SITE) {
      const record = await p.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const request = indexedDB.open('fmm-multiplayer')
            request.onerror = () => reject(request.error)
            request.onsuccess = () => {
              const db = request.result
              const item = db.transaction('credentials').objectStore('credentials').get('login')
              item.onerror = () => reject(item.error)
              item.onsuccess = () => {
                const value = item.result
                resolve({
                  fields: Object.keys(value).sort(),
                  ciphertext: value.data instanceof ArrayBuffer,
                  extractable: value.key.extractable,
                })
              }
              db.close()
            }
          })
      )
      assert.deepEqual(record, { fields: ['data', 'iv', 'key'], ciphertext: true, extractable: false })
      await p.uncheck('#room-remember')
      await p.waitForSelector('#room-forget', { state: 'hidden' })
      await p.reload({ waitUntil: 'domcontentloaded' })
      await p.waitForSelector('#room-state[data-ready]')
      assert.equal(await p.inputValue('[name=password]'), '')
      await enter(a, FMM_TEST_A, FMM_PASS_A, true)
      const streams = a.traffic.streams
      const response = p.waitForResponse(
        (r) => r.url().endsWith('/api/logout') && r.request().method() === 'POST'
      )
      await p.evaluate(() => window.breakTestConnection())
      await p.click('#room-retry button')
      await atDoor(p)
      await prefilled(p)
      assert.equal((await response).status(), 200)
      await p.waitForTimeout(1100)
      assert.equal(a.traffic.streams, streams)
      assert(await p.evaluate(() => document.getElementById('hud').inert))
      console.log('OK non-exportable key, uncheck deletes, logout during reconnect cancels retry')
    }
    await p.click('#room-forget')
    await p.waitForSelector('#room-forget', { state: 'hidden' })
    assert(!(await p.isChecked('#room-remember')))
    assert.equal(await p.inputValue('[name=password]'), '')
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#room-state[data-ready]')
    assert.equal(await p.inputValue('[name=account]'), '')
    assert.equal(await p.inputValue('[name=password]'), '')
    assert(!(await p.isVisible('#room-forget')))
    console.log('OK logout 200, login only, opt-in prefill after reload, no auto login, explicit deletion')
  }
  if (!FMM_SITE) {
    const auth = a.traffic.auth
    const packs = a.traffic.packs
    await p.route('**/api/login', (r) =>
      r.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'offline' })
    )
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#room-error:visible')
    await atDoor(p)
    assert.match(await p.innerText('#room-error'), /服务器/)
    assert.equal(await p.innerText('#room-submit'), '重新连接')
    await capture(p, 'offline')
    await p.unroute('**/api/login')
    await p.click('#room-submit')
    await p.waitForSelector('#room-state[data-ready]')
    await atDoor(p)
    assert.equal(a.traffic.auth, auth)
    assert.equal(a.traffic.packs, packs)
    console.log('OK offline stays on login, manual retry checks availability only')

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
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#room-submit[type=button]')
    assert.match(await p.innerText('#room-error'), /刷新页面/)
    assert.equal(await p.innerText('#room-submit'), '刷新页面')
    await atDoor(p)
    assert.equal(a.traffic.auth, auth)
    assert.equal(a.traffic.packs, packs)
    console.log('OK version mismatch offers reload only')
    await p.unroute('**/api/login')
    if (FMM_TEST_A && FMM_PASS_A) {
      // Simulate an old HTML page asking for a chunk removed by a deploy.
      await p.route('**/assets/start-*.js', (r) => r.abort('failed'))
      await p.click('#room-submit')
      await p.waitForSelector('#room-state[data-ready]')
      await p.fill('[name=account]', FMM_TEST_A)
      await p.fill('[name=password]', FMM_PASS_A)
      await p.click('#room-submit')
      await p.waitForSelector('#room-error:visible')
      assert.match(await p.innerText('#room-error'), /刷新页面/)
      await atDoor(p)
      await p.unroute('**/assets/start-*.js')
      await p.click('#room-submit')
      await p.waitForSelector('#room-state[data-ready]')
      console.log('OK retry after lost game chunk')
      await p.addInitScript(() => {
        Object.defineProperty(window, 'indexedDB', {
          get() {
            throw new DOMException('Storage unavailable', 'SecurityError')
          },
        })
      })
      await p.reload({ waitUntil: 'domcontentloaded' })
      await p.waitForSelector('#room-remember:disabled')
      await enter(a, FMM_TEST_A, FMM_PASS_A, false)
      await p.route('**/api/logout', async (r) => {
        await r.fetch()
        await r.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': '*' }, body: 'offline' })
      })
      await p.keyboard.press('o')
      await p.click('#leave-room')
      await atDoor(p)
      await p.waitForSelector('#room-state[data-ready]')
      assert.match(await p.innerText('#room-error'), /暂未确认注销/)
      assert.equal(await p.inputValue('[name=password]'), '')
      console.log('OK manual login without IndexedDB, lost logout response still clears local session')
    }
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
