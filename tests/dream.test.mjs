import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Build } from '../src/blocks.ts'
import { Motion } from '../src/district.ts'
import { Game } from '../src/game.ts'
import { Passport } from '../src/core/passport.ts'
import { construct, connect } from '../src/world.ts'
import { bodyFor, preset, standardBody } from '../src/avatar-models.ts'
import { CollisionGrid, heightAt, stride, fitsHull, support, zoneAt, onMap } from '../src/rules.ts'
import {
  bubbleCount,
  bubbleStep,
  cloudDock,
  dreamChapter,
  dreamChapters,
  dreamLocations,
  dreamSpawns,
  dreamX,
  dreamZ,
  onDreamMap,
  treeStairs,
  treetop,
} from '../src/dream-layout.ts'
import { dreamRides } from '../src/dream-routes.ts'
import { stageFor, unfoldPaper } from '../src/dream-stage.ts'
import { DreamBook } from '../src/dream-play.ts'
import { grids, irradiance } from '../src/probes.ts'

const small = bodyFor({ ...preset('mugi'), stature: 95, breadth: 92, head: 93 })
const tall = bodyFor({ ...preset('lumi'), stature: 105, breadth: 108, head: 107 })

test('baked light covers every interaction and the upper ride paths at night', () => {
  const { build } = construct('dream')
  const { left, back, width, height, density } = grids.dream
  const light = irradiance(build.lights, 'dream')
  const k = density / 2
  const sample = (x, y, z) => {
    const i = Math.floor((x - left) * k)
    const j = Math.floor(y * k)
    const h = Math.floor((z - back) * k)
    return light[(i + width * k * (j + height * k * h)) * 4 + 3]
  }
  for (const a of dreamLocations) assert.ok(sample(a.x, a.y, a.z) >= 48, a.id)
  for (const [id, ride] of Object.entries(dreamRides)) {
    for (let i = 0; i <= 36; i++) {
      const a = ride.at(i / 36)
      assert.ok(sample(dreamX + a.x, a.y, dreamZ[ride.page] + a.z) > 12, id)
    }
  }
})

// Use the real teleport, proximity, obstacle and movement code, replacing
// only the GPU and the rest of town. Each reader owns a different world.
function reader() {
  const pages = construct('dream', true)
  const land = new Build()
  connect(land, 'dream', pages.build)
  land.root.action('bayBook', '拾书', -20, 0.34, 52, 1.58)
  const notices = [],
    events = []
  const districts = new Map([
    ['dream', pages],
    ['town', { motion: new Motion(land, new T.Scene()) }],
  ])
  const book = new DreamBook()
  const g = {
    land,
    passport: new Passport(),
    districts,
    notices,
    events,
    dreamBook: book,
    body: standardBody,
    pos: new T.Vector3(),
    velocity: new T.Vector2(),
    camera: new T.PerspectiveCamera(),
    grid: new CollisionGrid(),
    tripod: { clear() {}, otherBlocks: [], blocks: [] },
    toys: { blocks: [], clear() {} },
    session: {
      note(event) {
        events.push(event)
      },
    },
    addDistrict(id) {
      assert.ok(districts.has(id))
    },
    expeditionNotice(...message) {
      notices.push(message)
    },
    get build() {
      return land
    },
    get zone() {
      return zoneAt(this.pos.x, this.pos.z)
    },
    get motion() {
      return districts.get(this.zone).motion
    },
  }
  for (const name of ['near', 'nearby', 'obstacles', 'landing', 'teleport', 'home', 'halt', 'stand'])
    g[name] = Game.prototype[name]
  g.teleport(-20.49, 53, 0.34, -0.149, 0)
  g.heading = 2.501
  g.crouching = true
  const snapshot = () => [...g.pos.toArray(), g.yaw, g.pitch, g.heading, g.crouching]
  const start = snapshot()
  const use = (id) => {
    assert.equal(g.near()?.id, id)
    assert.ok(book.act(g, id), id)
  }
  const step = (dt, jump = false) => book.step(g, { jump }, dt)
  function approach(id) {
    const a = land.actions.find((a) => a.id === id)
    for (let i = 0; i < 24; i++) {
      const yaw = (i * Math.PI) / 12
      const x = a.x + 1.58 * Math.sin(yaw),
        z = a.z + 1.58 * Math.cos(yaw)
      const near = g.nearby(x, z)
      const y = support(x, z, a.y, 0, near, 0.002, g.body.radius)
      if (!fitsHull(x, z, y, near, g.body)) continue
      g.teleport(x, z, yaw, -0.1, y)
      if (g.near()?.id === id) return
    }
    assert.fail('No standing spot for ' + id)
  }
  function visit(id) {
    approach(id)
    use(id)
  }
  return { g, book, start, snapshot, step, use, approach, visit }
}

