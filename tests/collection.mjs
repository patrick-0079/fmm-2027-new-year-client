// Direct clients, public release hooks only. Both characters stand at the same
// three pickups and walk away with separate bells. A saved solo bell is present.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch, output } from './browser-support.mjs'
import { loadWorld, survey } from './routes.mjs'
import { preset } from '../src/avatar-models.ts'
import { ensemble } from '../src/wardrobe.ts'

const empty = { pieces: [], stamps: [], secrets: [], rewards: [] }
const profile = (badge) => ({
  dress: { form: preset(), look: ensemble('spring'), badge },
  suits: ['spring', 'tide'],
  unlocks: [],
  earnable: ['clip', 'crown', 'tide'],
  items: ['snowball', 'lantern'],
})
let browser, server
try {
  if (!process.env.SITE_URL) {
    server = await createServer({
      server: { host: '127.0.0.1', port: 5284, hmr: false, watch: null },
      logLevel: 'error',
    })
    await server.listen()
  }
  const { paths } = survey(loadWorld())
  browser = await launch()
  const errors = []
  async function enter(badge) {
    const p = await browser.newPage({ viewport: { width: 1230, height: 765 } })
    p.setDefaultTimeout(14000)
    errors.push(watch(p))
    await p.addInitScript((initial) => {
      localStorage.setItem('fufu2027.pieces', 'ribbon,silver,stone')
      window.addEventListener('fmm:ready', ({ detail: api }) => {
        window.port = api
        window.finds = []
        window.shared = []
        window.mount = (data) => {
          window.quit = api.useProfile(data)
          finds.length = shared.length = 0
        }
        api.clock(Date.now)
        mount(initial)
        api.on('collection', (m, ctx) => finds.push({ ...m, scope: ctx.scope }))
        api.handle('action', () => true)
        api.on('own', (e) => shared.push(e))
      })
    }, profile(badge))
    await p.goto(process.env.SITE_URL || server.resolvedUrls.local[0], { timeout: 60000 })
    await p.waitForFunction(() => window.port?.districts().length === 5, null, { timeout: 60000 })
    assert.equal(await p.evaluate(() => !!window.game), false)
    assert.deepEqual(await progress(p), empty)
    await p.keyboard.press('v')
    return p
  }
  const progress = (p) => p.evaluate(() => port.readCollection())
  const pose = async (p, id) => {
    const { x, y, z, yaw } = paths.get(id)
    assert.ok(
      await p.evaluate((value) => port.correctPose(value), {
        x,
        y,
        z,
        yaw,
        crouching: false,
        grounded: true,
      }),
      id + ' position'
    )
    await frame(p)
  }
  const frame = (p) =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const visit = async (p, id) => {
    await pose(p, id)
    await p.keyboard.press('e')
    await frame(p)
  }
  const relay = async (from, to) => {
    const messages = await from.evaluate(() => shared.splice(0))
    for (const msg of messages) {
      assert.ok(!['collect', 'collection', 'secret'].includes(msg.type))
      assert.ok(await to.evaluate((m) => port.apply('peer', m), msg), msg.type)
    }
    return messages
  }
  const a = await enter(0),
    b = await enter(1)
  for (const [p, q] of [
    [a, b],
    [b, a],
  ]) {
    const data = await q.evaluate(() => ({ ...port.readSelf(), pose: port.readPose() }))
    assert.ok(await p.evaluate((x) => port.setPeer('peer', x), data))
    assert.equal(await p.evaluate(() => port.restoreCollection({ pieces: ['not-real'] })), false)
  }
  for (const [p, q] of [
    [a, b],
    [b, a],
  ]) {
    await visit(p, 'fox')
    await visit(p, 'fox')
    assert.equal((await relay(p, q)).filter((m) => m.type === 'interact' && m.target === 'fox').length, 2)
    assert.deepEqual((await progress(p)).stamps, ['fox'])
    if (p === a) assert.deepEqual(await progress(b), empty)
  }
  await visit(a, 'ribbon')
  await visit(a, 'ribbon')
  assert.deepEqual((await progress(a)).pieces, ['ribbon'])
  assert.deepEqual((await progress(b)).pieces, [])
  await visit(b, 'stone')
  await visit(b, 'ribbon')
  await visit(a, 'silver')
  assert.deepEqual(await relay(a, b), [])
  assert.deepEqual(await relay(b, a), [])
  await visit(a, 'stone')
  assert.ok(await a.evaluate(() => document.getElementById('bell').classList.contains('ready')))
  assert.equal(await b.evaluate(() => document.getElementById('bell').classList.contains('ready')), false)
  await visit(b, 'silver')
  for (const p of [a, b]) {
    assert.deepEqual((await progress(p)).pieces, ['ribbon', 'silver', 'stone'])
    assert.deepEqual(await p.evaluate(() => finds.map((e) => e.category)), [
      'stamps',
      'pieces',
      'pieces',
      'pieces',
    ])
    assert.ok(await p.evaluate(() => finds.every((e) => e.scope === 'private')))
    assert.deepEqual(await p.evaluate(() => [port.readPeer('peer').collection, port.readSelf().collection]), [
      undefined,
      undefined,
    ])
    await p.keyboard.press('9')
    await frame(p)
    assert.equal(await p.evaluate(() => port.readSelf().hand), 'moonbell')
  }
  console.log('PASS 两名角色独立收集相同信物和印章，顺序不同，反复拾取不重复结算，分别合成月光铃')
  const travel = async (p, away) => {
    await p.keyboard.press('r')
    await p.waitForFunction(
      (flag) =>
        !!port.readPose() !== flag && !document.getElementById('crossfade').classList.contains('active'),
      away
    )
  }
  for (const [p, q] of [
    [a, b],
    [b, a],
  ]) {
    await travel(p, true)
    await relay(p, q)
    assert.equal(await q.evaluate(() => port.readPeer('peer').visible), false)
    assert.ok(await q.evaluate(() => port.readPose() !== undefined))
    await travel(p, false)
    await relay(p, q)
    assert.equal(await q.evaluate(() => port.readPeer('peer').visible), true)
  }
  console.log('PASS 两人持铃单独往返花海，一人离开不改变另一人的位置和进度')
  const before = await progress(a)
  await a.evaluate(() => quit())
  assert.deepEqual(await a.evaluate(() => port.readCollection().stamps), [])
  await a.evaluate((data) => mount(data), profile(2))
  assert.deepEqual(await progress(a), empty)
  assert.equal(await a.evaluate(() => port.setSelf({ hand: 'moonbell' })), false)
  await a.keyboard.press('y')
  await a.waitForSelector('#wardrobe:visible')
  const tide = a.locator('[data-part=set][data-choice=tide]')
  assert.ok((await tide.isVisible()) && (await tide.isDisabled()))
  await a.keyboard.press('f')
  for (const name of ['sparks', 'balloons', 'florist']) await visit(a, name)
  assert.deepEqual((await progress(a)).stamps, ['sparks', 'balloons'])
  assert.deepEqual((await progress(a)).rewards, ['helium', 'flowers'])
  assert.deepEqual(
    await a.evaluate(() => shared.filter((m) => m.type === 'interact' || m.type === 'use')),
    []
  )
  assert.equal(await a.evaluate(() => port.setSelf({ hand: 'helium' })), false)
  assert.equal(await a.evaluate(() => port.setSelf({ hand: 'flowers' })), false)
  await pose(a, 'fox')
  await a.keyboard.down('ControlLeft')
  await a.waitForFunction(() => port.readPose().crouching)
  await a.keyboard.press('e')
  await a.keyboard.up('ControlLeft')
  await a.waitForFunction(() => port.readCollection().secrets.includes('foxnote'))
  await a.waitForFunction(() => !port.readPose().crouching)
  console.log('PASS 无专属装备的角色仍可集齐摊位到访纪念，并通过蹲下发现狐狸彩蛋，未越权获得道具')
  await a.evaluate(() => quit())
  await a.evaluate((data) => mount(data), { ...profile(0), collection: before })
  assert.deepEqual(await progress(a), before)
  assert.ok(await a.evaluate(() => port.setSelf({ hand: 'moonbell' })))
  assert.ok(await a.evaluate(() => port.restoreCollection({ pieces: ['ribbon', 'ribbon'], stamps: ['fox'] })))
  assert.deepEqual(await progress(a), before)
  assert.equal(await a.evaluate(() => document.getElementById('count').textContent), '1 / 12')
  assert.ok(
    await a.evaluate(() => port.restoreCollection({ secrets: ['choir', 'echo'], rewards: ['clip', 'crown'] }))
  )
  assert.ok(await a.evaluate(() => port.setSelf({ hand: 'shell' })))
  assert.deepEqual(await a.evaluate(() => finds), [])
  await a.keyboard.press('y')
  await a.waitForSelector('#wardrobe:visible')
  assert.ok(await a.locator('[data-part=set][data-choice=tide]').isEnabled())
  await a.waitForTimeout(320)
  await a.screenshot({ path: output + 'personal-collection.jpg', quality: 92 })
  await a.keyboard.press('f')
  assert.ok(await a.evaluate(() => port.setSelf({ hand: 'moonbell' })))
  await travel(a, true)
  await a.evaluate(() => {
    shared.length = 0
  })
  await a.keyboard.press('y')
  await a.waitForSelector('#wardrobe:visible')
  await tide.click()
  await a.click('#save-look')
  await a.waitForSelector('#wardrobe', { state: 'hidden' })
  await frame(a)
  const costumes = await relay(a, b)
  assert.deepEqual(
    costumes.map((m) => m.type),
    ['dress']
  )
  assert.equal(costumes[0].dress.look.top, 'tide')
  assert.deepEqual(Object.keys(costumes[0].dress).sort(), ['badge', 'form', 'look'])
  await travel(a, false)
  assert.equal(await a.evaluate(() => port.readSelf().dress.look.top), 'tide')
  await a.evaluate(() => {
    // Switch character inside the same task as the ring action, even with
    // reduced motion. A pending fade must not travel as the next account.
    document.querySelector('#bell').click()
    quit()
  })
  await a.waitForTimeout(810)
  assert.ok(await a.evaluate(() => port.readPose()))
  assert.equal(
    await a.evaluate(() => document.querySelector('#crossfade').classList.contains('active')),
    false
  )
  console.log('PASS 花海内换装只传外观，不外发位置，换号取消旧传送')
  assert.deepEqual((await progress(a)).secrets, [])
  assert.equal(await a.evaluate(() => localStorage.getItem('fufu2027.pieces')), 'ribbon,silver,stone')
  assert.deepEqual(errors.flat(), [])
  console.log('PASS 同设备换号、重登恢复、迟到快照合并、海螺和奖励解锁、单机存档隔离，未触发二次通知')
} finally {
  await browser?.close()
  await server?.close()
}
