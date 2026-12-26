import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch } from './browser-support.mjs'

const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4698, strictPort: true, watch: null, hmr: false },
})
const full = { antialias: true, alpha: false, powerPreference: 'high-performance' }
const light = { antialias: false, alpha: false, powerPreference: 'default' }
let browser
try {
  await server.listen()
  const url = server.resolvedUrls.local[0]
  browser = await launch()

  async function visit(native, failures, run, leaveEarly = false) {
    const page = await browser.newPage({ viewport: { width: 920, height: 570 } })
    const errors = watch(page)
    await page.route('**/*', (route) => {
      const target = new URL(route.request().url())
      if (target.origin !== new URL(url).origin) return route.abort()
      if (native && target.pathname === '/src/main.ts') {
        return route.fulfill({
          contentType: 'text/javascript',
          body: [
            'import {installHost} from "/src/host.ts"',
            'installHost({native:true, scope:"test_gl"})',
            'if (!sessionStorage.getItem("left")) import("/src/start.ts").then(({boot}) => boot())',
          ].join('\n'),
        })
      }
      return route.continue()
    })
    await page.addInitScript(
      ({ failures, leaveEarly }) => {
        window.attempts = []
        window.started = 0
        addEventListener('fmm:ready', () => window.started++)
        const get = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          if (this.id !== 'world' || type !== 'webgl2' || window.granted) return get.call(this, type, ...args)
          const n = window.attempts.push({ options: args[0], at: performance.now() })
          if (leaveEarly && n === 1)
            queueMicrotask(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })))
          if (n <= failures) {
            if (n === 2) throw Error('Simulated WebView initialization failure')
            return null
          }
          return (window.granted = get.call(this, type, ...args))
        }
      },
      { failures, leaveEarly }
    )
    try {
      await page.goto(url)
      await run(page)
      assert.deepEqual(errors, [])
    } finally {
      await page.close()
    }
  }
  for (const native of [false, true]) {
    await visit(native, 99, async (page) => {
      await page.waitForSelector('#reload:focus')
      assert.equal(await page.innerText('#reload kbd'), 'Enter')
      const text = await page.innerText('#loading')
      assert.match(text, /WebGL 2/)
      assert.match(text, native ? /完全退出应用后重新打开/ : /开启浏览器硬件加速/)
      const attempts = await page.evaluate(() => window.attempts)
      assert.deepEqual(
        attempts.map((a) => a.options),
        native ? [full, light, light, light] : [full]
      )
      if (native) assert.ok(attempts.at(-1).at - attempts[0].at >= 1000)
      assert.equal(await page.evaluate(() => window.started), 0)
    })
  }
  await visit(
    true,
    1,
    async (page) => {
      await page.waitForFunction(() => window.attempts.length === 1)
      await page.waitForTimeout(300)
      assert.equal(await page.evaluate(() => window.attempts.length), 1)
      assert.ok(await page.isHidden('#reload'))
    },
    true
  )
  console.log('PASS 网页无图形设备提示、原生有界重试与重启说明、退场中止重试')

  const drawing = (page) =>
    page.waitForFunction(
      () => window.game?.renderer.info.render.triangles > 4500 && !window.granted.isContextLost()
    )
  for (const native of [false, true]) {
    await visit(native, 0, async (page) => {
      await drawing(page)
      assert.deepEqual(await page.evaluate(() => attempts.map((a) => a.options)), [full])
      const time = await page.evaluate((persisted) => {
        dispatchEvent(new PageTransitionEvent('pagehide', { persisted }))
        return game.time
      }, native)
      await page.waitForFunction((time) => game.time > time && !granted.isContextLost(), time)
      assert.ok(await page.evaluate(() => game.renderer.getContext() === granted && started === 1))
      if (native) {
        const stopped = await page.evaluate(() => {
          game.renderer.domElement.addEventListener('webglcontextlost', () => (window.lost = true))
          dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }))
          return game.time
        })
        await page.waitForFunction(() => window.lost && granted.isContextLost())
        await page.waitForTimeout(150)
        assert.ok(await page.isHidden('#boot'))
        assert.equal(await page.evaluate(() => game.time), stopped)
      }
    })
  }
  console.log('PASS 首探成功、网页离页与缓存页面保留图形设备、原生退场只停帧不报错')

  await visit(true, 2, async (page) => {
    await drawing(page)
    const state = await page.evaluate(() => ({
      options: attempts.map((a) => a.options),
      same: game.renderer.getContext() === granted,
      antialias: granted.getContextAttributes().antialias,
      power: granted.getContextAttributes().powerPreference,
      started,
    }))
    assert.deepEqual(state, {
      options: [full, light, light],
      same: true,
      antialias: false,
      power: 'default',
      started: 1,
    })
    await page.waitForFunction(() => game.worldLoaded)
    await page.evaluate(() => {
      window.extension = granted.getExtension('WEBGL_lose_context')
      extension.loseContext()
    })
    await page.waitForSelector('#reload:focus')
    assert.match(await page.innerText('#loading'), /正在等待恢复/)
    await page.waitForTimeout(230)
    await page.evaluate(() => extension.restoreContext())
    await page.waitForSelector('#boot', { state: 'hidden' })
    await drawing(page)
    await page.evaluate(() => {
      let disposed = 0
      const dispose = game.renderer.dispose.bind(game.renderer)
      game.renderer.dispose = () => {
        disposed++
        dispose()
      }
      dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
      if (disposed || granted.isContextLost()) throw Error('cached page released graphics')
      addEventListener('pagehide', (event) => {
        sessionStorage.setItem(
          'left',
          JSON.stringify({
            persisted: event.persisted,
            disposed,
            lost: granted.isContextLost(),
            boot: document.getElementById('boot').hidden,
          })
        )
      })
    })
    await page.reload()
    assert.deepEqual(await page.evaluate(() => JSON.parse(sessionStorage.getItem('left'))), {
      persisted: false,
      disposed: 1,
      lost: true,
      boot: true,
    })
  })
  console.log('PASS 原生轻量上下文复用、运行中中断恢复、真实重载只释放一次')
} finally {
  await browser?.close()
  await server.close()
}
