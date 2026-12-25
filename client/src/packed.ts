import { crc32, view } from './binary.ts'

const fail = (): never => {
  throw Error('压缩帧数据错误')
}
const limit = 16 * 1024

// Reconstruct a sparse snow frame using the last verified raw frame.
// Only the shared prefix is patched. A growing frame includes the suffix.
function applyMask(b: Uint8Array, old: Uint8Array, n: number) {
  if (old[0] !== 0x72) fail()
  const out = new Uint8Array(n)
  const common = Math.min(n, old.length)
  out.set(old.subarray(0, common))
  let i = 11
  for (let base = 0; base < common; base += 64) {
    const size = Math.min(64, common - base)
    if (i >= b.length) fail()
    const group = b[i++]
    if (group >>> Math.ceil(size / 8)) fail()
    for (let offset = 0; offset < size; offset += 8) {
      if (!(group & (1 << (offset / 8)))) continue
      if (i >= b.length) fail()
      const mask = b[i++]
      const count = Math.min(8, size - offset)
      if (!mask || mask >>> count) fail()
      for (let j = 0; j < count; j++) {
        if (mask & (1 << j)) {
          if (i >= b.length) fail()
          out[base + offset + j] = b[i++]
        }
      }
    }
  }
  if (b.length - i !== n - common) fail()
  out.set(b.subarray(i), common)
  if (out[0] !== 0x72) fail()
  return out
}

// Only one ordered room stream per connection. Inputs have already passed
// wire length and CRC checks. Never recurse, infer missing history, or keep
// subarrays of an unbounded source buffer as the predecessor.
export class Blocks {
  private last = new Uint8Array(0)
  private checksum = 0
  clear() {
    this.last = new Uint8Array(0)
    this.checksum = 0
  }
  read(b: Uint8Array): Uint8Array {
    const tag = b[0]
    if (tag < 0x68 || tag > 0x6c) return b
    if (tag === 0x6b) {
      if (b.length <= 1 || b.length > limit + 1 || (b[1] !== 0x60 && b[1] !== 0x72)) fail()
      this.last = new Uint8Array(b.subarray(1))
      this.checksum = crc32(this.last)
      return this.last
    }
    const delta = tag === 0x6a || tag === 0x6c
    const stream = tag !== 0x68
    const v = view(b)
    let i = delta ? 11 : 7
    if (b.length <= i || b.length > 65535) fail()
    const n = v.getUint16(1, true)
    if (!n || (stream && n > limit)) fail()
    if (delta && (!this.last.length || v.getUint32(7, true) !== this.checksum)) fail()
    if (tag === 0x6c) {
      const raw = applyMask(b, this.last, n)
      const sum = crc32(raw)
      if (sum !== v.getUint32(3, true)) fail()
      this.last = raw
      this.checksum = sum
      return raw
    }
    const out = new Uint8Array(n)
    let j = 0
    while (i < b.length) {
      const token = b[i++]
      if (token < 128) {
        const count = token + 1
        if (i + count > b.length || j + count > n) fail()
        out.set(b.subarray(i, i + count), j)
        i += count
        j += count
        continue
      }
      const mask = token < 192 ? 63 : 31
      let count = token & mask
      if (count === mask) {
        if (i + 2 > b.length) fail()
        count = v.getUint16(i, true)
        if (count < mask + 4) fail()
        i += 2
      } else count += 4
      if (j + count > n) fail()
      let pos = j
      if (token < 192 || token >= 224) {
        if (i + 2 > b.length) fail()
        pos = v.getUint16(i, true)
        i += 2
      }
      if (token < 192) {
        if (pos >= j) fail()
        // Forward copies may overlap (e.g. a run of zeros).
        if (pos + count <= j) out.copyWithin(j, pos, pos + count)
        else for (let k = 0; k < count; ++k) out[j + k] = out[pos + k]
      } else {
        if (!delta || pos + count > this.last.length) fail()
        out.set(this.last.subarray(pos, pos + count), j)
      }
      j += count
    }
    if (j !== n) fail()
    const sum = crc32(out)
    if (sum !== v.getUint32(3, true)) fail()
    if (stream) {
      if (out[0] !== 0x60 && out[0] !== 0x72) fail()
      this.last = out
      this.checksum = sum
    } else if (
      out[0] !== 0x60 &&
      out[0] !== 0x55 &&
      ![0x51, 0x52, 0x54, 0x56, 0x58, 0x59, 0x5a, 0x5b].includes(out[0])
    )
      fail()
    return out
  }
}
