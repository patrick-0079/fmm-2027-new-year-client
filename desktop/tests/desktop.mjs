import { _electron as electron } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { directEnvironment, watch } from '../../tests/browser-support.mjs'
import { journey, shot, getHome, choose, takePhoto } from '../../app/tests/journey.mjs'
import version from '../../protocol/version.json' with { type: 'json' }
import { zoneKeys } from '../../src/rules.ts'

const packaged = process.argv.includes('--packaged')
const path =
  process.env.FMM_WINDOWS_DIR ||
  (packaged ? (await readFile('artifacts/windows/latest.txt', 'utf8')).trim() : '')
const executablePath = packaged
  ? join(path, 'FMM Garden.exe')
  : resolve('desktop/node_modules/electron/dist/electron.exe')
const data = await mkdtemp(join(tmpdir(), 'garden-electron-'))
const pictures = join(data, 'Pictures')
const album = join(pictures, '芙芙的跨年夜')
await mkdir(pictures)
const env = directEnvironment()
for (const key of Object.keys(env))
  if (key.startsWith('FMM_') || key === 'ELECTRON_RUN_AS_NODE') delete env[key]
const tag = packaged ? 'packaged' : 'windows'
const online = !!process.env.FMM_TEST_A
let instance, page
async function open() {
  const args = [
    '--user-data-dir=' + data,
    '--no-proxy-server',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ]
  if (!packaged) args.push(resolve('desktop'))
  instance = await electron.launch({ executablePath, args, env, timeout: 35000 })
  instance.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('不支持该操作'))
      console.error('Electron runtime error')
  })
  page = await instance.firstWindow({ timeout: 25000 })
  const destination = await instance.evaluate(({ app, dialog }, folder) => {
    app.setPath('pictures', folder)
    dialog.showSaveDialog = async () => {
      throw Error('Automatic capture opened a dialog')
    }
    return app.getPath('pictures')
  }, pictures)
  assert.equal(resolve(destination), pictures)
  page.on('pageerror', (e) => console.log('page error', e.name, e.message.slice(0, 100)))
  const errors = watch(page)
  await getHome(page)
  assert.equal(page.url(), 'https://app.fmm.invalid/index.html')
  const state = await instance.evaluate(({ app, BrowserWindow }) => {
    const view = BrowserWindow.getAllWindows()[0].webContents
    const p = view.getLastWebPreferences()
    return [app.getPath('userData'), p.contextIsolation, p.nodeIntegration, p.sandbox, app.isPackaged]
  })
  assert.equal(resolve(state[0]), resolve(data))
  assert.deepEqual(state.slice(1), [true, false, true, packaged])
  assert(await page.evaluate(() => !window.require && !window.process && !!window.fmmNative))
  assert(
    await page.evaluate(async () => {
      try {
        await window.fmmNative.request({ action: 'unknown' })
        return false
      } catch {
        return true
      }
    })
  )
  const updater = await page.evaluate(async () => {
    const command = (action) => window.fmmNative.request({ action }).then(JSON.parse)
    const status = await command('updateStatus')
    return [status.phase, (await command('updateInstall')).phase, (await command('updateDownload')).phase]
  })
  assert.deepEqual(updater, ['idle', 'idle', 'idle'])
  const roundtrip = await page.evaluate(async () => {
    const input = crypto.randomUUID()
    const sealed = await window.fmmNative.request({ action: 'protect', value: input })
    return (
      sealed !== input && (await window.fmmNative.request({ action: 'unprotect', value: sealed })) === input
    )
  })
  assert(roundtrip)
  console.log('PASS isolated profile, sandbox, IPC allowlist and system protection')
  return errors
}

async function quit() {
  await page.click('#exit-app')
  await page.waitForSelector('#welcome-confirm[open]')
  // Time the visible window separately from OS cleanup of Chromium's processes.
  // Require both, including a prompt response to the user's confirmation.
  const start = Date.now()
  const [closed, exited] = await Promise.all([
    page.waitForEvent('close', { timeout: 4000 }).then(() => Date.now() - start),
    instance.waitForEvent('close', { timeout: 60000 }).then(() => Date.now() - start),
    page.click('#confirm-yes', { noWaitAfter: true }).catch(() => {}),
  ])
  console.log('PASS confirmed exit, window and process (ms)', closed, exited)
  instance = undefined
}

