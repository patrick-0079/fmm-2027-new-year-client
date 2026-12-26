// A keyboard-only walk through the game. The debug build supplies assertions
// and a keyboard-operated route to the post office. Do not focus elements,
// click controls or alter gameplay state directly from this test.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'

const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5257, hmr: false },
  logLevel: 'error',
})
let browser, p
try {
  await server.listen()
  browser = await launch()
  p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  p.setDefaultTimeout(11000)
  const errors = watch(p)
  const key = (k) => p.keyboard.press(k)
  const keys = async (...sequence) => {
    for (const k of sequence) await key(k)
  }
  const wait = (fn, arg) => p.waitForFunction(fn, arg)
  const frame = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const active = async (selector) =>
    assert.ok(await p.locator(selector + ':focus').count(), 'expected focus on ' + selector)
  const slot = async (n) => active('#backpack .slot[data-slot="' + n + '"]')
  const shot = async (name) => {
    await frame()
    await p.screenshot({ path: output + 'keyboard-' + name + '.jpg', quality: 94 })
  }
  const shown = (id) => p.waitForSelector('#' + id + ':visible')
  const closed = () => p.waitForSelector('#panel', { state: 'hidden' })
  const pressUntil = async (k, fn) => {
    await p.keyboard.down(k)
    try {
      await wait(fn)
    } finally {
      await p.keyboard.up(k)
    }
  }
  await p.goto(server.resolvedUrls.local[0])
  await p.waitForFunction(() => window.game?.worldLoaded, null, { timeout: 30000 })
  await shown('hud')
  const hud = {
    bag: 'B',
    'dress-up': 'Y',
    camera: 'V',
    menu: 'O',
    sound: 'M',
    full: 'Z',
    map: 'G',
    pictures: 'K',
    'equip-camera': 'P',
  }
  for (const [id, shortcut] of Object.entries(hud)) {
    const btn = p.locator('#' + id)
    assert.equal(await btn.innerText(), '', id)
    assert.ok((await btn.getAttribute('aria-keyshortcuts')).split(' ').includes(shortcut), id)
  }
  await shot('hud')
  await key('v')
  assert.equal(await p.evaluate(() => game.first), true)
  await key('o')
  await active('#quality [data-value="auto"]')
  await key('ArrowRight')
  await active('#quality [data-value="low"]')
  assert.equal(await p.evaluate(() => game.quality), 'low')
  await key('ArrowDown')
  await active('#fps [data-value="0"]')
  await keys('ArrowRight', 'ArrowRight')
  await active('#fps [data-value="60"]')
  await key('ArrowDown')
  await active('#particles [data-value="auto"]')
  await key('ArrowRight')
  await active('#particles [data-value="low"]')
  assert.equal(await p.evaluate(() => game.effectLevel), 2)
  await keys('ArrowLeft', 'ArrowUp', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowDown')
  await active('#sensitivity')
  const adjust = async (id) => {
    const input = p.locator('#' + id)
    const v = Number(await input.inputValue())
    await key('ArrowLeft')
    assert.ok(Number(await input.inputValue()) < v)
    await key('ArrowRight')
    assert.equal(Number(await input.inputValue()), v)
  }
  await adjust('sensitivity')
  await key('Tab')
  await active('#reduce')
  const reduced = await p.isChecked('#reduce')
  await key('Space')
  assert.equal(await p.isChecked('#reduce'), !reduced)
  await keys('Enter', 'ArrowDown')
  assert.equal(await p.isChecked('#reduce'), reduced)
  await adjust('music')
  await key('ArrowDown')
  await adjust('sfx')
  await key('ArrowDown')
  await active('#quality [data-value="low"]')
  await keys('Shift+Tab', 'Shift+Tab')
  await active('#resume')
  await keys('Tab', 'Tab')
  await active('#quality [data-value="low"]')
  await shot('settings')
  await key('Shift+/')
  await shown('key-page')
  assert.match(await p.innerText('#key-groups'), /F3/)
  assert.ok(
    await p.evaluate(() => {
      const el = document.querySelector('#panel')
      return el.scrollHeight <= el.clientHeight + 1
    }),
    'Guide clipped on 1280x720'
  )
  await shot('guide')
  await key('o')
  await shown('options')
  await keys('x', 'v')
  await closed()
  assert.equal(await p.evaluate(() => game.first), false)
  await keys('o', 'o', 'o')
  await shown('options')
  await key('x')
  await closed()
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'true')
  await key('m')
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'false')
  await keys('o', 'x', 'm')
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'true')
  await key('h')
  assert.ok(await p.isHidden('#hud'))
  await key('h')
  await shown('hud')
  await key('z')
  await wait(() => !!document.fullscreenElement)
  await keys('o', 'x', 'z')
  await wait(() => !document.fullscreenElement)
  console.log('PASS HUD 快捷键、设置焦点、方向键与读数、按键指南、视角、声音、全屏')

  await key('Backquote')
  await wait(() => document.body.classList.contains('aiming'))
  await key('Backquote')
  await wait(() => !document.pointerLockElement && !document.body.classList.contains('aiming'))
  await pressUntil('ArrowRight', () => Math.abs(game.yaw) > 0.1)
  await key('Home')
  await pressUntil('w', () => game.pos.z < 10.8)
  await pressUntil('Space', () => game.vy > 0)
  await wait(() => game.grounded)
  await p.keyboard.down('Control')
  await wait(() => game.crouching)
  await p.keyboard.up('Control')
  await wait(() => !game.crouching)
  await key('c')
  await wait(() => game.crouching)
  await keys('c', 'f')
  await wait(() => game.emote?.kind === 'wave')
  await keys('7', 'q')
  assert.equal(await p.evaluate(() => game.lamp), true)
  await keys('q', ']')
  assert.equal(await p.evaluate(() => game.pack.hand), 'snowball')
  await key('[')
  assert.equal(await p.evaluate(() => game.pack.hand), 'lantern')
  await keys('1', 'Home', 'f')
  assert.equal(await p.locator('#preview, #show').count(), 0)
  assert.equal(await p.evaluate(() => game.toys.active.length), 0)
  console.log('PASS 键盘锁定、环顾、移动、跳跃、蹲姿、挥手、使用物品、快捷栏和 F 键不触发烟花')

  await key('b')
  await slot(0)
  await keys('Home', 'ArrowRight')
  await slot(10)
  await frame()
  const portrait = () => p.locator('#doll').evaluate((c) => c.toDataURL())
  const original = await portrait()
  await key('d')
  await frame()
  assert.ok((await portrait()) !== original)
  await keys('a', 'y', 'ArrowRight', 'Enter')
  await shown('backpack')
  await slot(10)
  await keys('Space', 'y', 'x')
  await shown('backpack')
  await slot(10)
  assert(await p.isHidden('#bag-status'))
  await keys('Home', 'ArrowRight')
  assert.equal(await p.evaluate(() => game.wardrobe.suit), 'spring')
  await shot('bag')
  const contents = () => p.evaluate(() => game.pack.slots)
  const before = await contents()
  await keys('Space', 'ArrowLeft', 'x')
  await slot(10)
  assert.deepEqual(await contents(), before)
  await keys('Space', 'ArrowRight', 'Space')
  assert.equal((await contents())[11], 'willow')
  assert.equal((await contents())[10], 'frost')
  await key('9')
  await slot(8)
  assert.equal((await contents())[8], 'willow')
  await key('Shift+Enter')
  await slot(11)
  assert.equal((await contents())[11], 'willow')
  await keys('y', 'ArrowRight', 'Enter')
  await shown('backpack')
  assert.equal(await p.evaluate(() => game.wardrobe.suit), 'bunny')
  await keys('Home', 'ArrowUp')
  await slot(0)
  await keys('End', 'ArrowDown')
  await slot(17)
  await key('ArrowLeft')
  await slot(16)
  await key('ArrowLeft')
  await slot(15)
  await key('Tab')
  await active('#move-slot')
  await key('Shift+Tab')
  await slot(15)
  await key('i')
  await shown('backpack')
  await key('b')
  await closed()
  await keys('i', 'j', 'l', 'n')
  await closed()
  await key('b')
  await shown('backpack')
  await key('b')
  await closed()
  await keys('l', 'g')
  await shown('map-page')
  await key('x')
  await closed()
  assert.equal(await p.locator('#journal,#bell').count(), 0)
  console.log('PASS 背包转向、换装、拿取、取消、交换、快速转移和地图')
  await keys('p', 't')
  await wait(() => game.selfie && game.hero.root.visible)
  await key('q')
  await shown('last-shot')
  const first = await p.getAttribute('#last-shot img', 'src')
  await key('t')
  await frame()
  await key('q')
  await wait((src) => {
    const el = document.querySelector('#last-shot img')
    return el.src && el.src !== src
  }, first)
  await key('k')
  const photo = async (label) =>
    wait(
      (label) =>
        document.querySelector('#photo-count').innerText === label &&
        document.querySelector('#photo').naturalWidth > 0 &&
        !document.querySelector('#download-photo').disabled,
      label
    )
  await photo('2 / 2')
  await key('ArrowLeft')
  await photo('1 / 2')
  await key('ArrowRight')
  await photo('2 / 2')
  const downloading = p.waitForEvent('download')
  await key('s')
  const file = await downloading
  assert.match(file.suggestedFilename(), /\.png$/)
  assert.equal(await file.failure(), null)
  await p.keyboard.down('Delete')
  await p.keyboard.down('Delete')
  await p.keyboard.up('Delete')
  assert.match(await p.innerText('#remove-photo'), /确认删除/)
  await key('ArrowLeft')
  await photo('1 / 2')
  assert.doesNotMatch(await p.innerText('#remove-photo'), /确认删除/)
  await keys('Delete', 'Delete')
  await photo('1 / 1')
  await key('p')
  await closed()
  await key('1')
  await wait(() => !game.selfie)
  console.log('PASS 键盘取景、自拍、翻看、下载、长按保护与二次确认删除')

  await key('F3')
  await active('#swap')
  await keys('Tab', 'Tab', 'Tab')
  await active('#marker')
  const index = await p
    .locator('#marker')
    .evaluate((select) => Array.from(select.options).findIndex((o) => o.text === '新年邮局'))
  assert.ok(index > 0)
  await key('Home')
  for (let i = 0; i < index; i++) await key('ArrowDown')
  assert.equal(Number(await p.inputValue('#marker')), index)
  await keys('Tab', 'Enter', 'F3')
  await wait(() => game.near()?.id === 'post')
  await key('e')
  await active('#wish-text')
  await key('Control+a')
  const message = 'BFGJK 123/?'
  await p.keyboard.type(message)
  await p.keyboard.insertText(' 元旦快乐')
  assert.equal(await p.inputValue('#wish-text'), message + ' 元旦快乐')
  await key('Tab')
  await active('#choose-stamp [aria-pressed=true]')
  await key('ArrowRight')
  assert.equal(await p.getAttribute('#stationery', 'data-stamp'), '1')
  await key('4')
  assert.equal(await p.getAttribute('#stationery', 'data-stamp'), '3')
  await shot('postcard')
  const postcardViewport = p.viewportSize()
  for (const [width, height] of [
    [800, 480],
    [568, 320],
  ]) {
    await p.setViewportSize({ width, height })
    await active('#choose-stamp [aria-pressed=true]')
    const overflow = await p.locator('#panel').evaluate((el) => el.scrollHeight - el.clientHeight)
    assert(overflow <= 2, 'postcard submit button should be visible at ' + width + '×' + height)
  }
  await p.setViewportSize(postcardViewport)
  await key('Control+Enter')
  await closed()
  await shown('speech')
  await key('x')
  await p.click('#open-card')
  await shown('card-close')
  assert.equal(await p.inputValue('#wish-text'), message + ' 元旦快乐')
  assert.equal(await p.getAttribute('#stationery', 'data-stamp'), '3')
  await key('x')
  await closed()
  console.log('PASS 调试定位、E 互动、贺卡文字输入、选邮票、投递和重读')
  await key('Home')
  for (const [width, height] of [
    [1920, 1080],
    [1366, 768],
    [1024, 768],
    [960, 540],
    [800, 600],
    [768, 576],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await key('v')
    await frame()
    const collisions = await p.evaluate(() => {
      const buttons = Array.from(
        document.querySelectorAll('#hud header button,#hud-tools button,#bell,#notice,#tip')
      ).filter((el) => el.getClientRects().length)
      const conflicts = []
      for (const [i, el] of buttons.entries()) {
        const a = el.getBoundingClientRect()
        if (a.x < 0 || a.right > innerWidth) conflicts.push(el.id)
        for (const other of buttons.slice(i + 1)) {
          const b = other.getBoundingClientRect()
          if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
            conflicts.push([el.id, other.id])
        }
      }
      return conflicts
    })
    assert.deepEqual(collisions, [], 'overlap at ' + width + 'x' + height)
    for (const [k, id] of [
      ['o', 'options'],
      ['/', 'key-page'],
      ['b', 'backpack'],
      ['y', 'wardrobe'],
      ['g', 'map-page'],
    ]) {
      await key(k)
      await shown(id)
      const bounds = await p.locator('#panel').evaluate((el) => {
        const f = document.activeElement.getBoundingClientRect(),
          d = el.getBoundingClientRect()
        return [el.scrollWidth - el.clientWidth, f.top >= d.top && f.bottom <= d.bottom]
      })
      assert.deepEqual(bounds, [0, true], id + ' at ' + width + 'x' + height)
      await key('x')
    }
  }
  console.log('PASS 7 种窗口下的按钮位置、面板宽度与键盘焦点')
  assert.deepEqual(errors, [])
} catch (e) {
  if (p && !p.isClosed()) {
    console.log(
      await p.evaluate(() => [
        document.querySelector('#panel-title')?.innerText,
        document.activeElement?.outerHTML.slice(0, 175),
        window.game?.near()?.id,
        document.querySelector('#tip')?.innerText,
      ])
    )
    await p.screenshot({ path: output + 'keyboard-failure.jpg' })
  }
  throw e
} finally {
  await browser?.close()
  await server.close()
}
