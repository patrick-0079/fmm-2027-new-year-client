import test from 'node:test'
import assert from 'node:assert/strict'
import { Backpack } from '../src/inventory.ts'
import { ensemble } from '../src/wardrobe.ts'
import { publicActor, updatePlayer } from '../src/core/players.ts'
import { readProfile, permitted, sharedItems } from '../src/core/profile.ts'
import { readEvent, Session } from '../src/core/session.ts'
import { HooksBus } from '../src/core/hooks.ts'
import { badgeCount } from '../src/core/events.ts'
import { badge } from '../src/presentation/badge.ts'
import { Build } from '../src/blocks.ts'
import { Game } from '../src/game.ts'
import { Play } from '../src/play.ts'
import { playerHooks } from '../src/player-hooks.ts'
import { feedback } from '../src/presentation/feedback.ts'
const dress = (id, extra = {}) => ({
  form: new Backpack().wardrobe.state.form,
  look: { ...ensemble(id), ...extra },
})
const guest = {
  dress: dress('spring'),
  suits: ['spring'],
  items: ['snowball', 'sakura'],
  stock: { sakura: 2 },
  fixedForm: true,
  parts: { hair: ['ink'], pin: ['none', ensemble('spring').pin] },
}
const special = {
  dress: dress('berry'),
  suits: ['berry', 'tide'],
  items: sharedItems,
  stock: { digits: 7 },
  unlocks: ['tide', 'clip', 'crown'],
  presets: { tide: { name: '冬夜星河', look: dress('tide', { pin: 'clip', crown: true }).look } },
}
test('role grants apply to every item, station, garment, preset and body separately', () => {
  const a = readProfile(guest),
    b = readProfile(special)
  assert.ok(a && b)
  for (const item of sharedItems) {
    assert.equal(permitted(a, { type: 'held', item }), guest.items.includes(item))
    assert.ok(permitted(b, { type: 'held', item }))
  }
  for (const target of ['balloons', 'florist', 'sparks'])
    assert.equal(permitted(a, { type: 'interact', target, zone: 'garden' }), false)
  assert.equal(permitted(a, { type: 'launch', flight: { item: 'sakura' } }, { sakura: 0 }), false)
  assert.equal(permitted(a, { type: 'launch', flight: { item: 'sakura' } }, { sakura: 1 }), true)
  assert.equal(permitted(a, { type: 'dress', dress: dress('spring', { hair: 'mint' }) }), false)
  assert.equal(permitted(a, { type: 'dress', dress: dress('spring', { shoes: 'tide' }) }), false)
  assert.equal(
    permitted(a, { type: 'dress', dress: { ...guest.dress, form: { ...guest.dress.form, stature: 109 } } }),
    false
  )
  assert.ok(permitted(b, { type: 'dress', dress: dress('tide', { pin: 'clip', crown: true }) }))
  assert.equal(permitted(a, { type: 'dress', dress: special.dress }), false)
  assert.equal(permitted(a, { type: 'dress', dress: guest.dress }), true)
})
test('temporary wardrobe and stock never overwrite the solo inventory or unlock restricted items', () => {
  const pack = new Backpack()
  pack.select(5)
  pack.wardrobe.wearSet('cocoa')
  const before = pack.encode()
  const leave = pack.mount(guest, new Set())
  assert.ok(leave)
  assert.equal(pack.mount(special, new Set()), undefined)
  assert.equal(pack.amount('sakura'), '2')
  assert.equal(pack.amount('snowball'), '')
  assert.equal(pack.hold('digits'), false)
  assert.equal(pack.add('flowers'), false)
  assert.equal(pack.wardrobe.wearSet('tide'), false)
  pack.reveal('choir')
  assert.equal(pack.wardrobe.wearSet('tide'), false)
  assert.equal(pack.wardrobe.toggle('clip'), false)
  assert.equal(pack.setStock({ sakura: -1 }), false)
  assert.equal(pack.amount('sakura'), '2')
  assert.equal(pack.setStock({ sakura: 0 }), true)
  assert.equal(pack.amount('sakura'), '0')
  leave()
  assert.equal(pack.encode(), before)
  const stop = pack.mount(special, new Set())
  assert.ok(stop)
  assert.ok(pack.hold('digits'))
  assert.equal(pack.amount('digits'), '7')
  assert.ok(pack.wardrobe.wearSet('tide'))
  assert.equal(pack.wardrobe.look.pin, 'clip')
  assert.ok(pack.wardrobe.look.crown)
  leave()
  assert.ok(pack.temporary)
  stop()
  assert.equal(pack.encode(), before)
  assert.equal(pack.amount('digits'), '')
})
test('invalid permissions fail closed. Only visible fields survive remote actor updates', () => {
  for (const patch of [
    { dress: { ...guest.dress, badge: badgeCount } },
    { dress: { ...guest.dress, badge: -1 } },
    { dress: { ...guest.dress, badge: 2.5 } },
    { dress: { ...guest.dress, look: [] } },
    { dress: { ...guest.dress, form: {} } },
    { stock: { fake: 8 } },
    { stock: { comet: Infinity } },
    { suits: ['fake'] },
    { items: ['shell'] },
    { parts: { top: ['none'] } },
    { parts: { hair: ['no'] } },
    { parts: { unknown: ['a'] } },
    { suits: ['berry'] },
    { presets: { berry: { name: 'test', look: ensemble('berry') } } },
  ]) {
    assert.equal(readProfile({ ...guest, ...patch }), undefined, JSON.stringify(patch))
  }
  const pose = { x: 2, y: 0, z: 5, yaw: 1.4, crouching: false, grounded: true, credential: 42 }
  const carry = { lamp: true, balloon: 2, bouquet: false, sparkUntil: 5000, stock: 44 }
  const peer = updatePlayer(5, undefined, { ...special, actor: 1, pose, carry, hand: 'digits' }, 4000)
  assert.ok(peer)
  assert.equal(peer.actor, 5)
  const view = publicActor(peer)
  assert.equal(view.hand, 'digits')
  assert.equal(view.pose.x, 2)
  assert.ok(!/stock|unlock|credential|presets|actor|suits/.test(JSON.stringify(view)))
  assert.ok(!Object.hasOwn(readEvent({ type: 'use', item: 'sparkler', carry }, 4000).carry, 'stock'))
  assert.equal(updatePlayer(5, peer, { visible: false, pose }, 4010), undefined)
  assert.equal(updatePlayer(5, peer, { visible: false }, 4010).pose, undefined)
})
test('all 768 room badges are distinct and stay with the assigned role on outfit changes', () => {
  const patterns = new Set()
  for (let n = 0; n < badgeCount; n++) {
    const b = new Build()
    badge(b.root, n)
    assert.ok(b.bricks.length > 0)
    assert.deepEqual(b.blocks, [])
    patterns.add(JSON.stringify(b.bricks))
  }
  assert.equal(patterns.size, 768)
  const host = { ...guest, dress: { ...guest.dress, badge: 767 }, suits: ['spring', 'berry'] }
  const grants = readProfile(host)
  assert.ok(grants)
  const p = new Backpack()
  const done = p.mount(host, new Set())
  assert.ok(p.wardrobe.wearSet('berry'))
  assert.equal(p.wardrobe.look.hair, 'ink')
  assert.equal(p.wardrobe.badge, 767)
  assert.ok(permitted(grants, { type: 'dress', dress: p.wardrobe.worn() }))
  assert.equal(permitted(grants, { type: 'dress', dress: { ...p.wardrobe.worn(), badge: 0 } }), false)
  done()
  assert.equal(p.wardrobe.badge, undefined)
})
test('newer requests supersede old confirmations and automatic changes are never double delivered', () => {
  const s = new Session(),
    handled = [],
    changes = [],
    own = []
  const bus = new HooksBus(s, () => null, assert.fail)
  bus.on('change', (m) => changes.push(m.type))
  bus.on('own', (m) => own.push(m.type))
  bus.handle('action', (m, done) => {
    handled.push(done)
  })
  s.dispatch({ type: 'held', item: 'snowball' })
  s.dispatch({ type: 'dress', dress: special.dress }, false, true)
  s.dispatch({ type: 'dress', dress: special.dress })
  s.dispatch({ type: 'dress', dress: guest.dress })
  assert.equal(handled[0].accept(), false)
  assert.equal(handled[1].accept(), true)
  assert.equal(handled[1].accept(), false)
  s.dispatch({ type: 'sit', key: 'seat0-0/0' })
  bus.cancelPending('sit')
  assert.equal(handled[2].accept(), false)
  assert.deepEqual(changes, ['held', 'dress'])
  assert.deepEqual(own, ['held', 'dress', 'dress'])
})

