// Runs only against a local preview with disposable credentials.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { launch, watch } from '../../tests/browser-support.mjs'
import { checked, media } from '../src/protocol/binary.ts'
import { Decoder } from '../src/protocol/wire.ts'
import { compatibilityHeaders } from '../src/network/version.ts'
const { FMM_SITE, FMM_TEST_A, FMM_TEST_B, FMM_PASS_A, FMM_PASS_B } = process.env
assert(FMM_SITE && ['127.0.0.1', 'localhost'].includes(new URL(FMM_SITE).hostname))
assert(FMM_TEST_A && FMM_TEST_B && FMM_PASS_A && FMM_PASS_B && FMM_TEST_A !== FMM_TEST_B)
const output = process.env.FMM_SCREEN_DIR || 'artifacts/arcade/'
await mkdir(output, { recursive: true })
const desktop = { width: 1440, height: 900 }
const browser = await launch()
const pages = []
// Limit the observations to protocol tags, lengths and counts. Never
// retain tokens, credentials, the decoded proof or an HTTP body.
const wire = {
  api: 0,
  out: 0,
  in: 0,
  compact: 0,
  blocks: 0,
  bytes: 0,
  expanded: 0,
  sentBytes: 0,
  listsReused: 0,
}
function checkApi(response) {
  const req = response.request()
  if (!new URL(response.url()).pathname.startsWith('/api/') || req.method() === 'OPTIONS') return
  if (req.method() === 'HEAD') {
    for (const [name, value] of Object.entries(compatibilityHeaders))
      assert.equal(response.headers()[name.toLowerCase()], value)
    return
  }
  assert.equal(response.headers()['content-type'], media)
  if (req.method() === 'POST') {
    assert.equal(req.headers()['content-type'], media)
    if (!req.url().endsWith('/api/logout'))
      for (const [name, value] of Object.entries(compatibilityHeaders))
        assert.equal(req.headers()[name.toLowerCase()], value)
    assert.equal(checked(req.postDataBuffer(), 2048)[0], 0x60)
  }
  wire.api++
}
const shots = async (p, name) => {
  await p.bringToFront()
  await p.waitForTimeout(580)
  await p.screenshot({ path: output + name + '.png' })
}
async function portraitNotice(p, name) {
  await p.setViewportSize({ width: 390, height: 844 })
  const selector = '#screen-shape[open][data-shape=portrait]'
  await p.waitForSelector(selector)
  assert((await p.innerText(selector)).includes('请横屏游玩'))
  assert(!(await p.isVisible('#screen-shape button')))
  await p.keyboard.press('x')
  await p.keyboard.press('Escape')
  assert(await p.isVisible(selector))
  await shots(p, 'landscape-required-' + name)
  await p.setViewportSize(desktop)
  await p.waitForSelector(selector, { state: 'hidden' })
}
async function login(account, password) {
  const page = await browser.newPage({ viewport: desktop })
  const stats = { page, errors: watch(page), received: [] }
  pages.push(stats)
  page.setDefaultTimeout(14000)
  page.on('response', checkApi)
  page.on('websocket', (s) => {
    if (new URL(s.url()).pathname !== '/ws') return
    const d = new Decoder()
    s.on('framesent', ({ payload }) => {
      assert(Buffer.isBuffer(payload), 'WebSocket uplink must use a binary frame')
      const kind = checked(payload, 24 * 1024)[0]
      wire.out++
      wire.sentBytes += payload.length
      if (kind >= 0x73 && kind <= 0x77) wire.compact++
    })
    s.on('framereceived', ({ payload }) => {
      assert(Buffer.isBuffer(payload), 'WebSocket downlink must use a binary frame')
      const m = d.read(payload).value
      wire.in++
      wire.bytes += payload.length
      wire.expanded += d.decodedLength
      if (payload[0] >= 0x68 && payload[0] <= 0x6c) wire.blocks++
      if (payload[0] === 0x79) {
        assert.equal(payload.byteLength, 14)
        assert.equal(m.type, 'arcade')
        assert.equal(m.op, 'list')
        assert.equal(m.request, payload.readUInt32LE(6))
        wire.listsReused++
        stats.lastReused = m
      }
      if (!m) return
      if (m.type === 'welcome') stats.name = m.name
      if (m.op === 'table' || m.op === 'start') stats.table = m
      if (m.type === 'arcade') stats.received.push(m)
      if (m.type === 'zone') delete stats.table
    })
  })
  await page.goto(FMM_SITE)
  await page.waitForSelector('#room-state[data-ready]')
  if (!process.env.FMM_ARCADE_PAUSE_TEST && pages.length === 1) {
    await portraitNotice(page, 'login')
    await page.setViewportSize({ width: 1300, height: 1100 })
    await page.waitForSelector('#screen-shape[data-shape=narrow][open]')
    await page.click('#screen-shape button')
    await page.waitForSelector('#screen-shape', { state: 'hidden' })
    await page.setViewportSize({ width: 1590, height: 581 })
    await page.waitForSelector('#screen-shape[data-shape=wide][open]')
    await page.setViewportSize(desktop)
    await page.waitForSelector('#screen-shape', { state: 'hidden' })
  }
  await page.fill('[name=account]', account)
  await page.fill('[name=password]', password)
  await page.click('#room-submit')
  await page.waitForSelector('#games-open')
  return page
}
const button = (g, action) => '.' + g + ' [data-mj=' + action + ']'
const row = (n) => '#arc-rooms [data-room="' + n + '"]'
const hall = '#arc-rooms[open]'
const bar = '#arc-watch:visible'
const codes = { snow: '#ice-code', property: '#st-number', mahjong: '#mj-code', doudizhu: '#mj-code' }
async function enter(p, g) {
  await p.bringToFront()
  await p.click('#games-open')
  await p.click('#games-menu[open] [data-game=' + g + ']')
  if (!(await p.evaluate((g) => localStorage.getItem('winter.guide.1.' + g), g))) {
    const book = p.locator('.winter-book[open][data-game=' + g + ']')
    await book.waitFor()
    assert.equal(await book.locator('.wb-dots i').count(), 4)
    await book.locator('[data-wb=next]').click()
    await book.locator('[data-wb=prev]').click()
    await book.locator('[data-wb=skip]').click()
    assert.equal(await p.evaluate((g) => localStorage.getItem('winter.guide.1.' + g), g), 'read')
  }
  if (g === 'snow') await p.click('[data-mode=team]')
  await p.waitForSelector('[data-arc=browse][data-kind=' + g + ']')
}
// Test both ends of the switch, including the global <i> icon reset.
// The shadow thumb must stay inside the track with equal outer padding.
async function checkSwitches(page, selector) {
  const details = await page.locator(selector).evaluateAll((items) =>
    items.map((track) => {
      const owner = track.closest('label,button')
      const on = owner.querySelector('input')?.checked ?? owner.getAttribute('aria-checked') === 'true'
      const css = getComputedStyle(track),
        thumb = getComputedStyle(track, '::before')
      const dx = thumb.transform === 'none' ? 0 : new DOMMatrixReadOnly(thumb.transform).m41
      const w = parseFloat(thumb.width),
        width = parseFloat(css.width)
      const left = parseFloat(css.paddingLeft) + dx + parseFloat(thumb.marginLeft)
      const right = width - left - w
      return {
        display: css.display,
        left,
        right,
        on,
        gap: parseFloat(css.paddingTop),
        w,
        h: parseFloat(thumb.height),
      }
    })
  )
  assert(details.length > 0, 'missing room switches')
  for (const { display, left, right, on, gap, w, h } of details) {
    assert.equal(display, 'block')
    assert(Math.abs(w - h) < 0.1)
    assert(Math.min(left, right) > 0)
    assert(Math.abs((on ? right : left) - gap) < 0.2, JSON.stringify({ left, right, on, gap }))
    assert(on ? left > right : right > left)
  }
}
async function build(p, g, hidden = false, auto = false) {
  await enter(p, g)
  const snow = g === 'snow'
  if (!hidden && !process.env.FMM_ARCADE_PAUSE_TEST) {
    await shots(p, g + '-menu')
    if (!snow) {
      const style = await p
        .locator('.' + g + '[data-page=lobby]')
        .evaluate((el) => getComputedStyle(el).backgroundImage)
      assert(
        style.includes({ mahjong: 'town-teahouse', doudizhu: 'town-dusk', property: 'town-morning' }[g]),
        g + ' room artwork missing'
      )
    }
  }
  await p.click(snow ? '[data-path=create]' : button(g, 'create'))
  const menu = snow ? '.ice-create' : g === 'property' ? '.st-builder' : '.' + g + ' .mj-pop'
  if (snow) {
    await p.click('[data-team-size="2"]')
    await p.click('[data-rink="1"]')
    await p.click('[data-rounds="0"]')
  }
  if (g === 'property') await p.click('.property [data-option=map][data-value=town]')
  const difficulty = p.locator(menu + ' select[name=difficulty]')
  assert.equal(await difficulty.inputValue(), 'normal')
  const grade = hidden ? 'hard' : auto ? 'easy' : 'normal'
  await difficulty.selectOption(grade)
  const control = p.locator(menu + ' input[name=listed]')
  if (hidden) await control.uncheck()
  if (auto) {
    if (g === 'property') await p.click('[data-option=fill][data-value=true]')
    else await p.check(menu + ' input[name=autofill]')
  }
  assert.equal(await control.isChecked(), !hidden)
  await shots(p, g + (hidden ? '-private' : '-build'))
  await checkSwitches(p, menu + ' .arc-option i')
  await p.click(snow ? '[data-ice=create]' : button(g, 'build'))
  await p.waitForSelector(snow ? '.ice-details strong:not(:empty)' : '.' + g + ' .mj-code b')
  const t = pages[0].table
  assert.equal(t.type, g)
  assert.equal(t.private, hidden)
  assert.equal(t.difficulty, grade)
  assert.equal(t.fill, auto)
  if (hidden)
    assert.equal(
      await p.locator(snow ? '[data-play=nearby]:visible' : button(g, 'invite') + ':visible').count(),
      0
    )
  return t.code
}
async function browse(p, g) {
  await p.click('[data-arc=browse][data-kind=' + g + ']')
  await p.waitForSelector(hall)
}
async function leave(p, g) {
  await p.bringToFront()
  if (g === 'snow') {
    if (!(await p.isVisible('.ice-dialog'))) await p.keyboard.press('x')
    await p.click('[data-play=leave]')
  } else {
    await p.click(button(g, 'back'))
    await p.click(button(g, 'leave'))
  }
  await p.waitForSelector('#games-open')
}
async function start(p, g, auto = false) {
  await p.bringToFront()
  if (g === 'snow') {
    if (!auto) {
      if (!(await p.isVisible('.ice-dialog'))) await p.keyboard.press('x')
      await p.click('.ice-dialog [data-arc=fill]')
      if (await p.isVisible('.ice-dialog')) await p.click('[data-play=again]')
    }
    await p.waitForSelector('.ice-tags')
  } else {
    if (!auto) {
      const sw = '.' + g + ' [data-arc=fill]'
      await checkSwitches(p, sw + ' i')
      await p.click(sw)
      await p.waitForSelector(sw + '[aria-checked=true]')
      await checkSwitches(p, sw + ' i')
    }
    await p.click(button(g, 'ready'))
    await p.waitForSelector('.' + g + '[data-page=board]')
  }
}
async function inMatchBook(p, g, watch) {
  const sheet = p.locator('.winter-book[open][data-game=' + g + ']')
  if (watch) await p.click(bar + ' [data-arc=manual]')
  else if (g === 'snow') {
    if (!(await p.isVisible('.ice-dialog'))) await p.keyboard.press('x')
    await p.click('.ice-dialog [data-play=help]')
  } else await p.click(button(g, 'rules'))
  await sheet.waitFor()
  assert.equal(await sheet.getAttribute('data-view'), 'guide')
  assert((await sheet.locator('nav [data-wb]').count()) >= 6)
  if (!watch) {
    const timer = sheet.locator('output')
    await timer.waitFor()
    assert(!/undefined|NaN/.test(await timer.innerText()))
  }
  await sheet.locator('nav [data-wb="1"]').click()
  assert((await sheet.locator('.wb-article kbd').count()) > 0, 'desktop controls should show bound keys')
  await p.keyboard.press('x')
  await sheet.waitFor({ state: 'detached' })
  if (watch) assert(await p.isVisible(bar))
  else if (g !== 'snow') assert(await p.isVisible('.' + g + '[data-page=board]'))
}
async function watchGame(q, g, code, byCode, people = 1) {
  await q.bringToFront()
  if (byCode) {
    await enter(q, g)
    await q.click(g === 'snow' ? '[data-path=code]' : button(g, 'code'))
    await q.fill(codes[g], String(code))
    await q.click('[data-arc=code][data-kind=' + g + ']')
  } else {
    await q.waitForSelector(row(code) + ' [data-arc=watch]')
    await q.click(hall + ' [data-filter=watch]')
    assert((await q.innerText(row(code))).includes('机器人'))
    await shots(q, g + '-hall')
    if (g === 'mahjong') {
      await portraitNotice(q, 'rooms')
      await q.waitForSelector(row(code) + ' [data-arc=watch]')
      await q.setViewportSize({ width: 844, height: 390 })
      await shots(q, g + '-land-hall')
      await q.setViewportSize(desktop)
    }
    await q.click(row(code) + ' [data-arc=watch]')
  }
  await q.waitForSelector(bar)
  assert((await q.innerText(bar)).includes(String(code)))
  const ui =
    g === 'snow'
      ? '.ice-gallery [data-view=all]'
      : g === 'property'
        ? '.property .st-person'
        : '#arc-table article'
  await q.waitForSelector(ui)
  if (!byCode) await inMatchBook(q, g, true)
  if (g === 'property') {
    await q.waitForSelector('.st-preparing', { state: 'hidden' })
    assert.equal(await q.locator('.st-deck button,.st-command button').count(), 0)
    await q.waitForSelector('.property .st-watching [title]')
    await q.click('.property [data-focus="1"]')
    await q.waitForSelector('.property .st-watching[data-dealt="1"]')
    await q.waitForSelector('.property [data-focus="1"][aria-pressed=true]')
    if (!byCode) await shots(q, 'property-follow')
    await q.keyboard.press('Home')
    assert.equal(await q.locator('.property [data-focus][aria-pressed=true]').count(), 0)
    await q.keyboard.press('h')
    await q.waitForSelector('#arc-watch', { state: 'hidden' })
    await q.keyboard.press(byCode ? 'h' : 'x')
    await q.waitForSelector(bar)
    await q.click('.property [data-mj=scores]')
    await q.waitForSelector('.property dialog[open] .st-ranking')
    await q.keyboard.press('x')
    await q.waitForSelector('.property dialog[open]', { state: 'hidden' })
    assert(await q.isVisible(bar), 'closing the ranking must keep the spectator in the game')
    assert(await q.isVisible(ui))
    if (!byCode) {
      await q.click('.property [data-mj=overview]')
      await q.waitForTimeout(880)
      await q.mouse.move(755, 635)
      await q.mouse.down({ button: 'right' })
      await q.mouse.move(850, 578, { steps: 12 })
      await q.mouse.up({ button: 'right' })
      await q.mouse.wheel(0, 155)
      await shots(q, 'property-angle')
      await q.click('.property [data-mj=overview]')
      await q.waitForTimeout(920)
    }
    await q.keyboard.down('Tab')
    await q.waitForSelector('.property dialog[open] .st-ranking')
    const hands = q.locator('.property dialog[open] .st-all-hands [data-dealt]')
    assert.equal(await hands.count(), 4)
    assert((await hands.locator('.st-held').count()) >= 6)
    if (!byCode) await shots(q, 'property-hands')
    await q.keyboard.up('Tab')
  }
  if (g === 'snow') {
    await q.waitForSelector('.ice-gallery .arc-audience section button')
    await q.waitForSelector('.ice-gallery .arc-score .arc-team[data-side="2"]')
    assert.equal(await q.locator('.arc-audience .arc-hp[aria-valuenow]').count(), 4)
    assert.equal(await q.locator('.arc-audience .arc-bot').count(), 4 - people)
    const fold = q.locator('.ice-gallery [data-scout]')
    await fold.click()
    assert(!(await q.isVisible('.ice-gallery .arc-audience section')))
    await fold.click()
    await q.click('.arc-audience section button:nth-child(2)')
    await q.waitForSelector('.arc-audience section button:nth-child(2)[aria-pressed=true]')
    await shots(q, 'snow-follow')
    await q.click('.ice-gallery [data-view=all]')
    await q.waitForSelector('.ice-gallery .arc-pins button')
    assert.equal(await q.locator('.ice-gallery .arc-pins button').count(), 4)
    await q.click('.ice-gallery .arc-pins button:visible >> nth=0')
    await q.waitForSelector('.ice-gallery .arc-pins', { state: 'hidden' })
    await q.click('.ice-gallery [data-view=all]')
    await q.waitForTimeout(720)
  }
  if (!byCode) await shots(q, g + '-spectate')
  if (!byCode && (g === 'snow' || g === 'property')) {
    await q.setViewportSize({ width: 844, height: 390 })
    await shots(q, g + '-land-spectate')
    await q.setViewportSize(desktop)
  }
  if (g === 'mahjong' || g === 'doudizhu') {
    assert.equal(await q.locator('.arc-bot:visible').count(), (g === 'mahjong' ? 4 : 3) - people)
    const hands = q.locator('#arc-table [data-dealt]')
    assert.equal(await hands.count(), g === 'mahjong' ? 4 : 3)
    assert.equal(await hands.locator('.dd-back,.mj-back,button').count(), 0)
    assert((await hands.locator('.dd-card,.mj-tile').count()) > 24)
    const state = pages.find((item) => item.page === q).table
    assert(!('choices' in state.play) && !('tips' in state.play))
    if (state.play.landlord === null)
      assert.equal(await q.locator('#arc-table .arc-counter .dd-back').count(), 3)
    if (!byCode) await portraitNotice(q, 'spectator')
    await q.setViewportSize({ width: 844, height: 390 })
    await shots(q, g + '-land-spectate')
    await q.setViewportSize(desktop)
  }
  assert(!(await q.isVisible('#arc-rooms')))
  await q.keyboard.press('Space')
  assert.equal(await q.locator('.winter-book[open]').count(), 0)
  await q.waitForSelector(bar)
}
// Four local fixture windows, one live game per window. A third browser
// observes without a vote. Check both refusal and no-response paths.
async function scheduledGames(p, q, which) {
  const { FMM_TEST_C, FMM_PASS_C } = process.env
  assert(FMM_TEST_C && FMM_PASS_C)
  const observer = await login(FMM_TEST_C, FMM_PASS_C)
  const vote = '#arc-vote[open]'
  const playing = (g) => (g === 'snow' ? '.ice-tags' : '.' + g + '[data-page=board]')
  for (const g of which) {
    const code = await build(p, g)
    await enter(q, g)
    await browse(q, g)
    await q.click(row(code) + ' [data-arc=join]')
    await q.waitForSelector(g === 'snow' ? '.ice-details strong:not(:empty)' : '.' + g + ' .mj-code b')
    if (g !== 'snow') {
      await p.click('.' + g + ' [data-arc=fill]')
      await q.waitForFunction((g) => !document.querySelector('.' + g + ' [data-mj=ready]')?.disabled, g)
      await q.click(button(g, 'ready'))
    }
    await start(p, g, g !== 'snow')
    await q.waitForSelector(playing(g))
    await watchGame(observer, g, code, true, 2)
    const all = [p, q, observer]
    await Promise.all(
      all.map((page) => page.waitForSelector('body.arc-paused #arc-break:visible', { timeout: 65000 }))
    )
    console.log('paused', g)
    const stamp = pages[0].received.at(-1)
    assert(stamp.player)
    assert(pages[2].received.at(-1).watch)
    for (const u of pages) assert.equal(u.received.at(-1).start, stamp.start)
    await Promise.all([p, q].map((page) => page.waitForSelector(vote)))
    assert(!(await observer.isVisible(vote)))
    assert.equal(pages[0].received.at(-1).until - stamp.resume, 10000)
    await p.click(vote + ' [data-arc=yes]')
    await p.waitForSelector('#arc-break:has-text("已确认恢复")')
    assert(await q.isVisible(vote))
    if (g === 'snow' || g === 'mahjong') await q.click(vote + ' [data-arc=no]')
    await Promise.all(all.map((page) => page.waitForSelector('body:not(.arc-paused)', { state: 'attached' })))
    const resume = pages.map((u) => u.received.findLast((e) => e.op === 'live'))
    assert(resume.every((msg) => msg?.start === stamp.start && msg.at === resume[0].at))
    if (g === 'doudizhu' || g === 'property') assert(resume[0].at >= stamp.resume + 10000)
    else assert(resume[0].at < stamp.resume + 10000)
    await p.waitForSelector(playing(g))
    await q.waitForSelector('#games-open')
    await observer.waitForSelector(bar)
    const result = pages[0].table
    assert.equal(result.code, code)
    const seats = g === 'snow' ? result.players : result.seats
    assert.equal(seats.filter((m) => m.bot).length, seats.length - 1)
    await shots(p, g + '-resumed')
    await leave(p, g)
    await observer.waitForSelector('#games-open')
    assert(!(await observer.isVisible(bar)))
    console.log(
      'OK',
      g,
      'synchronized pause, observer excluded, bot takeover, gameplay restored, viewer released',
      resume[0].at - stamp.resume
    )
  }
}
try {
  const p = await login(FMM_TEST_A, FMM_PASS_A)
  const q = await login(FMM_TEST_B, FMM_PASS_B)
  const which = process.env.FMM_GAMES?.split(',') ?? ['mahjong', 'doudizhu', 'snow', 'property']
  if (process.env.FMM_ARCADE_PAUSE_TEST === '1') await scheduledGames(p, q, which)
  else
    for (const g of which) {
      const code = await build(p, g)
      pages[1].lastReused = null
      await enter(q, g)
      await browse(q, g)
      await q.waitForSelector(row(code) + ' [data-arc=join]')
      const listing = await q.innerText(row(code))
      assert(listing.includes(pages[0].name) && listing.includes('1 /'))
      // Wait for the real poller and verify the binary conditional reply
      // keeps the correct, joinable row focused without rebuilding the DOM.
      const join = row(code) + ' [data-arc=join]'
      await q.focus(join)
      const deadline = Date.now() + 8000
      while (Date.now() < deadline && !pages[1].lastReused) await q.waitForTimeout(50)
      const refreshed = pages[1].lastReused
      assert.equal(refreshed?.game, g, 'no 14-byte unchanged list reply from the browser poll')
      assert(refreshed.rooms.some((r) => r.code === code))
      assert.equal(await q.innerText(row(code)), listing)
      assert(await q.locator(join).evaluate((node) => document.activeElement === node))
      await shots(q, g + '-open')
      await q.click(row(code) + ' [data-arc=join]')
      await q.waitForSelector(g === 'snow' ? '.ice-details strong:not(:empty)' : '.' + g + ' .mj-code b')
      assert.equal(pages[1].table?.code, code)
      await leave(q, g)
      await enter(q, g)
      await browse(q, g)
      await q.waitForSelector(row(code) + ' [data-arc=join]')
      await start(p, g)
      await inMatchBook(p, g, false)
      await watchGame(q, g, code, false)
      await q.keyboard.press('x')
      await q.waitForSelector('#games-open')
      await watchGame(q, g, code, true)
      await leave(p, g)
      await q.bringToFront()
      await q.waitForSelector('#games-open')
      assert(!(await q.isVisible(bar)))
      assert(pages[1].received.some((x) => x.op === 'left' && x.message))
      console.log('OK', g, 'lobby, nicknames, seat, fill, observer by list and code, X, destruction')
      const secret = await build(p, g, true, true)
      await enter(q, g)
      await browse(q, g)
      await q.waitForFunction(() => document.querySelector('#arc-rooms .arc-filters small')?.textContent)
      assert.equal(await q.locator(row(secret)).count(), 0)
      await start(p, g, true)
      await q.bringToFront()
      await q.fill(hall + ' input', String(secret))
      if (g === 'snow') await q.waitForTimeout(2900)
      await q.click(hall + ' [data-arc=code]')
      await q.waitForSelector(hall + ' .arc-alert:visible')
      assert((await q.innerText(hall + ' .arc-alert')).includes('公开房间'))
      assert(!(await q.isVisible(bar)))
      await q.click(hall + ' [data-arc=back]')
      await q.keyboard.press('x')
      if (g === 'snow') await q.keyboard.press('x')
      if (await q.isVisible('#games-menu[open]')) await q.keyboard.press('x')
      await leave(p, g)
      console.log('OK', g, 'hidden with auto-fill, code-based viewer denied')
    }
  for (const { errors } of pages) assert.deepEqual(errors, [])
  assert(wire.api > 0 && wire.out > 0 && wire.in > 0)
  assert(wire.compact > 0 && wire.blocks > 0 && wire.bytes < wire.expanded)
  console.log('OK binary API and WS', JSON.stringify(wire))
} catch (e) {
  for (const [i, { page, errors }] of pages.entries()) {
    await shots(page, 'debug-' + i).catch(() => {})
    console.log(i, errors.slice(-2), (await page.locator('body').innerText()).slice(-340))
  }
  throw e
} finally {
  await browser.close()
}
