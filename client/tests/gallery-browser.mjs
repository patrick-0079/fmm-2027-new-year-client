// Loopback only. Compare the rendered gallery with all seats through an
// entire game, its settlement, and the next deal in the same room.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { launch, watch } from '../../tests/browser-support.mjs'
import { driver } from './driver.mjs'
import { Decoder } from '../src/wire.ts'
import { checkGallery } from '../../server/tests/arcade-gallery.mjs'

const { FMM_SITE, FMM_API_ORIGIN, FMM_TEST_A, FMM_PASS_A } = process.env
for (const source of [FMM_SITE, FMM_API_ORIGIN]) {
  const url = new URL(source)
  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.origin, source)
}
const { login, connect } = driver(FMM_API_ORIGIN, FMM_SITE)
const dir = 'artifacts/arcade/'
await mkdir(dir, { recursive: true })
const browser = await launch()
const desktop = { width: 1440, height: 900 },
  landscape = { width: 844, height: 390 }
const page = await browser.newPage({ viewport: desktop })
const errors = watch(page)
page.setDefaultTimeout(15000)
const shots = async (name) => {
  await wait(175)
  await page.screenshot({ path: dir + name + '.png' })
}
const gallery = []
page.on('websocket', (s) => {
  if (new URL(s.url()).pathname !== '/ws') return
  const decoder = new Decoder()
  s.on('framereceived', ({ payload }) => {
    assert.notEqual(typeof payload, 'string', 'game socket must use binary data')
    const m = decoder.read(payload).value
    if (m?.op === 'table') {
      assert(m.watch)
      checkGallery(m)
      gallery.push(m)
    }
  })
})

