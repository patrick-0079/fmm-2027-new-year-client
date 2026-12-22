import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { launch, watch, output } from './browser-support.mjs'

const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5256, hmr: false },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await launch()
  const errors = []
  async function enter() {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    p.setDefaultTimeout(12000)
    errors.push(watch(p))
    await p.addInitScript(() =>
      addEventListener('fmm:ready', ({ detail }) => {
        window.port = detail
        window.outbox = []
        port.on('own', (e) => outbox.push(e))
      })
    )
    await p.goto(server.resolvedUrls.local[0])
    await p.waitForFunction(() => window.game?.sources.size === 5)
    await p.waitForSelector('#hud:visible')
    await p.evaluate(() => {
      game.clock.set(Date.parse('2026-12-31T22:29:00+08:00'), Date.now())
      game.clock.pause(true, Date.now())
      game.first = true
      outbox.length = 0
    })
    return p
  }
  const p = await enter()
  const frame = (page) =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const shot = async (name) => p.screenshot({ path: output + name + '.jpg', quality: 94 })
  const press = (k) => p.keyboard.press(k)
  const equip = async (id, pitch = -0.248, yaw = 0) => {
    await p.evaluate(
      ([id, pitch, yaw]) => {
        game.pack.equip(id)
        game.yaw = yaw
        game.pitch = pitch
      },
      [id, pitch, yaw]
    )
    await p.waitForFunction((key) => game.pack.hand === key, id)
    await frame(p)
  }
  const first = async () =>
    p.evaluate(() => {
      game.home()
      game.first = true
      outbox.length = 0
    })
  const q = await enter()
  await q.evaluate(() => {
    port.setPeer('friend', { visible: true })
    outbox.length = 0
  })
  const relay = async (type) => {
    const event = await p.evaluate((type) => outbox.splice(0).find((e) => e.type === type), type)
    assert.ok(event, type)
    assert.ok(await q.evaluate((e) => port.apply('friend', e, port.now() - 64), event))
    return event
  }
  await equip('crackers', 0.32)
  await p.waitForFunction(() => game.toys.site?.clear)
  assert.match(await p.locator('#mount-hint').innerText(), /下方/)
  await shot('strand-guide')
  await press('q')
  const flight = (await relay('launch')).flight
  assert.equal(flight.mount, 'ceiling')
  for (const page of [p, q]) {
    await page.waitForFunction(() => game.toys.active[0]?.waiting)
    assert.equal(await page.evaluate(() => game.toys.active[0].age), 0)
  }
  await p.waitForFunction(() => document.getElementById('mount-hint').hidden)
  assert.match(await p.locator('#action').innerText(), /点燃/)
  await shot('strand-hanging')
  await p.evaluate(() => {
    window.off = port.handle('tend', (m, finish) => {
      window.pending = finish
    })
  })
  await press('e')
  assert.ok(await p.evaluate(() => game.toys.active[0].waiting && pending.cancel()))
  await press('e')
  assert.deepEqual(await p.evaluate(() => [pending.accept(), pending.accept()]), [true, false])
  await p.evaluate(() => off())
  const tend = await relay('tend')
  assert.deepEqual(tend.pos, flight.pos)
  assert.equal(tend.seed, flight.seed)
  for (const page of [p, q]) await page.waitForFunction(() => game.toys.active[0]?.stage >= 2)
  await shot('strand-lit')
  assert.deepEqual(await q.evaluate(() => outbox.filter((q) => ['launch', 'tend'].includes(q.type))), [])
  assert.ok(await q.evaluate(() => game.toys.active[0].remote))
  for (const page of [p, q]) {
    await page.evaluate(() => {
      game.toys.active[0].age = 5.61
    })
    await page.waitForFunction(() => !game.toys.active.length && !game.toys.blocks.length)
  }
  console.log('PASS 双端檐下挂鞭、取消、延迟确认、点火去重、收尾及碰撞释放')
  await first()
  await equip('rattler', 0.705, Math.PI)
  await p.waitForFunction(() => game.toys.site?.clear)
  await press('Backquote')
  await p.waitForFunction(() => document.body.classList.contains('aiming'))
  await p.mouse.click(640, 360, { button: 'right' })
  await p.waitForFunction(() => game.toys.active[0]?.mount === 'wall')
  await p.mouse.click(640, 360)
  await p.waitForFunction(() => game.toys.active[0]?.stage > 0)
  assert.deepEqual(
    await p.evaluate(() => outbox.filter((e) => e.type === 'launch' || e.type === 'tend').map((q) => q.type)),
    ['launch', 'tend']
  )
  await press('Backquote')
  await first()
  await equip('plumfire', -0.382)
  await press('q')
  await p.waitForFunction(() => game.toys.active[0]?.stage > 0)
  assert.equal(await p.evaluate(() => game.toys.active[0].mount), undefined)
  await first()
  await p.evaluate(() => {
    game.teleport(-3.12, -21.78, 0, 0.31, 5.74)
  })
  await equip('crackers', 0.31)
  await p.waitForFunction(() => game.toys.site?.clear)
  await press('q')
  await p.waitForFunction(() => game.toys.active[0]?.waiting)
  assert.ok(await p.evaluate(() => game.toys.active[0].floor >= 5.65))
  await first()
  console.log('PASS 右键挂墙、左键点燃、Q 平铺梅花炮、楼上挂鞭碎纸落在本层')
  await equip('milkfrog')
  await press('q')
  await p.waitForFunction(() => game.toys.active[0]?.id === 'milkfrog')
  await press('e')
  assert.ok(await p.evaluate(() => game.toys.active[0].response.sang))
  await p.waitForFunction(() => game.toys.active[0].age > 1.45)
  await shot('frog-sings')
  await first()
  await equip('pawprint')
  await press('q')
  await p.waitForFunction(() => game.toys.active[0]?.age > 0.34)
  const pitch = await p.evaluate(() => {
    const q = game.toys.active[0]
    return Math.atan2(q.pos.y + 0.33 - game.camera.position.y, game.pos.z - q.pos.z)
  })
  await equip('foxwand', pitch)
  await press('q')
  await p.waitForFunction(() => game.toys.active[0]?.response.taps === 3)
  await shot('paws-lit')
  await first()
  await equip('skywriter', 0.416)
  for (const [i, [pitch, yaw]] of [
    [0.416, 0.22],
    [0.719, 0.172],
    [0.732, -0.137],
    [0.394, -0.234],
  ].entries()) {
    await p.evaluate(
      ([a, b]) => {
        game.pitch = a
        game.yaw = b
      },
      [pitch, yaw]
    )
    await frame(p)
    await press('q')
    await p.waitForFunction((i) => game.toys.active[i]?.stroke?.index === i, i)
  }
  assert.ok(await p.evaluate(() => game.toys.active.every((q) => q.stroke.end !== undefined)))
  await p.evaluate(() => {
    game.yaw = 0
    game.pitch = 0.553
  })
  await p.waitForFunction(() => game.toys.active[3]?.age > 0.423)
  await shot('joined-stars')
  console.log('PASS 奶蛙唱歌、小狐追星点亮梅花爪印、四发织星笔闭合')

  await first()
  await equip('koi')
  await press('q')
  const change = await relay('use')
  assert.equal(change.carry.lampStyle, 'koi')
  assert.equal(await q.evaluate(() => port.readPeer('friend').carry.lampStyle), 'koi')
  await equip('sparkler')
  await press('q')
  await p.waitForFunction(() => game.spark > 0 && game.hero.wandFirst.visible && game.details.count > 30)
  await shot('sparks-first')
  const start = await p.evaluate(() => game.hero.wand.geometry.instanceCount)
  await press('v')
  await p.evaluate(() => {
    game.spark = 3.55
  })
  await p.waitForFunction(() => game.hero.wand.visible && game.u.uWand.value.w > 0.01)
  assert.ok((await p.evaluate(() => game.hero.wand.geometry.instanceCount)) < start)
  await shot('sparks-third')
  await equip('drum')
  await press('q')
  await equip('sticks')
  await press('q')
  assert.deepEqual(await p.evaluate(() => outbox.filter((e) => e.type === 'use').map((e) => e.item)), [
    'sparkler',
    'drum',
    'sticks',
  ])
  assert.ok(await p.evaluate(() => game.spark === 0 && game.lamp && game.lampStyle === 'koi'))
  assert.deepEqual(errors.flat(), [])
  console.log('PASS 远端还原锦鲤灯、左右手独立、双视角仙女棒烧短与熄灭、拨浪鼓和签筒')
} finally {
  await browser?.close()
  await server.close()
}