test('all three pages have sealed edges, working spawns and distinct action IDs', () => {
  const { g } = reader()
  assert.equal(dreamLocations.length, new Set(dreamLocations.map((a) => a.id)).size)
  for (const page of dreamChapters) {
    const { x, y, z } = dreamSpawns[page]
    assert.equal(dreamChapter(z), page)
    assert.ok(onDreamMap(x, z) && onMap(x, z))
    assert.equal(zoneAt(x, z), 'dream')
    assert.equal(heightAt(x, z), y)
    assert.ok(fitsHull(x, z, y, g.nearby(x, z), tall))
    for (const s of [-1, 1]) {
      for (const axis of ['x', 'z']) {
        const half = axis === 'x' ? 30 : 27
        for (let j = -half + 4; j <= half - 4; j++) {
          const x = dreamX + (axis === 'x' ? s * (half - 0.5) : j)
          const z = dreamZ[page] + (axis === 'z' ? s * (half - 0.5) : j)
          assert.equal(fitsHull(x, z, 0, g.nearby(x, z), small), false, [page, x, z].join(' / '))
        }
      }
    }
    assert.equal(onDreamMap(x, dreamZ[page] + 28), false)
    assert.equal(onDreamMap(x, dreamZ[page] - 28), false)
  }
})

test('switching the local reader resets the live book without touching another reader or issuing progress', () => {
  const a = reader(),
    b = reader()
  const complete = { version: 1, taken: true, folded: true, lamp: true, page: 3, star: true, completed: true }
  const checks = ({ g, book }, read) => {
    const page = stageFor(g.districts.get('dream').motion)
    const cover = stageFor(g.districts.get('town').motion)
    assert.equal(cover.open, Number(read))
    assert.equal(page.fold, Number(read))
    assert.equal(page.star, read)
    assert.equal(page.lamp, read)
    assert.equal(page.ride, undefined)
    assert.equal(page.phase, 0)
    const x = dreamX - 4,
      z = dreamZ[1] + 4.2
    assert.equal(support(x, z, 4, 0, g.nearby(x, z)) > 1, read)
    assert.equal(book.completed, read)
    assert.equal(book.busy, false)
  }
  let changed = 0
  a.book.onProgress = b.book.onProgress = () => changed++
  a.book.restore(complete)
  a.book.bind(a.g)
  b.book.bind(b.g)
  checks(a, true)
  checks(b, false)
  b.book.restore(complete)
  a.book.restore(null)
  checks(a, false)
  checks(b, true)
  b.visit('dreamTrain')
  b.step(1.4)
  assert.equal(b.book.riding, true)
  b.book.restore(null)
  checks(a, false)
  checks(b, false)
  assert.equal(changed, 0)
})

test('the strongest valid milestone survives either load order without replaying rewards', () => {
  const { g, book } = reader()
  const milestones = ['bookTaken', 'paperStairs', 'bookPage2', 'treeStar', 'bookPage3', 'whaleHome']
  const bookmark = (n) => ({
    version: 1,
    taken: n >= 1,
    folded: n >= 2,
    lamp: n >= 2,
    page: n >= 5 ? 3 : n >= 3 ? 2 : 1,
    star: n >= 4,
    completed: n >= 6,
  })
  book.onProgress = () => assert.fail('restoring a page must not award progress')
  g.passport.onRecord = () => assert.fail('loading a stamp must not emit a receipt')
  for (let local = 0; local <= milestones.length; local++) {
    for (let delivered = 0; delivered <= milestones.length; delivered++) {
      book.restore(bookmark(local))
      const marks = delivered ? [milestones[delivered - 1]] : []
      g.passport.restore({ version: 1, marks })
      book.reconcile(g)
      book.bind(g)
      const revision = book.revision
      book.reconcile(g)
      assert.equal(book.revision, revision)
      assert.deepEqual(book.save(), { ...bookmark(Math.max(local, delivered)), lamp: local >= 2 })
      assert.deepEqual(g.passport.save().marks, marks)
      const stage = stageFor(g.districts.get('dream').motion)
      assert.equal(stage.fold, Number(book.save().folded))
      assert.equal(stage.star, book.save().star)
      assert.equal(stage.lamp, book.save().lamp)
    }
  }
  assert.deepEqual(g.events, [])
})

