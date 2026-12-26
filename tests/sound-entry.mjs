// Verify the player's preference separately from browser autoplay permission.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch } from './browser-support.mjs'

const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4697, strictPort: true, watch: null, hmr: false },
})
let browser
try {
  await server.listen()
  const url = server.resolvedUrls.local[0]
  browser = await launch()
  async function visit(mode, run) {
    const p = await browser.newPage({ viewport: { width: 1110, height: 630 }, hasTouch: mode === 'touch' })
    const errors = watch(p)
    await p.addInitScript((mode) => {
      const Original = window.AudioContext
      window.contexts = []
      let locked = mode === 'key' || mode === 'touch'
      const allow = (e) => {
        if (e.isTrusted) locked = false
      }
      addEventListener(mode === 'touch' ? 'pointerup' : 'keydown', allow, true)
      window.AudioContext = class extends Original {
        constructor(options) {
          super(options)
          contexts.push(this)
          if (locked) void this.suspend()
        }
        resume() {
          if (locked) return Promise.reject(new DOMException('Waiting for input', 'NotAllowedError'))
          return super.resume()
        }
      }
    }, mode)
    if (mode === 'app') {
      await p.route('**/src/main.ts*', (r) =>
        r.fulfill({
          contentType: 'text/javascript',
          body: [
            'import {installHost} from "/src/host.ts"',
            'let sleeping=true, change',
            'installHost({native:true,scope:"audio_test",activity:{suspended:()=>sleeping,changed:fn=>change=fn}})',
            'window.sleeping=v=>{sleeping=v;change()}',
            'import("/src/start.ts").then(({boot})=>boot())',
          ].join('\n'),
        })
      )
    }
    const state = async (enabled) => {
      await p.waitForFunction(() => window.audio && document.getElementById('boot').hidden)
      assert.equal(await p.getAttribute('#sound', 'aria-pressed'), String(enabled))
      assert.equal(await p.getAttribute('#sound', 'aria-label'), enabled ? '关闭声音' : '开启声音')
      assert.equal(await p.getAttribute('#sound i', 'data-icon'), enabled ? 'sound' : 'mute')
      assert.equal(await p.evaluate(() => audio.enabled), enabled)
    }
    const running = () =>
      p.waitForFunction(() => audio.synth?.ctx.state === 'running' && audio.synth.ctx.currentTime > 0.12)
    try {
      await p.goto(url)
      await state(true)
      await run(p, state, running)
      assert.deepEqual(errors, [])
    } finally {
      await p.close()
    }
  }
  for (const mode of ['key', 'touch'])
    await visit(mode, async (p, state, running) => {
      await p.waitForFunction(() => contexts[0]?.state === 'suspended')
      assert.equal(await p.evaluate(() => contexts.length), 1)
      if (mode === 'touch') await p.touchscreen.tap(540, 250)
      else await p.keyboard.press('ArrowLeft')
      await running()
      assert.equal(await p.evaluate(() => contexts.length), 1)
      await p.evaluate(() => audio.synth.ctx.suspend())
      await p.keyboard.press('ArrowRight')
      await running()
      await p.keyboard.press('m')
      await state(false)
      await p.waitForFunction(() => contexts[0].state === 'closed')
      await p.keyboard.press('ArrowUp')
      assert.equal(await p.evaluate(() => contexts.length), 1)
      await p.reload()
      await state(false)
      await p.keyboard.press('ArrowRight')
      assert.equal(await p.evaluate(() => contexts.length), 0)
      await p.click('#sound')
      await state(true)
      await running()
      await p.reload()
      await state(true)
      if (mode === 'touch') await p.touchscreen.tap(520, 300)
      else await p.keyboard.press('ArrowLeft')
      await running()
      console.log(
        'PASS',
        mode,
        'default on, activation, interrupted playback, mute and unmute across reloads'
      )
    })
  await visit('app', async (p, state, running) => {
    assert.equal(await p.evaluate(() => contexts.length), 0)
    await p.keyboard.press('ArrowUp')
    assert.equal(await p.evaluate(() => contexts.length), 0)
    await p.evaluate(() => sleeping(false))
    await running()
    await p.evaluate(() => sleeping(true))
    await p.waitForFunction(() => contexts[0].state === 'suspended')
    await p.keyboard.press('ArrowRight')
    assert.equal(await p.evaluate(() => contexts[0].state), 'suspended')
    await p.evaluate(() => {
      sleeping(false)
      sleeping(true)
      sleeping(false)
    })
    await running()
    assert.equal(await p.evaluate(() => contexts.length), 1)
    await p.click('#sound')
    await state(false)
    await p.evaluate(() => {
      sleeping(true)
      sleeping(false)
    })
    await p.waitForFunction(() => contexts[0].state === 'closed')
    assert.deepEqual(
      await p.evaluate(() => [
        contexts.length,
        localStorage.getItem('fufu2027.profile.audio_test.sound'),
        localStorage.getItem('fufu2027.sound'),
      ]),
      [1, 'off', null]
    )
    await p.keyboard.press('m')
    await running()
    await p.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false })))
    await p.waitForFunction(() => contexts[1].state === 'closed')
    console.log('PASS inactive launch stays silent, fast resume, scoped mute and native page teardown')
  })
} finally {
  await browser?.close()
  await server.close()
}
