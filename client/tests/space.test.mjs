import test from 'node:test'
import assert from 'node:assert/strict'
import { Track } from '../../src/core/tracking.ts'
import { shift, transform } from '../src/space.ts'
import { move, Decoder, crc32, command } from '../src/protocol/wire.ts'

const origin = { x: 618_000_064, z: -530_000_128 }
const p = { x: 1.125, z: -42.375, y: 6.25, grounded: true, crouching: false, yaw: -0.4 }
test('changing floating origin preserves interpolation, spawn and aim', () => {
  const launch = {
    type: 'launch',
    flight: { item: 'sakura', pos: p, velocity: { x: -1, y: 0, z: 1 }, yaw: 0.4, seed: 3 },
  }
  const world = transform(launch, origin, 1)
  assert.notEqual(world.flight.pos.x, p.x)
  assert.equal(world.flight.velocity, launch.flight.velocity)
  assert.deepEqual(transform(world, origin, -1), launch)
  assert.deepEqual(transform({ type: 'tend', pos: world.flight.pos }, origin, -1), { type: 'tend', pos: p })
  assert.equal(shift(p, undefined, 1), p)
  const track = new Track()
  assert(track.add(p, 0))
  assert(track.add({ ...p, x: p.x + 1, z: p.z - 1 }, 100))
  const start = { ...track.sample(50, 1) }
  track.translate(-64, 64)
  const end = track.sample(50, 1)
  assert.equal(end.x, start.x - 64)
  assert.equal(end.z, start.z + 64)
  assert.equal(end.yaw, start.yaw)
  assert.equal(track.length, 2)
  assert(track.add({ ...p, x: p.x - 62, z: p.z + 62 }, 200))
  assert.equal(track.length, 3)
})
function frame(tag, data) {
  const b = Buffer.alloc(13 + data.length)
  b[0] = tag
  b.writeBigUInt64LE(1800000000000n, 1)
  b.set(data, 9)
  b.writeUInt32LE(crc32(b.subarray(0, -4)), b.length - 4)
  return b
}
test('meadow absolute and delta positions survive signed wide coordinates and reset on zone change', () => {
  const pose = shift(p, origin, 1)
  const packet = Buffer.from(move(pose, true))
  assert.equal(packet.length, 27)
  assert.equal(packet[0], 0x46)
  assert.equal(packet.readDoubleLE(1), pose.x)
  assert.equal(packet.readDoubleLE(9), pose.z)
  assert.equal(packet.readIntLE(17, 3), 6250)
  assert.equal(packet.readIntLE(20, 3), -40000)
  const d = new Decoder()
  const data = Buffer.alloc(22)
  data.writeUInt16LE(7 | 2048)
  data.writeBigInt64LE(BigInt(origin.x * 100), 2)
  data.writeBigInt64LE(BigInt(origin.z * 100), 10)
  data.writeInt16LE(625, 18)
  const f = d.read(frame(0x52, data))
  assert(f.full && f.meadow)
  assert.equal(f.positions[0].pose.z, origin.z)
  const delta = frame(0x56, [7, 0x38, 254, 3])
  const step = d.read(delta)
  assert(!step.full && step.meadow)
  assert.equal(step.positions[0].pose.x, origin.x - 0.02)
  assert.equal(step.positions[0].pose.z, origin.z + 0.03)
  data.writeBigInt64LE(2n ** 40n * 100n + 1n, 2)
  assert.throws(() => d.read(frame(0x52, data)))
  const escape = Buffer.alloc(11)
  escape.writeUInt16LE(7 | 0x1800)
  escape[2] = 128
  escape.writeBigInt64LE(-61_800_006_400n, 3)
  assert.equal(d.read(frame(0x56, escape)).positions[0].pose.x, -618000064)
  d.read(command({ type: 'zone', meadow: false }))
  assert.throws(() => d.read(delta))
})