function journalReader(reduced = true) {
  const scene = reader()
  const { g, book } = scene
  g.reduced = reduced
  const receipts = []
  g.passport.onRecord = (id) => receipts.push(id)
  book.onProgress = (id) => g.passport.collect(id)
  function load(marks) {
    g.passport.restore({ version: 1, marks })
    book.restore(g.passport.bookmark())
    book.bind(g)
  }
  return { ...scene, load, receipts }
}

test('a sparse final bookmark lets its reader recover each missing stamp by replaying that action', () => {
  const { g, book, use, visit, step, receipts, load } = journalReader()
  load([
    'bookTaken',
    'bookPage2',
    'bookPage3',
    'whaleHome',
    'keepsakeWhale1',
    'keepsakeWhale2',
    'keepsakeWhale3',
  ])
  assert.ok(book.completed)
  const saved = book.save()
  use('bayBook')
  visit('dreamLight')
  visit('dreamLight')
  assert.deepEqual(receipts, [])
  visit('dreamFold')
  visit('dreamFold')
  assert.deepEqual(receipts, ['paperStairs'])
  visit('dreamIndex2')
  visit('dreamWheel')
  step(12)
  step(0.02, true)
  assert.deepEqual(receipts, ['paperStairs'])
  assert.equal(g.passport.ready('whale'), false)

  // Park in mid-ride and mount another journal in the very same book.
  visit('dreamWheel')
  step(12)
  const first = g.passport.save()
  const resume = book.park(g)
  load(['bookTaken'])
  step(20)
  assert.deepEqual(g.passport.save().marks, ['bookTaken'])
  assert.equal(book.completed, false)
  assert.deepEqual(receipts, ['paperStairs'])
  load(first.marks)
  resume()
  assert.ok(!book.riding)
  assert.deepEqual(receipts, ['paperStairs'])
  for (let i = 0; i < 2; i++) {
    visit('dreamWheel')
    step(dreamRides.dreamWheel.seconds)
    assert.deepEqual(receipts, ['paperStairs', 'treeStar'])
    assert.deepEqual(book.save(), saved)
  }
  assert.ok(g.passport.craft('whale'))
  assert.ok(g.passport.unlocked('whale'))
})

test('advancing a sparse bookmark never credits unrelated earlier steps', () => {
  const { g, book, use, visit, step, receipts, load } = journalReader()
  load(['bookTaken', 'bookPage3'])
  use('bayBook')
  visit('dreamIndex3')
  visit('dreamWhale')
  step(dreamRides.dreamWhale.seconds)
  assert.ok(book.completed)
  assert.deepEqual(receipts, ['whaleHome'])
  assert.deepEqual(g.passport.save().marks, ['bookTaken', 'bookPage3', 'whaleHome'])
})

test('missing page receipts require actually reopening the book and landing on the page', () => {
  const { g, book, use, visit, step, receipts, load } = journalReader(false)
  load(['whaleHome'])
  assert.deepEqual(receipts, [])
  use('bayBook')
  step(2)
  visit('dreamIndex3')
  step(0.4)
  assert.deepEqual(receipts, ['bookTaken'])
  step(1.6)
  assert.deepEqual(receipts, ['bookTaken', 'bookPage3'])
  visit('dreamBack2')
  step(2)
  assert.deepEqual(receipts, ['bookTaken', 'bookPage3', 'bookPage2'])
  assert.ok(book.completed)
  assert.equal(book.save().page, 3)
  assert.equal(g.passport.progress('whale'), 1)
})

