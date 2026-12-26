import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'

const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5231, hmr: false },
  logLevel: 'error',
})
await server.listen()
const url = server.resolvedUrls.local[0]
let browser
try {
  browser = await launch()
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(p)
  const key = (k) => p.keyboard.press(k)
  const click = (id) => p.click('#' + id)
  const ready = () => p.waitForFunction(() => window.game?.sources.size === 5)
  const snap = async (name) => p.screenshot({ path: output + 'camera-' + name + '.jpg', quality: 93 })
  const photoCount = async (n) => {
    await p.waitForFunction((n) => document.getElementById('photo-count').textContent === n + ' / ' + n, n)
    await p.waitForFunction(() => document.getElementById('photo').naturalWidth > 260)
  }
  const download = async (name) => {
    const pending = p.waitForEvent('download')
    await click('download-photo')
    const file = await pending
    assert.match(file.suggestedFilename(), /芙芙的跨年夜-.*\.png$/)
    const path = output + 'capture-' + name + '.png'
    await file.saveAs(path)
    const bytes = await readFile(path)
    assert.equal(bytes.readUInt32BE(0), 0x89504e47)
    const dimensions = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
    assert.deepEqual(dimensions, await p.evaluate(() => captureSizes.at(-1)))
    assert.ok(bytes.byteLength > 40000)
    console.log('PNG', name, dimensions, bytes.length)
  }
  await p.goto(url)
  await ready()
  await key('y')
  await key('ArrowRight')
  await key('Enter')
  await p.evaluate(() => {
    game.clock.set(Date.parse('2026-12-31T18:21:45+08:00'), Date.now())
    // Inspect the scene at the moment it is drawn, before PNG encoding.
    const render = game.renderer.render.bind(game.renderer)
    window.framesSaved = []
    window.captureSizes = []
    game.renderer.render = (scene, cam) => {
      if (game.takingPhoto && scene === game.scene && cam === game.camera) {
        captureSizes.push([game.renderer.domElement.width, game.renderer.domElement.height])
        framesSaved.push({
          hand: game.hero.hand.visible,
          tool: game.hero.toolFirst.visible,
          actor: game.hero.root.visible,
          debug: scene.children.some((c) => c.isLineSegments && c.visible),
        })
      }
      return render(scene, cam)
    }
  })
  await key('k')
  await p.waitForSelector('#photo-empty:visible')
  await snap('empty')
  await key('k')
  await key('b')
  const slots = await p
    .locator('#backpack .slot')
    .evaluateAll((nodes) => nodes.map((n) => [n.dataset.item, n.querySelector('b').textContent]))
  assert.equal(slots.length, 63)
  for (const [, quantity] of slots) assert.equal(quantity, '')
  assert.equal(slots.filter(([id]) => id === 'camera').length, 1)
  assert.equal(slots.filter(([id]) => id === 'moonbell').length, 0)
  await click('storage [data-item=camera]')
  await snap('inventory')
  await click('use-slot')
  await p.waitForSelector('#shutter:visible')
  await p.waitForFunction(() => game.pack.hand === 'camera' && game.hero.tool.visible)
  assert.equal(await p.evaluate(() => game.wardrobe.suit), 'spring')
  await key('v')
  await p.waitForFunction(() => game.hero.toolFirst.visible)
  await p.waitForTimeout(300)
  await snap('first')
  await key('F3')
  await click('wire')
  await p.waitForFunction(() => game.scene.children.some((c) => c.isLineSegments && c.visible))
  await p.focus('#world')
  await key('q')
  await p.waitForSelector('#last-shot:visible')
  await p.waitForFunction(() => game.scene.children.some((c) => c.isLineSegments && c.visible))
  assert.deepEqual(await p.evaluate(() => framesSaved[0]), {
    hand: false,
    tool: false,
    actor: false,
    debug: false,
  })
  await click('wire')
  await key('F3')
  await click('last-shot')
  await photoCount(1)
  await download('first')
  await click('continue-photo')
  await key('t')
  await p.waitForFunction(() => game.selfie && game.hero.root.visible && !game.hero.tool.visible)
  await p.waitForTimeout(460)
  await snap('selfie')
  await p.mouse.click(630, 373, { button: 'right' })
  await p.waitForSelector('#last-shot:visible')
  assert.deepEqual(await p.evaluate(() => framesSaved[1]), {
    hand: false,
    tool: false,
    actor: true,
    debug: false,
  })
  await snap('after')
  await key('k')
  await photoCount(2)
  await snap('album')
  await download('selfie')
  await key('ArrowLeft')
  await p.waitForFunction(() => document.getElementById('photo-count').innerText === '1 / 2')
  await click('remove-photo')
  assert.equal(await p.innerText('#remove-photo span'), '确认删除')
  await click('newer')
  await photoCount(2)
  assert.equal(await p.innerText('#remove-photo span'), '删除')
  await click('continue-photo')
  await key('2')
  await p.waitForFunction(() => !game.selfie && game.eyeMode && !game.hero.root.visible)
  await key('p')
  await p.waitForFunction(() => game.pack.hand === 'camera')
  await key('v')
  await p.waitForFunction(() => game.distance > 5)
  await snap('third')
  await key('q')
  await p.waitForSelector('#last-shot:visible')
  await p.reload()
  await ready()
  await key('k')
  await photoCount(3)
  await click('remove-photo')
  await click('remove-photo')
  await photoCount(2)
  await key('k')
  await p.reload()
  await ready()
  await key('k')
  await photoCount(2)
  await key('k')
  if (!(await p.evaluate(() => game.pack.hand === 'camera'))) await key('p')
  await p.waitForFunction(() => game.pack.hand === 'camera')
  await p.evaluate(() => {
    const canvas = document.getElementById('world')
    canvas.toBlob = (callback) => {
      delete canvas.toBlob
      callback(null)
    }
  })
  await key('q')
  await p.waitForFunction(() => document.getElementById('tip').innerText.includes('未能拍下'))
  await key('q')
  await p.waitForSelector('#last-shot:visible')
  await key('k')
  await photoCount(3)
  await key('x')
  // The album can open before another animation frame, especially at 30 fps.
  // Hold the encoder to check that the previous photo is not actionable.
  await p.evaluate(() => {
    const canvas = document.getElementById('world')
    const toBlob = canvas.toBlob.bind(canvas)
    canvas.toBlob = (callback, ...args) => {
      delete canvas.toBlob
      const gate = new Promise((resolve) => (window.releaseShot = resolve))
      toBlob((blob) => gate.then(() => callback(blob)), ...args)
    }
    document.getElementById('shutter').click()
    document.getElementById('pictures').click()
  })
  await p.waitForSelector('#photo-page:visible')
  assert.match(await p.innerText('#photo-message'), /正在保存新照片/)
  assert.equal(await p.isVisible('#photo-sheet'), false)
  assert.equal(await p.isEnabled('#remove-photo'), false)
  await p.evaluate(() => window.releaseShot())
  await photoCount(4)
  assert.equal(await p.isEnabled('#remove-photo'), true)
  await key('x')
  await p.evaluate(() => {
    document.getElementById('shutter').click()
    document.getElementById('menu').click()
  })
  await p.waitForSelector('#options:visible')
  await key('x')
  await key('k')
  await photoCount(5)
  await key('x')
  await p.evaluate(() => {
    const canvas = document.getElementById('world')
    canvas.toBlob = (callback) => {
      delete canvas.toBlob
      callback(null)
    }
    document.getElementById('shutter').click()
    document.getElementById('pictures').click()
  })
  await photoCount(5)
  assert.match(await p.innerText('#photo-message'), /未能拍下新照片/)
  assert.equal(await p.isEnabled('#download-photo'), true)
  await key('x')
  const pause = await p.evaluate(() => {
    const before = game.time
    document.getElementById('shutter').click()
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    try {
      document.dispatchEvent(new Event('visibilitychange'))
      return { elapsed: game.time - before, pending: game.takingPhoto }
    } finally {
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    }
  })
  assert.deepEqual(pause, { elapsed: 0, pending: false })
  await key('k')
  await photoCount(6)
  console.log('PASS 快门后同一帧打开相册、设置或暂停，保存过程中不显示上一张，失败后可读回旧图')
  assert.deepEqual(errors, [])
  await p.close()
  console.log('PASS 衣橱穿搭、相机手持、第一人称去手臂和线框、自拍、相册持久化和二次确认删除')

  const tablet = await browser.newPage({
    viewport: { width: 1024, height: 768 },
    isMobile: true,
    hasTouch: true,
  })
  const warnings = watch(tablet)
  await tablet.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new Error('Storage unavailable')
      },
    })
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage unavailable')
      },
    })
  })
  await tablet.goto(url)
  await tablet.waitForFunction(() => window.game?.sources.size === 5)
  await tablet.tap('#dress-up')
  await tablet.tap('#ensemble-list [data-choice="cocoa"]')
  await tablet.tap('[data-page=studio]')
  await tablet.tap('[data-surface=head]')
  await tablet.tap('[data-ink=brush]')
  await tablet.tap('#fabric-grid')
  await tablet.screenshot({ path: output + 'wardrobe-tablet.jpg' })
  await tablet.tap('#save-look')
  await tablet.waitForFunction(
    () =>
      game.wardrobe.look.head === 'cocoa' && Object.keys(game.wardrobe.look.designs.head.pixels).length === 1
  )
  assert.match(await tablet.innerText('#tip'), /仅本次/)
  console.log('PASS 触屏衣橱、帽饰绘制与禁用存储后的临时穿搭')
  await tablet.tap('#bag')
  await tablet.tap('#storage [data-item=camera]')
  await tablet.tap('#use-slot')
  await tablet.waitForSelector('#use:visible')
  await tablet.tap('#selfie')
  await tablet.waitForFunction(() => game.selfie && game.hero.root.visible)
  // A busy mobile renderer can withhold toBlob until after the shot times out.
  // The worker must capture the shutter frame and leave the render loop free.
  await tablet.evaluate(() => {
    document.getElementById('world').toBlob = () => {
      throw Error('Main-thread encoding was used')
    }
  })
  await tablet.tap('#use')
  await tablet.waitForSelector('#last-shot:visible')
  await tablet.screenshot({ path: output + 'camera-tablet.jpg' })
  await tablet.tap('#open-photos')
  await tablet.waitForFunction(() => document.getElementById('photo').naturalWidth > 0)
  assert.match(await tablet.innerText('#photo-message'), /仅本次/)
  const pending = tablet.waitForEvent('download')
  await tablet.tap('#download-photo')
  assert.equal(await (await pending).failure(), null)
  await tablet.tap('#remove-photo')
  await tablet.tap('#remove-photo')
  await tablet.waitForSelector('#photo-empty:visible')
  const snapshots = await tablet.evaluate(async () => {
    const { capturePNG } = await import('/src/photo-encoder.ts')
    const sample = document.createElement('canvas')
    sample.width = sample.height = 4
    const ctx = sample.getContext('2d')
    ctx.fillStyle = 'red'
    ctx.fillRect(0, 0, 4, 4)
    const first = capturePNG(sample, true)
    ctx.fillStyle = 'blue'
    ctx.fillRect(0, 0, 4, 4)
    // A platform without worker support must keep the existing PNG path.
    const original = window.Worker
    window.Worker = undefined
    const second = capturePNG(sample, true)
    window.Worker = original
    const colors = []
    for (const blob of await Promise.all([first, second])) {
      const image = await createImageBitmap(blob)
      ctx.drawImage(image, 0, 0)
      image.close()
      colors.push([...ctx.getImageData(0, 0, 1, 1).data])
    }
    return colors
  })
  assert.deepEqual(snapshots, [
    [255, 0, 0, 255],
    [0, 0, 255, 255],
  ])
  assert.deepEqual(warnings, [])
  console.log('PASS 触控自拍及浏览器禁用存储后的照片预览、下载和删除')
} finally {
  await browser?.close()
  await server.close()
}
