// A host installs an ordinary or special wardrobe after entry. No account
// identifiers, transports or debug bindings are required to run this test.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'
import { ensemble } from '../src/wardrobe.ts'
import { preset } from '../src/avatar-models.ts'
const dress = (id, extra = {}) => ({ form: preset(), look: { ...ensemble(id), ...extra } })
const guest = {
  dress: { ...dress('spring'), badge: 0 },
  suits: ['spring'],
  items: ['sakura', 'snowball'],
  stock: { sakura: 0 },
  parts: { hair: ['ink'], pin: [ensemble('spring').pin] },
  fixedForm: true,
}
const star = { ...dress('tide', { pin: 'clip', crown: true, hair: 'mint' }), badge: 101 }
const special = {
  dress: { ...dress('berry'), badge: star.badge },
  suits: ['berry', 'tide'],
  items: ['digits', 'snowball', 'lantern', 'flowers'],
  stock: { digits: 8 },
  itemNames: { digits: '星河新年礼弹' },
  unlocks: ['tide', 'clip', 'crown'],
  presets: { tide: { name: '冬夜星河', look: star.look } },
}
let server, browser
try {
  if (!process.env.SITE_URL) {
    server = await createServer({
      server: { port: 5281, host: '127.0.0.1', watch: null, hmr: false },
      logLevel: 'error',
    })
    await server.listen()
  }
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = watch(page)
  page.setDefaultTimeout(14000)
  await page.addInitScript(() =>
    window.addEventListener('fmm:ready', ({ detail: api }) => {
      window.port = api
      window.requests = []
      window.changes = []
      window.done = []
      api.on('change', (m) => changes.push(m))
      api.handle('action', (m, f) => {
        requests.push(m)
        done.push(f)
      })
    })
  )
  await page.goto(process.env.SITE_URL || server.resolvedUrls.local[0], { timeout: 60000 })
  await page.waitForFunction(() => window.port?.districts().length === 5, null, { timeout: 60000 })
  const key = (k) => page.keyboard.press(k)
  const frame = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const save = () => page.evaluate(() => localStorage.getItem('fufu2027.inventory'))
  const original = await save()
  const old = await page.evaluate(() => port.readSelf())
  assert.equal(await page.evaluate(() => !!window.game), false)
  const choose = (part, id) => page.locator('[data-part="' + part + '"][data-choice="' + id + '"]')
  const tab = (id) => page.locator('#closet-tabs [data-page="' + id + '"]').click()
  const mount = (profile) =>
    page.evaluate((v) => {
      window.end = port.useProfile(v)
      changes.length = 0
    }, profile)
  await mount(guest)
  await frame()
  assert.equal(await page.evaluate(() => port.readSelf().dress.badge), 0)
  assert.equal(
    await page.evaluate(() => port.setSelf({ dress: { ...port.readSelf().dress, badge: 101 } })),
    false
  )
  assert.equal(await page.evaluate(() => port.setSelf({ hand: 'digits' })), false)
  assert.equal(await page.evaluate((d) => port.setSelf({ dress: d }), star), false)
  assert.equal(await page.evaluate(() => port.setStock({ sakura: -2 })), false)
  await key('2')
  await key('r')
  await frame()
  assert.equal(await page.locator('.slot[data-slot="1"] b').first().innerText(), '0')
  assert.deepEqual(await page.evaluate(() => requests), [])
  await key('y')
  await page.waitForSelector('#wardrobe:visible')
  assert.ok(await choose('set', 'berry').isHidden())
  assert.ok(await choose('set', 'tide').isHidden())
  assert.equal(await page.locator('#ensemble-list button:visible').count(), 1)
  assert.ok(await choose('set', 'spring').isEnabled())
  await tab('styles')
  assert.ok(await choose('top', 'berry').isHidden())
  assert.equal(await page.locator('#closet-styles .rack-grid button:visible').count(), 1)
  await tab('beauty')
  assert.ok(await choose('hair', 'mint').isHidden())
  assert.ok(await page.locator('[data-page="shape"]').isHidden())
  await tab('extras')
  assert.ok(await choose('category', 'crown').isHidden())
  await key('5')
  assert.ok(await page.isVisible('#closet-extras'))
  await tab('studio')
  await page.click('[data-surface="top"]')
  assert.deepEqual(await page.locator('#fabric-style option').evaluateAll((os) => os.map((o) => o.value)), [
    'spring',
  ])
  await key('f')
  await frame()
  assert.equal(await save(), original)

  // A profile with fewer grants can still render a peer's special equipment.
  const peer = await page.evaluate((d) => {
    const p = port.readPose()
    if (
      !port.setPeer('winter', {
        pose: { ...p, z: p.z - 3 },
        dress: d,
        hand: 'digits',
        stock: { digits: 80 },
        nickname: 'private',
      })
    )
      return
    return port.readPeer('winter')
  }, star)
  assert.equal(peer.hand, 'digits')
  assert.equal(peer.dress.look.crown, true)
  assert.equal(peer.dress.badge, 101)
  assert.equal(peer.stock, undefined)
  assert.equal(peer.nickname, undefined)
  assert.equal(await page.evaluate(() => port.setSelf({ hand: 'digits' })), false)
  assert.ok(await page.evaluate(() => port.setPeer('winter', { visible: false })))
  assert.equal(await page.evaluate(() => port.readPeer('winter').pose), undefined)
  assert.equal(await page.evaluate(() => port.setPose('winter', port.readPose())), false)
  await page.evaluate(() => {
    port.clearPeers()
    end()
  })
  assert.deepEqual(await page.evaluate(() => port.readSelf()), old)
  console.log('PASS 普通角色不可穿戴和领取未授权物品，能看见他人专属外观，私有数据隔离')

  await mount(special)
  const changeSet = async () => {
    await key('y')
    await page.waitForSelector('#wardrobe:visible')
    assert.equal(await choose('set', 'tide').innerText(), '冬夜星河')
    assert.equal(await page.locator('#ensemble-list button:visible').count(), 2)
    await key('ArrowRight')
    assert.equal(await choose('set', 'tide').getAttribute('aria-pressed'), 'true')
    await choose('set', 'tide').click()
    await page.click('#save-look')
    await page.waitForSelector('#wardrobe', { state: 'hidden' })
  }
  await changeSet()
  await frame()
  assert.equal(await page.evaluate(() => port.readSelf().dress.look.top), 'berry')
  assert.equal(await page.evaluate(() => requests[0].type), 'dress')
  assert.equal(await page.evaluate(() => done[0].cancel()), true)
  assert.equal(await page.evaluate(() => done[0].accept()), false)
  assert.equal(await page.evaluate(() => port.readSelf().dress.look.top), 'berry')
  await changeSet()
  const request = await page.evaluate(() => requests[1])
  assert.equal(request.dress.look.crown, true)
  assert.equal(request.dress.look.hair, 'mint')
  assert.equal(request.dress.badge, 101)
  assert.ok(!/stock|favorites|earned|presets/.test(JSON.stringify(request)))
  assert.ok(await page.evaluate(() => done[1].accept()))
  await frame()
  assert.equal(await page.evaluate(() => port.readSelf().dress.look.pin), 'clip')
  assert.equal(await page.evaluate(() => requests.length), 2)
  assert.ok(await page.evaluate(() => port.setSelf({ hand: 'digits' })))
  await frame()
  await key('r')
  await page.waitForFunction(() => requests.some((m) => m.type === 'launch'))
  assert.deepEqual(
    await page.evaluate(() => {
      const f = done[requests.findIndex((m) => m.type === 'launch')]
      return [f.accept(), f.accept()]
    }),
    [true, false]
  )
  assert.deepEqual(await page.evaluate(() => port.readStock()), { digits: 8 })
  assert.ok(await page.evaluate(() => port.setStock({ digits: 7 })))
  await frame()
  assert.equal(await page.locator('#belt .slot[aria-pressed=true] b').innerText(), '7')
  assert.match(await page.locator('#belt .slot[aria-pressed=true]').getAttribute('title'), /星河新年礼弹/)
  await key('y')
  await page.waitForSelector('#wardrobe:visible')
  assert.equal(await page.innerText('#look-name'), '冬夜星河')
  await page.waitForTimeout(430)
  await page.screenshot({ path: output + 'special-profile.jpg', quality: 92 })
  assert.equal(await save(), original)
  await page.evaluate(() => end())
  await frame()
  assert.equal(await page.isVisible('#wardrobe'), false)
  assert.equal(await page.evaluate(() => port.readSelf().dress.badge), undefined)
  assert.deepEqual(await page.evaluate(() => port.readSelf()), old)
  assert.equal(await save(), original)
  assert.deepEqual(await page.evaluate(() => port.readStock()), {})
  assert.deepEqual(errors, [])
  console.log('PASS 专属套装延迟确认、拒绝及去重，道具数量按回执更新，退出还原单机背包')
} finally {
  await browser?.close()
  await server?.close()
}
