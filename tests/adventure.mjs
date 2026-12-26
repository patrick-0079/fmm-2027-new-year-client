import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'
import { loadWorld, survey } from './routes.mjs'
import { secrets } from '../src/inventory.ts'
import { suits } from '../src/wardrobe.ts'
import { FLOOR, LOFT, THIRD, TOWER } from '../src/rules.ts'
import { arrival } from '../src/wild.ts'

const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5214, hmr: false },
  logLevel: 'error',
})
await server.listen()
const url = server.resolvedUrls.local[0]
let browser, p
try {
  const { paths } = survey(loadWorld())
  browser = await launch()
  p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(p)
  p.setDefaultTimeout(8500)
  const key = (k) => p.keyboard.press(k)
  const click = (id) => p.click('#' + id)
  const wait = (f, arg = null, timeout = 8500) => p.waitForFunction(f, arg, { timeout })
  const ready = () => wait(() => window.game?.worldLoaded, null, 25000)
  const select = (i) => key(String(i))
  const react = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const walk = async (code, test) => {
    await p.keyboard.down(code)
    try {
      await wait(test, null, 12800)
    } finally {
      await p.keyboard.up(code)
    }
    await wait(() => game.speed < 0.07)
  }
  const warp = async (label) => {
    await key('F3')
    await p.selectOption('#marker', { label })
    await click('warp')
    await key('F3')
    await react()
  }
  const visit = async (name) => {
    assert.ok(paths.has(name))
    await p.evaluate(({ x, y, z, yaw }) => game.teleport(x, z, yaw, -0.12, y), paths.get(name))
    await wait((id) => game.near()?.id === id, name)
    await key('e')
    await react()
  }
  const waitWorld = (away) =>
    wait(
      (flag) => game.away === flag && !document.getElementById('crossfade').classList.contains('active'),
      away
    )
  const take = async (name) => {
    await react()
    await p.screenshot({ path: output + 'adventure-' + name + '.png' })
  }
  const put = async (from, to) => {
    const source = p.locator('#backpack [data-slot="' + from + '"]')
    const destination = p.locator('#backpack [data-slot="' + to + '"]')
    await source.dragTo(destination)
    await react()
  }

  await p.addInitScript(() => localStorage.setItem('fufu2027.seed', '2027'))
  await p.goto(url)
  await ready()
  await p.evaluate(() => {
    game.quality = 'low'
    game.resize()
  })
  await p.mouse.click(540, 336)
  await wait(() => audio.synth?.ctx.state === 'running')
  await wait(() => document.pointerLockElement === document.querySelector('#world'))
  // The browser may set pointerLockElement one task before it emits
  // pointerlockchange. Wait for the game's event handler to show the reticle.
  await p.waitForSelector('body.aiming #crosshair', { state: 'visible' })
  await p.mouse.move(699, 398, { steps: 4 })
  await wait(() => Math.abs(game.yaw) > 0.09 && game.pitch < -0.13)
  await wait(() => game.punch === 0)
  await p.mouse.click(670, 395)
  await wait(() => game.hero.rightArm.rotation.x < -0.78)
  await key('Backquote')
  await wait(() => !document.pointerLockElement && !document.body.classList.contains('aiming'))
  await p.mouse.click(601, 350)
  await wait(() => document.body.classList.contains('aiming'))
  await key('Backquote')
  await wait(() => !document.pointerLockElement && !document.body.classList.contains('aiming'))
  assert.equal(await p.isVisible('#panel'), false)
  await key('z')
  await wait(
    () =>
      document.fullscreenElement && document.querySelector('#full').getAttribute('aria-pressed') === 'true'
  )
  await click('full')
  await wait(() => !document.fullscreenElement)
  await p.keyboard.down('Control')
  await wait(() => game.crouching)
  await p.keyboard.up('Control')
  await wait(() => !game.crouching)
  await key('c')
  await wait(() => game.crouching && game.crouchBlend > 0.95)
  assert.ok(await p.isVisible('#stance'))
  await key('c')
  await wait(() => !game.crouching)
  await key('c')
  await wait(() => game.crouching)
  await key('c')
  await wait(() => !game.crouching)
  await key('Space')
  await wait(() => game.pos.y > 1.345)
  await wait(() => game.grounded)
  await key('F3')
  await select(2)
  await p.evaluate(() => game.home())
  const qty = '#belt [data-item="sakura"] b'
  assert.equal(await p.innerText(qty), '')
  assert.equal(await p.locator('#free-pyro').count(), 0)
  await key('q')
  await wait(() => game.toys.active[0]?.id === 'sakura')
  assert.equal(await p.innerText(qty), '')
  await click('trial')
  await waitWorld(true)
  await wait(() => !document.getElementById('field-lookup').hidden)
  assert.equal(await p.innerText(qty), '')
  await select(6)
  await key('q')
  await wait(() => game.spark > 0)
  await select(1)
  const seenJellies = new Set()
  for (const prefix of ['benchcamp', 'wreath', 'echo', 'lamb', 'jelly', 'jelly', 'jelly']) {
    await p.selectOption('#spot', prefix)
    await click('find-spot')
    await wait((v) => game.near()?.id.startsWith(v), prefix)
    if (prefix === 'benchcamp') continue
    if (prefix === 'jelly') seenJellies.add(await p.evaluate(() => game.near().id))
    await key('e')
    await react()
  }
  assert.equal(seenJellies.size, 3)
  assert.deepEqual(
    await p.evaluate(() => [
      game.pack.slots.includes('sparkler'),
      game.pack.seen.size,
      game.wardrobe.has('tide'),
      game.pack.slots.includes('shell'),
      game.wonders.voices,
    ]),
    [true, 0, false, false, 3]
  )
  await click('trial')
  await waitWorld(false)
  await wait(() => document.getElementById('field-lookup').hidden)
  assert.ok(await p.evaluate(() => !game.wreath && !game.ready && game.wonders.voices === 0))
  await key('F3')
  console.log('PASS 调试面板花海定位、无限使用、试游不写奖励和收集进度')
  await key('v')
  await wait(() => game.hero.hand.visible)
  await p.mouse.click(601, 350)
  await wait(() => game.punch > 0 && game.hero.hand.position.x < 0.261)
  await key('b')
  await wait(() => !document.pointerLockElement && document.querySelector('#panel').open)
  await wait(() =>
    document
      .querySelector('#doll')
      .getContext('2d')
      .getImageData(0, 0, 338, 442)
      .data.some((v) => v > 10)
  )
  assert.equal(await p.locator('#storage .slot:visible').count(), 90)
  assert.equal(await p.locator('#storage .slot').count(), 90)
  assert.equal(await p.locator('#hotbar .slot').count(), 9)
  console.log('PASS 鼠标锁定、移动、双视角挥手、~ 释放、全屏、跳跃、C 切换和 Ctrl 按住潜行')
  await put(1, 20)
  assert.equal(await p.evaluate(() => game.pack.slots[20]), 'sakura')
  await put(20, 1)

  assert.equal(await p.locator('#storage [data-item="forest"]').count(), 0)
  for (const name of ['forest', 'bunny', 'nova', 'spring']) {
    const before = await p.evaluate(() => game.wardrobe.suit)
    await click('bag-wardrobe')
    await p.click('#ensemble-list [data-choice="' + name + '"]')
    assert.equal(await p.evaluate(() => game.wardrobe.suit), before)
    await click('save-look')
    assert.equal(await p.evaluate(() => game.wardrobe.suit), name)
  }
  await p.locator('#storage [data-item="willow"]').hover()
  await key('1')
  await wait(() => game.pack.slots[0] === 'willow')
  await take('bag')
  await key('b')
  await select(1)
  assert.equal(await p.evaluate(() => game.pack.hand), 'willow')
  assert.equal(await p.evaluate(() => game.wardrobe.suit), 'spring')
  await p.mouse.move(468, 251)
  await p.mouse.wheel(0, 112)
  await wait(() => game.pack.selected === 1)
  await p.evaluate(() => game.home())
  await p.mouse.click(532, 281, { button: 'right' })
  await wait(() => game.toys.active[0]?.id === 'sakura')
  await p.evaluate(() => (game.pitch = 1.237))
  await wait(() => game.toys.active[0]?.stage === 2 && game.toys.active[0].age > 2.5)
  await take('sakura')
  await warp('小屋楼梯')
  await select(3)
  await key('q')
  assert.equal(await p.evaluate(() => game.toys.active.length), 0)
  assert.equal(await p.innerText('#belt [data-item="comet"] b'), '')
  await walk('w', () => game.pos.z < -33.71)
  assert.ok(await p.evaluate((y) => Math.abs(game.pos.y - y) < 0.01, FLOOR + LOFT))
  await walk('a', () => game.pos.x < 0.829)
  assert.equal(await p.evaluate(() => game.location), '小屋二楼')
  await take('loft')
  await walk('a', () => game.pos.x < -5.767)
  await walk('s', () => game.pos.z > -25.17)
  assert.ok(await p.evaluate((y) => Math.abs(game.pos.y - y) < 0.01, FLOOR + THIRD))
  assert.equal(await p.evaluate(() => game.location), '小屋三楼')
  await take('third')
  await visit('wardrobe')
  assert.ok(await p.isVisible('#wardrobe'))
  await p.click('#ensemble-list [data-choice="ember"]')
  await click('save-look')
  assert.equal(await p.evaluate(() => game.wardrobe.suit), 'ember')
  await visit('fox')
  await visit('memory')
  assert.deepEqual(await p.evaluate(() => [...game.pack.seen]), ['foxnote', 'calendar'])
  await p.reload()
  await ready()
  assert.deepEqual(await p.evaluate(() => [game.wardrobe.suit, game.pack.slots[0], game.pack.seen.size]), [
    'ember',
    'willow',
    2,
  ])
  await p.evaluate(() => {
    game.quality = 'low'
    game.resize()
  })
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'true')
  await visit('pyro')
  assert.equal(await p.innerText(qty), '')
  await visit('tailor')
  assert.ok(await p.isVisible('#wardrobe'))
  await key('y')
  console.log('PASS 99 格拖动和快捷键，试穿、穿戴、无限物品、持久化，烟花避障与三层小屋')
  await warp('钟楼大门')
  await walk('w', () => game.pos.z > 72.533)
  await walk('d', () => game.pos.x < -3.729)
  await walk('w', () => game.pos.z > 80.476)
  await walk('a', () => game.pos.x > 3.727)
  await walk('s', () => game.pos.z < 73.164)
  await walk('d', () => game.pos.x < 0.439)
  assert.ok(await p.evaluate((y) => Math.abs(game.pos.y - y) < 0.01, TOWER.deck))
  assert.equal(await p.evaluate(() => game.near()?.id), 'bell')
  await walk('w', () => game.pos.z > 73.578)
  for (let j = 0; j < 3; j++) {
    await key('e')
    await p.waitForTimeout(427)
  }
  await wait(() => game.pack.seen.has('midbell') && game.motion.state.count('bell') === 3)
  await take('bell')
  await visit('seat0-0')
  await wait(() => game.seated && game.camera.position.y > 1.02)
  await key('e')
  await visit('bed')
  await wait(() => game.seated && game.camera.position.y > 10.36)
  await p.keyboard.down('d')
  await wait(() => !game.seated)
  await p.keyboard.up('d')
  console.log('PASS 从大门步行上三段楼梯、三声钟响、坐姿镜头、互动及移动起身')
  for (const [slot, id] of [
    [4, 'fountain'],
    [5, 'crackers'],
    [8, 'snowball'],
  ]) {
    await p.evaluate(() => game.home())
    await select(slot)
    await key('q')
    await wait((id) => game.toys.active[0]?.id === id, id)
    if (slot !== 8) await wait(() => game.toys.active[0]?.stage > 0)
    await take(id)
  }
  await select(6)
  await key('q')
  await wait(() => game.spark > 0)
  await select(7)
  await key('q')
  await wait(() => game.lamp && game.spark === 0 && game.u.uLantern.value.w > 1)
  await select(8)
  await wait(() => game.hero.lamp.visible || game.hero.lampFirst.visible)
  await take('hands')
  for (const id of ['silver', 'ribbon', 'stone']) await visit(id)
  await wait(() => game.ready && game.pack.slots[8] === 'moonbell')
  await warp('小屋二楼')
  const pose = () => p.evaluate(() => [game.worldX, game.pos.y, game.worldZ, game.yaw, game.pitch])
  const saved = await pose()
  await select(9)
  await key('q')
  await waitWorld(true)
  await wait(() => game.u.uLantern.value.w > 1 && (game.hero.lamp.visible || game.hero.lampFirst.visible))
  assert.deepEqual((await pose()).slice(0, 3), [arrival.x, 0, arrival.z])
  await p.evaluate(() => game.teleport(8.5, -5.868))
  await wait(() => game.near()?.id === 'echo')
  await key('e')
  await wait(() => game.pack.slots.includes('shell'))
  const animal = async (id) => {
    await p.evaluate((id) => {
      const a = game.build.actions.find((a) => a.id === id)
      game.teleport(a.x + game.field.ox, a.z + game.field.oz + 1.49)
    }, id)
    await wait((s) => game.near()?.id === s && (!s.startsWith('lamb') || game.crouching), id)
    await key('e')
    await react()
  }
  await key('c')
  await wait(() => game.crouching)
  await animal('lamb0_0_1')
  await key('c')
  await wait(() => game.pack.seen.has('flock'))
  const jelly = await p.evaluate(() =>
    game.build.actions
      .filter((a) => a.id.startsWith('jelly'))
      .sort((a, b) => Math.hypot(a.x - 8, a.z - 8) - Math.hypot(b.x - 8, b.z - 8))
      .slice(0, 3)
      .map((a) => a.id)
  )
  for (const id of jelly) await animal(id)
  await wait(() => game.wardrobe.has('tide'))
  await key('y')
  await p.click('#ensemble-list [data-choice="tide"]')
  await click('save-look')
  assert.ok(
    await p.evaluate(
      (ids) => ids.every((id) => game.wardrobe.has(id) && !game.pack.slots.includes(id)),
      suits
    )
  )
  await p.evaluate(() => game.teleport(7.77, 11.34, 0, 0.12))
  await wait(() => game.near()?.id === 'benchcamp')
  await key('e')
  await wait(() => game.u.uAurora.value > 0.27, null, 22000)
  assert.ok(await p.evaluate(() => game.camera.position.y > 1.18))
  assert.ok(await p.evaluate((keys) => keys.every((k) => game.pack.seen.has(k)), secrets))
  await take('sky')
  assert.equal(await p.locator('#journal,#discoveries').count(), 0)
  await key('q')
  await waitWorld(false)
  assert.deepEqual(await pose(), saved)
  await key('q')
  await waitWorld(true)
  assert.deepEqual((await pose()).slice(0, 3), [arrival.x, 0, arrival.z])
  await p.reload()
  await ready()
  assert.deepEqual(
    await p.evaluate(() => [
      game.wardrobe.suit,
      game.pack.seen.size,
      game.pack.hand,
      game.pack.slots.includes('shell'),
    ]),
    ['tide', 7, 'moonbell', true]
  )
  assert.deepEqual(errors, [])
  console.log('PASS 快捷栏烟花和雪球、七个隐藏事件与全部服装、二楼出发和重复营地往返')
} catch (e) {
  if (p && !p.isClosed()) {
    console.error(
      await p.evaluate(
        () =>
          window.game && [
            game.pos.toArray(),
            game.yaw,
            game.pitch,
            game.location,
            game.near()?.id,
            game.pack?.hand,
            document.body.className,
            document.querySelector('#tip').textContent,
          ]
      )
    )
    await p.screenshot({ path: output + 'adventure-problem.png' })
  }
  throw e
} finally {
  await browser?.close()
  await server.close()
}
