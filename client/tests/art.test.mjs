import test from 'node:test'
import assert from 'node:assert/strict'
import { decode } from '@msgpack/msgpack'
import {
  PictureCache,
  packPixels,
  unpackPixels,
  pixelsOf,
  separate,
  readBlocks,
  restoreOwn,
} from '../src/protocol/art.ts'
import { Cooldown } from '../src/cooldown.ts'
import { Decoder, command, move, crc32 } from '../src/protocol/wire.ts'
import { surfaces } from '../../src/fabrics.ts'

const sample = (n) =>
  Object.fromEntries(
    Array.from({ length: n }, (_, j) => [
      255 - j,
      j === 0 ? 0 : j === 1 ? 0xffffff : (j * 0x1217f3) & 0xffffff,
    ])
  )
const part = (n) => ({ base: 0, thread: 0xffffff, pattern: 'check', pixels: sample(n) })
const dress = () => ({
  badge: 5,
  form: { model: 'fufu' },
  look: { designs: Object.fromEntries(surfaces.map((k) => [k, part(256)])) },
})
const seal = (bytes) => {
  const frame = Buffer.concat([bytes, Buffer.alloc(4)])
  frame.writeUInt32LE(crc32(bytes), bytes.length)
  return frame
}
function packet(id, versions, bytes) {
  const header = Buffer.alloc(23)
  header[0] = 0x63
  header.writeUInt16LE(id, 1)
  versions.forEach((v, i) => header.writeUInt32LE(v, 3 + i * 4))
  return new Decoder().read(seal(Buffer.concat([header, bytes]))).value
}

test('roundtrip 0..256 pixels preserves transparency, black, white and the last index', () => {
  for (let n = 0; n <= 256; n++) {
    const pixels = sample(n),
      encoded = packPixels(pixels)
    assert.deepEqual(pixelsOf(unpackPixels(encoded)), pixels)
    assert.equal(encoded.length, n === 0 ? 0 : n <= 32 ? 1 + 4 * n : n === 256 ? 769 : 33 + 3 * n)
  }
  for (const invalid of [{ 256: 2 }, { '00': 3 }, { 0: -1 }, { 1: 2 ** 24 }, { 1: 0.3 }])
    assert.throws(() => packPixels(invalid))
  for (const invalid of [
    [0],
    [0, 1, 0, 0, 0, 1, 0, 0, 0],
    [0, 3, 0, 0, 0, 2, 0, 0, 0],
    [1, ...Array(136).fill(0)],
    [2, 0],
    [3],
  ])
    assert.throws(() => unpackPixels(Uint8Array.from(invalid)))
})

test('outfit upload skips unchanged blocks, clear is explicit and reconnect restores the owner', () => {
  const original = dress(),
    next = dress()
  const split = separate(original)
  assert.equal(split.bytes.length, 3855)
  const welcome = command({ type: 'welcome', profile: { dress: split.dress } })
  const frame = seal(Buffer.concat([Buffer.from([0x62]), split.bytes, welcome.subarray(0, -4)]))
  assert.deepEqual(new Decoder().read(frame).value.profile.dress, original)
  delete next.look.designs.bottom
  next.look.designs.top = part(1)
  const delta = separate(next, original)
  assert.deepEqual([...delta.bytes], [5, 0, 0, 255, 0, 0, 0, 0, 0, 255, 255, 255, 255, 255, 255])
  assert.throws(() => readBlocks(delta.bytes, 0))
  const pose = move({ x: 2, y: 1, z: 1, yaw: 1, grounded: true, crouching: false }, true)
  const message = command({ type: 'go', seq: 1, command: { type: 'dress', dress: next } }, pose, original)
  assert.equal(message[0], 0x61)
  assert.deepEqual(message.slice(1, 24), pose.slice(0, -4))
  assert.equal(message[24], 0x62)
  assert.equal(message[25 + delta.bytes.length], 0x60)
  assert.equal(decode(message.slice(26 + delta.bytes.length, -4)).seq, 1)
  assert.equal(crc32(message.slice(0, -4)), Buffer.from(message).readUInt32LE(message.length - 4))
})

test('AOI cache hits do not resend, stale frames, removed parts and old connections cannot overwrite', () => {
  const cache = new PictureCache(),
    initial = dress(),
    { bytes, dress: base } = separate(initial)
  const versions = [1, 1, 1, 1, 1],
    next = [2, 1, 1, 1, 1]
  const first = packet(1, versions, bytes)
  assert.deepEqual(cache.observe(1, base, versions, 5), base)
  assert.deepEqual(cache.requests(30), [[1, versions]])
  assert.equal(cache.oldest(105), 100)
  assert.deepEqual(cache.requests(100), [])
  assert.deepEqual(cache.requests(5230), [[1, versions]])
  assert.deepEqual(cache.receive(first), initial)
  cache.leave(1)
  assert.deepEqual(cache.observe(1, base, versions, 40), initial)
  assert.deepEqual(cache.requests(100), [])
  assert.equal(cache.hits, 5)
  cache.repaint(1, next, 50)
  assert.deepEqual(cache.requests(100), [[1, [2, 0, 0, 0, 0]]])
  assert.equal(cache.receive(first), undefined)
  const only = separate({ ...base, look: { designs: { top: part(33) } } })
  const patch = packet(1, [2, 0, 0, 0, 0], only.bytes)
  initial.look.designs.top = part(33)
  assert.deepEqual(cache.receive(patch), initial)
  assert.equal(cache.pending, 0)
  assert.deepEqual(cache.observe(1, base, [0, 1, 1, 1, 1], 120).look.designs.top.pixels, {})
  assert.deepEqual(cache.repaint(1, [0, 0, 0, 0, 0], 140), base)
  assert.deepEqual(cache.repaint(1, next, 141), initial)
  cache.leave(1)
  assert.equal(cache.repaint(1, next, 142), undefined)
  assert.equal(cache.receive(patch), undefined)
  cache.clear()
  cache.observe(1, base, next, 200)
  assert.equal(cache.pending, 5)
  assert.throws(() => packet(1, [0, 0, 0, 0, 0], bytes))
  assert.throws(() => packet(1, versions, bytes.slice(0, -1)))
  assert.throws(() => packet(1, versions, Buffer.concat([bytes, Buffer.alloc(1)])))
  assert.throws(() => restoreOwn({ look: { designs: {} } }, readBlocks(bytes, 0).blocks))
})
test('single in-flight outfit, failed saves, 4999/5000 ms and independent fireworks', () => {
  const wear = new Cooldown(0),
    pyro = new Cooldown(0)
  assert(wear.begin(1))
  assert(!wear.begin(9999))
  wear.sync()
  assert(wear.begin(10000))
  wear.sync(15000)
  assert(pyro.begin(10000))
  assert(!wear.begin(14999))
  assert.match(wear.dressNotice(14999), /1 秒/)
  assert(wear.begin(15000))
  assert.match(wear.dressNotice(16000), /保存/)
})
