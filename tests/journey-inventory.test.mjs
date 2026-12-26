import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Backpack,
  BELT,
  describe,
  isJourneyItem,
  isPackLayout,
  journeyItems,
  objects,
  SLOT_COUNT,
} from '../src/inventory.ts'
import { chapters, journeyMarks, Passport } from '../src/core/passport.ts'
import { preset } from '../src/avatar-models.ts'
import { ensemble } from '../src/wardrobe.ts'

const dress = { form: preset(), look: ensemble('spring'), badge: 0 }
function restore(marks) {
  const p = new Passport()
  p.restore({ version: 1, marks })
  return p
}
const journey = (b) => b.slots.filter(isJourneyItem)
const known = 'keepsakeHare2'

test('old 63-slot saves keep their hotbar and fill each missing journey item exactly once', () => {
  const old = new Backpack()
  old.swap(0, 11)
  old.swap(1, 62)
  old.select(7)
  const saved = JSON.parse(old.encode())
  saved.slots.length = 63
  const pass = restore(journeyMarks)
  assert.equal(pass.complete, true)
  const b = new Backpack(JSON.stringify(saved), new Set(), pass)
  assert.equal(SLOT_COUNT, 99)
  assert.equal(BELT, 9)
  assert.deepEqual(b.slots.slice(0, 9), old.slots.slice(0, 9))
  assert.equal(b.slots[62], old.slots[62])
  assert.equal(b.selected, 7)
  assert.equal(journeyItems.length, 30)
  assert.equal(new Set(journeyItems.map((id) => describe(id)[0])).size, 30)
  assert.deepEqual(new Set(journey(b)), new Set(journeyItems))
  for (const id of journeyItems) {
    assert.equal(b.quantity(id), Infinity)
    assert.equal(b.add(id), false)
    assert.equal(b.hold(id), true)
    assert.equal(b.hand, id)
    const before = b.revision
    b.syncJourney(pass)
    assert.equal(b.revision, before)
    assert.deepEqual(new Backpack(b.encode(), new Set(), pass).layout(), b.layout())
  }
  assert.equal(journey(b).length, 30)
  for (const id of Object.keys(objects)) b.add(id)
  assert.ok(b.slots.includes(null), 'leave room to put an item down')
  assert.deepEqual(new Set(b.slots.filter(Boolean)), new Set(Object.keys(objects)))
})
test('no grants from duplicate, stale, or damaged layouts, even across book and toy migrations', () => {
  const gear = new Backpack('', new Set(), restore(journeyMarks))
  gear.hold(known)
  const raw = JSON.parse(gear.encode())
  raw.slots[82] = known
  raw.slots[83] = '__proto__'
  const none = new Backpack(JSON.stringify(raw))
  assert.deepEqual(journey(none), [])
  assert.equal(none.hand, null)
  assert.equal(none.add(known), false)
  assert.equal(none.hold(known), false)
  assert.equal(none.quantity(known), 0)
  const one = new Backpack(JSON.stringify(raw), new Set(), restore([known, known, 'craft.hare']))
  assert.deepEqual(journey(one), [known])
  assert.equal(one.hand, known)
  const original = one.layout()
  for (const damaged of [
    null,
    {},
    { ...original, slots: raw.slots },
    { ...original, selected: -1 },
    { ...original, selected: 9 },
    { ...original, selected: 2.5 },
    { ...original, slots: original.slots.slice(0, 63) },
  ]) {
    assert.equal(isPackLayout(damaged), false)
    assert.equal(one.arrange(damaged), false)
    assert.deepEqual(one.layout(), original)
  }
  one.syncJourney(restore(['bookPage3']))
  assert.deepEqual(journey(one), ['bookTaken'])
  one.syncJourney(restore([]))
  assert.deepEqual(journey(one), [])
  assert.equal(one.hand, null)
})
test('a private profile applies only its grants, recovers its own selection and restores the solo bag', () => {
  const materials = new Set(['stone'])
  const solo = new Backpack('', materials, restore(['bookTaken']))
  solo.hold('bookTaken')
  const before = solo.encode()
  const a = { dress, items: ['lantern', 'snowball'], collection: { journey: journeyMarks } }
  const restoreA = solo.mount(a, materials)
  assert.equal(solo.temporary, true)
  assert.equal(journey(solo).length, 30)
  const moved = solo.layout()
  moved.slots.fill(null)
  assert.equal(journey(solo).length, 30)
  solo.swap(7, solo.slots.indexOf('craft.hare'))
  solo.select(7)
  const pack = solo.layout()
  assert.equal(solo.hand, 'craft.hare')
  assert.equal(solo.mount(a, materials), undefined)
  restoreA()
  assert.equal(solo.encode(), before)
  const restoreB = solo.mount(
    { dress, items: ['snowball'], pack, collection: { journey: [known] } },
    materials
  )
  restoreA()
  assert.equal(solo.hand, null)
  assert.equal(solo.slots.includes('lantern'), false)
  assert.deepEqual(journey(solo), [known])
  assert.equal(solo.hold('craft.hare'), false)
  restoreB()
  const release = solo.mount({ ...a, pack }, materials)
  assert.deepEqual(solo.layout(), pack)
  assert.equal(solo.hand, 'craft.hare')
  release()
  assert.equal(solo.encode(), before)
  assert.deepEqual([...materials], ['stone'])
})
test('every toy needs its own receipt and all its stamps, and only the seventh unlocks the parade', () => {
  const b = new Backpack()
  const p = new Passport()
  for (const [index, chapter] of chapters.entries()) {
    for (const goal of chapter.goals) for (const mark of goal.marks) p.collect(mark)
    const id = 'craft.' + chapter.id
    b.syncJourney(p)
    assert.equal(b.allows(id), false)
    assert.equal(p.craft(chapter.id), true)
    b.syncJourney(p)
    assert.equal(b.allows(id), true)
    assert.equal(b.allows('parade'), index === 6)
    assert.equal(p.craft(chapter.id), false)
    assert.equal(b.slots.filter((x) => x === id).length, 1)
  }
})
