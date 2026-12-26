// Offline DOM regression. Exercise the actual room controls without WebGL, a
// server, stored profiles, or network access. Run from the client root.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'vite'
import { launch, watch } from '../../tests/browser-support.mjs'

const entry = 'virtual:mobile-room'
const [bundle] = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    {
      name: entry,
      resolveId(id) {
        if (id.endsWith(entry)) return '\0' + entry
      },
      load(id) {
        if (id === '\0' + entry)
          return [
            "import '/src/style.css'",
            "import '/client/src/style.css'",
            "import '/client/src/snow/club.css'",
            "export { Directory } from '/client/src/online.ts'",
            "export { Monitor } from '/client/src/monitor.ts'",
            "export { GameHall } from '/client/src/games/hall.ts'",
            "export { games } from '/client/src/games/catalog.ts'",
            "export { RoomInvites } from '/client/src/games/invites.ts'",
            "export { Arcade } from '/client/src/arcade/club.ts'",
            "import '/src/backpack.css'",
            "import '/src/photos.css'",
            "import '/src/atlas.css'",
            "export { toolbar } from '/src/toolbar.ts'",
            "import '/src/keyboard.css'",
          ].join('\n')
      },
    },
  ],
  build: { write: false, minify: false, lib: { entry, name: 'rooms', formats: ['iife'], fileName: 'test' } },
})
const html = (await readFile('index.html', 'utf8'))
  .replace(/<link[^>]+>/g, '')
  .replace(/<script[^>]*>[\s\S]*?<\/script>/g, '')
const font = await readFile('src/fonts/round.woff2', 'base64')
const css = bundle.output
  .find((f) => f.fileName.endsWith('.css'))
  .source.replace(/env\(safe-area-inset-(\w+)(,\s*0px)?\)/g, (_, side) => 'var(--inset-' + side + ',0px)')
