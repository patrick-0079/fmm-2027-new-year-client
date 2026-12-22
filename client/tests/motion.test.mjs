import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { poseYaw, track } from '../src/motion.ts'
import { PlayerContacts, clearance } from '../src/contacts.ts'
import { RADIUS, collider, stride } from '../.engine/src/rules.ts'

const ground = () => 0
const point = (x = 0, z = 11, y = 0) => new Vector3(x, y, z)
const pose = (p, yaw = 0) => ({ id: 2, x: p.x, y: p.y, z: p.z, yaw, grounded: true, crouching: false })
const close = (actual, expected, epsilon = 1e-5) =>
  assert.ok(Math.abs(actual - expected) < epsilon, actual + ' vs ' + expected)
const sameDirection = (a, b) => close(Math.cos(a - b), 1, 1e-7)

test('body direction survives a relay round trip, movement, stopping and idle turns', () => {
  for (const facing of [0, Math.PI, -Math.PI / 2, Math.PI / 2, 19 * Math.PI, 37.42]) {
    const wire = poseYaw(facing)
    assert.ok(Math.abs(wire) <= Math.PI + 1e-5)
    const quantized = (Math.round((wire * 32767) / Math.PI) * Math.PI) / 32767
    const actor = track(pose(point(), quantized), 0)
    sameDirection(actor.heading, facing)
    actor.add(pose(point(0.43), quantized), 100)
    actor.update(210, 0.1)
    sameDirection(actor.heading, facing)
    actor.update(1500, 1)
    sameDirection(actor.heading, facing)
    actor.add(pose(point(0.43), poseYaw(-1.28)), 1550)
    actor.add(pose(point(0.43), 0), 1450)
    actor.update(1700, 0.1)
    sameDirection(actor.heading, -1.28)
  }
})

test('interpolation takes the short arc through the signed yaw seam', () => {
  const actor = track(pose(point(), Math.PI - 0.12), 0)
  actor.add(pose(point(), -Math.PI + 0.12), 100)
  actor.update(160, 0.05)
  sameDirection(actor.heading, 0)
  actor.update(210, 0.05)
  sameDirection(actor.heading, 0.12)
})

function bodies(...others) {
  const contacts = new PlayerContacts()
  contacts.reset(1)
  others.forEach((p, i) => contacts.add(2 + i, p))
  return contacts
}
const dt = 1 / 100
function move(contacts, p, dx, dz, count = 1, blocks = [], crouching = false) {
  for (let i = 0; i < count; i++) {
    const walk = contacts.prepare(p, true, crouching, blocks, ground, dt)
    walk(p, dx, dz, true, crouching, blocks, ground)
  }
}
test('sprint into a stationary neighbour stops, allows a tangent, and releases on leave', () => {
  const peer = point(),
    p = point(-2),
    contacts = bodies(peer)
  move(contacts, p, 0.061, 0, 120)
  assert.ok(p.x <= -clearance && p.x > -clearance - 0.04)
  const start = p.x
  move(contacts, p, 0.04, 0.04, 15)
  assert.ok(p.x > start && p.z > 11.5 && p.distanceTo(peer) >= clearance)
  contacts.reset(1)
  contacts.add(1, p)
  assert.equal(contacts.prepare(p, true, false, [], ground, dt), stride)
  move(contacts, p, 0.06, 0, 35)
  assert.ok(p.x > 0.5)
})

test('contact checks actual height, including jumping and crouching, without creating stairs', () => {
  const contacts = bodies(point(0, 11, 3.5))
  const p = point(-2)
  move(contacts, p, 0.06, 0, 65)
  assert.ok(p.x > 1.8)
  contacts.reset(1)
  contacts.add(2, point(), { crouch: 1 })
  p.set(-1.12, 1.47, 11)
  const walk = contacts.prepare(p, false, false, [], ground, dt)
  for (let i = 0; i < 42; i++) assert.equal(walk(p, 0.06, 0, false, false, [], ground), 0)
  assert.ok(p.x <= -clearance)
  assert.equal(p.y, 1.47)
  const q = point(-2)
  move(contacts, q, 0.016, 0, 130, [], true)
  assert.ok(q.x <= -clearance)
})

