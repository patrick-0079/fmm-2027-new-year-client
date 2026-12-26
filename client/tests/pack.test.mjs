import assert from 'node:assert/strict'
import test from 'node:test'
import { PackSync } from '../src/session/pack.ts'
import { Backpack } from '../../src/inventory.ts'

function fixture() {
  const pack = new PackSync()
  const welcome = { id: 5, epoch: 123, profile: { pack: null } }
  const holder = () => {
    const bag = new Backpack()
    return { bag, readPack: () => bag.layout(), arrangePack: (value) => bag.arrange(value) }
  }
  const api = holder()
  const writes = []
  const problems = []
  const submit = (message, reply) => {
    writes.push({ message, reply })
    return true
  }
  const flush = (t, exiting = false) => pack.flush(t, submit, (message) => problems.push(message), exiting)
  pack.attach(api, welcome, 0)
  return { pack, api, welcome, holder, writes, problems, flush }
}

test('hotbar writes are private, debounced and single-flight even during continuous scrolling', () => {
  const { pack, api, writes, flush } = fixture()
  const bag = api.bag
  pack.capture(0)
  assert.equal(pack.pending, false)
  for (let t = 0; t <= 1500; t += 100) {
    bag.select(1 + ((t / 100) % 8))
    pack.capture(t)
    flush(t)
  }
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].message, { type: 'pack', ...bag.layout() })
  bag.swap(1, 2)
  pack.capture(1600)
  flush(2000)
  assert.equal(writes.length, 1)
  assert.notDeepEqual(writes[0].message.slots, bag.slots)
  writes[0].reply({})
  assert.equal(pack.pending, true)
  flush(2200)
  assert.equal(writes.length, 2)
  assert.deepEqual(writes[1].message, { type: 'pack', ...bag.layout() })
  writes[1].reply({})
  flush(5000)
  assert.equal(pack.pending, false)
  assert.equal(writes.length, 2)
})

test('closing a menu can flush immediately, even if the frame has not run; undo while saving is preserved', () => {
  const { pack, api, writes, flush } = fixture()
  const before = api.bag.layout()
  api.bag.swap(0, 2)
  pack.capture(5)
  flush(6)
  assert.equal(writes.length, 0)
  flush(6, true)
  assert.equal(writes.length, 1)
  api.bag.swap(0, 2)
  writes[0].reply({})
  flush(performance.now(), true)
  assert.deepEqual(writes[1].message, { type: 'pack', ...before })
  writes[1].reply({})
  assert.equal(pack.pending, false)
})

test('a stale receipt cannot overwrite the selection after a reconnect or an account switch', () => {
  const { pack, api, welcome, holder, writes, flush } = fixture()
  api.bag.select(2)
  pack.capture(0)
  flush(351)
  api.bag.select(3)
  pack.detach(360)
  assert.equal(pack.pending, true)
  const next = holder()
  pack.attach(next, welcome, 420)
  assert.equal(next.bag.selected, 3)
  flush(850)
  assert.equal(writes.length, 2)
  writes[0].reply({})
  assert.equal(pack.pending, true)
  writes[1].reply({})
  assert.equal(pack.pending, false)
  next.bag.select(5)
  pack.detach(1000)
  const other = holder()
  pack.attach(other, { ...welcome, id: 17 }, 1001)
  assert.equal(other.bag.selected, 0)
  assert.equal(pack.pending, false)
  other.bag.select(7)
  pack.detach(1100)
  const reset = holder()
  pack.attach(reset, { ...welcome, id: 17, epoch: 124 }, 1140)
  assert.equal(reset.bag.selected, 0)
  assert.equal(pack.pending, false)
  reset.bag.select(6)
  pack.detach(1200)
  pack.clear()
  pack.attach(holder(), { ...welcome, id: 17, epoch: 124 }, 1201)
  assert.equal(pack.pending, false)
  flush(1800)
  assert.equal(writes.length, 2)
})

test('storage pressure is retried with a bound and one notification, old hosts never receive layout writes', () => {
  const { pack, api, welcome, writes, problems, flush } = fixture()
  api.bag.select(2)
  pack.capture(0)
  flush(400)
  const clock = performance.now()
  writes[0].reply({ error: '等待确认', retryMs: 1400 })
  api.bag.select(3)
  pack.capture(clock + 1)
  flush(clock + 1000, true)
  assert.equal(writes.length, 1)
  flush(clock + 1700)
  assert.equal(writes[1].message.selected, 3)
  writes[1].reply({ error: '保存繁忙', retryMs: 1400 })
  assert.equal(problems.length, 1)
  flush(performance.now() + 1800)
  writes[2].reply({})
  assert.equal(pack.pending, false)
  for (const missing of [{ profile: {} }, { epoch: undefined }]) {
    pack.attach(api, { ...welcome, ...missing }, 2500)
    api.bag.select(4)
    pack.capture(3000)
    flush(5000)
    assert.equal(pack.pending, false)
  }
  assert.equal(writes.length, 3)
})