test('accessory dialogue follows the accepted outfit only, including rejection, cancellation and solo play', () => {
  const session = new Session()
  const g = Object.assign(Object.create(Game.prototype), {
    session,
    pack: new Backpack(),
    land: new Build(),
    toys: {},
    away: false,
    passport: { collect() {} },
  })
  g.play = new Play(g)
  const bus = new HooksBus(session, () => null, assert.fail)
  const hooks = playerHooks(g, bus)
  const pending = [],
    lines = []
  const detach = hooks.handle('dress', (_, receipt) => {
    pending.push(receipt)
  })
  feedback(g, {}, { refresh() {}, say: (_, line) => lines.push(line) })
  const use = (target) => {
    const zone = target === 'wreath' ? 'meadow' : 'garden'
    assert.ok(session.dispatch({ type: 'interact', target, zone }))
  }
  use('gift')
  assert.deepEqual(lines, [])
  assert.notEqual(g.wardrobe.look.pin, 'clip')
  assert.ok(pending.shift().accept())
  assert.equal(g.wardrobe.look.pin, 'clip')
  assert.match(lines.shift(), /别在了头发上/)
  use('craft')
  assert.ok(pending.shift().cancel())
  assert.deepEqual(lines, [])
  use('wreath')
  use('wreath')
  assert.equal(pending.shift().accept(), false)
  assert.deepEqual(lines, [])
  assert.ok(pending.shift().accept())
  assert.equal(g.wreath, true)
  assert.match(lines.shift(), /戴在头上/)
  use('wreath')
  detach()
  assert.equal(pending.shift().accept(), false)
  assert.deepEqual(lines, [])
  use('wreath')
  assert.equal(g.wreath, false)
  assert.match(lines.shift(), /摘下/)
  use('craft')
  assert.notEqual(g.wardrobe.look.pin, 'clip')
  assert.match(lines.shift(), /摘下/)
  assert.deepEqual(lines, [])
})