test('late stairs and queued stamps leave a safe foothold and do not interrupt a ride or a page turn', () => {
  const { g, book, step, use, visit, start, snapshot } = reader()
  use('bayBook')
  use('bayBook')
  const sync = (mark) => {
    assert.equal(g.passport.collect(mark, true), true)
    book.reconcile(g)
  }
  step(0.45)
  sync('bookTaken')
  assert.ok(book.turning)
  step(2)
  const stage = stageFor(g.motion)
  g.teleport(dreamX - 4, dreamZ[1] + 6, 0, -0.14, 0)
  sync('paperStairs')
  assert.equal(stage.fold, 1)
  assert.ok(g.pos.z > dreamZ[1] + 10)
  assert.ok(fitsHull(g.pos.x, g.pos.z, g.pos.y, g.nearby(g.pos.x, g.pos.z), g.body))
  visit('dreamLight')
  visit('dreamTrain')
  step(1)
  const riding = snapshot()
  const phase = stage.phase
  book.onProgress = () => assert.fail('duplicate progress')
  sync('bookPage3')
  sync('bookPage2')
  sync('treeStar')
  sync('whaleHome')
  assert.equal(book.completed, true)
  assert.equal(stage.star, true)
  assert.equal(stage.lamp, true)
  assert.equal(stage.ride, 'dreamTrain')
  assert.equal(stage.phase, phase)
  assert.deepEqual(snapshot(), riding)
  step(0.01, true)
  book.exit(g)
  assert.deepEqual(snapshot(), start)
})

test('changing reader during every ride returns the original reader to the dock and retains the library anchor', () => {
  const { g, book, step, use, approach, start, snapshot } = reader()
  g.reduced = true
  book.restore({ version: 1, taken: true, folded: true, lamp: true, page: 3, star: true, completed: false })
  for (const [id, ride] of Object.entries(dreamRides)) {
    use('bayBook')
    approach(id)
    const dock = snapshot()
    use(id)
    step(0.64 * ride.seconds)
    const old = book.save()
    const before = g.events.length
    g.body = tall
    const resume = book.park(g)
    book.restore(null)
    assert.equal(g.zone, 'town')
    assert.equal(book.busy, false)
    assert.equal(g.grounded, true)
    const stage = stageFor(g.districts.get('dream').motion)
    assert.equal(stage.ride, undefined)
    assert.equal(stage.fold, 0)
    assert.equal(stage.star, false)
    book.restore(old)
    g.body = standardBody
    resume()
    assert.equal(g.events.length, before)
    assert.deepEqual(snapshot(), dock)
    assert.ok(g.grounded && !book.busy && !book.completed)
    assert.equal(stage.fold, 1)
    assert.equal(stage.star, true)
    book.exit(g)
    assert.deepEqual(snapshot(), start)
  }
})

test('folding changes the live spatial index and all bodies can climb each route in 4 cm strides', () => {
  const { g } = reader()
  function walk(page, path, body) {
    const p = { x: dreamX + path[0][0], y: 0, z: dreamZ[page] + path[0][1] }
    for (const [x, z] of path.slice(1)) {
      const dx = dreamX + x - p.x,
        dz = dreamZ[page] + z - p.z
      const steps = Math.ceil(Math.hypot(dx, dz) / 0.04)
      for (let i = 0; i < steps; i++) {
        const near = g.nearby(p.x + dx / steps, p.z + dz / steps)
        const floor = stride(p, dx / steps, dz / steps, true, false, near, heightAt, false, body)
        assert.ok(Math.abs(p.y - floor) < 0.001 && fitsHull(p.x, p.z, p.y, near, body))
      }
      assert.ok(Math.hypot(p.x - dreamX - x, p.z - dreamZ[page] - z) < 0.001)
    }
    return p.y
  }
  const spiral = Array.from({ length: treeStairs.count }, (_, i) => {
    const a = ((i + 0.5) * Math.PI * 2) / treeStairs.count
    return [Math.sin(a) * treeStairs.radius, treeStairs.z + Math.cos(a) * treeStairs.radius]
  })
  const bubbles = Array.from({ length: bubbleCount }, (_, i) => {
    const { x, z } = bubbleStep(i)
    return [x, z]
  })
  for (const body of [small, standardBody, tall]) {
    unfoldPaper(g.land.blocks, false)
    assert.equal(
      walk(
        1,
        [
          [-4, 11.45],
          [-4, 0],
        ],
        body
      ),
      0
    )
    unfoldPaper(g.land.blocks, true)
    assert.equal(
      walk(
        1,
        [
          [-4, 11.45],
          [-4, -7.22],
          [14.97, -7.22],
          [14.97, -20.1],
        ],
        body
      ),
      6.4
    )
    assert.equal(walk(2, [[-1, 3.1], ...spiral, [9.4, 3.1]], body), treetop)
    assert.equal(walk(3, [[-1, 11.5], ...bubbles, [0, -8]], body), cloudDock.y)
  }
})

