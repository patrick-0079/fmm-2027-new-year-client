import test from 'node:test'
import assert from 'node:assert/strict'
import { encode } from '@msgpack/msgpack'
import { apiValue, apiFrame, media, crc32, seal, checked } from '../src/protocol/binary.ts'
import { Blocks } from '../src/protocol/packed.ts'
import { Decoder, command, move } from '../src/protocol/wire.ts'

function compressed(tag, raw, codes, old) {
  const head = Buffer.alloc(tag === 0x6a || tag === 0x6c ? 11 : 7)
  head[0] = tag
  head.writeUInt16LE(raw.length, 1)
  head.writeUInt32LE(crc32(raw), 3)
  if (old) head.writeUInt32LE(crc32(old), 7)
  return Buffer.concat([head, Buffer.from(codes)])
}
const framed = (b) => seal(Buffer.concat([b, Buffer.alloc(4)]))
test('slot-specific histories never fall back to another keyframe, including after a zone change', () => {
  const old = Buffer.concat([Buffer.of(0x60), encode({ type: 'mahjong', play: { hand: [2, 4, 6] } })])
  const first = Buffer.concat([Buffer.of(0x6b), old])
  const other = Buffer.from(first)
  other[other.length - 1] = 7
  const patch = framed(compressed(0x6a, old, [0xc0 | (old.length - 4)], old))
  const d = new Decoder()
  assert.throws(() => d.read(patch), /压缩/)
  d.read(framed(other))
  assert.throws(() => d.read(patch), /压缩/)
  const value = d.read(framed(first))
  d.read(command({ type: 'notice', message: '此条仅自己可见' }))
  assert.deepEqual(d.read(patch), value)
  d.read(command({ type: 'zone' }))
  assert.throws(() => d.read(patch), /压缩/)
})
test('overlap, absolute copies, long token and truncated frames', () => {
  const raw = Buffer.alloc(768, 0x60)
  const packed = compressed(0x69, raw, [0, 0x60, 0xbf, 255, 2, 0, 0])
  const dec = new Blocks()
  assert.deepEqual(Buffer.from(dec.read(packed)), raw)
  const shifted = Buffer.concat([raw.subarray(0, 700), Buffer.of(0, 1, 2, 3)])
  const copy = compressed(0x6a, shifted, [0xff, 188, 2, 36, 0, 3, 0, 1, 2, 3], raw)
  assert.deepEqual(Buffer.from(dec.read(copy)), shifted)
  for (let i = 1; i < packed.length; i++) assert.throws(() => new Blocks().read(packed.subarray(0, i)))
  for (const bad of [
    [0x80, 0, 0],
    [0x80, 0],
    [0x80],
    [0xc0],
    [0xff, 1, 0, 0, 0],
    [0x7f, 0],
    [0, 0x60, 0x80, 0, 0],
    [0, 0x60, 0xbf, 0xff, 0xff, 0, 0],
  ]) {
    assert.throws(() => dec.read(compressed(0x69, raw, bad)))
  }
  assert.throws(() => dec.read(Buffer.alloc(17 * 1024, 0x6b)))
  const damaged = Buffer.from(packed)
  damaged[4] ^= 1
  assert.throws(() => dec.read(damaged))
  assert.throws(() => dec.read(compressed(0x68, Buffer.of(0x68), [0, 0x68])))
})
test('compact position headers with gaps, stationary players, negative and high coordinates', () => {
  const frame = Buffer.alloc(9 + 9 + 10 + 11)
  frame[0] = 0x58
  let j = 9
  for (const header of [[0x42], [0, 127], [0, 128, 6]]) {
    frame.set(header, j)
    j += header.length
    for (const n of [-230, 675, 350, 2]) {
      frame.writeInt16LE(n, j)
      j += 2
    }
  }
  const d = new Decoder()
  const { positions } = d.read(framed(frame))
  assert.deepEqual(
    positions.map((p) => p.id),
    [1, 127, 768]
  )
  assert.equal(positions[0].pose.grounded, true)
  assert.equal(positions[1].pose.x, -2.3)
  const next = d.read(framed(Buffer.of(0x5a, 1, 0, 0, 0, 0, 0, 0, 0, 4, 128, 6, 251)))
  assert.equal(next.positions[0].pose.x, -2.35)
  assert.throws(() => d.read(framed(Buffer.of(0x5a, 2, 0, 0, 0, 0, 0, 0, 0, 0, 128, 7))))
})
test('short uplinks retain all room tokens and support position bundling', () => {
  const cmd = { key: 0xffffffff, hand: 70000, step: 90001, op: 'act', choice: 3000 }
  const b = Buffer.from(command({ type: 'property', cmd }))
  assert.equal(b.length, 20)
  assert.equal(b[0], 0x76)
  assert.equal(b.readUInt32LE(2), cmd.key)
  assert.equal(b.readUInt32LE(6), cmd.hand)
  assert.equal(b.readUInt32LE(10), cmd.step)
  assert.equal(b.readUInt16LE(14), cmd.choice)
  assert.equal(command({ type: 'property', cmd: { ...cmd, extra: 1 } })[0], 0x60)
  assert.equal(command({ type: 'mahjong', cmd: { ...cmd, step: 2 ** 32 } })[0], 0x60)
  const pose = move({ x: 1, y: 2, z: 3, yaw: 1, crouching: false, grounded: true })
  const flight = {
    item: 'snowball',
    pos: { x: 1.000001, y: 2, z: 3 },
    velocity: { x: 0, y: 3.2, z: 0 },
    yaw: 0,
    seed: 88,
  }
  const bundle = Buffer.from(command({ type: 'go', seq: 22, command: { type: 'launch', flight } }, pose))
  assert.equal(bundle[0], 0x61)
  assert.equal(bundle[14], 0x77)
  assert.equal(bundle.readDoubleLE(25), flight.pos.x)
  assert.equal(bundle.readDoubleLE(57), flight.velocity.y)
  checked(bundle, 100)
  assert.equal(command({ type: 'ping', ts: 1 }).length, 9)
  assert.equal(command({ type: 'arcade', cmd: { op: 'list', game: 'snow', request: 22 } }).length, 10)
})
test('auth frames reject text, corruption and trailing data', async () => {
  const r = (body) => new Response(body, { headers: { 'Content-Type': media } })
  const sample = { name: '星星', at: 1200 },
    b = apiFrame(sample)
  assert.deepEqual(await apiValue(r(b)), sample)
  await assert.rejects(apiValue(new Response(JSON.stringify(sample))))
  b[3] ^= 1
  await assert.rejects(apiValue(r(b)))
  await assert.rejects(apiValue(r(framed(Buffer.of(0x60, 0x80, 0x80)))))
})
test('snow byte mask is bounded, including a shorter frame and an appended suffix', () => {
  const dec = new Blocks(),
    old = Buffer.alloc(66, 7)
  old[0] = 0x72
  dec.read(Buffer.concat([Buffer.of(0x6b), old]))
  const raw = Buffer.concat([old, Buffer.of(1, 2, 3)])
  raw[12] = 66
  raw[65] = 1
  const codes = [2, 16, 66, 1, 2, 1, 1, 2, 3]
  for (const invalid of [
    codes.slice(0, -1),
    [...codes, 7],
    [2, 16, 66, 1, 4, 1, 1, 2, 3],
    [0, 8],
    [0, 1, 0],
    [0, 1, 1],
  ]) {
    assert.throws(() => dec.read(compressed(0x6c, raw, invalid, old)))
  }
  assert.deepEqual(Buffer.from(dec.read(compressed(0x6c, raw, codes, old))), raw)
  const small = raw.subarray(0, 60)
  assert.deepEqual(Buffer.from(dec.read(compressed(0x6c, small, [0], raw))), small)
})

