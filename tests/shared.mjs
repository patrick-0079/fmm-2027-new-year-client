// Two direct browser clients coupled only by the public callbacks. Inspect
// the debug scene for physical and visual effects, never to apply a packet.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch } from './browser-support.mjs'
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5273, watch: null, hmr: false },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await launch()
  const errors = []
  const enter = async () => {
    const p = await browser.newPage({ viewport: { width: 1024, height: 670 } })
    errors.push(watch(p))
    p.setDefaultTimeout(14000)
    await p.addInitScript(() =>
      window.addEventListener('fmm:ready', ({ detail: api }) => {
        window.port = api
        window.changes = []
        window.personal = []
        window.published = []
        window.sources = []
        api.clock(Date.now)
        api.on('change', (e) => changes.push(e))
        api.on('own', (e) => published.push(e))
        api.on('camera', (e) => personal.push(e.action))
        api.trace((origin, dir, max, radius, actor) => {
          sources.push(actor)
          if (actor === 'friend' && radius > 0) return max / 2
        })
      })
    )
    await p.goto(server.resolvedUrls.local[0])
    await p.waitForFunction(() => window.port?.districts().length === 8, null, { timeout: 60000 })
    await p.evaluate(() => {
      changes.length = published.length = 0
    })
    return p
  }
  const a = await enter(),
    b = await enter()
  const send = async () => {
    const messages = await a.evaluate(() => changes.splice(0))
    for (const event of messages) assert.equal(await b.evaluate((m) => port.apply('friend', m), event), true)
    return messages
  }
  const frame = (p) =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const initial = await a.evaluate(() => ({ ...port.readSelf(), pose: port.readPose() }))
  assert.ok(await b.evaluate((p) => port.setPeer('friend', p), initial))
  await a.keyboard.press('p')
  await a.keyboard.press('u')
  await a.waitForFunction(() => changes.some((e) => e.type === 'tripod' && e.stand))
  const placed = await send()
  assert.deepEqual(placed.map((m) => m.type).sort(), ['held', 'tripod'])
  const stand = placed.find((m) => m.type === 'tripod').stand
  assert.deepEqual(Object.keys(stand).sort(), ['x', 'y', 'yaw', 'z'])
  await b.waitForFunction(() => game.tripod.otherBlocks.length === 11)
  const original = await a.evaluate(() => game.tripod.blocks)
  assert.deepEqual(await b.evaluate(() => game.tripod.otherBlocks), original)
  assert.deepEqual(await b.evaluate(() => port.readPeer('friend').tripod), stand)
  assert.equal(
    await b.evaluate((s) => port.correctPose({ ...s, grounded: true, crouching: false }), stand),
    false
  )
  await a.keyboard.press('=')
  await a.keyboard.press('q')
  await a.keyboard.press('ArrowLeft')
  await frame(a)
  assert.deepEqual(await send(), [])
  await a.keyboard.press('u')
  await a.waitForFunction(() => changes.some((e) => e.type === 'tripod' && !e.stand))
  assert.deepEqual(await send(), [{ type: 'tripod', stand: null }])
  assert.equal(await b.evaluate(() => game.tripod.otherBlocks.length), 0)
  assert.deepEqual(await b.evaluate(() => [personal, changes, published]), [[], [], []])
  assert.ok(await b.evaluate((s) => port.correctPose({ ...s, grounded: true, crouching: false }), stand))
  // A delayed restoration must not shove the player inside another collider.
  assert.ok(await b.evaluate((s) => port.setPeer('friend', { tripod: s }), stand))
  await frame(b)
  assert.equal(await b.evaluate(() => game.tripod.otherBlocks.length), 0)
  assert.ok(await b.evaluate((p) => port.correctPose(p), initial.pose))
  await b.waitForFunction(() => game.tripod.otherBlocks.length === 11)
  assert.ok(await b.evaluate(() => port.apply('friend', { type: 'presence', visible: false })))
  assert.equal(await b.evaluate(() => game.tripod.otherBlocks.length), 0)
  assert.ok(await b.evaluate((p) => port.setPeer('friend', p), initial))
  console.log('PASS 两端支架碰撞一致，变焦和取景保留在本机，回填、收回与离场正确')

  await a.keyboard.press('8')
  await frame(a)
  await a.keyboard.press('q')
  await a.waitForFunction(() => published.some((e) => e.type === 'launch'))
  const shot = await a.evaluate(() => published.find((e) => e.type === 'launch'))
  assert.deepEqual(await a.evaluate(() => published.filter((e) => e.type === 'gesture')), [])
  assert.ok(await b.evaluate((e) => port.apply('friend', e, port.now() - 120), shot))
  await b.waitForFunction(() => sources.includes('friend'))
  assert.deepEqual(await b.evaluate(() => [sources[0], published.length, game.toys.active[0]?.stage]), [
    'friend',
    0,
    1,
  ])
  assert.ok(await a.evaluate(() => sources.length && sources.every((v) => v === null)))
  const fire = {
    ...shot,
    flight: { ...shot.flight, item: 'sakura', velocity: { x: 0, y: 0, z: 0 }, pos: { x: 2, y: 0, z: 10 } },
  }
  assert.ok(await b.evaluate((e) => port.apply('friend', e, port.now() - 850), fire))
  await b.waitForFunction(() => game.toys.active.some((q) => q.id === 'sakura' && q.age >= 0.85 && !q.solid))
  assert.deepEqual(await b.evaluate(() => published), [])
  assert.ok(await b.evaluate(() => port.remove('friend')))
  assert.deepEqual(await b.evaluate(() => port.peers()), [])
  await a.evaluate(() => {
    const p = port.catalog().seats.find((s) => s.key === 'seat0-0/0')
    game.teleport(p.x, p.z + 0.68, p.angle, 0, 0.16)
    window.deferred = []
    window.off = port.handle('sit', (_, finish) => {
      deferred.push(finish)
    })
  })
  await frame(a)
  assert.ok(await a.evaluate(() => port.requestSeat('seat0-0/0')))
  await a.keyboard.down('w')
  await frame(a)
  await a.keyboard.up('w')
  assert.equal(await a.evaluate(() => deferred[0].accept()), false)
  assert.equal(await a.evaluate(() => port.readSelf().seat), null)
  await a.evaluate(() => {
    off()
    window.resume = port.suspendInput()
  })
  assert.equal(await a.evaluate(() => port.wave()), false)
  await a.evaluate(() => resume())
  assert.ok(await a.evaluate(() => port.wave()))
  console.log('PASS 走开后拒绝迟到的入座回执，暂停和恢复输入不重复执行动作')
  assert.deepEqual(errors.flat(), [])
  console.log('PASS 玩家雪球碰撞区分投掷者，补算迟到的礼花，不重复结算或回发')
} finally {
  await browser?.close()
  await server.close()
}