async function checkLicenses() {
  const documents = [
    ['LICENSE', 'LICENSE-game.txt'],
    ['tmp/app/third-party-licenses.md', 'LICENSES-game-components.md'],
    ['public/starbay-script-OFL.txt', 'starbay-script-OFL.txt'],
    ['public/starbay-round-OFL.txt', 'starbay-round-OFL.txt'],
  ]
  const expected = []
  for (const [source, name] of documents) {
    const text = await readFile(source, 'utf8')
    assert(text.trim(), name)
    if (packaged) assert((await readFile(join(path, name), 'utf8')) === text, name)
    expected.push(text.replaceAll('\r\n', '\n').trim())
  }
  await page.click('#about-app')
  assert((await page.innerText('#welcome-about strong')).endsWith(version.protocol))
  await page.click('#welcome-about summary')
  await page.waitForFunction(
    (size) => document.querySelector('#welcome-about pre').textContent.length >= size,
    expected.join('').length
  )
  const notices = (await page.textContent('#welcome-about pre')).replaceAll('\r\n', '\n')
  expected.forEach((text, i) => assert(notices.includes(text), documents[i][1]))
  await page.click('#welcome-about button')
  console.log('PASS protocol, game and component notices, both offline font licenses')
}

function nativeBack() {
  return instance.evaluate(({ BrowserWindow }) => {
    const frame = BrowserWindow.getAllWindows()[0]
    frame.focus()
    for (const type of ['keyDown', 'keyUp'])
      frame.webContents.sendInputEvent({ type, keyCode: 'Left', modifiers: ['alt'] })
  })
}

async function checkPrompts(view) {
  if (await view.isVisible('#accept')) await view.click('#accept')
  const state = () =>
    view.evaluate(() => [
      document.querySelector('#belt [aria-pressed=true]').dataset.slot,
      document.querySelector('#sound').getAttribute('aria-pressed'),
      document.querySelector('#viewfinder').hidden,
      document.querySelector('#panel').open,
    ])
  const before = await state()
  const files = await readdir(album)
  await instance.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await view.waitForSelector('#confirm-no:focus')
  for (const key of ['p', 'q', '2', 'm']) await view.keyboard.press(key)
  assert.deepEqual(await state(), before)
  await view.click('#confirm-no')
  await view.keyboard.press('k')
  await view.waitForSelector('#photo-empty:visible')
  assert.deepEqual(await readdir(album), files)
  await view.keyboard.press('k')
  await nativeBack()
  await view.waitForSelector('#confirm-no:focus')
  assert.equal(await view.innerText('#confirm-title'), '返回启动页？')
  await view.keyboard.press('b')
  assert.deepEqual(await state(), before)
  await view.click('#confirm-no')
  await view.keyboard.press('b')
  await view.waitForSelector('#backpack')
  await view.keyboard.press('x')
  console.log('PASS native quit and Alt+Left prompts block game shortcuts and file writes')
}

async function checkWorld(view) {
  const fonts = await view.evaluate(async () => {
    await document.fonts.ready
    return Object.fromEntries([...document.fonts].map((f) => [f.family.replace(/^"|"$/g, ''), f.status]))
  })
  for (const name of ['Starbay Script', 'Starbay Round']) assert.equal(fonts[name], 'loaded', name)
  const packs = await view.evaluate(async () => (await (await fetch('./game-packs.json')).json()).packs)
  assert.deepEqual(Object.keys(packs).sort(), [...zoneKeys].sort())
  // Only the game's loader writes packs to CacheStorage, after verifying size and SHA-256.
  await view.waitForFunction(
    async (files) => {
      const all = await Promise.all((await caches.keys()).map(async (key) => (await caches.open(key)).keys()))
      const urls = new Set(all.flat().map((r) => r.url))
      return files.every((file) => urls.has(new URL('./packs/' + file, location.href).href))
    },
    Object.values(packs).map((p) => p.file),
    { polling: 350, timeout: 45000 }
  )
  const normal = await instance.evaluate(({ BrowserWindow }) => {
    const frame = BrowserWindow.getAllWindows()[0]
    const size = frame.getSize()
    frame.setSize(...frame.getMinimumSize())
    return size
  })
  async function checkPanel(name) {
    const fits = await view.locator('#panel').evaluate((panel) => {
      const rect = panel.getBoundingClientRect()
      return rect.left >= 0 && rect.right <= innerWidth && panel.scrollWidth - panel.clientWidth < 2
    })
    assert(fits, name + ' overflows the smallest window')
    await shot(view, tag + '-' + name)
  }
  await view.keyboard.press('g')
  await view.waitForSelector('#atlas-view:visible')
  await view.selectOption('#atlas-area', { label: '迎新小镇' })
  await view.selectOption('#atlas-site', { label: '相册书屋' })
  await view.waitForFunction(() => document.querySelector('#atlas-name').innerText === '相册书屋')
  await checkPanel('atlas')
  await view.keyboard.press('x')
  await view.waitForSelector('#atlas-view', { state: 'hidden' })
  await view.keyboard.press('End')
  await view.waitForSelector('#passport:visible')
  assert.equal(await view.locator('#pass-items button').count(), 3)
  await checkPanel('passport')
  await view.keyboard.press('End')
  await view.waitForSelector('#passport', { state: 'hidden' })
  await instance.evaluate(
    ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setSize(...size),
    normal
  )
  console.log('PASS two local fonts,', zoneKeys.length, 'verified world packs, atlas and passport')
}