async function until(test, label) {
  const until = Date.now() + 6500
  while (!test()) {
    if (Date.now() > until) throw Error('No ' + label)
    await wait(14)
  }
}
function act({ play: p, self, type }) {
  if (type === 'doudizhu') {
    if (self !== p.turn) return
    if (p.landlord === null) return { op: 'bid', value: 3 }
    return p.tips.length ? { op: 'play', cards: p.tips[0] } : { op: 'pass' }
  }
  if (!p.choices.length) return
  for (const kind of ['ron', 'tsumo', 'riichi', 'pon', 'chi', 'pass', 'discard']) {
    const choice = p.choices.findLastIndex((a) => a.kind === kind)
    if (choice >= 0) return { op: 'act', choice }
  }
  return { op: 'act', choice: 0 }
}
async function game(type) {
  const ddz = type === 'doudizhu',
    prefix = ddz ? 'FMM_DDZ_' : 'FMM_MJ_'
  const seats = process.env[prefix + 'USERS'].split(',')
  const pass = process.env[prefix + 'PASSWORD']
  const count = ddz ? 3 : 4
  assert.equal(seats.length, count)
  const users = []
  gallery.length = 0
  const command = (u, cmd) => u.client.send({ type, cmd })
  try {
    for (const account of seats) {
      const u = { private: new Map() }
      u.client = await connect(await login(account, pass), (m) => {
        if (m.type !== type || m.op !== 'table') return
        assert(!m.watch)
        checkGallery(m)
        u.table = m
        if (m.play) u.private.set(m.number + '/' + m.play.step, m.play.tiles ?? m.play.cards)
      })
      users.push(u)
    }
    command(users[0], { op: 'create' })
    await until(() => users[0].table, 'room')
    const { code, key } = users[0].table
    for (const u of users.slice(1)) command(u, { op: 'join', code })
    await until(() => users.every((u) => u.table?.seats.every(Boolean)), 'members')
    const ready = () =>
      users.forEach((u) => command(u, { op: 'ready', yes: true, epoch: u.table.epoch, key }))
    ready()
    await until(() => users.every((u) => u.table.play), 'deal')
    await page.click('#games-open')
    await page.click('#games-menu [data-game=' + type + ']')
    await page.click('[data-arc=browse][data-kind=' + type + ']')
    await page.click('#arc-rooms [data-room="' + code + '"] [data-arc=watch]')
    await page.waitForSelector('#arc-table [data-dealt]')
    assert(!(await page.isVisible('#arc-toast')), 'the previous table must not leave a stale notice')
    await page.keyboard.down('Tab')
    assert(!(await page.isVisible('#online-list')), 'spectating owns the table shortcut')
    await page.waitForSelector('#arc-table .arc-ranking:visible')
    assert.deepEqual(
      await page.locator('.arc-ranking header span').allTextContents(),
      ddz ? ['排名', '累计分'] : ['排名', '持点', '累计净分']
    )
    assert.deepEqual(
      await page.locator('.arc-ranking>div>b:last-child').allTextContents(),
      Array(count).fill('±0')
    )
    await shots(type + '-gallery-ranking')
    await page.keyboard.up('Tab')
    await page.waitForSelector('#arc-table .arc-ranking', { state: 'hidden' })
    const sound = page.locator('#arc-watch [data-arc="sound"]')
    const initialSound = await sound.getAttribute('aria-pressed')
    await sound.click()
    assert.notEqual(await sound.getAttribute('aria-pressed'), initialSound)
    await page.keyboard.press('m')
    assert.equal(await sound.getAttribute('aria-pressed'), initialSound)
    const checkVisible = async (frame) => {
      const held = frame.play.visibleHands
      const seen = await page
        .locator('#arc-table [data-dealt]')
        .evaluateAll((list) => list.map((e) => e.querySelectorAll('.mj-tile,.dd-card').length))
      assert.deepEqual(
        seen,
        held.map((a) => a.length)
      )
      assert.equal(
        await page
          .locator('#arc-table [data-dealt] button,#arc-table [data-dealt] .dd-back,#arc-table .mj-back')
          .count(),
        0
      )
      const overflow = await page
        .locator('#arc-table article')
        .evaluateAll((list) => list.map((n) => Math.ceil(n.scrollWidth - n.clientWidth)))
      assert(
        overflow.every((i) => i <= 1),
        'gallery overflows horizontally ' + overflow
      )
      const separated = await page.locator('#arc-table article').evaluateAll((nodes) =>
        nodes.every((node) => {
          const player = node.querySelector('.arc-identity').getBoundingClientRect()
          const cards = node.querySelector('[data-dealt]').getBoundingClientRect()
          return player.right <= cards.left + 1 || player.bottom <= cards.top + 1
        })
      )
      assert(separated, 'identity and the open hand must not overlap')
    }
    let steps = 0
    while (gallery.at(-1).play) {
      const frame = gallery.at(-1)
      const step = frame.play.step
      assert(++steps < 390)
      await until(() => users.every((u) => u.table?.play?.step === step), 'shared update')
      if (steps === 1 || steps === (ddz ? 8 : 39) || steps === (ddz ? 18 : 77)) {
        await page.setViewportSize(desktop)
        await checkVisible(frame)
        if (steps > 1) {
          await shots(type + '-mid')
          await page.setViewportSize(landscape)
          await checkVisible(frame)
          await shots(type + '-land-mid')
          await page.setViewportSize(desktop)
        }
      }
      let actions = 0
      for (const u of users) {
        const action = act(u.table)
        if (action) {
          command(u, { key, hand: frame.number, step, ...action })
          actions++
        }
      }
      assert(actions > 0)
      await until(() => gallery.at(-1)?.play?.step !== step, 'action')
      await wait(106)
    }
    const result = gallery.at(-1)
    await until(() => users.every((u) => u.table.report), 'settlement')
    for (const u of users) assert.deepEqual(u.table.report, result.report)
    await page.waitForSelector('#arc-table .arc-report')
    const signed = (n) => (n === 0 ? '±0' : n > 0 ? '+' + n : '−' + Math.abs(n))
    const report = page.locator('#arc-table .arc-report')
    assert.deepEqual(await report.locator('[data-up]').allTextContents(), result.report.delta.map(signed))
    assert.deepEqual(
      await report.locator('div>b:last-child').allTextContents(),
      result.report.points.map((n) => signed(ddz ? n : n - 50000))
    )
    if (!ddz)
      assert.deepEqual(
        await report.locator('div>b:first-of-type').allTextContents(),
        result.report.points.map(String)
      )
    await shots(type + '-gallery-end')
    await page.setViewportSize(landscape)
    assert(await report.evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await shots(type + '-gallery-end-land')
    await page.setViewportSize(desktop)
    ready()
    await until(() => gallery.at(-1).play && gallery.at(-1).number > result.number, 'next hand')
    await page.waitForSelector('#arc-table [data-dealt]')
    assert.deepEqual(
      gallery.at(-1).seats.map((s) => s.points),
      result.report.points
    )
    await checkVisible(gallery.at(-1))
    await until(() => users.every((u) => u.table.number > result.number), 'private next hand')
    let checked = 0
    for (const t of gallery) {
      if (!t.play) continue
      for (const u of users) {
        assert.deepEqual(t.play.visibleHands[u.table.self], u.private.get(t.number + '/' + t.play.step))
        checked++
      }
    }
    console.log(
      'OK',
      type,
      steps,
      'steps',
      checked,
      'hands verified, scores, public next deal, landscape and desktop'
    )
  } finally {
    await Promise.allSettled(users.map((u) => u.client.close()))
  }
  await page.waitForSelector('#games-open:visible')
}
try {
  await page.addInitScript(() => {
    for (const g of ['mahjong', 'doudizhu', 'property', 'snow'])
      localStorage.setItem('winter.guide.1.' + g, 'read')
  })
  await page.goto(FMM_SITE)
  await page.waitForSelector('#room-state[data-ready]')
  await page.fill('[name=account]', FMM_TEST_A)
  await page.fill('[name=password]', FMM_PASS_A)
  await page.click('#room-submit')
  await page.waitForSelector('#games-open')
  for (const gameType of ['mahjong', 'doudizhu']) await game(gameType)
  assert.deepEqual(errors, [])
} catch (error) {
  await shots('gallery-error')
  console.error(errors)
  throw error
} finally {
  await browser.close()
}
