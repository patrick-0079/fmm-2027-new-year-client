// Run from the client root against an isolated Rust server, with two fresh
// disposable profiles. Allow http://127.0.0.1:4691 (or FMM_STARBAY_PORT).
// Required environment: FMM_API_ORIGIN and FMM_TEST_A/B, FMM_PASS_A/B.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { createServer } from 'vite'
import { launch, watch } from '../../tests/browser-support.mjs'
import { loadWorld, survey } from '../../tests/routes.mjs'
import { avatarModels } from '../../src/avatar-models.ts'
import { keepsakeItems } from '../../src/keepsake-plan.ts'
import { Decoder } from '../src/protocol/wire.ts'

const target = process.env.FMM_API_ORIGIN
assert(/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(target), 'An explicit loopback API origin is required')
const backend = new URL(target)
assert(+backend.port >= 1024 && +backend.port <= 65535)
const port = Number(process.env.FMM_STARBAY_PORT ?? 4691)
assert(Number.isInteger(port) && port >= 1024 && port <= 65535 && port !== +backend.port)
const origin = 'http://127.0.0.1:' + port
const profiles = ['A', 'B'].map((k) => {
  const pair = ['FMM_TEST_' + k, 'FMM_PASS_' + k].map((key) => {
    const s = process.env[key]
    delete process.env[key]
    return s
  })
  assert(pair.every(Boolean), 'Two temporary accounts are required')
  return pair
})
assert(profiles[0][0] !== profiles[1][0], 'The test requires two different accounts')
const { paths } = survey(loadWorld(), 0.2, avatarModels.lumi)
const names = new Map(keepsakeItems.map(({ id, name }) => [id, name]))
const rabbit = 'keepsakeHare3',
  whale = 'keepsakeKite3'
const peers = []
let browser
let stage = '启动临时入口'

// The hooks place each player on a surveyed, unobstructed floor. Everything
// else goes through ordinary controls and the unmodified login/room protocol.
// These readouts and the delayed acknowledgement exist only in this Vite
// test. The real Rust server still has to confirm each find.
const site = await createServer({
  configFile: resolve('client/vite.config.ts'),
  mode: 'multiplayer',
  logLevel: 'error',
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false, watch: null },
  plugins: [
    {
      name: 'observe-starbay-test',
      enforce: 'pre',
      transform(source, id) {
        if (id.endsWith('/client/src/session/room.ts'))
          return source.replace(
            'this.finds.delete(key)',
            `if (window.receipts) {
              window.receipts.push(() => this.confirmFind(key))
              return
            }
            this.finds.delete(key)`
          )
        if (id.endsWith('/src/start.ts'))
          return source.replace(
            'if (__GAME_DEBUG__ && import.meta.env.DEV) Object.assign(window, { game, audio })',
            'Object.assign(window, { game })'
          )
        if (id.endsWith('/client/src/multiplayer.ts'))
          return source.replace(
            'api = hooks',
            `api = hooks
        Object.assign(window, { starbay: {
          stand: hooks.correctPose,
          progress: () => hooks.readCollection().journey ?? [],
          peer: (id: number) => hooks.readPeer(id)?.pose,
          pending: () => stats.unsaved,
          pack: () => hooks.readPack(),
          hand: (id: number) => hooks.readPeer(id)?.hand,
          disconnect: () => room.socket.close(4010)
        } })`
          )
      },
    },
  ],
})

async function player() {
  const page = await browser.newPage({ viewport: { width: 990, height: 558 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(25000)
  const record = { page, errors: watch(page), welcomes: [], events: [], invalid: false, denied: 0 }
  peers.push(record)
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin || url.origin === target) return route.continue()
    record.invalid = url.protocol === 'data:' ? 'data url' : 'non-loopback http'
    return route.abort()
  })
  // Never log HTTP requests, frames or player metadata. Keep just the
  // synthetic journey marks and names of public fireworks for assertions.
  page.on('websocket', (socket) => {
    const url = new URL(socket.url())
    if (url.origin === 'ws://127.0.0.1:' + port) return // Vite's own client
    if (url.origin !== 'ws://' + backend.host || url.pathname !== '/ws') {
      record.invalid = 'unexpected websocket'
      return
    }
    const decoder = new Decoder()
    socket.on('framereceived', ({ payload }) => {
      try {
        const m = decoder.read(payload).value
        if (!m) return
        if (m.type === 'leave') decoder.forget(m.id)
        if (m.type === 'welcome') {
          record.actor = m.id
          record.welcomes.push(m.profile.collection?.journey ?? [])
        }
        for (const peer of m.peers ?? (m.type === 'join' ? [m.peer] : [])) {
          if (
            ['profile', 'collection', 'journey', 'pack', 'slots', 'selected', 'account', 'token'].some(
              (key) => Object.hasOwn(peer, key)
            )
          )
            record.invalid = 'private fields in public peer'
        }
        if (m.type === 'result' && m.error) record.denied++
        if (m.event?.type === 'fable') record.events.push([m.type, m.event.id])
        if (m.type === 'volley')
          for (const [, e] of m.shots) if (e.type === 'fable') record.events.push(['event', e.id])
      } catch {
        record.invalid = 'decode error'
      }
    })
  })
  await page.goto(origin, { waitUntil: 'domcontentloaded' })
  return record
}

