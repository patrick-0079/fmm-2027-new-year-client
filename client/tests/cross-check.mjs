// Run on synthetic fixture pairs emitted by packed::tests::browser_vectors.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Blocks } from '../src/protocol/packed.ts'
import { checked } from '../src/protocol/binary.ts'

const data = readFileSync(process.argv[2])
let cursor = 0,
  count = 0,
  bytes = 0
const dec = new Blocks()
const tags = new Set()
const take = () => {
  const n = data.readUInt32LE(cursor)
  cursor += 4
  assert(n > 0 && n <= 66000 && cursor + n <= data.length)
  const b = data.subarray(cursor, cursor + n)
  cursor += n
  return b
}
while (cursor < data.length) {
  const plain = take(),
    payload = take()
  const b = checked(payload, 66000)
  const result = dec.read(b)
  tags.add(b[0])
  assert(plain.equals(result), 'roundtrip mismatch on frame ' + count)
  bytes += plain.length
  count++
}
assert.equal(count, 2638)
for (const tag of [0x60, 0x68, 0x69, 0x6a, 0x6b, 0x6c]) assert(tags.has(tag))
console.log('OK byte-exact Rust to TypeScript', count, 'frames', bytes, 'decoded bytes')
