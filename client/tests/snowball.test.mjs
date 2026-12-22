import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { Toys } from '../.engine/src/toys.ts'
import { BODY, CROUCH, collider } from '../.engine/src/rules.ts'
import { PlayerContacts, clearance } from '../src/contacts.ts'

const vector = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
const radius = 0.105
const distance = clearance / 2 + radius
const from = vector(0, 1.5, 11)
const forward = vector(0, 0, -1)
function room() {
  const contacts = new PlayerContacts()
  contacts.reset(1)
  contacts.add(1, vector(0, 0, 11))
  return contacts
}
test('snowballs ignore only their thrower and stop at the nearest body beyond walking range', () => {
  const contacts = room()
  const trace = contacts.snowTrace(1)
  assert.equal(trace(from, forward, 20, radius), undefined)
  contacts.add(3, vector(0, 0, 1))
  contacts.add(2, vector(0, 0, 5))
  contacts.prepare(vector(0, 0, 11), true, false, [], () => 0, 0.01)
  close(trace(from, forward, 20, radius), 6 - distance)
  close(trace(from, forward, 20, 0), 6 - clearance / 2)
  close(contacts.snowTrace(2)(vector(0, 1, 5), vector(0, 0, 1), 20, radius), 6 - distance)
  assert.equal(trace(from, forward, 4, radius), undefined)
  assert.equal(trace(from, vector(0, 0, 1), 20, radius), undefined)
  close(trace(vector(0, 1, 5), forward, 0.08, radius), 0)
})
test('the swept volume includes glancing shots, vertical travel, crouch and jumps', () => {
  const contacts = room()
  const trace = contacts.snowTrace(1)
  contacts.add(2, vector(0, 0, 6), { crouch: 1 })
  assert.equal(trace(vector(0, CROUCH + radius + 0.01, 11), forward, 6, radius), undefined)
  assert.ok(trace(vector(distance - 0.01, 1, 11), forward, 6, radius) > 4)
  assert.equal(trace(vector(distance + 0.01, 1, 11), forward, 6, radius), undefined)
  close(trace(vector(0, 4, 6), vector(0, -2, 0), 3, radius), (4 - CROUCH - radius) / 2)
  contacts.reset(1)
  contacts.add(2, vector(0, 1.3, 6), { air: true })
  assert.equal(trace(vector(0, 0.62, 11), forward, 6, radius), undefined)
  close(trace(vector(0, 0, 6), vector(0, 2, 0), 1, radius), (1.3 - radius) / 2)
  close(trace(vector(0, 5, 6), vector(0, -1, 0), 4, radius), 5 - 1.3 - BODY - radius)
})
test('in-flight shots use the current seat, movement and departures, not the aim-time pose', () => {
  const contacts = room(),
    trace = contacts.snowTrace(1)
  contacts.add(2, vector(0, 0.31, 7), { seated: true, latest: vector(1.5, 0, 9) })
  close(trace(from, forward, 12, radius), 4 - distance)
  contacts.reset(1)
  contacts.add(2, vector(1.5, 0, 9))
  assert.equal(trace(from, forward, 12, radius), undefined)
  contacts.add(3, vector(0, 0, 5))
  close(trace(from, forward, 12, radius), 6 - distance)
  contacts.reset(1)
  assert.equal(trace(from, forward, 12, radius), undefined)
})

function game(reduced = false) {
  const dots = [],
    sounds = [],
    actions = []
  const toys = new Toys(new Scene(), {})
  toys.onSound = (cue) => sounds.push(cue)
  toys.onHit = (id) => actions.push(id)
  const g = {
    pos: vector(0, 0, 11),
    time: 1,
    yaw: 0,
    reduced,
    build: { blocks: [] },
    crouchBlend: 0,
    details: { dot: (...v) => dots.push(v) },
  }
  return { g, toys, dots, sounds, actions }
}

for (const reduced of [false, true])
  test('a fast ball bursts once at the surface and recycles, reduced motion ' + reduced, () => {
    const { g, toys, dots, sounds, actions } = game(reduced)
    const contacts = room()
    contacts.add(2, vector(0, 0, 9))
    const q = toys.createProp(g, 'snowball', from.clone(), vector(0, 0, -48), 0, 123)
    q.snowTrace = contacts.snowTrace(1)
    toys.active.push(q)
    toys.update(g, 0.086)
    close(q.pos.z, 9 + distance)
    assert.equal(q.stage, 1)
    assert.equal(q.mesh.visible, false)
    toys.update(g, 0.08)
    assert.equal(dots.length, reduced ? 7 : 44)
    assert.ok(dots.every(([x, y, z]) => q.pos.distanceTo(vector(x, y, z)) < 0.4))
    for (let i = 0; i < 10; i++) toys.update(g, 0.08)
    assert.deepEqual(sounds, ['powder'])
    assert.deepEqual(actions, [])
    assert.equal(toys.active.length, 0)
    assert.equal(q.mesh.parent, null)
  })

test('a solid hit wins before a player, with the original scenery interaction', () => {
  const { g, toys, actions } = game()
  const contacts = room()
  contacts.add(2, vector(0, 0, 8))
  g.build.blocks.push({ ...collider(0, 9.6, 2, 0.1), impact: 'snow1' })
  const q = toys.createProp(g, 'snowball', from.clone(), vector(0, 0, -48), 0, 1)
  q.snowTrace = contacts.snowTrace(1)
  toys.active.push(q)
  toys.update(g, 0.086)
  assert.ok(q.pos.z > 9.65)
  assert.deepEqual(actions, ['snow1'])
})

test('an over-shoulder throw converges on the body under the crosshair and can still miss if it moves', () => {
  for (const dodge of [false, true]) {
    const { g, toys } = game()
    g.first = false
    g.distance = 5
    g.camera = new PerspectiveCamera()
    g.camera.position.set(1.18, 2.56, 16)
    const target = vector(1.18, 0, 8)
    g.camera.lookAt(vector(1.18, 1.12, 8))
    const contacts = room()
    contacts.add(2, target)
    assert.equal(toys.launch(g, 'snowball', contacts.snowTrace(1)), '')
    if (dodge) target.x += 2
    const q = toys.active[0]
    for (let i = 0; i < 16; i++) toys.update(g, 1 / 60)
    assert.equal(q.stage, dodge ? 0 : 1)
    if (!dodge) close(Math.hypot(q.pos.x - target.x, q.pos.z - target.z), distance)
  }
})