async function login(client, index, marks = []) {
  const { page, welcomes } = client
  const n = welcomes.length
  await page.bringToFront()
  await page.waitForSelector('#room-state[data-ready]')
  await page.fill('[name=account]', profiles[index][0])
  await page.fill('[name=password]', profiles[index][1])
  await page.click('#room-submit')
  await page.waitForSelector('#enter-room[data-online]', { state: 'attached', timeout: 90000 })
  await page.waitForFunction(() => window.starbay && window.game?.worldLoaded && game.syncWorldTime, null, {
    timeout: 90000,
  })
  await page.evaluate(() => {
    game.quality = 'low'
    game.reduced = true
    game.resize()
  })
  if (!(await page.evaluate(() => game.first))) await page.keyboard.press('v')
  await frame(page)
  assert.equal(welcomes.length, n + 1)
  assert.deepEqual(welcomes.at(-1).toSorted(), marks.toSorted())
  await verify(client, marks)
}
async function logout({ page }) {
  await page.evaluate(() => document.querySelector('#leave-room').click())
  await page.waitForSelector('#room-state[data-ready]')
  assert(await page.evaluate(() => !document.querySelector('[name=password]').value))
  assert(
    await page.evaluate(
      () => !starbay.progress().length && !game.dreamBook.save().taken && game.zone !== 'dream'
    )
  )
}
const frame = (page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
async function stand({ page }, pose) {
  assert(pose)
  await page.bringToFront()
  assert(await page.evaluate((p) => starbay.stand({ ...p, crouching: false, grounded: true }), pose))
  await frame(page)
}
async function interact(client, id) {
  const { page } = client
  stage = '互动 ' + id
  await stand(client, paths.get(id))
  await page.waitForFunction((id) => game.near()?.id === id, id)
  if (names.has(id)) {
    await page.waitForSelector('#action:visible')
    assert((await page.innerText('#action span')).includes(names.get(id)))
  }
  await page.keyboard.press('e')
  await frame(page)
  if (names.has(id)) {
    await page.waitForFunction(
      (id) => game.passport.pinned === id && starbay.progress().includes(id) && game.near()?.id !== id,
      id
    )
    assert.equal(await page.innerText('#speech strong'), '拾到' + names.get(id))
  }
}
async function verify({ page, invalid }, marks) {
  assert(!invalid)
  await page.waitForFunction(() => starbay.pending() === 0)
  const actual = await page.evaluate(() => [starbay.progress(), game.passport.save().marks])
  for (const list of actual) assert.deepEqual(list.toSorted(), marks.toSorted())
}
async function enter(client) {
  await interact(client, 'bayBook')
  await client.page.waitForFunction(() => game.zone === 'dream' && !game.dreamBook.busy)
}
async function bookmark(client, pageIndex, folded) {
  const ok = await client.page.evaluate(
    ([index, folded]) => {
      const b = game.dreamBook.save()
      return b.taken && b.page === index && b.folded === folded
    },
    [pageIndex, folded]
  )
  assert(ok)
}

// Position both on the open coast, then wait for the other browser's real
// published pose before pressing the shortcut. Timeouts do not imply receipt.
async function coast(a, b) {
  const x = 1.32,
    z = 114.7
  for (const [client, side] of [
    [a, -1],
    [b, 1],
  ])
    await stand(client, { x: side * x, z, y: 0, yaw: Math.PI })
  for (const [client, id, side] of [
    [a, b.actor, 1],
    [b, a.actor, -1],
  ]) {
    await client.page.waitForFunction(
      ([id, x, z]) => {
        const p = starbay.peer(id)
        return p && Math.hypot(p.x - x, p.z - z) < 0.2
      },
      [id, side * x, z]
    )
  }
}
async function equip({ page }, id, key) {
  await page.bringToFront()
  await page.keyboard.press('b')
  await page.click('#bag-journey')
  await page.click('#storage [data-item="' + id + '"]')
  await page.keyboard.press(key)
  await page.keyboard.press('x')
  await page.waitForSelector('#panel', { state: 'hidden' })
  await page.keyboard.press(key)
  await frame(page)
  await page.waitForFunction(
    ([id, key]) => {
      const bag = starbay.pack()
      return !starbay.pending() && bag.selected === Number(key) - 1 && bag.slots[bag.selected] === id
    },
    [id, key]
  )
}
const packOf = ({ page }) => page.evaluate(() => starbay.pack())
async function launchFable(from, to, id) {
  stage = '双向烟花 ' + id
  await from.page.bringToFront()
  assert(await from.page.evaluate((id) => game.passport.pinned === id, id))
  await to.page.waitForFunction(([actor, item]) => starbay.hand(actor) === item, [from.actor, id])
  assert.equal((await packOf(to)).slots.includes(id), false)
  await from.page.keyboard.press('q')
  const shows = await Promise.all(
    [
      [from, 'ownFable'],
      [to, 'guestFable'],
    ].map(async ([client, slot]) => {
      const { page } = client
      await page.waitForFunction(
        ([slot, id]) => {
          const show = game[slot]
          return (
            show?.active?.id === id &&
            !show.active.mini &&
            show.mesh.visible &&
            show.mesh.geometry.drawRange.count > 0
          )
        },
        [slot, id],
        { timeout: 11000 }
      )
      return page.evaluate((slot) => game[slot].mesh.position.toArray(), slot)
    })
  )
  assert(shows[0].every((v, i) => Math.abs(shows[1][i] - v) < 0.005))
  assert(from.events.some(([type, key]) => type === 'result' && key === id))
  assert(to.events.some(([type, key]) => type === 'event' && key === id))
}

try {
  await site.listen()
  browser = await launch()
  stage = '两名玩家登录'
  const a = await player()
  await login(a, 0)
  const b = await player()
  await login(b, 1)
  assert(a.actor !== b.actor)
  await interact(a, rabbit)
  await verify(a, [rabbit])
  await verify(b, [])
  await interact(b, whale)
  await verify(b, [whale])
  await verify(a, [rabbit])
  console.log('PASS 两名玩家从空白进度分别拾取，仅当前玩家盖章')

  stage = '室内灯影'
  await b.page.keyboard.press('PageUp')
  await b.page.waitForFunction(() => game.ownFable?.active?.mini && game.ownFable.mesh.visible)
  // The public scene change follows the private show on the same sockets.
  // Wait for the venue to update on both sides before checking for leaks.
  await interact(a, 'bayCurtain')
  for (const { page } of peers)
    await page.waitForFunction(() => game.session.scenes.town.count('bayCurtain') === 1)
  await verify(a, [rabbit, 'bayCurtain'])
  await verify(b, [whale])
  assert(peers.every((client) => client.events.length === 0))
  assert(await a.page.evaluate(() => !game.guestFable?.active))
  console.log('PASS 舞台幕布两端同步，只有操作方盖章，室内灯影不广播')
  stage = '海边互见'
  await coast(a, b)
  await equip(a, rabbit, '2')
  await equip(b, whale, '4')
  await launchFable(a, b, rabbit)
  await launchFable(b, a, whale)
  await verify(a, [rabbit, 'bayCurtain'])
  await verify(b, [whale])
  console.log('PASS 海边双向复播，服务端回执、远端事件与两端可见的烟花位置一致')

  assert.equal((await packOf(a)).slots.includes(whale), false)
  assert.equal((await packOf(b)).slots.includes(rabbit), false)
  stage = '保存前断线'
  const counts = a.welcomes.length
  const again = a.page.waitForEvent('websocket', { predicate: (s) => new URL(s.url()).pathname === '/ws' })
  await a.page.bringToFront()
  // Close within the debounce window. This can also happen before an
  // inventory frame. The new selection must follow this login only.
  await a.page.keyboard.press('5')
  const desired = await a.page.evaluate(() => {
    const value = starbay.pack()
    starbay.disconnect()
    return value
  })
  assert.equal(desired.selected, 4)
  await again
  await a.page.waitForFunction(
    () => game.pack.temporary && game.syncWorldTime && starbay.pack().selected === 4 && !starbay.pending()
  )
  assert.equal(a.welcomes.length, counts + 1)
  assert.deepEqual(await packOf(a), desired)
  assert.equal((await packOf(b)).selected, 3)
  console.log('PASS 快捷栏手持双向可见，烟花不赠道具，未确认的选择断线后只恢复给本人')
  await interact(b, rabbit)
  await verify(a, [rabbit, 'bayCurtain'])
  await verify(b, [whale, rabbit])
  await interact(a, 'bayBook')
  await a.page.waitForFunction(() => game.dreamBook.save().taken)
  await enter(a)
  await interact(a, 'dreamFold')
  await a.page.waitForFunction(() => game.dreamBook.save().folded)
  await interact(a, 'dreamWindow')
  await a.page.waitForFunction(() => game.dreamBook.save().page === 2 && !game.dreamBook.busy)
  const first = [rabbit, 'bayCurtain', 'bookTaken', 'paperStairs', 'bookPage2']
  await verify(a, first)
  await bookmark(a, 2, true)
  assert(await b.page.evaluate(() => !game.dreamBook.save().taken && game.zone !== 'dream'))
  await interact(b, 'bayBook')
  await b.page.waitForFunction(() => game.dreamBook.save().taken)
  await enter(b)
  const second = [whale, rabbit, 'bookTaken']
  await verify(b, second)
  await bookmark(b, 1, false)
  await verify(a, first)
  await bookmark(a, 2, true)
  console.log('PASS 同一件藏品各拾取一次，两人同时在书里，折纸与页码互相独立')

  const firstBag = await packOf(a),
    secondBag = await packOf(b)
  assert.equal(firstBag.selected, 4)
  assert.equal(secondBag.selected, 3)
  assert.equal(firstBag.slots.length, 99)
  assert.equal(secondBag.slots.length, 99)
  stage = '离线退出与同设备轮换'
  // Cut off the first client without a logout, leaving its last confirmed
  // bookmark on the server. Only the second browser is used from here on.
  await a.page.context().setOffline(true)
  await a.page.close()
  await logout(b)
  await login(b, 0, first)
  assert.deepEqual(await packOf(b), firstBag)
  await bookmark(b, 2, true)
  await enter(b)
  await bookmark(b, 2, true)
  await interact(b, 'dreamIndex2')
  await b.page.waitForFunction(() => game.location === '树梢乐园' && !game.dreamBook.busy)
  await logout(b)
  await login(b, 1, second)
  assert.deepEqual(await packOf(b), secondBag)
  await bookmark(b, 1, false)
  await enter(b)
  await bookmark(b, 1, false)
  await interact(b, 'dreamIndex2')
  assert(await b.page.evaluate(() => game.location !== '树梢乐园' && !game.dreamBook.busy))
  await verify(b, second)
  stage = '延迟回执时取消、重试退出'
  await b.page.evaluate(() => (window.receipts = []))
  await interact(b, 'dreamFold')
  await b.page.waitForFunction(() => window.receipts.length && starbay.pending() === 1)
  const leave = () => b.page.evaluate(() => document.querySelector('#leave-room').click())
  await leave()
  const prompt = b.page.locator('#room-saving')
  await prompt.waitFor()
  assert(await prompt.getByText('仍然退出').isDisabled())
  await prompt.getByText('取消退出').click()
  assert(await b.page.evaluate(() => starbay.pending() === 1 && game.dreamBook.save().folded))
  await leave()
  await b.page.waitForSelector('#room-saving[open] button:last-child:enabled')
  await b.page.evaluate(() => {
    const receipts = window.receipts
    delete window.receipts
    for (const ack of receipts) ack()
  })
  await b.page.waitForSelector('#room-state[data-ready]')
  assert(!(await prompt.isVisible()))
  await login(b, 1, [...second, 'paperStairs'])
  assert.deepEqual(await packOf(b), secondBag)
  await bookmark(b, 1, true)
  await logout(b)
  await login(b, 0, first)
  assert.deepEqual(await packOf(b), firstBag)
  await bookmark(b, 2, true)
  await logout(b)
  console.log('PASS 收集回执延迟可取消退出，确认后自动退出，换号与重登均独立')
  for (const client of peers) {
    assert(!client.invalid)
    assert.equal(client.denied, 0)
    assert.equal(client.errors.length, 0)
  }
  console.log('PASS 离线后异端重登、同页退出再换号，欢迎帧、实际进度和书签一致')
} catch (error) {
  const step = String(error.stack ?? '').match(/starbay-browser.mjs:(\d+)/)?.[1]
  console.error('Checkpoint', step)
  // In particular, Playwright fill errors may contain the original form data.
  // Do not let a tool's stack dump or the browser console reveal any of it.
  console.error('FAIL 星湾联机验证 · ' + stage)
  for (const [i, client] of peers.entries()) {
    const { page, errors, welcomes, events, invalid, denied } = client
    const state = page.isClosed()
      ? {}
      : await page
          .evaluate(() => ({
            form: !!document.querySelector('#room-state[data-ready]'),
            online: !!document.querySelector('#enter-room[data-online]'),
            gameReady: !!window.game?.worldLoaded,
            worldClock: !!window.game?.syncWorldTime,
            pending: window.starbay?.pending(),
            progress: window.starbay?.progress().length,
            chapter: window.game?.dreamBook.save().page,
            fired: !!window.game?.ownFable?.active,
            replayed: !!window.game?.guestFable?.active,
            dialog: document.querySelectorAll('dialog[open]').length,
          }))
          .catch(() => ({}))
    console.error(i, {
      errors: errors.length,
      logins: welcomes.length,
      fireworks: events.length,
      invalid,
      denied,
      ...state,
    })
  }
  process.exitCode = 1
} finally {
  await browser?.close()
  await site.close()
}
