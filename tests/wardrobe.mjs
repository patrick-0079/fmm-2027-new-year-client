// Run the same wardrobe actions against a local development server or the
// production site. Only the local test can arrange physical obstructions.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'
import { sites } from '../scripts/pack-policy.ts'
import { suits } from '../src/wardrobe.ts'
import { loadWorld, survey } from './routes.mjs'
import { bodyFor, seatOffset } from '../src/avatar-models.ts'

const live = process.argv.includes('--main')
let server, browser
try {
  if (!live) {
    server = await createServer({
      mode: 'debug',
      server: { host: '127.0.0.1', port: 5260, hmr: false },
      logLevel: 'error',
    })
    await server.listen()
  }
  const url = live ? sites.main + '/?debug=1' : server.resolvedUrls.local[0]
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = watch(p)
  p.setDefaultTimeout(10000)
  const keys = async (...list) => {
    for (const k of list) await p.keyboard.press(k)
  }
  const frame = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const shot = async (id) => {
    await frame()
    await p.screenshot({ path: output + (live ? 'live-' : '') + 'wardrobe-' + id + '.jpg', quality: 96 })
  }
  const choice = (part, id) => p.locator('[data-part="' + part + '"][data-choice="' + id + '"]')
  const pick = (part, id) => choice(part, id).click()
  const part = async (key, value) => {
    await pick('category', key)
    await pick(key, value)
  }
  const pressed = async (part, id) =>
    assert.equal(await choice(part, id).getAttribute('aria-pressed'), 'true')
  const stored = () => p.evaluate(() => JSON.parse(localStorage.getItem('fufu2027.inventory')))
  const canvas = () => p.locator('#wardrobe-doll').evaluate((c) => c.toDataURL())
  const visible = (id) => p.waitForSelector('#' + id + ':visible')
  const ready = async () => {
    await p.waitForSelector('#hud:visible', { timeout: 60000 })
    if (!live) await p.waitForFunction(() => window.game?.worldLoaded, null, { timeout: 40000 })
    await frame()
  }
  const response = await p.goto(url, { timeout: 60000 })
  assert.equal(response.status(), 200)
  if (live) {
    assert.equal((await response.serverAddr()).port, 443)
    assert.equal(await p.locator('#debug-open').count(), 0)
    assert.equal(await p.evaluate(() => typeof window.game), 'undefined')
  }
  await ready()
  const original = await stored()
  assert.equal(original.wardrobe.look.top, 'berry')
  assert.ok(!original.slots.some((s) => [...suits, 'clip', 'crown'].includes(s)))
  await keys('y', '6')
  const initial = await p.innerText('#look-name')
  await keys('e', 'Space', 'Delete', 'Backspace')
  await p.click('#fabric-grid', { button: 'right' })
  assert.equal(await p.innerText('#look-name'), initial)
  assert.ok(await p.isDisabled('#undo-paint'))
  assert.ok(await p.isDisabled('#reset-fabric'))
  await p.selectOption('#fabric-style', 'forest')
  assert.equal(await p.inputValue('#fabric-color'), '#449380')
  await keys('x', 'y', '6', 'Space')
  assert.ok(await p.isEnabled('#clear-paint'))
  await p.click('#clear-paint')
  assert.ok(await p.isDisabled('#clear-paint'))
  await keys('z')
  assert.ok(await p.isEnabled('#clear-paint'))
  await keys('Shift+z')
  assert.ok(await p.isDisabled('#clear-paint'))
  await keys('z')
  await p.click('#undo-paint')
  assert.ok(await p.isDisabled('#undo-paint'))
  await keys('Delete')
  assert.ok(await p.isEnabled('#redo-paint'))
  await keys('Shift+z')
  assert.ok(await p.isEnabled('#clear-paint'))
  await keys('x')
  assert.deepEqual(await stored(), original)
  console.log('PASS 空擦保留原版底色和重做记录，清除和撤销后可继续用键盘操作')

  await keys('y')
  await visible('wardrobe')
  assert.equal(await p.getAttribute('#back', 'title'), '取消试穿（X）')
  await p.waitForFunction(() => document.querySelectorAll('#ensemble-list canvas[width="208"]').length >= 11)
  assert.equal(await p.locator('#ensemble-list button:enabled').count(), 11)
  assert.ok(await choice('set', 'tide').isDisabled())
  await shot('sets')
  await pick('set', 'forest')
  await keys('ArrowDown')
  await pressed('set', 'aurora')
  await keys('ArrowDown')
  await pressed('set', 'forest')
  await keys('r')
  await pressed('set', 'berry')
  await keys('3')
  for (const part of ['top', 'bottom']) assert.equal(await choice(part, 'none').count(), 0)
  await keys('6')
  assert.equal(await p.locator('#fabric-style option[value=none]').count(), 0)
  await p.click('[data-surface=bottom]')
  assert.equal(await p.locator('#fabric-style option[value=none]').count(), 0)
  await p.click('[data-surface=shoes]')
  await p.selectOption('#fabric-style', 'none')
  assert.equal(await p.locator('#fabric-grid').getAttribute('aria-disabled'), 'true')
  assert.ok(await p.isDisabled('#fabric-pattern'))
  await keys('z')
  assert.equal(await p.inputValue('#fabric-style'), 'berry')
  await keys('x')
  assert.deepEqual(await stored(), original)
  console.log('PASS 背包移除服饰、套装方向键跳过锁定项、上衣与裤裙必选、仅穿袜子及取消试穿')

  await keys('b', 'y')
  await visible('wardrobe')
  assert.equal(await p.getAttribute('#back', 'aria-label'), '取消试穿，返回背包')
  await pick('set', 'plum')
  await keys('2')
  for (const [id, v] of Object.entries({
    style: 'braid',
    hair: 'chestnut',
    eyes: 'mint',
    face: 'wink',
    skin: 'cream',
  }))
    await pick(id, v)
  await keys('v')
  await shot('face')
  await keys('v', '1')
  await p.check('#keep-hair')
  await pick('set', 'citrus')
  await keys('2')
  await pressed('style', 'braid')
  await pressed('hair', 'chestnut')
  await pressed('face', 'wink')
  await keys('3')
  await part('top', 'plum')
  await part('bottom', 'sailor')
  await part('shoes', 'spring')
  await part('belt', 'satin')
  await part('socks', 'none')
  await pressed('socks', 'none')
  await pick('socks', 'blush')
  await frame()
  const blush = await canvas()
  await pick('socks', 'mint')
  await frame()
  assert.notEqual(await canvas(), blush)
  await keys('4')
  for (const [id, v] of Object.entries({
    head: 'plum',
    pin: 'pearl',
    neck: 'bell',
    back: 'cocoa',
    charm: 'star',
  }))
    await part(id, v)
  await shot('mix')
  await pick('category', 'crown')
  assert.ok(await choice('crown', 'wreath').isDisabled())
  await keys('5')
  await pick('model', 'mugi')
  await keys(
    'ArrowDown',
    'ArrowRight',
    'ArrowRight',
    'ArrowDown',
    'ArrowLeft',
    'ArrowDown',
    'ArrowRight',
    'ArrowDown',
    'ArrowLeft'
  )
  await shot('shape')
  const form = { model: 'mugi', stature: 102, breadth: 99, legs: 101, head: 99 }
  const expected = bodyFor(form)
  assert.deepEqual(
    await p.locator('#measurements b').allTextContents(),
    [expected.height, expected.crouch, expected.radius * 2].map((x) => x.toFixed(2))
  )
  await keys('6')
  await p.selectOption('#fabric-style', 'forest')
  await p.selectOption('#fabric-pattern', 'heart')
  const color = async (ink, index) => {
    await p.click('[data-ink=' + ink + ']')
    const swatch = p.locator('#swatches [data-rgb]').nth(index)
    await swatch.click()
    return Number(await swatch.getAttribute('data-rgb'))
  }
  const base = await color('base', 2)
  const thread = await color('thread', 0)
  const brush = await color('brush', 7)
  const grid = p.locator('#fabric-grid')
  const point = async (col, row) => {
    const r = await grid.boundingBox()
    return p.mouse.move(r.x + ((col + 0.5) * r.width) / 16, r.y + ((row + 0.5) * r.height) / 16)
  }
  const pixel = (col, row) =>
    grid.evaluate(
      (c, [x, y]) => {
        const [r, g, b] = c.getContext('2d').getImageData((x + 0.5) * 24, (y + 0.5) * 24, 1, 1).data
        return (r << 16) | (g << 8) | b
      },
      [col, row]
    )
  await point(4, 4)
  await p.mouse.down()
  await point(11, 4)
  await p.mouse.up()
  for (let i = 4; i <= 11; i++) assert.equal(await pixel(i, 4), brush)
  await keys('e', 'Space')
  assert.notEqual(await pixel(11, 4), brush)
  await keys('Control+z')
  assert.equal(await pixel(11, 4), brush)
  await keys('Shift+z')
  assert.notEqual(await pixel(11, 4), brush)
  await keys('q', 'ArrowLeft', 'Space', 'ArrowDown', 'b', 'Space', 'Shift+ArrowDown')
  assert.equal(await pixel(10, 6), brush)
  await point(0, 0)
  await keys('Shift+ArrowLeft', 'Shift+ArrowUp')
  assert.equal(await p.innerText('#cell-position'), '1 × 1')
  await keys('v')
  await shot('studio')
  await keys('v')
  await p.click('[data-surface=bottom]')
  await p.selectOption('#fabric-pattern', 'snow')
  await p.click('[data-surface=shoes]')
  await p.selectOption('#fabric-pattern', 'check')
  await p.click('[data-surface=head]')
  await p.selectOption('#fabric-pattern', 'bloom')
  await p.click('[data-surface=back]')
  assert.equal(await p.locator('#fabric-style option[value=berry]').count(), 0)
  await p.selectOption('#fabric-pattern', 'star')
  await color('base', 14)
  await color('thread', 7)
  await keys('v')
  await shot('back')
  await keys('v')
  await keys('1')
  await p.click('#favorite-mode')
  const store = p.locator('#favorites-list>div>button:last-child').first()
  await store.click()
  await shot('favorites')
  assert.deepEqual(await stored(), original)
  await p.click('#save-look')
  await visible('backpack')
  await keys('x')
  const changed = await stored()
  assert.deepEqual(changed.slots, original.slots)
  const { look, favorites } = changed.wardrobe
  assert.deepEqual(changed.wardrobe.form, form)
  assert.deepEqual(favorites[0], look)
  assert.deepEqual(look.designs.top, {
    base,
    thread,
    pattern: 'heart',
    pixels: Object.fromEntries([68, 69, 70, 71, 72, 73, 74, 90, 106].map((k) => [k, brush])),
  })
  assert.equal(look.designs.bottom.pattern, 'snow')
  assert.equal(look.designs.shoes.pattern, 'check')
  assert.equal(look.designs.head.pattern, 'bloom')
  assert.equal(look.designs.back.pattern, 'star')
  for (const [k, v] of Object.entries({
    style: 'braid',
    hair: 'chestnut',
    face: 'wink',
    eyes: 'mint',
    skin: 'cream',
    top: 'forest',
    bottom: 'sailor',
    shoes: 'spring',
    socks: 'mint',
    belt: 'satin',
    head: 'plum',
    pin: 'pearl',
    neck: 'bell',
    back: 'cocoa',
    charm: 'star',
  }))
    assert.equal(look[k], v)
  await p.reload({ timeout: 60000 })
  await ready()
  assert.deepEqual(await stored(), changed)
  await keys('y', '5')
  await pick('model', 'fufu')
  await keys('1')
  await pick('set', 'nova')
  await p.click('#favorite-mode')
  await pick('favorite', 0)
  await keys('Enter')
  await p.waitForFunction(() => !document.querySelector('#panel').open)
  assert.deepEqual((await stored()).wardrobe.look, look)
  assert.equal((await stored()).wardrobe.form.model, 'fufu')
  console.log(
    'PASS 妆发保留、混搭配饰、单独更换袜子、体型、五个定制部位、指针连线和键盘绘制、吸色与撤销、收藏和重载'
  )
  if (!live) {
    const before = await stored()
    await p.evaluate(() => {
      game.toys.blocks.push({
        x: game.pos.x + 0.45,
        z: game.pos.z,
        w: 0.1,
        d: 1,
        c: 1,
        s: 0,
        lo: -1,
        hi: 3,
        solid: true,
        camera: false,
      })
    })
    await keys('y', '5')
    await pick('model', 'lumi')
    await visible('fitting-feedback')
    assert.ok(await p.isDisabled('#save-look'))
    await shot('blocked')
    await keys('Enter')
    assert.ok(await p.isVisible('#wardrobe'))
    assert.deepEqual(await stored(), before)
    await p.evaluate(() => game.toys.blocks.pop())
    await p.waitForSelector('#save-look:enabled')
    await keys('Enter')
    await p.waitForFunction(() => game.body.name === '长风' && !document.querySelector('#panel').open)
    await keys('v')
    await p.waitForFunction(() => game.eyeMode && game.hero.hand.visible && !game.hero.root.visible)
    assert.ok(await p.evaluate(() => Math.abs(game.camera.position.y - game.pos.y - game.body.eye) < 0.005))
    await p.keyboard.press('c')
    await p.waitForFunction(() => game.crouchBlend > 0.995)
    assert.ok(
      await p.evaluate(() => Math.abs(game.camera.position.y - game.pos.y - game.body.crouchEye) < 0.005)
    )
    await p.keyboard.press('c')
    await p.waitForFunction(() => game.crouchBlend < 0.001)
    await keys('v', 'F3')
    await p.waitForFunction(() => document.querySelector('#stats')?.textContent.includes('长风'))
    await p.check('#wire')
    await p.waitForFunction(() => game.scene.getObjectByName('player-hull')?.visible)
    assert.ok(
      await p.evaluate(() => {
        const [shell, line] = game.scene.getObjectByName('player-hull').children
        return (
          shell.scale.y === game.body.height &&
          shell.scale.x === game.body.radius &&
          Math.abs(
            line.position.y - (game.body.eye + (game.body.crouchEye - game.body.eye) * game.crouchBlend)
          ) < 1e-6
        )
      })
    )
    await keys('F3')
    assert.ok(await p.evaluate(() => !game.scene.getObjectByName('player-hull')?.visible))
    const { paths } = survey(loadWorld(), 0.2, bodyFor((await stored()).wardrobe.form))
    await p.evaluate(({ x, y, z, yaw }) => game.teleport(x, z, yaw, -0.12, y), paths.get('seat0-0'))
    await p.waitForFunction(() => game.near()?.id === 'seat0-0')
    await keys('e')
    await p.waitForFunction(() => game.seated)
    await keys('y', '5')
    await pick('model', 'mugi')
    await keys('Enter')
    await p.waitForFunction(
      () => game.seated && game.body.name === '雪芽' && game.hero.root.getObjectByName('lap')?.visible
    )
    assert.ok(
      await p.evaluate(
        (offset) => Math.abs(game.seated.y - game.pos.y - offset) < 0.0001,
        seatOffset(bodyFor((await stored()).wardrobe.form))
      )
    )
    await keys('e')
    await p.waitForFunction(() => !game.seated && !game.hero.root.getObjectByName('lap').visible)
    console.log('PASS 受阻换体型无副作用、临时障碍清除后恢复、第一人称眼高、蹲姿、调试碰撞显示和坐姿换装')
    await keys('y')
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1280, 720],
      [1024, 768],
      [960, 540],
      [800, 600],
      [768, 450],
    ]) {
      await p.setViewportSize({ width, height })
      for (const key of '123456') {
        await keys(key)
        const bounds = await p.evaluate(() => {
          const panel = document.querySelector('#panel'),
            body = document.querySelector('#closet-options'),
            page = document.querySelector('.closet-page:not([hidden])')
          const r = (el) => el.getBoundingClientRect()
          const bad = [...page.querySelectorAll('button,select')].filter(
            (el) =>
              el.getClientRects().length &&
              (r(el).right > r(body).right + 1 || r(el).bottom > r(body).bottom + 1)
          )
          return [
            panel.scrollWidth - panel.clientWidth,
            panel.scrollHeight - panel.clientHeight,
            page.scrollHeight - page.clientHeight,
            bad.map((b) => b.id || b.title),
          ]
        })
        assert.deepEqual(bounds, [0, 0, 0, []], width + '×' + height + ' / ' + key)
      }
    }
    console.log('PASS 7 种显示尺寸共 42 个分页布局')
  }
  assert.deepEqual(errors, [])
  console.log('PASS', live ? '正式站' : '本机', url)
} finally {
  await browser?.close()
  await server?.close()
}