const browser = await launch()
try {
  for (const [dpr, sizes] of [
    [
      3,
      [
        [520, 320],
        [568, 320],
        [601, 320, 44, 0, 44, 21],
        [320, 568],
        [360, 640],
        [390, 844],
        [520, 320, 24, 19, 10, 16],
      ],
    ],
    [
      2,
      [
        [640, 360],
        [667, 375, 44, 0, 20, 20],
        [844, 390],
        [844, 390, 44, 0, 44, 21],
        [896, 414, 44, 0, 44, 21],
        [412, 915, 0, 36, 0, 34],
        [768, 1024],
      ],
    ],
    [1, [[1366, 768]]],
  ]) {
    const page = await browser.newPage({ offline: true, hasTouch: true, deviceScaleFactor: dpr })
    const errors = watch(page)
    await page.setContent(html)
    await page.addStyleTag({
      content:
        css +
        '\n@font-face{font-family:"Starbay Round";font-weight:500;src:url(data:font/woff2;base64,' +
        font +
        ')} ',
    })
    await page.addScriptTag({ content: bundle.output.find((f) => f.type === 'chunk').code })
    await page.evaluate(() => document.fonts.load('500 16px "Starbay Round"').then(() => {}))
    await page.evaluate(() => {
      const { Directory, Monitor, RoomInvites, GameHall, Arcade, games, toolbar } = window.rooms
      const $ = (s) => document.querySelector(s)
      $('#boot')?.remove()
      $('#hud').hidden = $('#joystick').hidden = $('#jump').hidden = false
      document.body.className = 'touch'
      $('#area').textContent = '星灯山 · 遗忘车站'
      $('#time').textContent = '23:59'
      $('#topbar .place').insertAdjacentHTML(
        'afterend',
        '<button id="room-identity" class="glass"><strong>花园小伙伴</strong><small>128 人在线</small></button>'
      )
      $('#hud-tools').insertAdjacentHTML(
        'afterbegin',
        '<button id="enter-room" class="glass icon" data-priority="4"></button>'
      )
      const name = '北方花草的小伙伴'
      const players = Array.from({ length: 100 }, (_, i) => [i + 1, name, '星轨游乐园', '斗地主', 1234])
      const net = new Monitor()
      const directory = new Directory(
        1,
        () => directory.show(players),
        () => net.show(true)
      )
      const access = {
        send: () => true,
        now: () => 100,
        available: () => true,
        enter: () => () => {},
        sound: () => false,
        busy: () => false,
      }
      const hall = new GameHall(access, Object.fromEntries(games.map((g) => [g.id, {}])))
      const collapse = toolbar()
      const invites = new RoomInvites(access)
      const address = { type: 'roomInvite', game: 'mahjong', key: 1, code: 123456 }
      const offer = () =>
        invites.accept({ ...address, op: 'offer', name, mode: '半庄', token: 1, until: 18100 })
      const sky = $('#watch-sky')
      sky.querySelector('kbd').textContent = 'Ins'
      $('#last-shot span').textContent = '查看刚拍的照片'
      $('#last-shot img').style.aspectRatio = '16 / 9'
      $('#notice strong').textContent = '建议使用更高分辨率'
      $('#notice p').textContent = '较小屏幕的操作可能受到影响。'
      $('#speech strong').textContent = '小鹿'
      $('#speech p').textContent = '你好，欢迎来到星湾！'
      $('#action span').textContent = '与小鹿互动'
      document.addEventListener('click', (e) => (window.lastClicked = e.target.closest('button')?.id))
      const arcade = new Arcade(
        {
          intermission(on) {
            if (on) document.body.append(sky)
            else $('#hud').prepend(sky)
          },
        },
        { ...access, beforeBreak: () => invites.reset() }
      )
      document.body.insertAdjacentHTML(
        'beforeend',
        '<aside class="ice-invite ice-glass" hidden><i></i><span><strong>北方花草的小伙伴</strong><small>邀你打一场 60 秒雪仗 · 12 秒</small></span><button data-ice="yes">接受</button><button data-ice="no">婉拒</button></aside>'
      )
      const duel = $('.ice-invite')
      const pause = {
        type: 'arcade',
        op: 'pause',
        start: 100,
        resume: 50100,
        until: 60100,
        watch: false,
        player: false,
        choose: false,
        answer: null,
      }
      window.resumeGames = () => {
        arcade.accept({ type: 'arcade', op: 'live', start: pause.start, at: pause.resume })
        return !arcade.paused && $('#arc-break').hidden && !$('#arc-vote').open
      }
      window.scan = async ([width, height, left = 0, top = 0, right = 0, bottom = 0], touch = true) => {
        document.body.classList.toggle('touch', touch)
        $('#jump').hidden = $('#joystick').hidden = !touch
        for (const [side, n] of Object.entries({ left, top, right, bottom })) {
          document.documentElement.style.setProperty('--inset-' + side, n + 'px')
          document.documentElement.style.setProperty('--safe-' + side[0], n + 'px')
        }
        const faults = []
        const inspect = (state, selector) => {
          const targets = [...document.querySelectorAll(selector)].filter((el) => el.getClientRects().length)
          if (!targets.length) faults.push(state + ' missing')
          const buttons = []
          for (const el of targets) {
            const r = el.getBoundingClientRect()
            const label = el.id || el.dataset.game || el.dataset.invite || el.dataset.ice || el.tagName
            if (
              r.left < left - 0.5 ||
              r.top < top - 0.5 ||
              r.right > width - right + 0.5 ||
              r.bottom > height - bottom + 0.5
            )
              faults.push(state + ' outside ' + label)
            if (el.matches('button')) {
              const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
              if (!el.contains(hit))
                faults.push(state + ' ' + label + ' covered by ' + hit?.closest('button,[id]')?.id)
              if (el.scrollWidth > el.clientWidth + 1) faults.push(state + ' overflow ' + label)
              for (const [name, b] of buttons) {
                const w = Math.min(r.right, b.right) - Math.max(r.left, b.left)
                const h = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top)
                if (w > 1 && h > 1) faults.push(state + ' ' + label + ' overlaps ' + name)
              }
              buttons.push([label, r])
            }
          }
        }
        sky.hidden = false
        $('#notice').hidden = false
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        for (const duelMode of [false, true]) {
          if (duelMode) duel.hidden = false
          else offer()
          const buttons = duelMode ? '.ice-invite button' : '#room-offer button'
          if (!$(buttons).getClientRects().length) faults.push('invitation missing')
          if (getComputedStyle($('#notice')).visibility !== 'hidden') faults.push('notice under offer')
          inspect('outside', buttons + ',#watch-sky,#topbar button,#jump,#use,#crouch')
          $('#bookmark').hidden = false
          inspect('bookmark', buttons + ',#watch-sky,#bookmark')
          $('#bookmark').hidden = true
          $('#speech').hidden = false
          inspect('speech', buttons + ',#dismiss')
          $('#speech').hidden = true
          $('#action').hidden = false
          inspect('action', buttons + ',#action')
          $('#action').hidden = true
          $('#viewfinder').hidden = false
          $('#last-shot').hidden = false
          document.body.classList.add('photographing')
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          inspect('photo', buttons + ',#camera-bar button,#watch-sky,#topbar button,#last-shot')
          $('#viewfinder').hidden = $('#last-shot').hidden = true
          document.body.classList.remove('photographing')
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          $('#more-tools').click()
          inspect('tools', buttons + ',#topbar button')
          collapse()
          $('#room-identity').click()
          inspect('players', buttons + ',#online-list,#online-close,#online-network')
          if ($('.online-scroll').clientHeight < 38) faults.push('player list too short')
          $('#online-network').click()
          inspect('status', buttons + ',#network-monitor')
          net.dismiss()
          duel.hidden = true
          invites.reset()
          if (getComputedStyle($('#notice')).visibility !== 'visible')
            faults.push('notice missing after offer')
        }
        $('#notice').hidden = true
        dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab' }))
        inspect('Tab', '#online-list')
        dispatchEvent(new KeyboardEvent('keyup', { code: 'Tab' }))
        $('#games-open').click()
        offer()
        inspect('hall', '#games-menu button')
        hall.dismiss()
        invites.reset()
        invites.open('mahjong', 1, 123456)
        invites.accept({
          ...address,
          op: 'list',
          free: 3,
          remaining: 3,
          people: players.slice(0, 10).map(([id]) => ({ id, name, retry: 0 })),
        })
        inspect(
          'send',
          '#room-invites,#room-invites [data-invite="close"],#room-invites li:first-child button'
        )
        invites.reset()
        const banner = $('#arc-break')
        const vote = $('#arc-vote')
        arcade.accept({ ...pause, watch: true })
        if (banner.hidden || !banner.querySelector('[data-arc=stop]') || vote.open) faults.push('spectator')
        inspect('spectator', '#arc-break,#arc-break button,#watch-sky')
        window.resumeGames()
        arcade.accept({ ...pause, player: true })
        if (banner.hidden || banner.querySelector('button') || sky.parentElement !== document.body)
          faults.push('seated player')
        arcade.accept({ ...pause, player: true, choose: true })
        if (!vote.open || !banner.hidden) faults.push('missing vote')
        arcade.accept({ ...pause, player: true, choose: true, answer: true })
        if (vote.open || banner.hidden) faults.push('vote confirmation')
        if (!window.resumeGames()) faults.push('resume')

        // Everyone receives the pause, including visitors with no game or spectator seat.
        arcade.accept(pause)
        if (!arcade.paused || !banner.hidden || vote.open || sky.parentElement !== $('#hud'))
          faults.push('visitor pause')
        document.body.classList.add('photographing')
        $('#viewfinder').hidden = false
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        inspect('visitor', '#watch-sky,#topbar button,#camera-bar button')
        $('#games-open').click()
        if ($('#games-menu').open || $('#arc-toast').hidden) faults.push('visitor game entry during pause')
        window.lastClicked = undefined
        return faults
      }
    })
    for (const size of sizes) {
      const [width, height] = size
      await page.setViewportSize({ width, height })
      const faults = await page.evaluate((s) => window.scan(s, devicePixelRatio !== 1), size)
      assert.deepEqual(faults, [], '' + size + ' DPR ' + dpr + ' ' + faults.join(', '))
      if (dpr !== 1) {
        if (await page.isVisible('#bag')) {
          await page.tap('#bag')
          assert.equal(await page.evaluate(() => window.lastClicked), 'bag')
        }
        const { x, y, width: w, height: h } = await page.locator('#watch-sky').boundingBox()
        await page.touchscreen.tap(x + w / 2, y + h / 2)
        assert.equal(await page.evaluate(() => window.lastClicked), 'watch-sky')
      }
      assert(await page.evaluate(() => window.resumeGames()))
      await page.evaluate(() => {
        document.body.classList.remove('photographing')
        document.querySelector('#viewfinder').hidden = true
      })
      console.log('PASS', width + 'x' + height, 'DPR', dpr, size.length > 2 ? 'safe insets' : '')
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
}
