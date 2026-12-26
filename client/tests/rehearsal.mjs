// Run next to the explicitly ignored Rust rehearsal (loopback only). Inspect
// this dev server's draw state. Nothing is exported by multiplayer builds.
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'vite'
import { launch, output, watch } from '../../tests/browser-support.mjs'
import { MIDNIGHT, SHOW } from '../../src/rules.ts'
import { Decoder } from '../src/protocol/wire.ts'

assert(process.env.FMM_REHEARSAL_PASSWORD)
process.env.FMM_API_ORIGIN = 'http://127.0.0.1:15792'
const port = Number(process.env.FMM_REHEARSAL_PORT || 4391)
assert(Number.isInteger(port) && port >= 1024 && port <= 65535)
const site = await createServer({
  configFile: resolve('client/vite.config.ts'),
  mode: 'multiplayer',
  logLevel: 'error',
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false },
  plugins: [
    {
      name: 'inspect-rehearsal-only',
      enforce: 'pre',
      transform(source, id) {
        if (id.endsWith('/src/start.ts'))
          return source.replace(
            'if (__GAME_DEBUG__ && import.meta.env.DEV) Object.assign(window, { game, audio })',
            'Object.assign(window, { game, audio })'
          )
      },
    },
  ],
})
let browser
const pages = []
async function spectator(wears) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const client = { p, errors: watch(p), events: [], gifts: undefined, pauses: [], tables: [] }
  pages.push(client)
  p.setDefaultTimeout(12000)
  await p.addInitScript(
    (delta) => {
      const real = Date.now
      Date.now = () => real() + delta
    },
    wears ? 21 * 60 * 1000 : -13 * 60 * 1000
  )
  p.on('websocket', (ws) => {
    if (new URL(ws.url()).pathname !== '/ws') return
    const decoder = new Decoder()
    ws.on('framereceived', ({ payload }) => {
      const v = decoder.read(payload).value
      if (v?.type === 'arcade' && (v.op === 'pause' || v.op === 'live')) client.pauses.push(v)
      if (v?.type === 'property' && v.op === 'table' && v.play) client.tables.push(v)
      if (v?.type === 'welcome') client.gifts = [v.starlight, v.profile.suits.includes('cow')]
      if (v?.type === 'event' && v.event?.type === 'gesture') client.events.push(v.event.kind)
    })
  })
  await p.goto('http://127.0.0.1:' + port)
  await p.fill('[name=account]', wears ? 'rehearsal_a' : 'rehearsal_b')
  await p.fill('[name=password]', process.env.FMM_REHEARSAL_PASSWORD)
  await p.click('#room-submit')
  await p.waitForSelector('#hud:visible', { timeout: 25000 })
  assert.deepEqual(client.gifts, [wears, wears])
  await p.waitForFunction(() => window.game?.worldLoaded && game.syncWorldTime)
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'true')
  await p.keyboard.press('ArrowUp')
  await p.waitForFunction(() => audio.synth?.ctx.state === 'running')
  await p.evaluate((wears) => {
    game.go('garden', wears ? 0 : 1.65, wears ? 6 : 9.6, wears ? Math.PI : -0.25, 0.038)
    const draw = game.details.starActor.bind(game.details)
    window.stars = { own: 0, other: 0 }
    game.details.starActor = (position, posed) => {
      stars[position === game.hero.root.position ? 'own' : 'other']++
      draw(position, posed)
    }
  }, wears)
  return client
}
async function wardrobe({ p }, wears) {
  await p.keyboard.press('y')
  const cow = p.locator('[data-part=set][data-choice=cow]')
  assert.equal(await cow.isVisible(), wears)
  const counts = {}
  for (const [key, parts] of [
    ['3', ['top', 'bottom', 'shoes', 'socks', 'belt']],
    ['4', ['head', 'pin', 'neck', 'back', 'charm']],
  ]) {
    await p.keyboard.press(key)
    for (const part of parts) {
      await p.click('[data-part=category][data-choice=' + part + ']')
      const count = await p
        .locator('[data-part=' + part + ']:visible:enabled:not([data-choice=none])')
        .count()
      counts[part] = count
      assert(count >= 5 && count <= 8, part + ' ' + count)
    }
  }
  console.log('wardrobe', wears, counts)
  if (wears) {
    await p.keyboard.press('1')
    await cow.click()
    await p.waitForTimeout(450)
    await p.screenshot({ path: output + 'winter-cow-set.jpg', quality: 96 })
    await p.click('#save-look')
    await p.waitForFunction(() => game.wardrobe.look.top === 'cow')
  } else await p.keyboard.press('x')
}
async function start({ p }, wears) {
  await p.evaluate(
    ({ midnight, seconds }) => {
      const g = game,
        c = audio.synth,
        analyser = c.ctx.createAnalyser()
      analyser.fftSize = 2048
      c.main.connect(analyser)
      const wave = new Float32Array(analyser.fftSize)
      const s = (window.report = {
        digits: [],
        notes: [],
        frames: 0,
        offsets: [],
        mismatches: 0,
        seconds: [],
        peak: 0,
        flashes: 0,
      })
      const note = c.note.bind(c)
      c.note = (hz, ...args) => {
        if (hz === 783.99 && args[0] === 0.358) s.notes.push(g.clockView.ss)
        note(hz, ...args)
      }
      const check = () => {
        const t = (g.session.time - midnight) / 1000
        if (t >= -10 && !s.before) s.before = [g.pos.x, g.pos.z, g.first]
        if (t >= -10.85) {
          const [a, b] = g.screens.map((x) => x.last.slice(0, -1))
          // The cottage TV joins the outdoor countdown at precisely T−10.
          const expected = t >= 0 ? '2027' : '00:00:' + String(Math.ceil(-t)).padStart(2, '0')
          if (a !== expected || b !== (t < -10 ? '' : expected)) s.mismatches++
          if (t >= -10 && s.digits.at(-1) !== a) s.digits.push(a)
          const fire = g.scene.getObjectByName('midnight-show')
          if (g.u.uFlash.value.length() > 0.002) s.flashes++
          if (t >= 0 && t < seconds && fire.visible && fire.geometry.drawRange.count > 0) {
            const sec = Math.floor(t)
            if (s.seconds.at(-1) !== sec) {
              s.seconds.push(sec)
              s.offsets.push(performance.timeOrigin + performance.now() - g.session.time)
            }
            analyser.getFloatTimeDomainData(wave)
            for (const sample of wave) s.peak = Math.max(s.peak, Math.abs(sample))
          }
          if (t >= seconds + 1.5) {
            s.end = [
              a,
              b,
              g.u.uDim.value,
              g.u.uFlash.value.length(),
              fire.visible,
              fire.geometry.drawRange.count,
            ]
            s.after = [g.pos.x, g.pos.z, g.first]
            s.done = true
            return
          }
          s.frames++
        }
        requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    },
    { midnight: MIDNIGHT, seconds: SHOW }
  )
  if (!wears) {
    await p.waitForSelector('#watch-sky:visible', { timeout: 35000 })
    assert(await p.evaluate(() => game.play.inputBlocked && document.querySelector('#hud').inert))
    await p.click('#watch-sky')
    await p.waitForFunction(() => game.gala.active && game.u.uSea.value === 0)
    await p.keyboard.down('w')
    await p.keyboard.press('Space')
    await p.keyboard.press('b')
    await p.waitForTimeout(250)
    await p.keyboard.up('w')
    assert(await p.evaluate(() => game.gala.active && !document.querySelector('#panel').open))
    await p.keyboard.press('x')
    await p.waitForFunction(() => !game.gala.active && game.u.uSea.value > 0.9)
    await p.keyboard.press('Insert')
    await p.waitForFunction(() => game.gala.active && game.u.uSea.value === 0)
  }
  for (const second of wears ? [0, 10, 30, 55, 61] : [2, 16, 41, 58, 61]) {
    await p.waitForFunction((ms) => game.session.time >= ms, MIDNIGHT + second * 1000, { timeout: 65000 })
    assert.equal(await p.evaluate(() => game.gala.active), !wears && second < SHOW)
    await p.screenshot({ path: output + 'winter-duo-' + Number(wears) + '-' + second + '.jpg', quality: 92 })
  }
  await p.waitForFunction(() => report.done)
  if (!wears) {
    assert(await p.evaluate(() => game.u.uSea.value > 0.9 && game.zone === 'tide'))
    console.log('PASS private sea balcony closes at the finale without moving either player')
  }
  return p.evaluate(() => report)
}
try {
  await site.listen()
  browser = await launch()
  const [a, b] = await Promise.all([spectator(true), spectator(false)])
  await Promise.all([wardrobe(a, true), wardrobe(b, false)])
  await b.p.waitForFunction(() => stars.other > 5)
  assert.equal(await b.p.evaluate(() => stars.own), 0)
  assert.equal(await a.p.evaluate(() => stars.other), 0)
  assert(await a.p.evaluate(() => stars.own > 5))
  console.log('OK separate grants, actual star draw on wearer and observer')
  await a.p.screenshot({ path: output + 'winter-cow-back.jpg', quality: 98 })
  await b.p.screenshot({ path: output + 'winter-cow-guest.jpg', quality: 98 })
  for (const n of [3, 7, 8, 9, 6, 4, 2, 0, 1, 5]) {
    await a.p.keyboard.press('Period')
    await a.p.keyboard.press(String(n))
    await delay(260)
  }
  await delay(300)
  assert.equal(new Set(b.events).size, 10)
  console.log('OK all 10 shared gestures', b.events)
  await Promise.all(
    [a, b].map(({ p }, i) => p.evaluate((i) => game.go('garden', i ? 2.96 : 1.27, 1.475, -0.658, 0.245), i))
  )
  await delay(550)
  const chooseGame = async (p) => {
    await p.click('#games-open')
    await p.click('#games-menu[open] [data-game=property]')
    await p.click('.winter-book[open][data-game=property] [data-wb=skip]')
  }
  await chooseGame(a.p)
  await a.p.click('.property [data-mj=create]')
  await a.p.click('.property [data-option=map][data-value=town]')
  await a.p.click('.property [data-option=fill][data-value=true]')
  await a.p.click('.property [data-mj=build]')
  const code = await a.p.textContent('.property .mj-code b')
  await chooseGame(b.p)
  await b.p.click('.property [data-mj=code]')
  await b.p.fill('#st-number', code)
  await b.p.click('.property .mj-join button[type=submit]')
  await b.p.waitForSelector('.property .mj-code b')
  for (const { p } of [a, b]) await p.click('.property [data-mj=ready]')
  await Promise.all([a, b].map(({ p }) => p.waitForSelector('.property[data-view=board] .st-person')))
  console.log(
    'OK public property game active before T−180',
    await a.p.evaluate((t) => (t - game.session.time) / 1000, MIDNIGHT)
  )
  await Promise.all([a, b].map(({ p }) => p.waitForSelector('#arc-break:visible', { timeout: 65000 })))
  for (const c of [a, b]) {
    const pause = c.pauses.at(-1)
    assert.equal(pause.start, MIDNIGHT - 180000)
    assert.equal(pause.resume, MIDNIGHT + 120000)
    assert.equal(pause.until, pause.resume + 10000)
    assert.equal(pause.choose, false)
    assert(pause.player)
    assert(!(await c.p.isVisible('.property')))
    c.frozen = c.tables.length
    assert(c.frozen > 0)
  }
  assert.equal(a.tables.at(-1).play.step, b.tables.at(-1).play.step)
  console.log('OK synchronized freeze at T−180, step', a.tables.at(-1).play.step)
  await a.p.screenshot({ path: output + 'arcade-paused.png' })
  await a.p.waitForFunction((t) => game.session.time > t - 27000, MIDNIGHT, { timeout: 175000 })
  // One player stays on the garden path. The second watches from above the
  // glass tunnel. Neither camera choice should affect the other player's HUD.
  await b.p.evaluate(() => {
    game.go('tide', -18, 158, Math.PI, 0.128, -11.953)
    game.first = true
  })
  await b.p.waitForFunction(() => game.grounded && game.u.uSea.value > 0.9)
  const results = await Promise.all([start(a, true), start(b, false)])
  for (const r of results) {
    console.log(
      'frames checked',
      r.frames,
      'screen errors',
      r.mismatches,
      'notes',
      r.notes,
      'seconds',
      r.seconds.length,
      'end',
      r.end
    )
    assert.equal(r.mismatches, 0)
    assert.deepEqual(r.digits, [
      ...Array.from({ length: 10 }, (_, i) => '00:00:' + String(10 - i).padStart(2, '0')),
      '2027',
    ])
    assert.deepEqual(r.notes, [57, 58, 59])
    assert.deepEqual(
      r.seconds,
      Array.from({ length: SHOW }, (_, i) => i)
    )
    assert(r.peak > 0.008 && r.peak < 1 && r.flashes > 0)
    assert.deepEqual(r.end, ['2027', '2027', 0, 0, false, 0])
    assert.deepEqual(r.before, r.after)
  }
  const skew = results[0].offsets.map((v, i) => Math.abs(v - results[1].offsets[i])).sort((a, b) => a - b)
  console.log(
    JSON.stringify({
      frames: results.map((r) => r.frames),
      audio: results.map((r) => r.peak),
      maxSkewMs: skew.at(-1),
      p95SkewMs: skew[Math.floor(skew.length * 0.95)],
    })
  )
  assert(skew[Math.floor(skew.length * 0.95)] < 150)
  console.log('OK New Year show, now waiting for T+120')
  await Promise.all([a, b].map(({ p }) => p.waitForSelector('#arc-vote[open]', { timeout: 69000 })))
  assert([a, b].every((c) => c.pauses.at(-1).choose && c.tables.length === c.frozen))
  await a.p.screenshot({ path: output + 'arcade-resume.png' })
  await a.p.click('#arc-vote [data-arc=yes]')
  await a.p.waitForSelector('#arc-break:visible')
  await delay(350)
  assert(a.pauses.at(-1).answer)
  assert.equal(a.tables.length, a.frozen)
  assert(!(await a.p.isVisible('.property')))
  await b.p.click('#arc-vote [data-arc=yes]')
  await Promise.all([a, b].map(({ p }) => p.waitForSelector('.property[data-view=board] .st-person')))
  const at = a.pauses.at(-1).at
  assert.equal(at, b.pauses.at(-1).at)
  assert(at >= MIDNIGHT + 120000 && at < MIDNIGHT + 130000)
  for (const c of [a, b]) {
    const before = c.tables[c.frozen - 1].play
    const after = c.tables[c.frozen].play
    assert(await c.p.evaluate(() => document.querySelector('#hud > #watch-sky')?.hidden && !game.gala.active))
    assert.equal(after.end - before.end, at - (MIDNIGHT - 180000))
    assert.equal(after.step, before.step)
    assert.deepEqual(after.players, before.players)
  }
  await a.p.screenshot({ path: output + 'arcade-back.png' })
  console.log('PASS 300-second pause, coherent state, synchronized resume and deadlines', at - MIDNIGHT)
  assert.deepEqual(
    pages.flatMap((c) => c.errors),
    []
  )
  console.log(
    'PASS server-timed countdown, two independent clients, 60 seconds, audio, both screens, lights and cleanup'
  )
} catch (error) {
  for (const [i, c] of pages.entries()) {
    await c.p.screenshot({ path: output + 'rehearsal-fail-' + i + '.jpg' }).catch(() => {})
    console.error(
      c.errors.slice(-2),
      await c.p
        .evaluate(() => [typeof game, window.stars, window.report?.digits, window.report?.seconds?.length])
        .catch(() => [])
    )
  }
  throw error
} finally {
  await browser?.close()
  await site.close()
}
