// Run after build:multiplayer with two isolated test accounts, never normal players.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { preview } from 'vite'
import { launch, watch, output } from '../../tests/browser-support.mjs'
import { Decoder } from '../src/protocol/wire.ts'
import { driver } from './driver.mjs'
const root = fileURLToPath(new URL('../../', import.meta.url))
const outDir = join(root, 'tmp/workers/multiplayer')
const { FMM_TEST_A, FMM_PASS_A, FMM_TEST_B, FMM_PASS_B, FMM_SITE } = process.env
const localChecks =
  !FMM_SITE ||
  (process.env.FMM_FULL_SERIES === '1' &&
    new URL(FMM_SITE).hostname === '127.0.0.1' &&
    new URL(process.env.FMM_API_ORIGIN).hostname === '127.0.0.1')
const { maps } = JSON.parse(readFileSync(join(root, 'protocol/fixtures/snow/rink.json'), 'utf8'))
const actors = [],
  extras = []
let server, browser
const screen = (p, name) => p.screenshot({ path: join(output, 'snow-' + name + '.png'), timeout: 18000 })
async function eventually(check, label, ms = 15000) {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > ms) throw Error('Timed out: ' + label)
    await wait(60)
  }
}
async function series(a, b) {
  const p = a.page,
    q = b.page
  const top = async (page, mode) => {
    await page.bringToFront()
    await page.keyboard.press('r')
    await page.click('[data-mode=' + mode + ']')
  }
  for (let i = 0; i < maps.length; i++) {
    await top(p, 'duel')
    const rounds = [1, 3, 5, 7, 0][i]
    const goal = ['单局制', '先赢 2 局', '先赢 3 局', '先赢 4 局', '无尽模式'][i]
    await host(p, i, rounds)
    await eventually(() => a.frame.key === a.starts.at(-1).key && a.frame.phase === 5, 'map ' + i)
    assert.equal(a.starts.at(-1).map, i)
    assert.equal(a.starts.at(-1).rounds, rounds)
    assert.equal(await p.innerText('.ice-details span:first-of-type'), maps[i].name + ' · ' + goal)
    await p.waitForFunction(
      () => document.querySelector('.ice-state.warm') && !document.querySelector('.ice-loading:not([hidden])')
    )
    await wait(350)
    await screen(p, 'arena-' + i)
    if (i !== 1) {
      await back(a)
      continue
    }
    const code = a.starts.at(-1).code
    const before = a.done.length
    await top(q, 'duel')
    await joinRoom(q, code)
    for (let r = 1; r <= 2; r++) {
      await eventually(
        () =>
          a.frame.key === b.frame?.key && a.frame.round === r && a.frame.phase === 2 && b.frame.phase === 2,
        'ready round ' + r
      )
      assert(a.frame.players.every((p) => p.hp === 5 && p.ammo === 3))
      assert.equal(a.frame.players[0].wins, r - 1)
      await p.waitForFunction(
        (round) =>
          document.querySelector('.ice-details small')?.textContent ===
          '第 ' + round + ' 局 · 我 ' + (round - 1) + ' 胜 / 对方 0 胜',
        r
      )
      for (let h = 1; h <= 5; h++) {
        if (h !== 1) await wait(420)
        await p.keyboard.press('q')
        await eventually(
          () => a.frame.players[0].hits === h && b.frame.players[1].hp === 5 - h,
          'damage ' + r + ' ' + h,
          4500
        )
      }
      if (r === 1) {
        await eventually(() => a.frame.phase === 6 && b.frame.phase === 6, 'between rounds')
        assert.equal(a.done.length, before)
        assert.equal(a.frame.players[0].wins, 1)
        await p.waitForFunction(() =>
          /本局获胜/.test(document.querySelector('.ice-state strong').textContent)
        )
        await screen(p, 'series')
      }
    }
    await eventually(
      () => a.done.length > before && a.done.at(-1).key === b.done.at(-1)?.key,
      'series result'
    )
    assert.deepEqual(a.done.at(-1), b.done.at(-1))
    assert.equal(b.frame.players[0].wins, 2)
    await p.waitForFunction(() => /累计胜局 2 · 全场命中 10 次/.test(document.body.innerText))
    await screen(p, 'best-of-three')
    await back(a)
    await back(b)
  }
  console.log('OK five maps rendered, two-browser best of three, intermission, reset and 2-0 agreement')
}
const duelPref = '.frost-lobby input[name=duel-invites]'
const snowCard = '#games-menu [data-game=snow]'
async function chooseSnow(p) {
  await p.click('#games-open')
  await p.click(snowCard)
  await p.waitForSelector('.ice-mode:visible')
  assert(!(await p.isVisible('#games-menu')))
}
async function checkSelector(p) {
  assert.equal(await p.locator('#games-open').count(), 1)
  assert.equal(await p.locator('#snow-open,#mahjong-open,#doudizhu-open').count(), 0)
  assert.match(await p.getAttribute('#games-open', 'title'), /小游戏.*N/)
  await p.click('#games-open')
  await p.waitForSelector('#games-menu[open]')
  const games = await p
    .locator('#games-menu [data-game]')
    .evaluateAll((nodes) => nodes.map((el) => el.dataset.game))
  assert(games.includes('snow'))
  // When all four games are enabled, the last card is the board game.
  for (let i = games.length - 1; i >= games.indexOf('snow'); i--) {
    await p.keyboard.press('ArrowLeft')
    assert.equal(await p.evaluate(() => document.activeElement.dataset.game), games[i])
  }
  assert(await p.locator(snowCard).evaluate((el) => el === document.activeElement))
  await p.keyboard.press('Enter')
  assert.equal(await p.locator('.ice-mode:visible').count(), 4)
  await p.click('[data-ice=back]')
  await p.waitForSelector('#games-menu[open]')
  assert(await p.locator(snowCard).evaluate((el) => el === document.activeElement))
  await p.keyboard.press('F3')
  assert(await p.isVisible('#network-monitor'))
  await p.keyboard.press('x')
  assert(!(await p.isVisible('#network-monitor')))
  assert(await p.isVisible('#games-menu'))
  await p.keyboard.press('x')
  assert(!(await p.isVisible('#games-menu')))
  await p.keyboard.press('n')
  await p.click('[data-games=back]')
  await p.waitForSelector('#games-open:visible')
}
async function checkBindings(a, b) {
  const p = a.page,
    q = b.page
  const key = (k) => p.keyboard.press(k)
  const change = async (action, code) => {
    await p.click('[data-bind="' + action + '"]')
    await key(code)
  }
  await p.bringToFront()
  await key('o')
  assert(await p.isVisible('#leave-room'))
  await p.click('#customize')
  await change('games', 'F8')
  await change('mahjong', 'Quote')
  assert.match(await p.innerText('#bindings-status'), /已用于.*纪念玩具/)
  await key('F2')
  await change('arena', 'w')
  assert.match(await p.innerText('#bindings-status'), /已用于.*向前/)
  await key('j')
  await change('network', 'i')
  assert.match(await p.innerText('#bindings-status'), /已用于.*大富翁/)
  // I launches the property game. R was freed when binding the arena to J.
  await key('r')
  await change('players', 'n')
  await change('score', 'n')
  await change('throw', 'l')
  await key('x')
  assert(await p.isVisible('#options'))
  await key('x')
  assert(!(await p.isVisible('#panel')))
  assert.match(await p.getAttribute(snowCard, 'title'), /J/)
  assert.equal(await p.getAttribute(snowCard, 'data-shortcut'), 'J')
  assert.equal(await p.getAttribute('#enter-room', 'data-shortcut'), '\\')
  assert.match(await p.textContent('#room-help'), /N.*全服.*J.*对战.*I.*大富翁.*R.*网络.*N.*战绩.*L.*投掷/)
  assert.equal(await p.getAttribute('#games-open', 'data-shortcut'), 'F8')
  assert.equal(await p.getAttribute('#games-menu [data-game=mahjong]', 'data-shortcut'), 'F2')
  await key('F8')
  assert(await p.isVisible('#games-menu'))
  assert.equal(await p.locator(snowCard + ' kbd').textContent(), 'J')
  await key('x')
  await key('r')
  assert(!(await p.isVisible('.frost-lobby')))
  assert(await p.isVisible('#network-monitor'))
  await key('x')
  assert(!(await p.isVisible('#network-monitor')))
  await p.keyboard.down('n')
  await p.waitForFunction(
    (size) => document.querySelectorAll('#online-list:not([hidden]) tbody tr').length === 2 + size,
    extras.length
  )
  assert((await p.innerText('#online-list')).includes(b.welcome.name))
  await p.keyboard.up('n')
  assert(!(await p.isVisible('#online-list')))
  await p.keyboard.down('n')
  assert(await p.isVisible('#online-list'))
  await key('i')
  await p.waitForSelector('.property[data-page=lobby]:visible')
  assert(!(await p.isVisible('#online-list')))
  await p.keyboard.up('n')
  await key('x')
  await p.waitForSelector('#games-open:visible')
  await key('j')
  await p.click('[data-mode=duel]')
  await host(p, 1, 3)
  await eventually(() => a.frame?.phase === 5 && a.frame.key === a.starts.at(-1).key, 'custom room')
  assert.equal(a.starts.at(-1).rounds, 3)
  await p.waitForFunction(() => document.querySelector('.ice-battle').classList.contains('ice-tracking'))
  assert.equal(await p.locator('.ice-battle').evaluate((el) => getComputedStyle(el).cursor), 'none')
  assert.match(await p.innerText('.ice-guide'), /解锁鼠标/)
  await p.keyboard.press('Backquote')
  await p.click('.ice-guide')
  assert.match(await p.innerText('.ice-guide'), /L.*投掷.*N.*战绩/)
  await p.click('.ice-guide')
  assert.equal(await p.locator('.ice-guide').getAttribute('aria-expanded'), 'false')
  await p.keyboard.press('Backquote')
  await key('l')
  await eventually(() => a.frame.players[0].ammo === 2, 'remapped throw')
  await p.keyboard.down('n')
  assert(await p.isVisible('.ice-scores'))
  assert(!(await p.isVisible('#online-list')))
  await key('x')
  assert(!(await p.isVisible('.ice-scores')))
  assert(!(await p.isVisible('.ice-dialog')))
  await p.keyboard.up('n')
  await key('x')
  assert(await p.isVisible('.ice-dialog'))
  await key('x')
  assert(!(await p.isVisible('.ice-dialog')))
  await q.keyboard.down('Tab')
  await q.waitForFunction(() =>
    /绯梅神社/.test(document.querySelector('#online-list:not([hidden]) tbody')?.innerText)
  )
  await screen(q, 'remote-room')
  await q.keyboard.up('Tab')
  await back(a)
  await key('o')
  await p.click('#leave-room')
  await p.waitForSelector('#room-dialog:visible')
  await p.reload({ waitUntil: 'domcontentloaded' })
  await p.waitForSelector('#room-state[data-ready]')
  await p.fill('[name=account]', FMM_TEST_A)
  await p.fill('[name=password]', FMM_PASS_A)
  await p.click('#room-submit')
  await p.waitForSelector('#games-open:visible')
  assert.equal(await p.getAttribute('#games-open', 'data-shortcut'), 'F8')
  assert.match(await p.getAttribute(snowCard, 'title'), /J/)
  await key('j')
  await p.waitForSelector('.ice-mode:visible')
  await key('x')
  await key('o')
  await p.click('#customize')
  assert.equal(await p.textContent('[data-bind=score] kbd'), 'N')
  await p.click('#bindings-reset')
  assert.equal(await p.textContent('[data-bind=score] kbd'), 'Tab')
  await key('x')
  await key('x')
  assert.equal(await p.getAttribute('#games-open', 'data-shortcut'), 'N')
  assert.match(await p.getAttribute(snowCard, 'title'), /R/)
  await key('r')
  await p.waitForSelector('.ice-mode:visible')
  await key('x')
  console.log(
    'OK custom controls: conflict, guide, cursor, player list vs scores, topmost X, persistence and reset'
  )
}
async function visit(account, password, width, height) {
  const page = await browser.newPage({ viewport: { width, height } })
  const c = { page, errors: watch(page), frames: 0, starts: [], done: [], leaves: 0, welcomes: 0 }
  actors.push(c)
  page.setDefaultTimeout(18000)
  page.on('websocket', (ws) => {
    if (new URL(ws.url()).pathname !== '/ws') return
    const decoder = new Decoder()
    ws.on('framereceived', ({ payload }) => {
      assert.notEqual(typeof payload, 'string', 'game socket must use binary data')
      const v = decoder.read(payload).value
      if (!v) return
      if (v.type === 'welcome') {
        c.welcome = v
        c.welcomes++
      }
      if (v.type === 'zone' && v.fromSnow) c.leaves++
      if (v.type !== 'snow') return
      if (v.op === 'frame') {
        c.frame = v
        c.frames++
      }
      if (v.op === 'start') c.starts.push(v)
      if (v.op === 'roster' || v.op === 'start') c.roster = v.players
      if (v.op === 'result') c.done.push(v)
    })
  })
  if (localChecks)
    await page.addInitScript(() => {
      const Native = WebSocket
      window.WebSocket = class extends Native {
        constructor(...args) {
          super(...args)
          window.dropSnowTest = () => this.close(4010)
        }
      }
    })
  await page.addInitScript(() => {
    for (const g of ['mahjong', 'doudizhu', 'property', 'snow'])
      localStorage.setItem('winter.guide.1.' + g, 'read')
  })
  await page.goto(FMM_SITE || 'http://127.0.0.1:4390')
  assert.equal(await page.locator('#games-open').count(), 0)
  await page.fill('[name=account]', account)
  await page.fill('[name=password]', password)
  await page.click('#room-submit')
  await page.waitForSelector('#games-open:visible', { timeout: 30000 })
  assert(c.welcome.snow)
  assert.equal(await page.evaluate(() => !!window.game), false)
  return c
}
const back = async (c) => {
  const n = c.leaves
  const p = c.page
  await p.bringToFront()
  if (!(await p.locator('.ice-dialog').isVisible())) await p.keyboard.press('x')
  await p.click('[data-play=leave]')
  await eventually(() => c.leaves > n, 'return')
  await p.waitForSelector('#games-open:visible')
}
async function host(p, map, rounds = 1, n = 0) {
  await p.click('[data-path=create]')
  if (n) await p.click('[data-team-size="' + n + '"]')
  await p.click('[data-rink="' + map + '"]')
  await p.click('[data-rounds="' + rounds + '"]')
  await p.click('[data-ice=create]')
  await p.waitForSelector('.ice-details:visible')
}
async function joinRoom(q, code) {
  if (code) {
    await q.click('[data-path=code]')
    await q.fill('#ice-code', String(code))
    await q.press('#ice-code', 'Enter')
  } else await q.click('[data-path=random]')
  await q.waitForSelector('.ice-details:visible')
}
try {
  if (!FMM_SITE) {
    const headers = readFileSync(join(outDir, '_headers'), 'utf8').match(
      /Content-Security-Policy: ([^\r\n]+)/
    )[1]
    server = await preview({
      root,
      configFile: false,
      build: { outDir },
      preview: {
        host: '127.0.0.1',
        port: 4390,
        strictPort: true,
        headers: { 'Content-Security-Policy': headers },
      },
      logLevel: 'error',
    })
  }
  browser = await launch()
  const a = await visit(FMM_TEST_A, FMM_PASS_A, 1280, 750)
  const b = await visit(FMM_TEST_B, FMM_PASS_B, 1024, 640)
  const p = a.page,
    q = b.page
  await wait(800)
  await checkSelector(p)
  await chooseSnow(p)
  await p.waitForSelector('.ice-mode:visible')
  await p.waitForSelector('.ice-loading', { state: 'hidden' })
  const invite = p.locator('.ice-near [data-id="' + b.welcome.id + '"]')
  await invite.waitFor({ state: 'visible' })
  await p.click('[data-mode=team]')
  await screen(p, 'paths')
  await p.click('[data-path=create]')
  await p.click('[data-rink="1"]')
  await p.click('[data-team-size="4"]')
  await p.click('[data-rounds="5"]')
  assert.equal(await p.locator('[data-rink]').count(), maps.length + 1)
  assert.equal(await p.locator('[data-rounds]').count(), 5)
  assert.deepEqual(
    await p.locator('[data-team-size]').evaluateAll((nodes) => nodes.map((btn) => btn.dataset.teamSize)),
    ['2', '3', '4', '5']
  )
  const listed = p.locator('.ice-create input[name=listed]')
  const autofill = p.locator('.ice-create input[name=autofill]')
  assert(await p.isChecked(duelPref))
  await listed.uncheck()
  await autofill.check()
  assert(await p.isChecked(duelPref))
  await listed.check()
  await autofill.uncheck()
  await screen(p, 'team-picker')
  await p.keyboard.press('x')
  assert(await p.isVisible('[data-path=code]'))
  await p.click('[data-path=code]')
  await p.fill('#ice-code', '123a5')
  assert(await p.isDisabled('[data-ice=join]'))
  await p.keyboard.press('r')
  assert(await p.isVisible('.ice-code'))
  await p.click('[data-ice=back]')
  await p.click('[data-ice=back]')
  if (localChecks) {
    await q.keyboard.press('r')
    await q.uncheck(duelPref)
    await invite.waitFor({ state: 'hidden' })
    await q.check(duelPref)
    await q.click('[data-ice=back]')
    await invite.waitFor({ state: 'visible' })
    await p.uncheck(duelPref)
    assert(await listed.isChecked())
    assert(!(await autofill.isChecked()))
    console.log('OK duel invitation preference independent from public listing and bot fill')
    await q.setViewportSize({ width: 856, height: 568 })
    await q.keyboard.press('r')
    await q.waitForSelector('.ice-loading', { state: 'hidden' })
    await screen(q, 'compact')
    const boxes = await q.evaluate(() =>
      ['.frost-select', '.frost-friends', '.ice-near-heading', '.ice-near'].map((s) => {
        const { left, top, bottom, right } = document.querySelector(s).getBoundingClientRect()
        return { left, top, bottom, right }
      })
    )
    assert(boxes.every((b) => b.left >= 0 && b.top >= 0 && b.right <= 856 && b.bottom <= 568))
    assert(boxes[0].right < boxes[1].left && boxes[2].bottom < boxes[3].top)
    await q.click('[data-ice=back]')
    await q.setViewportSize({ width: 1024, height: 640 })
  }
  await screen(p, 'menu')
  await invite.click()
  await q.click('[data-ice=yes]')
  await eventually(() => a.frame?.phase === 1 && b.frame?.phase === 1, 'both ready')
  assert.equal(a.frame.key, b.frame.key)
  assert.equal(a.frame.players.length, 2)
  await screen(p, 'duel')
  await screen(q, 'blue')
  await eventually(() => a.frame.phase === 2, 'start')
  await p.keyboard.press('F3')
  assert((await p.locator('#network-monitor').innerText()).includes(maps[a.starts.at(-1).map].name))
  await p.keyboard.press('F3')
  for (let hit = 1; hit <= 5; hit++) {
    if (hit > 1) await wait(380)
    await p.keyboard.press('q')
    await eventually(
      () => a.frame.players[0].hits === hit && b.frame.players[1].hp === 5 - hit,
      'hit ' + hit,
      4000
    )
    if (hit === 1) {
      await screen(q, 'shield')
      if (localChecks) {
        await q.evaluate(() => window.dropSnowTest())
        await eventually(() => a.frame.phase === 3, 'pause')
        await eventually(
          () => b.welcomes === 2 && a.frame.phase === 2 && b.frame.phase === 2,
          'resume',
          12000
        )
        assert.equal(b.welcome.inSnow, true)
        assert.equal(b.frame.players[1].hp, 4)
      }
    }
  }
  await eventually(() => a.done.length && b.done.length, 'finish')
  assert.deepEqual(a.done[0], b.done[0])
  assert.deepEqual(a.done[0].winners, [a.welcome.id])
  await p.waitForSelector('.ice-battle.ended .ice-dialog:visible')
  await wait(320)
  await screen(p, 'result')
  await screen(q, 'snowman')
  await p.click('[data-play=again]')
  await q.click('[data-play=again]')
  await eventually(
    () => a.frame.key !== a.done[0].key && a.frame.phase === 1 && a.frame.key === b.frame.key,
    'both agreed'
  )
  assert(a.frame.players.every((f) => f.hp === 5 && f.ammo === 3))
  await back(a)
  await back(b)
  console.log(
    'OK real browsers: invite, damage, health agreement, score, rematch, home' +
      (localChecks ? ' and reconnect' : '')
  )
  if (localChecks) {
    await chooseSnow(p)
    await p.click('[data-mode=free]')
    await host(p, 0, 0)
    await eventually(() => a.frame?.phase === 5, 'practice while empty')
    await screen(p, 'warm')
    await chooseSnow(q)
    await q.click('[data-mode=free]')
    await joinRoom(q)
    await eventually(
      () => b.frame?.phase === 2 && a.frame?.phase === 2 && a.frame.key === b.frame.key,
      'free-for-all'
    )
    const own = () => a.frame.players.find((pl) => pl.id === a.welcome.id)
    await p.keyboard.down('Control')
    await eventually(() => own().crouched, 'hold Ctrl to crouch')
    await p.keyboard.up('Control')
    await eventually(() => !own().crouched, 'release Ctrl')
    await p.keyboard.press('c')
    await eventually(() => own().crouched, 'toggle sneak')
    await p.keyboard.press('c')
    await eventually(() => !own().crouched, 'toggle back')
    await p.keyboard.down('d')
    await p.keyboard.down('Shift')
    await wait(230)
    await p.keyboard.press('Space')
    await p.keyboard.press('q')
    await eventually(() => a.frame.players[0].ammo === 2 && a.frame.players[0].z > 0.1, 'moving throw')
    await p.keyboard.up('d')
    await p.keyboard.up('Shift')
    await screen(p, 'free')
    await back(b)
    await back(a)
    await chooseSnow(p)
    await p.click('[data-mode=team]')
    await host(p, 2, 7, 5)
    await eventually(() => a.starts.at(-1).mode === 'team' && a.frame.phase === 5, 'team room')
    assert.equal(a.starts.at(-1).rounds, 7)
    const teamCode = a.starts.at(-1).code
    await screen(p, 'queue')
    await chooseSnow(q)
    await q.click('[data-mode=team]')
    await joinRoom(q, teamCode)
    await eventually(
      () => a.frame.key === b.frame?.key && a.frame.phase === 5 && a.frame.players.length === 2,
      'team code'
    )
    if (process.env.FMM_CROWD_PASS) {
      const d = driver(process.env.FMM_API_ORIGIN, FMM_SITE || 'http://127.0.0.1:4390')
      const previous = a.starts.length
      for (let i = 0; i < 8; i++) {
        if (i === 7) {
          await eventually(
            () => a.frame.players.length === 9 && a.frame.players.every((p) => p.ready),
            '9 active'
          )
          assert.equal(a.starts.length, previous)
          assert.equal(a.frame.phase, 5)
          await screen(p, 'five-waiting')
        }
        const extra = await d.connect(await d.login('crowd_' + (i + 2), process.env.FMM_CROWD_PASS))
        extras.push(extra)
        extra.send({ type: 'snow', cmd: { op: 'options', allow: true, busy: false } })
        extra.send({ type: 'snow', cmd: { op: 'join', mode: 'team', code: teamCode } })
        const { key } = await extra.wait((v) => v.op === 'start')
        extra.send({ type: 'snow', cmd: { op: 'ready', key } })
      }
      await eventually(() => a.frame.players.length === 10 && a.frame.phase === 1, 'ten ready')
      assert.deepEqual(
        a.roster.map((p) => p.team),
        [1, 2, 1, 2, 1, 2, 1, 2, 1, 2]
      )
      await p.waitForFunction(() => document.querySelector('.ice-center small')?.textContent.includes('5v5'))
      await p.waitForSelector('.ice-battle.squads')
      assert.match(await p.innerText('.ice-own'), /◆ 红队/)
      assert.match(await q.innerText('.ice-own'), /● 蓝队/)
      assert.equal(await p.locator('.ice-tags [data-side="2"]').count(), 5)
      assert.equal(await p.locator('.ice-tags [data-side="1"]').count(), 4)
      await screen(p, 'team')
      await screen(q, 'team-blue')
      await p.keyboard.down('Tab')
      await p.waitForFunction(() => document.querySelectorAll('.ice-scores tr[data-side]').length === 10)
      assert.equal(await p.locator('.ice-scores tr[data-side="1"]').count(), 5)
      await screen(p, 'five-scores')
      await p.keyboard.up('Tab')
      const index = extras.length - 1
      await eventually(() => a.frame.phase === 2, '5v5 live')
      extras[index].send({ type: 'snow', cmd: { op: 'quit', key: a.frame.key } })
      await eventually(
        () => b.frame.players.filter((p) => p.maxHp === 6 && !p.gone).length === 4,
        'compensation'
      )
      await q.waitForSelector('.ice-left .ice-hearts[data-max="6"]')
      await screen(q, 'bonus')
      await back(a)
      await back(b)
      for (const extra of extras.slice(0, index))
        extra.send({ type: 'snow', cmd: { op: 'quit', key: a.frame.key } })
    } else {
      await back(b)
      await back(a)
    }
    await chooseSnow(p)
    assert.equal(await p.isChecked(duelPref), false)
    const joined = a.welcomes
    await p.evaluate(() => window.dropSnowTest())
    await eventually(() => a.welcomes === joined + 1, 'restore invite preference')
    await chooseSnow(p)
    assert.equal(await p.isChecked(duelPref), false)
    assert(await listed.isChecked())
    assert(!(await autofill.isChecked()))
    await p.click('[data-mode=practice]')
    await host(p, 3, 5)
    await eventually(() => a.starts.at(-1)?.mode === 'practice' && a.frame.phase === 2, 'bot')
    await p.keyboard.press('v')
    await p.keyboard.press('q')
    await screen(p, 'practice')
    await back(a)
    console.log('OK warmup, free-for-all, sprint and shoot, numbered team rooms, practice')
    if (a.welcome.profile.collection.pieces?.length === 3) {
      await p.bringToFront()
      await p.keyboard.press('9')
      await p.keyboard.press('q')
      await p.waitForSelector('body.in-field', { state: 'attached' })
      await p.waitForSelector('#crossfade.active', { state: 'hidden' })
      await wait(400)
      await chooseSnow(p)
      const last = a.starts.length
      await p.click('[data-mode=duel]')
      await host(p, 4, 3)
      await eventually(() => a.starts.length > last && a.frame?.phase === 5, 'new duel in meadow')
      await p.keyboard.press('q')
      await eventually(() => a.frame.players[0].ammo === 2, 'warmup throw')
      await back(a)
      assert.equal(await p.locator('body.in-field').count(), 1)
      await p.keyboard.press('F3')
      await p.waitForFunction(() =>
        document.querySelector('#network-monitor')?.textContent.includes('花海 ·')
      )
      await p.keyboard.press('F3')
      await p.keyboard.press('9')
      await p.keyboard.press('q')
      await p.waitForSelector('body:not(.in-field)', { state: 'attached' })
      await p.waitForSelector('#crossfade.active', { state: 'hidden' })
      console.log('OK 1v1 solo warmup and return to meadow')
    }
  }
  if (localChecks) {
    if (process.env.FMM_FULL_SERIES) await series(a, b)
    await checkBindings(a, b)
  }
  for (const c of actors) {
    await c.page.keyboard.press('o')
    await c.page.click('#leave-room')
    await c.page.waitForSelector('#games-open', { state: 'detached' })
    await c.page.waitForSelector('#room-state[data-ready]')
    assert(await c.page.isVisible('#room-dialog'))
    assert(!(await c.page.isVisible('#hud')))
    assert.equal(await c.page.locator('#games-menu,.frost-game,.ice-invite,.mj').count(), 0)
    assert.deepEqual(c.errors, [])
  }
  console.log('OK logout returns to login with no battle UI or hooks')
} catch (e) {
  for (const [i, c] of actors.entries()) {
    console.log(
      'At failure',
      i,
      c.starts.map((x) => x.mode),
      c.frame?.phase,
      c.frame?.players.map((p) => [p.hp, p.ammo, p.ack]),
      c.errors.slice(0, 2)
    )
    await screen(c.page, 'failure-' + i).catch(() => {})
  }
  throw e
} finally {
  for (const c of extras) await c.close().catch(() => {})
  await browser?.close()
  await server?.close()
}