test('owner-only collections validate atomically, merge without duplication and cannot override grants', () => {
  const p = new Backpack()
  const pieces = new Set(['stone'])
  const original = p.encode()
  const progress = {
    pieces: ['ribbon', 'silver', 'ribbon'],
    stamps: ['post', 'post'],
    secrets: ['choir', 'echo', 'choir'],
    rewards: ['clip', 'helium', 'clip'],
  }
  const off = p.mount({ ...guest, collection: progress }, pieces)
  assert.ok(off)
  const partial = p.readCollection(pieces)
  assert.deepEqual(partial, {
    pieces: ['ribbon', 'silver'],
    stamps: ['post'],
    secrets: ['choir', 'echo'],
    rewards: ['clip', 'helium'],
  })
  for (const input of [
    { pieces: ['stone'], secrets: ['wrong'] },
    { pieces: ['stone'], account: 2 },
    { stamps: [null] },
    null,
  ]) {
    assert.equal(p.restoreCollection(input, pieces), false)
    assert.deepEqual(p.readCollection(pieces), partial)
  }
  assert.ok(!p.slots.includes('helium') && !p.wardrobe.has('tide') && !p.wardrobe.earned.has('clip'))
  assert.ok(p.restoreCollection({ pieces: ['stone'] }, pieces))
  const revision = p.revision
  assert.ok(p.restoreCollection(progress, pieces))
  assert.equal(p.revision, revision)
  assert.equal(p.slots.filter((item) => item === 'moonbell').length, 1)
  assert.equal(p.slots.filter((item) => item === 'shell').length, 1)
  assert.ok(!p.slots.some((x) => ['stone', 'silver', 'ribbon'].includes(x)))
  off()
  assert.deepEqual([...pieces], ['stone'])
  assert.equal(p.encode(), original)
})