test('vehicle paths and stops keep the tallest passenger clear of the scenery', () => {
  const { g } = reader()
  for (const [id, ride] of Object.entries(dreamRides)) {
    let last
    for (let i = 0; i <= 600; i++) {
      const p = ride.at(i / 600)
      const x = dreamX + p.x,
        z = dreamZ[ride.page] + p.z
      assert.ok(onDreamMap(x, z) && p.y >= 0 && p.y + tall.height < 38 && Number.isFinite(p.heading), id)
      assert.ok(fitsHull(x, z, p.y, g.nearby(x, z), tall), id + ' blocked at ' + i)
      if (last) assert.ok(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) < 0.53, id)
      last = p
    }
    const { x, y, z } = ride.stop
    assert.ok(fitsHull(x, z, y, g.nearby(x, z), tall), id)
    assert.ok(Math.abs(support(x, z, y, 0, g.nearby(x, z), 0.002, tall.radius) - y) < 0.002, id)
  }
})

test('pickup, chapter gates, personal effects, wheel inversion and the whale ending preserve the exact bookmark', () => {
  const { g, book, start, snapshot, step, use, visit, receipts } = journalReader(false)
  const other = reader()
  assert.match(book.title('bayBook'), /捡起/)
  use('bayBook')
  assert.match(book.title('bayBook'), /打开/)
  step(1)
  assert.equal(stageFor(g.motion).open, 1)
  assert.equal(stageFor(other.g.motion).open, 0)
  use('bayBook')
  assert.ok(book.busy)
  assert.equal(book.act(g, 'bayBook'), false)
  step(0.55)
  assert.equal(g.zone, 'town')
  step(0.6)
  assert.equal(g.zone, 'dream')
  assert.equal(g.near(), undefined)
  step(1)
  assert.equal(book.busy, false)
  assert.equal(book.act(g, 'dreamWheel'), false)
  assert.equal(book.act(g, 'dreamFold'), false)
  visit('dreamIndex2')
  assert.equal(book.busy, false)
  visit('dreamWindow')
  assert.equal(book.busy, false)
  visit('dreamFold')
  const stage = stageFor(g.motion)
  step(0.55)
  assert.ok(stage.fold > 0 && stage.fold < 1)
  assert.equal(book.save().folded, false)
  step(0.6)
  assert.equal(book.save().folded, true)
  visit('dreamLight')
  assert.equal(stage.lamp, true)
  visit('dreamWindow')
  step(2)
  assert.equal(book.save().page, 2)
  visit('dreamWind')
  assert.ok(stage.breeze > 0)
  visit('dreamNest')
  visit('dreamSea')
  assert.equal(book.busy, false)
  visit('dreamWheel')
  step(8)
  book.present(g)
  assert.ok(Math.abs(g.camera.rotation.z) > 3.1)
  assert.equal(stage.star, true)
  assert.equal(book.save().star, false)
  step(8)
  assert.equal(book.save().star, true)
  assert.equal(stage.breeze, 0)
  visit('dreamSea')
  step(2)
  assert.equal(book.save().page, 3)
  visit('dreamEcho')
  visit('dreamJelly')
  assert.ok(stage.glow > 0)
  visit('dreamWhale')
  step(23)
  assert.ok(book.completed)
  step(2)
  assert.deepEqual(snapshot(), start)
  assert.deepEqual(
    g.events.map((e) => e.zone),
    ['dream', 'dream', 'dream', 'town']
  )
  assert.equal(other.book.completed, false)
  assert.equal(stageFor(other.g.districts.get('dream').motion).star, false)
  assert.deepEqual(receipts, ['bookTaken', 'paperStairs', 'bookPage2', 'treeStar', 'bookPage3', 'whaleHome'])
})

