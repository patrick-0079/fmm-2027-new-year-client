const { app, BrowserWindow, session, ipcMain, dialog, powerMonitor, safeStorage } = require('electron')
const { join } = require('node:path')
const { mkdir, open, unlink, writeFile } = require('node:fs/promises')
const { origin, entry, gameRequest, relayHeaders, resource, png } = require('./policy.cjs')

const { createUpdater } = require('./updater.cjs')
const { repository } = app.isPackaged ? require('./release.json') : require('../app/release.json')
let update
const site = app.isPackaged ? join(__dirname, 'site') : join(__dirname, '../tmp/app')
let window
let suspended = false
let closing = false
let exporting = false
app.setAppUserModelId('org.fmm.garden2027')
app.enableSandbox()
async function saveToPictures(filename, data) {
  const folder = join(app.getPath('pictures'), '芙芙的跨年夜')
  await mkdir(folder, { recursive: true })
  // The game clock has one-second resolution. Reserve each name exclusively,
  // even if another instance is taking a photo at the same time.
  for (let n = 1; ; n++) {
    const path = join(folder, n === 1 ? filename : filename.slice(0, -4) + '-' + n + '.png')
    let file
    try {
      file = await open(path, 'wx')
    } catch (error) {
      if (error.code === 'EEXIST') continue
      throw error
    }
    try {
      await file.writeFile(data)
      await file.close()
      return
    } catch (error) {
      await file.close().catch(() => {})
      await unlink(path).catch(() => {})
      throw error
    }
  }
}
function send(value) {
  if (window && !window.isDestroyed() && !window.webContents.isDestroyed())
    window.webContents.send('garden:event', value)
}
async function system(event, command) {
  if (
    !window ||
    window.isDestroyed() ||
    event.sender !== window.webContents ||
    !event.senderFrame ||
    event.senderFrame !== window.webContents.mainFrame ||
    event.senderFrame.url !== entry
  )
    throw Error('应用窗口不可用')
  const text = command?.value
  switch (command?.action) {
    case 'updateCheck':
    case 'updateStatus':
    case 'updateDownload':
    case 'updateCancel':
    case 'updateInstall':
      return update(command)
    case 'info':
      return JSON.stringify({
        runtime: 'windows',
        version: app.getVersion(),
        fullscreen: window.isFullScreen(),
        suspended: suspended || window.isMinimized(),
      })
    case 'fullscreen': {
      const next = !window.isFullScreen()
      window.setFullScreen(next)
      return String(next)
    }
    case 'exit':
      closing = true
      setImmediate(() => app.quit())
      return 'true'
    case 'protect':
    case 'unprotect': {
      if (typeof text !== 'string' || !text || text.length > 16384 || !safeStorage.isEncryptionAvailable())
        throw Error('系统密钥不可用')
      try {
        if (command.action === 'protect')
          return (await safeStorage.encryptStringAsync(text)).toString('base64')
        return (await safeStorage.decryptStringAsync(Buffer.from(text, 'base64'))).result
      } catch {
        throw Error('无法访问本机的受保护记录')
      }
    }
    case 'photo': {
      if (exporting) return 'false'
      if (command.automatic !== undefined && typeof command.automatic !== 'boolean')
        throw Error('保存方式无效')
      const { filename, data } = png(command)
      exporting = true
      try {
        if (command.automatic) {
          try {
            await saveToPictures(filename, data)
            return 'true'
          } catch {
            throw Error('无法将照片保存到图片文件夹')
          }
        }
        const answer = await dialog.showSaveDialog(window, {
          title: '导出照片',
          defaultPath: join(app.getPath('pictures'), filename),
          filters: [{ name: 'PNG 图片', extensions: ['png'] }],
          properties: ['showOverwriteConfirmation'],
        })
        if (answer.canceled || !answer.filePath) return 'false'
        if (!/\.png$/i.test(answer.filePath)) throw Error('请选择 PNG 文件')
        await writeFile(answer.filePath, data)
        return 'true'
      } finally {
        exporting = false
      }
    }
    default:
      throw Error('不支持该操作')
  }
}
function configure(profile) {
  profile.protocol.handle('https', (request) => {
    if (new URL(request.url).origin === origin) return resource(site, request)
    const headers = relayHeaders(request)
    if (!headers || !window || window.isDestroyed() || window.webContents.getURL() !== entry)
      return new Response(null, { status: 403 })
    return profile.fetch(request, {
      bypassCustomProtocolHandlers: true,
      redirect: 'error',
      headers,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    })
  })
  profile.webRequest.onBeforeRequest((details, done) => {
    const { url, method, resourceType } = details
    const local =
      url.startsWith(origin + '/') || url.startsWith('blob:' + origin + '/') || url.startsWith('data:image/')
    const game = ['xhr', 'webSocket', 'other'].includes(resourceType) && gameRequest(url, method)
    done({ cancel: !(local || game) })
  })
  const allowed = (contents, permission) =>
    contents === window?.webContents &&
    contents?.getURL() === entry &&
    ['fullscreen', 'pointerLock', 'local-network-access', 'loopback-network'].includes(permission)
  profile.setPermissionCheckHandler((contents, permission) => allowed(contents, permission))
  profile.setPermissionRequestHandler((contents, permission, answer) => answer(allowed(contents, permission)))
  profile.on('will-download', (event) => event.preventDefault())
}
function createWindow() {
  const profile = session.fromPartition('persist:garden')
  configure(profile)
  window = new BrowserWindow({
    title: '芙芙的跨年夜',
    width: 1280,
    height: 720,
    useContentSize: true,
    minWidth: 800,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#101835',
    webPreferences: {
      session: profile,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
      devTools: !app.isPackaged,
      preload: join(__dirname, 'preload.cjs'),
    },
  })
  window.removeMenu()
  const view = window.webContents
  view.setWindowOpenHandler(() => ({ action: 'deny' }))
  view.on('will-navigate', (event, url) => {
    if (url !== entry) event.preventDefault()
  })
  view.on('will-attach-webview', (event) => event.preventDefault())
  view.on('will-redirect', (event) => event.preventDefault())
  view.on('before-input-event', (event, key) => {
    if (key.type !== 'keyDown' || key.isAutoRepeat) return
    if (key.key === 'F11') {
      event.preventDefault()
      window.setFullScreen(!window.isFullScreen())
    } else if (key.alt && key.key === 'ArrowLeft') {
      event.preventDefault()
      send('back')
    } else if (key.key === 'F5' || (key.control && key.key.toLowerCase() === 'r')) event.preventDefault()
  })
  window.on('enter-full-screen', () => send('fullscreen'))
  window.on('leave-full-screen', () => send('windowed'))
  const visibility = () => send(suspended || window.isMinimized() ? 'pause' : 'resume')
  window.on('minimize', visibility)
  window.on('restore', visibility)
  powerMonitor.on('suspend', () => {
    suspended = true
    visibility()
  })
  powerMonitor.on('resume', () => {
    suspended = false
    visibility()
  })
  let responsive = true
  window.on('unresponsive', () => {
    responsive = false
  })
  window.on('responsive', () => {
    responsive = true
  })
  window.on('close', (event) => {
    if (
      !closing &&
      responsive &&
      !view.isDestroyed() &&
      !view.isCrashed() &&
      view.getURL() === entry &&
      !view.isLoading()
    ) {
      event.preventDefault()
      send('quit')
    }
  })
  window.on('closed', () => {
    window = undefined
  })
  window.once('ready-to-show', () => window?.show())
  view.on('render-process-gone', () => {
    if (!closing) dialog.showErrorBox('芙芙的跨年夜', '游戏进程已结束，请重新打开应用。')
  })
  return window.loadURL(entry)
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.on('before-quit', () => {
    closing = true
  })
  app.on('window-all-closed', () => app.quit())
  app
    .whenReady()
    .then(() => {
      update = createUpdater({
        repository,
        version: app.getVersion(),
        folder: join(app.getPath('userData'), 'updates'),
        onLaunch: () => app.quit(),
      })
      ipcMain.handle('garden:system', system)
      return createWindow()
    })
    .catch(() => {
      closing = true
      dialog.showErrorBox('芙芙的跨年夜', '无法加载游戏，请检查应用资源是否完整。')
      app.quit()
    })
}