try {
  const errors = await open()
  await checkLicenses()
  const photoPath = join(data, 'sample.png')
  await instance.evaluate(({ dialog }, path) => {
    const ask = dialog.showSaveDialog
    dialog.showSaveDialog = async () => {
      dialog.showSaveDialog = ask
      return { filePath: path, canceled: false }
    }
  }, photoPath)
  const png = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 10
    const value = canvas.toDataURL().split(',')[1]
    const saved = await window.fmmNative.request({ action: 'photo', value, name: '花园.png' })
    return saved === 'true' ? value : ''
  })
  assert(png)
  assert.equal((await readFile(photoPath)).toString('base64'), png)
  console.log('PASS system photo export to isolated temporary path')
  for (let i = 0; i < 2; i++) {
    const saved = await page.evaluate(
      (value) => window.fmmNative.request({ action: 'photo', automatic: true, value, name: '花园.png' }),
      png
    )
    assert.equal(saved, 'true')
  }
  const sameName = await readdir(album)
  assert.equal(sameName.length, 2)
  for (const name of sameName) assert.equal((await readFile(join(album, name))).toString('base64'), png)
  console.log('PASS duplicate shutter names keep both PNG files')
  await instance.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await page.waitForSelector('#welcome-confirm[open]')
  await page.click('#confirm-no')
  await page.click('#window-mode')
  await page.waitForSelector('#window-mode[aria-label="退出全屏"]')
  await instance.evaluate(({ BrowserWindow }) => {
    const frame = BrowserWindow.getAllWindows()[0]
    frame.focus()
    const view = frame.webContents
    view.sendInputEvent({ type: 'keyDown', keyCode: 'F11' })
    view.sendInputEvent({ type: 'keyUp', keyCode: 'F11' })
  })
  await page.waitForSelector('#window-mode[aria-label="进入全屏"]')
  await page.evaluate(() => {
    window.systemEvents = []
    window.fmmNative.listen((name) => window.systemEvents.push(name))
  })
  await instance.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].minimize()
  })
  await page.waitForTimeout(300)
  await instance.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].restore()
  })
  await page.waitForFunction(
    () => window.systemEvents.includes('pause') && window.systemEvents.includes('resume')
  )
  await instance.evaluate(({ powerMonitor }) => {
    powerMonitor.emit('suspend')
    powerMonitor.emit('resume')
  })
  await page.waitForFunction(
    () =>
      window.systemEvents.filter((x) => x === 'pause').length >= 2 && window.systemEvents.at(-1) === 'resume'
  )
  await journey(page, tag, {
    offlineOnly: !online,
    two: !!process.env.FMM_TEST_B,
    async onSolo(view) {
      await checkPrompts(view)
      await checkWorld(view)
      const dimensions = await takePhoto(view)
      const added = (await readdir(album)).filter((file) => !sameName.includes(file))
      assert.equal(added.length, 1)
      const image = await readFile(join(album, added[0]))
      assert.equal(image.readUInt32BE(0), 0x89504e47)
      assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], dimensions)
      console.log('PASS shutter saves one PNG in Pictures without a dialog')
    },
    back: nativeBack,
  })
  assert.deepEqual(errors, [])
  await quit()
  if (online) {
    await open()
    await choose(page, '花园')
    await choose(page, process.env.FMM_TEST_A)
    await page.waitForSelector('#room-remember:checked')
    assert((await page.inputValue('[name=password]')) === process.env.FMM_PASS_A)
    await page.click('#room-forget')
    await page.waitForSelector('#room-forget', { state: 'hidden' })
    await page.click('#room-back')
    await getHome(page)
    await quit()
    console.log('PASS encrypted record survives process restart and can be cleared')
  }
  console.log('PASS full screen, restore and exit', tag)
} catch (error) {
  if (page && !page.isClosed()) await shot(page, tag + '-failure').catch(() => {})
  throw error
} finally {
  await instance?.evaluate(({ app }) => app.exit(0)).catch(() => {})
}
