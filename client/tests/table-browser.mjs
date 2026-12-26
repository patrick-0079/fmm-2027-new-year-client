import { strict as assert } from 'node:assert'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { launch, watch, output } from '../../tests/browser-support.mjs'
import { driver } from './driver.mjs'
import { listen } from '../src/mahjong/hints.ts'

async function checkWaitLayout(page) {
  // Exercise a wide wait without depending on the random opening hand.
  const panel = listen(
    Array.from({ length: 9 }, (_, i) => [i, 2, 3]),
    null,
    true
  )
  const original = page.viewportSize()
  for (const viewport of [original, { width: 844, height: 390 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(viewport)
    const fits = await page.locator('.mahjong .mj-felt').evaluate((felt, html) => {
      const template = document.createElement('template')
      template.innerHTML = html
      const example = template.content.firstElementChild
      felt.append(example)
      const wait = example.getBoundingClientRect()
      const above = felt.querySelector('.mj-person.side3').getBoundingClientRect()
      const below = felt.querySelector('.mj-person.side0').getBoundingClientRect()
      const rows = example.querySelectorAll('.mj-insight b').length
      const button = example.querySelector('[data-mj=waits]')
      const fits = button.scrollWidth <= button.clientWidth + 1
      example.remove()
      return fits && rows === 9 && wait.height > 0 && wait.top > above.bottom && wait.bottom < below.top
    }, panel)
    assert(fits, 'waits must leave both scores readable at width ' + viewport.width)
  }
  await page.setViewportSize(original)
}

// Local-only test. A full garden client is joined by authenticated game
// sockets. There are no debug endpoints and no server-side test players.
export async function checkTable(kind) {
  const { FMM_SITE, FMM_API_ORIGIN } = process.env
  const cards = kind === 'doudizhu'
  const count = cards ? 3 : 4
  const key = cards ? 'l' : 'j'
  const env = cards ? 'FMM_DDZ_' : 'FMM_MJ_'
  const password = process.env[env + 'PASSWORD']
  const others = cards ? '.mj.mahjong' : '.mj.doudizhu'
  const game = '.mj.' + kind
  const pocket = cards ? '.dd-pocket' : '.mj-pocket'
  const hand = cards ? '.dd-hand' : '.mj-hand'
  for (const source of [FMM_SITE, FMM_API_ORIGIN]) {
    const url = new URL(source)
    assert.equal(url.hostname, '127.0.0.1')
    assert.equal(url.origin, source)
  }
  const users = process.env[env + 'USERS'].split(',')
  assert.equal(new Set(users).size, count)
  assert(password)
  const { login, connect } = driver(FMM_API_ORIGIN, FMM_SITE)
  const browser = await launch(),
    clients = []
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = watch(page)
  // In dev the eight ?import modules have .webp paths but carry tiny JS
  // exports, not image bytes. Keep testing every actual request for artwork,
  // including preloads, CSS backgrounds and fetches under the same path.
  const artwork = []
  page.on('response', (response) => {
    const url = new URL(response.url())
    const match = url.pathname
      .split('/')
      .at(-1)
      .match(/^(town-[a-z]+|tiles|aces|frost|estate)(?:-[\w-]+)?\.webp$/)
    if (!match) return
    if (
      url.searchParams.has('import') &&
      response.request().resourceType() === 'script' &&
      /^(text|application)\/javascript\b/i.test(response.headers()['content-type'] ?? '')
    )
      return
    assert(response.ok(), 'missing artwork ' + match[1])
    artwork.push(match[1])
  })
  const capture = (name) => page.screenshot({ path: join(output, kind + '-' + name + '.png') })
  const background = async (selector) => {
    const width = await page.locator(selector).evaluate(async (el) => {
      const source = getComputedStyle(el).backgroundImage.match(/url\("([^"]+)"\)/)?.[1]
      if (!source) return 0
      const img = new Image()
      img.src = source
      await img.decode()
      return img.naturalWidth
    })
    assert(width >= 1024, selector + ' should have its complete background artwork')
  }
  const order = (c, cmd) => c.send({ type: kind, cmd })
  const button = (op) => page.locator(game + ' [data-mj=' + op + ']')
  page.setDefaultTimeout(30000)
  const wait = async (f) => {
    for (let i = 0; i < 140; i++) {
      if (f()) return
      await delay(50)
    }
    throw Error('timeout waiting for a table update')
  }
  try {
    await page.goto(FMM_SITE)
    await page.waitForSelector('#room-state[data-ready]')
    assert.equal(artwork.length, 0, 'no game covers before login')
    await page.fill('#room-login input[name=account]', users[0])
    await page.fill('#room-login input[name=password]', password)
    await page.click('#room-submit')
    await page.waitForSelector('#room-identity small:visible')
    await page.waitForSelector('#games-open')
    await delay(700)
    assert.deepEqual(
      new Set(artwork),
      new Set(['town-plaza', 'tiles', 'aces', 'frost', 'estate']),
      'preload all four covers and the central plaza, defer game scenery'
    )
    assert.equal(await page.locator('#snow-open,#mahjong-open,#doudizhu-open').count(), 0)
    await page.click('#games-open')
    await page.waitForSelector('#games-menu[open]')
    const choice = '#games-menu [data-game=' + kind + ']'
    assert.equal(await page.locator('#games-menu [data-game]').count(), 4)
    await background('#games-menu')
    await background(choice + ' .game-art > span')
    await page.click(choice)
    await page.click('.winter-book [data-wb=skip]')
    await button('create').waitFor()
    assert(!(await page.isVisible('#games-menu')))
    await page.keyboard.press('x')
    await page.waitForSelector('#games-menu[open]')
    assert(await page.locator(choice).evaluate((el) => el === document.activeElement))
    await page.keyboard.press(key)
    await button('create').waitFor()
    await page.keyboard.press(cards ? 'j' : 'l')
    assert(!(await page.isVisible(others)))
    await background(game)
    assert(artwork.includes(cards ? 'town-dusk' : 'town-teahouse'), 'load this game’s own lobby scene')
    await capture('lobby')
    await page.keyboard.press('r')
    assert(!(await page.isVisible('.frost-game')))
    await button('code').click()
    await page.fill('#mj-code', '1234')
    await page.keyboard.type('r')
    assert.equal(await page.inputValue('#mj-code'), '1234')
    await page.click('.mj-join [data-mj=back]')
    await button('create').click()
    const modes = page.locator(game + ' select[name=mode]')
    if (cards) assert.equal(await modes.count(), 0)
    else {
      assert.equal(await modes.inputValue(), 'endless')
      assert.match(await modes.locator('option:checked').innerText(), /无尽.*50,000/)
      await modes.selectOption('hanchan')
      assert.match(await modes.locator('option:checked').innerText(), /半庄.*25,000/)
      await modes.selectOption('endless')
    }
    await button('build').click()
    await button('invite').waitFor()
    assert.equal(await button('ready').count(), 0)
    await button('invite').click()
    await page.waitForSelector('#room-invites[open]')
    await page.keyboard.press('x')
    assert(!(await page.isVisible('#room-invites')))
    assert(await button('invite').isVisible())
    const code = Number(await page.textContent('.mj-code b'))
    for (const user of users.slice(1)) {
      const c = await connect(await login(user, password), (m) => {
        if (m.type === kind && m.op === 'table') c.table = m
      })
      clients.push(c)
      order(c, { op: 'join', code })
      await wait(() => c.table?.code === code)
    }
    await wait(() => clients.every((c) => c.table.seats.every(Boolean)))
    for (const c of clients) order(c, { op: 'ready', key: c.table.key, epoch: c.table.epoch, yes: true })
    await page.waitForFunction((n) => document.querySelectorAll('.mj-seat.ok').length === n, count - 1)
    assert(!(await page.isVisible(hand)))
    assert.deepEqual(
      await page.locator('.mj-seat .mj-points').allTextContents(),
      Array(count).fill(cards ? '0' : '50000')
    )
    await capture('waiting')
    await button('ready').click()
    await page.waitForSelector(pocket)
    await wait(() => clients.every((c) => c.table.play))
    if (cards) await background('.dd-sky')
    await delay(620)
    await capture('board')
    if (cards) {
      await wait(() => {
        const h = clients[0].table.play
        const c = clients.find((p) => p.table.self === h.turn)
        if (!c) return true
        if (c.step !== h.step && c.table.play.step === h.step) {
          c.step = h.step
          order(c, { op: 'bid', key: c.table.key, hand: c.table.number, step: h.step, value: 0 })
        }
        return false
      })
      await page.click('[data-dd="3"]')
      await wait(() => clients.every((c) => c.table.play.landlord === 0))
      await page.locator(pocket).nth(19).waitFor()
      assert.equal(await page.locator(pocket).count(), 20)
      const counter = page.locator('[data-dd=recorder]')
      assert.equal(await counter.getAttribute('aria-expanded'), 'false')
      await counter.click()
      assert.equal(await counter.getAttribute('aria-expanded'), 'true')
      assert(await page.locator('.dd-ledger').isVisible())
      await capture('counter')
      await counter.click()
      assert(!(await page.locator('.dd-ledger').isVisible()))
      await delay(720)
      const first = await page.locator(pocket).first().boundingBox()
      const last = await page.locator(pocket).nth(5).boundingBox()
      const selected = page.locator(pocket + '[aria-pressed=true]')
      await page.mouse.move(first.x + 9, first.y + 30)
      await page.mouse.down()
      await page.mouse.move(last.x + 9, last.y + 30, { steps: 9 })
      await page.mouse.up()
      assert.equal(await selected.count(), 6)
      await page.keyboard.press('x')
      assert.equal(await selected.count(), 0)
      await page.click('[data-dd=hint]')
      assert((await selected.count()) > 0)
      await capture('selection')
      await page.click('[data-dd=play]')
      await wait(() => clients.every((c) => c.table.play.recent.length === 1))
      await page.waitForSelector('.dd-trick')
    } else {
      // The browser does not always deal first. Let the other three seats
      // discard and decline calls until this seat has a legal discard.
      const tile = page.locator('.mj-pocket[data-choice]').first()
      const pass = page.locator('.mj-call.pass')
      const deadline = Date.now() + 10000
      while (!(await tile.isVisible())) {
        assert(Date.now() < deadline, 'waiting for the browser seat to discard')
        for (const c of clients) {
          const t = c.table,
            play = t.play
          if (!play || play.step === c.step) continue
          const choice = play.choices.findIndex((a) => a.kind === 'pass' || a.kind === 'discard')
          if (choice < 0) continue
          c.step = play.step
          order(c, { op: 'act', key: t.key, hand: t.number, step: play.step, choice })
        }
        if (await pass.isVisible()) await pass.click()
        await delay(60)
      }
      await tile.evaluate((button) => {
        button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))
        button.click()
      })
      await page.waitForSelector('.mj-pocket.selected')
      await page.keyboard.press('x')
      assert(!(await page.isVisible('.mj-pocket.selected')))
      assert(!(await button('leave').isVisible()))
      await checkWaitLayout(page)
    }
    await page.keyboard.down('Tab')
    await page.waitForSelector('.mj-standing')
    assert.equal(await page.locator('.mj-standing>div').count(), count)
    assert.deepEqual(
      await page.locator('.mj-standing header span').allTextContents(),
      cards ? ['排名', '累计分'] : ['排名', '持点', '累计净分']
    )
    assert.deepEqual(
      await page.locator('.mj-standing>div>b:last-child').allTextContents(),
      Array(count).fill('±0')
    )
    assert(
      await page
        .locator('.mj-standing>div')
        .evaluateAll((rows) => rows.every((row) => row.scrollWidth <= row.clientWidth + 1))
    )
    await capture('ranking')
    assert(!(await page.isVisible('#online-list')))
    if (cards) await page.waitForSelector('.dd-history')
    await page.keyboard.up('Tab')
    assert(!(await page.isVisible('.mj-standing')))
    await button('rules').click()
    await page.waitForSelector('.winter-book[open] .wb-article')
    await page.keyboard.press('x')
    assert(!(await page.isVisible('.winter-book[open] .wb-article')))
    assert(await page.isVisible(hand))
    await page.keyboard.press('x')
    await button('leave').waitFor()
    await button('leave').click()
    await page.waitForSelector(game, { state: 'hidden' })
    await wait(() => clients.every((c) => c.table.seats[0].away))
    await page.keyboard.press(key)
    await button('return').click()
    await page.waitForSelector(pocket)
    await wait(() => clients.every((c) => !c.table.seats[0].away))
    await page.keyboard.press('x')
    await button('leave').click()
    await page.waitForSelector(game, { state: 'hidden' })
    await page.keyboard.press(cards ? 'j' : 'l')
    await page.click('.winter-book [data-wb=skip]')
    await page.waitForSelector(others + ' [data-mj=create]')
    await page.keyboard.press('x')
    await page.waitForSelector(others, { state: 'hidden' })
    await page.keyboard.press('r')
    await page.click('.winter-book [data-wb=skip]')
    await page.waitForSelector('.frost-lobby')
    await page.keyboard.press('x')
    await page.waitForSelector('.frost-game', { state: 'hidden' })
    assert.deepEqual(errors, [])
    console.log(
      'OK ' +
        kind +
        ' full client login, garden, shared game selector, back, room code, ' +
        count +
        ' confirmations, Tab, X, leave/resume, separate lobbies and switching back to snow'
    )
  } catch (e) {
    console.log(
      'client diagnostics:',
      errors.slice(0, 3),
      await page.locator('body').evaluate((e) => e.className)
    )
    await capture('failure')
    throw e
  } finally {
    await browser.close()
    await Promise.all(clients.map((c) => c.close().catch(() => {})))
  }
}
