import { test } from 'node:test'
import assert from 'node:assert/strict'
import { command, crc32, Decoder, move } from '../src/protocol/wire.ts'

function frame(full, ...records) {
  const bytes = Buffer.alloc(9 + records.length + 4)
  bytes[0] = full ? 0x51 : 0x54
  bytes.writeBigUInt64LE(1800000000000n, 1)
  bytes.set(records, 9)
  bytes.writeUInt32LE(crc32(bytes.subarray(0, -4)), bytes.length - 4)
  return bytes
}

test('CRC32/IEEE covers every byte of pose and MessagePack, including its type', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926)
  const decoder = new Decoder()
  const value = { type: 'renamed', id: 9, name: '雪棉' }
  const data = command(value)
  assert.deepEqual(decoder.read(data), { type: 'control', value })
  for (const i of data.keys()) {
    const bad = data.slice()
    bad[i] ^= 1
    assert.throws(() => decoder.read(bad), /校验/)
  }
  const p = Buffer.from(
    move({ x: -92.356, z: 74.41, y: -1.95, yaw: -Math.PI * 1.75, grounded: true, crouching: true })
  )
  assert.equal(p.length, 17)
  assert.equal(p[0], 0x43)
  assert.deepEqual(
    [1, 4, 7].map((k) => p.readIntLE(k, 3)),
    [-92356, 74410, -1950]
  )
  assert.equal(p.readIntLE(10, 3), Math.round(Math.PI * 25000))
  assert.equal(p.readUInt32LE(13), crc32(p.subarray(0, 13)))
})

test('signed position deltas, absolute escapes, direction-only frames, atomic reset', () => {
  const decoder = new Decoder()
  const snapshot = frame(true, 7, 8, 100, 0, 156, 255, 0, 0, 0, 0)
  const delta = frame(false, 7, 0x3c, 253, 128, 120, 0)
  assert.throws(() => decoder.read(delta))
  const full = decoder.read(snapshot)
  assert.equal(full.at, 1800000000000)
  assert.equal(full.full, true)
  assert.deepEqual(full.positions, [
    { id: 7, pose: { x: 1, z: -1, y: 0, yaw: 0, crouching: false, grounded: true } },
  ])
  assert.throws(() => decoder.read(frame(false, 7, 0x10, 10, 7, 0x10, 10)))
  assert.throws(() => decoder.read(frame(false, 7, 0x10, 30, 9, 0x80, 1)))
  assert.throws(() => decoder.read(frame(false, 7, 0x10, 128, 255, 127)))
  assert.throws(() => decoder.read(frame(false, 7, 0x80, 0, 128)))
  const pos = decoder.read(delta).positions[0].pose
  assert.deepEqual(pos, { x: 0.97, z: 1.2, y: 0, yaw: 0, crouching: true, grounded: true })
  const spin = decoder.read(frame(false, 7, 0x8c, 1, 128)).positions[0].pose
  assert.deepEqual(spin, { ...pos, yaw: -Math.PI })
  decoder.forget(7)
  assert.throws(() => decoder.read(delta))
  decoder.read(snapshot)
  decoder.read(frame(true))
  assert.throws(() => decoder.read(delta))
})

test('64-byte per launch volleys preserve precise placements and reject duplicates', () => {
  function launch(id) {
    const e = Buffer.alloc(64)
    e.writeUInt16LE(id)
    e[2] = 0
    e[3] = 0
    ;[-2.68, 0.013, 15.01, 0, 0, 0, -Math.PI].forEach((n, i) => e.writeDoubleLE(n, 4 + i * 8))
    e.writeUInt32LE(0xffffabcd, 60)
    return e
  }
  function volley(...ids) {
    const b = frame(false, ...ids.flatMap((id) => [...launch(id)]))
    b[0] = 0x55
    b.writeUInt32LE(crc32(b.subarray(0, -4)), b.length - 4)
    return b
  }
  const decoder = new Decoder()
  const single = decoder.read(volley(7)).value
  assert.equal(single.type, 'event')
  assert.deepEqual(single.event.flight, {
    item: 'sakura',
    pos: { x: -2.68, y: 0.013, z: 15.01 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: -Math.PI,
    seed: 0xffffabcd,
  })
  const v = decoder.read(volley(3, 4))
  assert.equal(v.value.type, 'volley')
  assert.deepEqual(
    v.value.shots.map(([id]) => id),
    [3, 4]
  )
  assert.throws(() => decoder.read(volley(7, 7)))
  assert.throws(() => decoder.read(volley(0)))
  assert.throws(() => decoder.read(volley(769)))
})
