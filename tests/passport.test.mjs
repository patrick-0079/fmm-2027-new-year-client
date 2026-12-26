import test from 'node:test'
import assert from 'node:assert/strict'
import { chapters, journeyMarks, Passport } from '../src/core/passport.ts'
import { readCollection } from '../src/core/collection.ts'
import { readFable } from '../src/core/fable.ts'
import { readCommand } from '../src/core/events.ts'
import { fableUses } from '../src/fable-plan.ts'
import { surface } from '../src/surfaces.ts'

test('all seven recipes require three physical finds and three completed challenges each', () => {
  const p = new Passport()
  assert.equal(new Set(journeyMarks).size, journeyMarks.length)
  assert.equal(chapters.length, 7)
  const receipts = []
  p.onRecord = (mark) => receipts.push(mark)
  for (const page of chapters) {
    assert.equal(p.ready(page.id), false)
    assert.equal(p.craft(page.id), false)
    assert.equal(p.equip(page.id), false)
    assert.equal(page.goals.filter((g) => g.kind === 'find').length, 3)
    assert.equal(page.goals.filter((g) => g.kind === 'challenge').length, 3)
    for (const goal of page.goals) {
      assert.equal(p.craft(page.id), false)
      for (const [index, mark] of goal.marks.entries()) {
        const fresh = index < goal.needed
        assert.equal(p.collect(mark), fresh, mark)
        assert.equal(p.collect(mark), false)
        assert.equal(p.collected.has(goal.id), index + 1 >= goal.needed)
        assert.equal(p.steps(goal.id).current, Math.min(index + 1, goal.needed))
      }
      assert.equal(p.pin(goal.id), goal.kind === 'find')
    }
    assert.equal(p.progress(page.id), 6)
    assert.equal(p.complete, false)
    assert.ok(p.craft(page.id))
    assert.equal(p.craft(page.id), false)
    assert.ok(p.equip(page.id))
    assert.equal(p.equipped, page.id)
    for (const g of page.goals.filter((g) => g.kind === 'find')) assert.ok(p.pin(g.id))
  }
  assert.equal(p.complete, true)
  assert.deepEqual(receipts, [...new Set(receipts)])
  const snapshot = p.save()
  const q = new Passport()
  q.onRecord = () => assert.fail('restoring the profile should not re-emit progress')
  q.onMark = q.onRecord
  q.restore({ ...snapshot, marks: [...snapshot.marks].reverse() })
  assert.equal(q.complete, true)
  assert.equal(q.equipped, p.equipped)
  assert.equal(q.pinned, p.pinned)
  assert.deepEqual(q.collected, p.collected)
  q.restore({ version: 1, marks: ['craft.whale', 'invented'], equipped: p.equipped, pinned: p.pinned })
  assert.equal(q.complete, false)
  assert.equal(q.equipped, null)
  assert.equal(q.pinned, null)
  assert.equal(q.collected.size, 0)
  assert.equal(p.complete, true)
})

test('repeat or alternative mounts cannot farm a second ride, and only a real slalom scores', () => {
  const p = new Passport()
  assert.equal(p.ride('hillSki', 2), false)
  assert.ok(p.ride('hillSki', 3))
  assert.ok(p.ride('ridgeLamb'))
  assert.equal(p.ride('ridgeWhale'), false)
  assert.equal(p.ride('ridgeFox'), false)
  assert.equal(p.steps('rideTicket').current, 1)
  assert.ok(p.ride('ridgeCoaster'))
  assert.ok(p.collected.has('rideTicket'))
  assert.ok(p.ride('skyShip'))
  assert.equal(p.ride('skyGlider'), false)
  assert.equal(p.steps('skyPost').current, 1)
  assert.equal(p.ride('unknown'), false)
})

test('legacy collections and duplicate or invalid journey marks have well-defined boundaries', () => {
  const empty = { pieces: [], stamps: [], secrets: [], rewards: [] }
  assert.deepEqual(readCollection(empty), empty)
  assert.deepEqual(readCollection({ journey: ['paperStairs', 'paperStairs'] }), {
    ...empty,
    journey: ['paperStairs'],
  })
  for (const journey of [['otherAccount'], ['__proto__'], [null], true, Array(129).fill('bookTaken')])
    assert.equal(readCollection({ journey }), undefined)
  const p = new Passport()
  p.dream({ taken: true, folded: true, page: 3, star: true, completed: true })
  const fullyRead = p.bookmark()
  p.restore({ version: 1, marks: ['whaleHome'] })
  assert.deepEqual(p.bookmark(), fullyRead)
  p.restore(null)
  assert.equal(p.bookmark().taken, false)
})

test('souvenir shows share validated geometry only, without player progress or forged effects', () => {
  const ids = Object.keys(fableUses)
  assert.equal(ids.length, 7)
  const from = { x: 0, y: 0, z: 0 }
  for (const id of ids) {
    const base = {
      type: 'fable',
      id,
      center: { x: 0, y: 31, z: 0 },
      yaw: Math.PI,
      pitch: -Math.PI / 2,
      size: 9,
    }
    const extra = { ...base, center: { ...base.center, journey: ['bookTaken'] }, profile: { private: true } }
    assert.deepEqual(readFable(extra, from), base)
    assert.deepEqual(readCommand(extra), base)
    for (const patch of [
      { id: 'keepsakeHare1' },
      { id: 'constructor' },
      { size: -0.01 },
      { size: 9.01 },
      { pitch: Math.PI },
      { yaw: NaN },
      { center: { ...base.center, y: 31.01 } },
      { center: { ...base.center, z: Infinity } },
    ])
      assert.equal(readFable({ ...base, ...patch }, from), undefined)
  }
})

test('footprints and sounds follow the supporting level at stacked world coordinates', () => {
  for (const [x, z, y, material] of [
    [2.5, -39.4, -3.4, 'stone'],
    [2.5, -39.4, 0, 'snow'],
    [-10, -50.4, 0, 'wood'],
    [96, -9, 6.8, 'wood'],
    [96, -9, -8.4, 'stone'],
    [-18, 158, -12, 'stone'],
    [96, 139.2, 19, 'wood'],
    [-86, 172, 0, 'rug'],
    [-86, 292, 0, 'stone'],
    [16.6, 27.4, 0.06, 'wood'],
    [85, 85, 0, 'stone'],
  ])
    assert.equal(surface(x, z, false, y), material, [x, z, y].join(','))
})
