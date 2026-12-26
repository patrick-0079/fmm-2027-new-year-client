import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { layout } from '../scripts/catalog.mjs'
import { Catalog } from '../src/core/catalog.ts'
import { readCommand } from '../src/core/events.ts'
import { Room } from './room-fixture.ts'
import { Session } from '../src/core/session.ts'
import { actionScope, activityIds, targets, litBuds, stampFor, workshops } from '../src/core/scene-events.ts'
import { fly, flightBounds } from '../src/core/flight.ts'
import { isLauncher, boxes } from '../src/core/items.ts'
import { preset } from '../src/avatar-models.ts'
import { ensemble } from '../src/wardrobe.ts'
import { construct } from '../src/world.ts'
import { origins, TOWER } from '../src/rules.ts'
const { districts, seats } = layout()
const map = new Catalog(districts)
const wire = (data) => JSON.parse(JSON.stringify(data))
const action = (target, zone = map.zones.get(target) ?? 'town', type = 'interact') => ({ type, target, zone })
// Floors below sea level have negative world coordinates.
const poseAt = ({ x, y, z }) => ({ x, y: y - 0.75, z, grounded: true, crouching: false, yaw: 0 })

test('the simulation dependency graph contains no DOM, WebGL, network, or client entry points', () => {
  const seen = new Set()
  function check(path) {
    if (seen.has(path)) return
    seen.add(path)
    const s = readFileSync(path, 'utf8')
    assert.doesNotMatch(
      s,
      /\b(document|window|localStorage|fetch|WebSocket|requestAnimationFrame|setInterval|Math\.random)\b/,
      path
    )
    for (const [, dep] of s.matchAll(/(?:from\s+|import\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      assert.match(dep, /^\.\.?\//)
      check(resolve(dirname(path), dep))
    }
  }
  for (const f of readdirSync('src/core')) if (f.endsWith('.ts')) check(resolve('src/core', f))
})
test('all mainland actions, impact boxes and camp objects have an explicit replication scope', () => {
  assert.ok(map.actions.size >= 94)
  assert.equal(map.seats.size, seats.length)
  for (const { zone, actions, impacts } of districts) {
    for (const a of actions) {
      const scope = actionScope(a.id)
      assert.equal(a.scope, scope)
      assert.notEqual(scope, 'unknown', a.id)
      assert.equal(!!readCommand(action(a.id)), scope === 'scene', a.id)
      if (scope === 'scene') {
        assert.ok(map.allows(action(a.id), poseAt(a)), a.id)
        assert.equal(map.allows(action(a.id), { ...a, y: a.y - 5 }), false)
      }
    }
    for (const target of impacts) {
      assert.equal(actionScope(target), 'scene')
      assert.ok(map.allows(action(target, zone, 'impact')))
    }
  }
  for (const a of construct('meadow', true).build.actions) assert.notEqual(actionScope(a.id), 'unknown')
  // All twelve targeted social actions in the existing multiplayer room.
  for (const id of 'bell fox apple water tree lily moon baker wish snow1 snow2 snow3'.split(' ')) {
    assert.ok(map.actions.has(id), id)
    assert.equal(actionScope(id), 'scene', id)
  }
  for (const id of ['jelly1', 'lamb7', 'camp', 'wreath', 'echo']) assert.equal(actionScope(id), 'personal')
  for (const [, a] of map.seats) {
    assert.ok(map.allows({ type: 'sit', key: a.key }, poseAt(a)))
    assert.ok(Number.isFinite(a.heading))
  }
  assert.equal(map.allows(action('bell', 'garden')), false)
  assert.ok(Math.abs(map.target('bell').z - (origins.town.z - TOWER.z - 1.161)) < 0.00001)
  const [a, b, c] = targets.map((id) => map.target(id))
  assert.ok(a.y < b.y && b.y < c.y)
  assert.ok(a.z !== c.z && a.x !== b.x && a.angle !== c.angle)
  assert.equal(map.allows(action(a.id, 'garden')), false)
  assert.equal(readCommand(action(a.id, 'garden')), undefined)
})
test('a solo action and the accepted JSON result produce the same state without an echo or re-scoring', () => {
  const room = Session.room(),
    solo = new Session(),
    sent = [],
    gaps = []
  const guest = new Session({
    actor: 21,
    intercept: (m) => {
      sent.push(wire(m))
      return true
    },
    onGap: (a, b) => gaps.push([a, b]),
  })
  const seen = []
  const off = guest.subscribe((m) => seen.push(m))
  room.commit(21, { type: 'join' }, 1000)
  assert.equal(guest.restore(wire(room.snapshot())), 'applied')
  const apply = (m, at) => {
    solo.tick(at)
    assert.equal(solo.dispatch(m), true)
    assert.equal(guest.dispatch(m), true)
    assert.equal(sent.length, 1)
    const packet = wire(room.commit(21, sent.shift(), at))
    guest.tick(at + 7600)
    const length = seen.length
    assert.equal(guest.receive(packet), 'applied')
    assert.equal(guest.receive(packet), 'stale')
    assert.equal(seen.length, length + 1)
    assert.equal(sent.length, 0)
    assert.deepEqual(guest.snapshot().scenes, solo.snapshot().scenes)
    return packet.event
  }
  apply(action('trailGuide'), 1300)
  apply(action('budSun', 'courage', 'align'), 2138)
  assert.equal(apply(action('budSun', 'courage', 'align'), 2211).outcome, 'repeat')
  apply(action('budDusk', 'courage', 'align'), 2418)
  assert.equal(apply(action('budDawn', 'courage', 'align'), 2425).outcome, 'win')
  assert.equal(guest.scenes.courage.count('bloom'), 1)
  apply(action('oven'), 3018)
  assert.equal(apply(action('oven'), 3200).outcome, 'wait')
  assert.equal(apply(action('oven'), 5668).outcome, 'ok')
  const gap = room.commit(21, action('snow1'), 5700)
  const after = room.commit(21, action('bell'), 5750)
  assert.equal(guest.receive(after), 'gap')
  assert.deepEqual(gaps, [[gap.seq, after.seq]])
  assert.equal(guest.scenes.town.count('bell'), 0)
  const old = guest.snapshot(),
    events = seen.length
  assert.equal(guest.restore(wire(room.snapshot())), 'applied')
  assert.equal(guest.scenes.town.count('bell'), 1)
  assert.equal(guest.scenes.garden.count('snow1'), 1)
  assert.equal(guest.restore(old), 'stale')
  assert.equal(guest.receive(gap), 'stale')
  assert.equal(seen.length, events)
  off()
  guest.receive(room.commit(21, action('snow1'), 5800))
  assert.equal(seen.length, events)
})

test('pose channel, seat contention and leaving a room do not depend on draw distance', () => {
  const host = new Room(districts, (_p, m) => m.type !== 'impact')
  const a = seats.find((s) => s.id === 'bed' && s.key.endsWith('/0'))
  const sit = { type: 'sit', key: a.key }
  for (const id of [1, 2]) {
    host.join(id, 200)
    assert.equal(host.handle(id, sit, 200), undefined)
    assert.ok(host.pose(id, poseAt(a), 204))
    assert.equal(host.pose(id, poseAt(a), 203), undefined)
    assert.equal(host.pose(id, { ...poseAt(a), z: Infinity }, 205), undefined)
    assert.equal(host.handle(id, action('bell'), 210), undefined)
    assert.equal(host.handle(id, action('bell', 'town', 'impact'), 210), undefined)
  }
  assert.equal(host.state.sequence, 2)
  assert.ok(host.handle(1, sit, 212))
  assert.equal(host.handle(2, sit, 215), undefined)
  assert.ok(host.leave(1, 220))
  assert.ok(host.handle(2, sit, 221))
  assert.ok(host.handle(2, { type: 'rise' }, 225))
  assert.equal(host.state.occupied(a.key), false)
  assert.equal(host.handle(2, { type: 'leave' }, 230), undefined)
  assert.equal(host.handle(2, { type: 'sit', key: 'benchNotHere/0' }, 235), undefined)
  const remote = Session.room()
  assert.equal(remote.restore(wire(host.state.snapshot())), 'applied')
  assert.deepEqual(remote.snapshot(), host.state.snapshot())
})
test('private state, credentials, album and custom outfit favorites stay off the wire', () => {
  const sent = [],
    seen = [],
    s = new Session({
      actor: 1,
      intercept: (m) => {
        sent.push(wire(m))
        return true
      },
    })
  s.subscribe((m) => seen.push(m))
  for (const id of ['memory', 'diary', 'ribbon', 'imprint', 'jelly0', 'wreath', 'lamb1']) {
    s.dispatch(
      action(
        id,
        id.startsWith('jelly') || id.startsWith('lamb') || id === 'wreath'
          ? 'meadow'
          : id === 'imprint'
            ? 'town'
            : 'garden'
      )
    )
  }
  s.note({ type: 'camera', action: 'shutter' })
  s.note({ type: 'postcard', action: 'write' })
  s.note({ type: 'travel', zone: 'meadow' })
  s.dispatch({ type: 'gesture', kind: 'swing' }, true)
  assert.equal(stampFor(s.scenes.town), 0)
  assert.equal(sent.length, 0)
  assert.equal(seen.length, 11)
  assert.ok(seen.every((m) => m.scope === 'private'))
  assert.deepEqual(s.snapshot().scenes, {
    garden: [],
    town: [],
    courage: [],
    hill: [],
    ridge: [],
    dream: [],
    tide: [],
  })
  const host = new Session()
  assert.equal(s.restore(wire(host.snapshot())), 'applied')
  assert.equal(stampFor(s.scenes.town), 0)
  s.dispatch({ ...action('post'), actor: 99, body: 'personal card', token: 'token' })
  s.dispatch({
    type: 'dress',
    dress: {
      form: preset('fufu'),
      look: { ...ensemble('berry'), top: 'none', bottom: 'none' },
      favorites: ['secret'],
    },
  })
  assert.deepEqual(sent[0], action('post'))
  assert.equal('favorites' in sent[1].dress, false)
  assert.notEqual(sent[1].dress.look.top, 'none')
  assert.notEqual(sent[1].dress.look.bottom, 'none')
  for (const m of sent) assert.equal(s.receive(wire(host.commit(1, m))), 'applied')
  assert.equal(sent.length, 2)
  assert.equal(s.roster.get(1).dress.form.model, 'fufu')
  const before = s.snapshot()
  for (const packet of [
    null,
    {},
    { seq: 40 },
    { ...before, players: [null] },
    { ...before, scenes: { ...before.scenes, garden: [{ key: 'imprint', count: 1, at: 1 }] } },
  ]) {
    assert.equal(s.restore(packet), 'invalid')
    assert.deepEqual(s.snapshot(), before)
  }
  const busted = wire(host.commit(1, action('bell')))
  busted.event.changes[0].count = NaN
  assert.equal(s.receive(busted), 'invalid')
  assert.deepEqual(s.snapshot(), before)
})
test('unlimited items have bounded, deterministic launch geometry and a swept player contact hook', () => {
  const s = new Session()
  for (const item of ['snowball', ...boxes]) {
    if (item === 'sparkler') continue
    const flight = {
      item,
      pos: { x: 3, y: 2.5, z: 1 },
      velocity: { x: 0, y: 0, z: -17 },
      yaw: 0.2,
      seed: 321,
    }
    const packet = s.commit(1, { type: 'launch', flight })
    assert.deepEqual(wire(packet).event.flight, flight)
    const other = flightBounds(wire(flight))
    assert.deepEqual(other, flightBounds(flight))
    assert.equal(!!other.solid, item !== 'snowball' && !isLauncher(item))
  }
  assert.equal(readCommand({ type: 'launch', flight: { item: 'invalid' } }), undefined)
  const q = { pos: { x: 2, y: 2, z: 0 }, velocity: { x: 0, y: 0, z: -16 }, distance: 0 }
  const hit = fly(
    q,
    'snowball',
    0.15,
    () => 0,
    () => undefined,
    (p, d, limit, r) => {
      assert.ok(limit < 0.08 && d.z < 0 && r > 0)
      if (p.z < -0.5) return limit * 0.5
    }
  )
  assert.equal(hit.player, true)
  assert.ok(q.pos.z > -0.65 && q.pos.z < -0.5)
})
test('room games reset and progress through explicit patches rather than scores in HUD code', () => {
  const s = new Session()
  const run = (id, zone = 'courage', type = 'interact') => s.commit(1, action(id, zone, type)).event
  run('range', 'garden')
  for (let i = 1; i <= 3; i++)
    assert.equal(run(targets[i - 1], 'garden', 'impact').outcome, i === 3 ? 'win' : 'hit')
  assert.equal(run(targets[2], 'garden', 'impact').outcome, 'repeat')
  run('range', 'garden')
  assert.equal(s.scenes.garden.count('hoopsWin'), 0)
  for (const n of [1, 4, 2, 1]) run('tone' + n, 'courage', 'impact')
  assert.equal(s.scenes.courage.count('tone1'), 2)
  for (const id of ['budSun', 'budDawn', 'budDusk']) run(id)
  assert.equal(litBuds(s.scenes.courage), 0)
  for (const id of ['budSun', 'budSun', 'budDusk']) run(id, 'courage', 'align')
  assert.equal(litBuds(s.scenes.courage), 2)
  assert.equal(run('budDawn', 'courage', 'align').outcome, 'win')
  assert.equal(run('constellation').outcome, 'win')
  assert.equal(s.scenes.courage.count('bloom'), 2)
  run('budSun')
  assert.equal(litBuds(s.scenes.courage), 0)
  assert.equal(s.scenes.courage.count('bloom'), 0)
  for (let n = 0; n < 4; n++) run('drum', 'town')
  assert.equal(s.scenes.town.count('drumWin'), 1)
  for (const [id] of Object.values(workshops)) assert.ok(activityIds.has(id))
})

test('passive observers preserve solo results; handlers are per action, isolated and cancelable', async () => {
  const { HooksBus } = await import('../src/core/hooks.ts')
  const s = new Session(),
    errors = [],
    actions = [],
    all = [],
    pending = []
  const hooks = new HooksBus(
    s,
    (id) => (id === s.actor ? null : id),
    (e) => errors.push(e)
  )
  const snow = action('snow1', 'garden')
  assert.equal(s.intercept, undefined)
  const stop = hooks.on('own', (m) => actions.push(m.type))
  const unwatch = hooks.on('event', (e, c) => all.push([e.type, c.scope, c.actor]))
  const mutator = hooks.on('command', (m) => {
    m.target = 'bell'
  })
  const take = hooks.handle('sit', ({ key }, finish) => {
    pending.push([key, finish])
  })
  assert.throws(() => hooks.handle('sit', () => true))
  assert.equal(s.dispatch(snow), true)
  assert.equal(s.scenes.garden.count('snow1'), 1)
  assert.equal(s.scenes.garden.count('bell'), 0)
  const chair = { type: 'sit', key: 'bed/0' }
  assert.equal(s.dispatch(chair), true)
  assert.equal(s.occupied(chair.key), false)
  assert.equal(pending[0][1].accept(), true)
  assert.equal(pending[0][1].accept(), false)
  assert.equal(s.occupied(chair.key), true)
  assert.equal(s.dispatch({ type: 'rise' }), true)
  assert.equal(s.dispatch(chair), true)
  take()
  assert.equal(pending[1][1].accept(), false)
  const intercept = hooks.handle('action', () => false)
  const forced = hooks.handle('gesture', () => true)
  assert.equal(s.dispatch(chair), false)
  assert.equal(s.dispatch({ type: 'gesture', kind: 'swing' }), true)
  assert.equal(s.dispatch(action('diary', 'garden')), true)
  assert.equal(s.apply(5, { type: 'join' }), true)
  assert.equal(s.apply(5, { type: 'gesture', kind: 'swing' }), true)
  assert.deepEqual(actions, ['interact', 'sit', 'rise', 'gesture'])
  assert.deepEqual(all.slice(-3), [
    ['interact', 'private', null],
    ['join', 'room', 5],
    ['gesture', 'room', 5],
  ])
  for (const remove of [mutator, intercept, forced, stop, unwatch]) {
    remove()
    remove()
  }
  assert.equal(s.intercept, undefined)
  const boom = hooks.on('event', () => {
    throw new Error('mock')
  })
  assert.equal(s.dispatch(chair), true)
  assert.equal(errors.length, 1)
  boom()
})
test('distant poses snap and delayed pose samples interpolate along the short yaw arc', async () => {
  const { Track } = await import('../src/core/tracking.ts')
  const track = new Track()
  const p = poseAt({ x: 1, y: 1, z: 0 })
  assert.equal(track.add({ ...p, yaw: 3.1 }, 100), true)
  assert.equal(track.add({ ...p, x: 1.2, yaw: -3.1 }, 150), true)
  assert.equal(track.add({ ...p, x: 99 }, 140), false)
  const frame = track.sample(125, 0.016)
  assert.ok(Math.abs(frame.x - 1.1) < 1e-5)
  assert.ok(Math.abs(frame.yaw) > 3.13)
  assert.ok(track.sample(230, 1).x <= 1.521)
  assert.equal(track.sample(650, 1).x, 1.2)
  assert.equal(track.add({ ...p, x: 18 }, 751), true)
  assert.equal(track.sample(750, 0.016).x, 18)
  track.shift(-700)
  assert.equal(track.add({ ...p, x: 18 }, 75), true)
  for (let i = 0; i < 1000; i++) track.add({ ...p, x: 18 + i * 0.001 }, 782 + i)
  assert.ok(track.length <= 12)
})

test('changing clock base keeps animation ages, active sparklers and remote pose order', () => {
  const session = new Session()
  session.tick(1200)
  session.scenes.garden.apply([{ key: 'hoopsWin', count: 1, at: 1130 }])
  session.commit(1, { type: 'use', item: 'sparkler' })
  const pose = poseAt({ x: 1, y: 1, z: 2 })
  assert.equal(session.pose({ actor: 1, pose, at: 1100 }), true)
  const epoch = 1798012345678
  session.rebase(epoch)
  assert.equal(session.scenes.garden.snapshot()[0].at, epoch - 70)
  assert.equal(session.roster.get(1).carry.sparkUntil, epoch + 16000)
  assert.equal(session.pose({ actor: 1, pose, at: epoch - 150 }), false)
  session.tick(epoch + 500)
  session.rebase(1700)
  assert.equal(session.pose({ actor: 1, pose, at: 1650 }), true)
  assert.equal(session.roster.get(1).carry.sparkUntil, 17200)
  assert.equal(session.scenes.garden.snapshot()[0].at, 1130)
  session.tick(20000)
  session.rebase(epoch)
  assert.equal(session.roster.get(1).carry.sparkUntil, 0)
})

test('an invalid scene patch cannot mutate a different switch or silently unlock private items', () => {
  const s = new Session()
  s.apply(7, { type: 'join' })
  const before = s.snapshot()
  for (const changes of [
    [{ key: 'snow1', count: 1, at: 508 }],
    [
      { key: 'hoopRose', count: null },
      { key: 'hoopRose', count: 1, at: 508 },
    ],
    [{ key: 'oven', count: 1, at: 508 }],
    [{ key: 'bloom', count: null }],
    [{ key: 'ribbon', count: 1, at: 508 }],
  ]) {
    const event = { type: 'interact', target: 'range', zone: 'garden', at: 508, outcome: 'ok', changes }
    assert.equal(s.apply(7, event, 508), false)
  }
  assert.deepEqual(s.snapshot(), before)
})

test('async integration callbacks can confirm or decline without blocking other actions', async () => {
  const { HooksBus } = await import('../src/core/hooks.ts')
  const s = new Session(),
    errors = [],
    seen = []
  const hooks = new HooksBus(
    s,
    () => null,
    (e) => errors.push(e)
  )
  hooks.on('event', (e) => {
    if (e.type === 'interact') e.changes.length = 0
  })
  hooks.on('interact', (e) => seen.push(e.changes.length))
  let resolve
  const pause = new Promise((done) => {
    resolve = done
  })
  const stop = hooks.handle('interact', async (m) => {
    if (m.target === 'windmill') throw Error('unavailable')
    if (m.target === 'drum') return false
    await pause
    return true
  })
  const wait = () => new Promise((done) => setImmediate(done))
  const go = (target) => assert.equal(s.dispatch(action(target)), true)
  go('snow1')
  go('windmill')
  go('drum')
  assert.equal(s.dispatch({ type: 'gesture', kind: 'wave' }), true)
  await wait()
  assert.equal(errors.length, 1)
  assert.deepEqual(seen, [])
  resolve()
  await wait()
  assert.deepEqual(seen, [1])
  assert.equal(s.scenes.garden.count('snow1'), 1)
  stop()
  go('windmill')
  assert.equal(s.scenes.courage.count('windmill'), 1)
})

test('external physics failure restores the previous pose and completes the same frame locally', async () => {
  const { safeTrace, safeContacts } = await import('../src/core/extensions.ts')
  const failures = []
  const report = (e) => failures.push(e)
  const bad = safeContacts(
    () => (p) => {
      p.x = NaN
      p.y = Infinity
      throw Error('oops')
    },
    report
  )
  const p = { x: 1, y: 0, z: 0 }
  const step = bad(p, true, false, [], () => 0, 0.016)
  assert.equal(
    step(p, 0.1, 0, true, false, [], () => 0),
    0
  )
  assert.deepEqual(p, { x: 1.1, y: 0, z: 0 })
  const trace = safeTrace(() => NaN, report)
  for (let i = 0; i < 3; i++) assert.equal(trace(p, { x: 1, y: 0, z: 0 }, 0.05, 0.13), undefined)
  assert.equal(failures.length, 2)
})