test('unchanged directory belongs to this socket, game and exact preceding request', () => {
  const repeat = (a, b, game = 0) => {
    const bytes = Buffer.alloc(14)
    bytes[0] = 0x79
    bytes[1] = game
    bytes.writeUInt32LE(a, 2)
    bytes.writeUInt32LE(b, 6)
    return seal(bytes)
  }
  const d = new Decoder()
  const initial = {
    type: 'arcade',
    op: 'list',
    game: 'mahjong',
    request: 126,
    rooms: [{ key: 1, code: 385924, players: [{ name: '汤圆', bot: false }] }],
  }
  const full = apiFrame(initial)
  assert.throws(() => d.read(repeat(126, 127)))
  const displayed = d.read(full).value
  displayed.rooms[0].players[0].name = 'changed after decoding'
  full.fill(0)
  assert.throws(() => d.read(repeat(126, 129, 3)))
  assert.throws(() => d.read(repeat(125, 126)))
  for (const [previous, request] of [
    [126, 300],
    [300, 0xffffffff],
    [0xffffffff, 0],
    [0, 1],
  ]) {
    const expected = { ...initial, request }
    assert.deepEqual(d.read(repeat(previous, request)).value, expected)
    assert.equal(d.decodedLength, apiFrame(expected).length)
  }
  assert.throws(() => d.read(repeat(0, 1)))
  d.read(apiFrame({ type: 'zone' }))
  assert.deepEqual(d.read(repeat(1, 2)).value, { ...initial, request: 2 })
  d.read(apiFrame({ ...initial, game: 'snow', request: 3, rooms: [] }))
  assert.throws(() => d.read(repeat(2, 3)))
  assert.deepEqual(d.read(repeat(3, 4, 3)).value.rooms, [])
  d.read(apiFrame({ type: 'welcome' }))
  assert.throws(() => d.read(repeat(4, 5, 3)))
})
