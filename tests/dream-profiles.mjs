import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'
import { loadWorld, survey } from './routes.mjs'
import { preset } from '../src/avatar-models.ts'
import { ensemble } from '../src/wardrobe.ts'
import { chapters } from '../src/core/passport.ts'
import { dreamRides } from '../src/dream-routes.ts'

// One isolated debug tab. Switch profiles synchronously between simulation
// steps, including both sides of the page curl and every vehicle in flight.
const server = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 4694, strictPort: true, watch: null, hmr: false },
})
const guest = {
  dress: { form: preset('mugi'), look: ensemble('spring'), badge: 1 },
  suits: ['spring', 'plum'],
  items: ['snowball', 'lantern'],
}
const tall = {
  ...guest,
  dress: { ...guest.dress, form: { ...preset('lumi'), stature: 105, breadth: 108, head: 107 } },
}
const stamps = ['bookTaken', 'paperStairs', 'bookPage2', 'treeStar', 'bookPage3']
const full = { version: 1, taken: true, folded: true, lamp: true, page: 3, star: true, completed: false }
const ready = chapters.find((c) => c.id === 'whale').goals.flatMap((g) => g.marks)
let browser, page
try {
  const { paths } = survey(loadWorld())
  const spots = Object.fromEntries(
    [...paths]
      .filter(([id]) => id === 'bayBook' || id.startsWith('dream'))
      .map(([key, { x, y, z, yaw }]) => [key, { x, y, z, yaw }])
  )
  const seconds = Object.fromEntries(Object.entries(dreamRides).map(([k, v]) => [k, v.seconds]))
  await server.listen()
  browser = await launch()
  page = await browser.newPage({ viewport: { width: 960, height: 610 } })
  page.setDefaultTimeout(60000)
  const errors = watch(page)
  const url = server.resolvedUrls.local[0]
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(url).origin ? r.continue() : r.abort()
  )
  await page.addInitScript(() => {
    window.addEventListener('fmm:ready', ({ detail: api }) => {
      window.port = api
      window.receipts = []
      window.emitted = []
      api.on('collection', (e) => receipts.push(e.id))
      api.on('own', (e) => emitted.push(e))
      // The ship is over town but its ticket is sold in the tide district.
      const before = api.districts()
      const pose = { x: 42.03, y: 32.33, z: 113.06, yaw: 0, grounded: true, crouching: false }
      const joined = api.setPeer('ship', { seat: 'seatRideskyShip/0', pose })
      window.coldShip = [before.includes('tide'), joined, api.districts().includes('tide')]
      api.remove('ship')
    })
  })
  const load = async () => {
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.port && window.game?.worldLoaded)
    await page.evaluate(() => {
      game.quality = 'low'
      game.resize()
      game.reduced = false
    })
  }
  const disk = () =>
    page.evaluate(() => ['passport', 'dream'].map((k) => JSON.parse(localStorage.getItem('fufu2027.' + k))))
  const frame = () =>
    page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  await load()
  assert.deepEqual(await page.evaluate(() => window.coldShip), [false, true, true])
  await page.evaluate((profile) => {
    const g = game,
      key = 'seatRideskyShip/0'
    const seat = g.play.catalog.seats.get(key)
    g.teleport(108.9, 166, 0, 0, 19)
    g.sit(seat)
    const p = port.readResumePose()
    if (!p.grounded || !g.acceptsPose(p) || p.x !== 108.9 || p.z !== 166 || !g.rides.active)
      throw Error('missing embarkation pose')
    const release = port.useProfile(profile)
    if (g.rides.active || g.seated || !g.acceptsPose(g.play.pose())) throw Error('floating guest')
    release()
    if (g.rides.active || g.seated || !g.acceptsPose(g.play.pose())) throw Error('unexpected reboarding')
  }, guest)
  const result = await page.evaluate(
    ({ guest, tall, spots, seconds }) => {
      const g = game,
        b = g.dreamBook
      const check = (v, msg) => {
        if (!v) throw Error(msg)
      }
      const use = (id) => check(b.act(g, id), 'can use ' + id)
      const step = (dt) => b.step(g, {}, dt)
      const move = (id) => {
        const { x, y, z, yaw } = spots[id]
        g.teleport(x, z, yaw, -0.18, y)
        check(g.near()?.id === id, 'near ' + id)
      }
      const xyz = () => JSON.stringify(g.pos.toArray())
      const layers = () =>
        g.scene.children.filter((m) => m.renderOrder >= 10002 && m.renderOrder <= 10004).length
      const valid = () => g.grounded && g.acceptsPose(g.play.pose())
      const snapshot = () => JSON.stringify([b.save(), g.passport.save(), port.readSelf().dress])
      let switches = 0
      const swap = (name, spot, zone) => {
        const before = snapshot(),
          count = receipts.length,
          n = emitted.length
        const release = port.useProfile(zone === 'town' ? guest : tall)
        check(g.pack.temporary && g.zone === 'town' && valid(), name + ' parked at the library')
        check(!b.busy && !b.save().taken && !port.readCollection().journey, name + ' fresh reader')
        check(!layers(), name + ' detached curl')
        release()
        release()
        check(!g.pack.temporary && g.zone === zone && valid() && xyz() === spot, name + ' resting point')
        check(!b.busy && snapshot() === before, name + ' old reader')
        check(receipts.length === count && emitted.length === n, name + ' no replay')
        switches++
      }
      move('bayBook')
      const library = xyz()
      use('bayBook')
      for (const dt of [0.35, 1.15]) {
        use('bayBook')
        step(dt)
        b.present(g)
        check(b.turning && layers() === 3, 'visible page curl')
        swap('page ' + dt, xyz(), g.zone)
      }
      move('dreamFold')
      use('dreamFold')
      step(0.5)
      swap('half-folded paper', xyz(), 'dream')
      check(!b.save().folded, 'no credit for partial fold')
      use('dreamFold')
      step(2)
      move('dreamLight')
      use('dreamLight')
      for (const id of [
        'dreamTrain',
        'dreamBoat',
        'dreamWindow',
        'dreamSeed',
        'dreamLeaf',
        'dreamWheel',
        'dreamSea',
        'dreamBubble',
        'dreamWhale',
      ]) {
        move(id)
        const dock = xyz()
        use(id)
        if (id in seconds) {
          step(seconds[id] * 0.58)
          check(b.riding && !g.grounded, id + ' in motion')
          const p = port.readResumePose()
          check(p.grounded && JSON.stringify([p.x, p.y, p.z]) === dock, id + ' resume dock')
          swap(id, dock, 'dream')
          if (id === 'dreamWheel') {
            use(id)
            step(seconds[id])
          }
        } else step(2)
      }
      b.exit(g)
      check(xyz() === library, 'exact library origin')
      return { switches, book: b.save(), marks: port.readCollection().journey, receipts }
    },
    { guest, tall, spots, seconds }
  )
  assert.equal(result.switches, 10)
  assert.deepEqual(result.book, full)
  assert.deepEqual(result.marks, stamps)
  assert.deepEqual(result.receipts, stamps)
  await frame()
  const original = await disk()
  assert.deepEqual(original[1], full)
  console.log(
    'OK both sides of a page turn, interrupted folding and all seven rides survive a different body profile'
  )
  const live = await page.evaluate(
    ({ guest, spots }) => {
      const g = game,
        b = g.dreamBook
      const check = (v, msg) => {
        if (!v) throw Error(msg)
      }
      const merge = (...journey) => check(port.restoreCollection({ journey }), 'merge ' + journey)
      const step = (dt) => b.step(g, {}, dt)
      const visit = (id) => {
        const { x, y, z, yaw } = spots[id]
        g.teleport(x, z, yaw, -0.18, y)
        check(b.act(g, id), 'visit ' + id)
      }
      const home = JSON.stringify(g.pos.toArray())
      const release = port.useProfile({ ...guest, collection: { journey: ['bookTaken'] } })
      receipts.length = 0
      visit('bayBook')
      step(0.42)
      merge('keepsakeWhale1', 'bookTaken', 'bookTaken')
      check(b.turning, 'unrelated receipt cannot interrupt the opening')
      step(2)
      visit('dreamFold')
      step(0.5)
      merge('paperStairs')
      check(b.busy, 'fold completes without being skipped')
      step(1)
      visit('dreamLight')
      visit('dreamTrain')
      step(2)
      merge('bookPage3', 'bookPage2', 'bookPage3')
      const saved = b.save()
      check(
        b.riding && saved.star && saved.page === 3 && saved.lamp,
        'late page retains the lamp and vehicle'
      )
      merge('treeStar')
      check(!port.restoreCollection({ journey: ['invalid'] }), 'reject invalid collection')
      check(!('journey' in port.readSelf()), 'no journal in pose')
      release()
      check(home === JSON.stringify(g.pos.toArray()) && !b.busy && g.zone === 'town', 'release in motion')
      return { receipts, book: b.save(), marks: port.readCollection().journey }
    },
    { guest, spots }
  )
  assert.deepEqual(live, { receipts: [], book: full, marks: stamps })
  await frame()
  assert.deepEqual(await disk(), original)
  console.log(
    'OK out-of-order, duplicate and in-flight updates preserve the current reader and never emit rewards'
  )
  await page.evaluate(
    (p) => {
      window.releaseReader = port.useProfile(p)
    },
    { ...guest, collection: { journey: ready } }
  )
  await page.keyboard.press('End')
  await page.click('#pass-whale')
  await page.click('#pass-prize button')
  await page.waitForSelector('#star-workshop')
  await page.evaluate(() => releaseReader())
  await page.waitForSelector('#panel', { state: 'hidden' })
  assert.equal(await page.locator('#star-workshop').count(), 0)
  await frame()
  assert.deepEqual(await disk(), original)
  console.log('OK switching readers closes the workshop without transferring the guest collection')
  for (const broken of ['dream', 'passport']) {
    await page.evaluate((k) => localStorage.setItem('fufu2027.' + k, '{truncated'), broken)
    await load()
    await frame()
    const [journal, book] = await disk()
    assert.deepEqual(journal.marks, stamps)
    assert.deepEqual(book, { ...full, lamp: false })
    assert.deepEqual(await page.evaluate(() => receipts), [])
  }
  assert.deepEqual(errors, [])
  console.log('OK each independent save recovers the other from malformed JSON without replaying events')
} catch (e) {
  await page?.screenshot({ path: output + 'dream-profiles-error.png' }).catch(() => {})
  throw e
} finally {
  await browser?.close()
  await server.close()
}