test('overlapping joins choose opposite escape directions and respect walls', () => {
  const p = point(),
    q = point()
  const a = bodies(point())
  const b = new PlayerContacts()
  b.reset(2)
  b.add(1, point())
  move(a, p, 0, 0)
  move(b, q, 0, 0)
  assert.ok(p.x <= -clearance + 1e-5 && q.x >= clearance - 1e-5)
  const wall = collider(-1, 11, 0.2, 6)
  const next = point(-0.5)
  move(a, next, -0.06, 0, 4, [wall])
  assert.ok(next.x >= -0.9 + RADIUS - 1e-6)
  assert.ok(next.distanceTo(point()) >= clearance - 1e-5)
  const start = next.z
  move(a, next, 0, Math.sign(start - 11) * 0.05, 26, [wall])
  assert.ok(Math.abs(next.z - start) > 1.2 && next.distanceTo(point()) >= clearance)
})
test('a delayed overlap between two players clears along the available side', () => {
  const p = point(),
    a = point(-0.8),
    b = point(0.8)
  const neighbours = bodies(a, b)
  move(neighbours, p, 0, 0, 3)
  assert.ok(p.distanceTo(a) >= clearance - 1e-5 && p.distanceTo(b) >= clearance - 1e-5)
  const settled = p.clone()
  move(neighbours, p, 0, 0, 12)
  close(settled.distanceTo(p), 0)
})

test('a fast guest occupies the displayed-to-latest path, not the path of a teleport', () => {
  const p = point(0, 12.3),
    contacts = new PlayerContacts()
  contacts.reset(1)
  contacts.add(2, point(-0.62), { latest: point(0.62) })
  move(contacts, p, 0, -0.06, 40)
  assert.ok(p.z >= 11 + clearance)
  contacts.reset(1)
  contacts.add(2, point(-3), { latest: point(3) })
  move(contacts, p, 0, -0.06, 40)
  assert.ok(p.z < 10)
})

test('a spectator separates overlapping render copies, keeping packets and occupied seats fixed', () => {
  const contacts = new PlayerContacts()
  const left = point(-0.39),
    right = point(0.39)
  const packet = pose(right)
  contacts.reset(1)
  contacts.add(2, left)
  contacts.add(3, right, { latest: packet })
  contacts.arrange([])
  close(left.distanceTo(right), clearance)
  close(left.x + right.x, 0)
  close(packet.x, 0.39)
  contacts.reset(1)
  const seat = point(0),
    guest = point(-0.78)
  contacts.add(1, seat, { seated: true })
  contacts.add(2, guest)
  contacts.arrange([])
  close(seat.x, 0)
  close(guest.x, -clearance)
})

// Two clients running independent physics, sending centimetre-quantized
// poses at 10 Hz. Split the round trip between the sender and receiver.
function sprint(distance, lag, fps) {
  const frame = 1 / fps,
    steps = Math.ceil(frame * 86),
    step = frame / steps
  const players = [-1, 1].map((dir, i) => ({
    dir,
    id: i + 1,
    p: point((dir * distance) / 2),
    speed: 0,
    contacts: new PlayerContacts(),
    peer: track(pose(point((-dir * distance) / 2)), 0),
    queue: [],
  }))
  const [a, b] = players
  let next = 100
  for (let i = 0; i < 3 * fps; i++) {
    const now = (1000 * i) / fps
    if (now >= next) {
      for (const player of players) {
        const peer = player === a ? b : a
        player.queue.push([pose(point(Math.round(peer.p.x * 100) / 100)), next + lag / 2])
      }
      next += 100
    }
    for (const player of players) {
      const { peer, contacts, p, dir, queue, id } = player
      while (queue.length && queue[0][1] + lag / 2 <= now) peer.add(...queue.shift())
      peer.update(now, frame)
      contacts.reset(id)
      if (peer.position.distanceTo(p) < 4) contacts.add(3 - id, peer.position, peer)
      const walk = contacts.prepare(p, true, false, [], ground, step)
      for (let j = 0; j < steps; j++) {
        const x = p.x
        player.speed = Math.min(6.1, player.speed + 37.2 * step)
        walk(p, -dir * player.speed * step, 0, true, false, [], ground)
        player.speed = (-dir * (p.x - x)) / step
      }
      assert.ok((p.x - peer.position.x) * dir >= clearance - 1e-6)
    }
    assert.ok(a.p.x < b.p.x, 'clients crossed sides')
  }
  close(b.p.x - a.p.x, clearance + 0.02, 0.04)
}
test('head-on players stop on their own side even between delayed snapshots', () => {
  for (const distance of [1.7, 3, 4.5, 6.5])
    for (const lag of [0, 50, 100, 200]) for (const fps of [20, 60]) sprint(distance, lag, fps)
})