test('all rides support a jump or action to return and ordinary teleport cancels local animations', () => {
  const { g, book, snapshot, step, approach, use, visit } = reader()
  for (const [id, ride] of Object.entries(dreamRides)) {
    for (const jump of [false, true]) {
      approach(id)
      const start = snapshot()
      use(id)
      assert.equal(g.near()?.id, 'dreamDismount')
      assert.ok(book.cameraReach > 5)
      step(ride.seconds * 0.55)
      if (jump) step(0.02, true)
      else use('dreamDismount')
      assert.equal(book.riding, false)
      assert.equal(stageFor(g.motion).ride, undefined)
      assert.equal(stageFor(g.motion).star, false)
      assert.deepEqual(snapshot(), start)
      assert.equal(book.completed, false)
    }
    if (id !== 'dreamWhale') {
      use(id)
      step(ride.seconds)
      assert.deepEqual(g.pos.toArray(), [ride.stop.x, ride.stop.y, ride.stop.z])
      assert.equal(book.busy, false)
      book.restore(null)
    }
  }
  visit('dreamTrain')
  step(3)
  g.teleport(-20.49, 53)
  assert.equal(book.busy, false)
  assert.equal(stageFor(g.districts.get('dream').motion).ride, undefined)
  visit('dreamFold')
  step(0.36)
  g.teleport(-20.49, 53)
  assert.equal(book.save().folded, false)
  assert.equal(book.busy, false)
})

test('validated local saves unlock direct visits, previous pages and motion-reduced travel', () => {
  const { g, book, start, step, snapshot, use, visit } = reader()
  const blank = book.save()
  const final = { version: 1, taken: true, folded: true, lamp: true, page: 3, star: true, completed: true }
  for (const raw of [null, 1, [], { ...final, version: 2 }, { ...final, taken: 'true' }]) {
    book.restore(raw)
    assert.deepEqual(book.save(), blank)
  }
  book.restore({ ...final, star: false })
  assert.deepEqual(book.save(), { ...final, page: 2, star: false, completed: false })
  book.restore({ ...final, folded: false })
  assert.deepEqual(book.save(), { ...blank, taken: true })
  book.restore({ ...final, other: 'not persisted' })
  const copy = book.save()
  copy.taken = false
  assert.deepEqual(book.save(), final)
  g.reduced = true
  use('bayBook')
  assert.equal(stageFor(g.motion).fold, 1)
  assert.equal(stageFor(g.motion).lamp, true)
  assert.equal(book.busy, false)
  visit('dreamIndex3')
  assert.equal(dreamChapter(g.pos.z), 3)
  visit('dreamBack2')
  assert.equal(dreamChapter(g.pos.z), 2)
  visit('dreamWheel')
  step(8)
  book.present(g)
  assert.equal(g.camera.rotation.z, 0)
  step(0.1, true)
  visit('dreamBack1')
  visit('dreamIndex2')
  visit('dreamHome2')
  assert.deepEqual(snapshot(), start)
  use('bayBook')
  visit('dreamTrain')
  step(1.3)
  g.home()
  assert.deepEqual(snapshot(), start)
  assert.deepEqual(book.save(), final)
})

test('book actions reject remote calls and unsafe return positions have a grounded alternative', () => {
  const { g, book, start, snapshot, use, step, visit } = reader()
  g.teleport(-14, 53)
  assert.equal(book.act(g, 'bayBook'), false)
  g.pos.set(...start.slice(0, 3))
  g.seated = {}
  assert.equal(book.act(g, 'bayBook'), false)
  g.seated = null
  use('bayBook')
  use('bayBook')
  step(2)
  assert.equal(book.act(g, 'bayBook'), false)
  g.land.root.solid(start[0], 0.8, start[2], 0.9, 1.6, 0.9, 0)
  visit('dreamHome1')
  step(2)
  assert.equal(g.zone, 'town')
  assert.notDeepEqual(snapshot().slice(0, 3), start.slice(0, 3))
  assert.ok(fitsHull(g.pos.x, g.pos.z, g.pos.y, g.land.blocks, g.body))
  assert.equal(g.near()?.id, 'bayBook')
})
