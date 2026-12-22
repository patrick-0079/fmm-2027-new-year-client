import { zoneKeys, type Zone } from './rules.ts'
import type { Brick, Baked } from './lighting.ts'

export interface PackData {
  bricks: Brick[]
  baked?: Baked
}
export interface PackInfo {
  file: string
  hash: string
  size: number
  raw: number
}
export type PackIndex = { format: 1; channel: string; packs: Record<Zone, PackInfo> }
const magic = 0x37324d46 // FM27, little-endian u32
const fields = ['x', 'y', 'z', 'w', 'h', 'd', 'angle', 'color', 'kind'] as const
const layers = ['light', 'occupancy', 'contact'] as const
const head = 32
// A meadow pack is a reusable set of models. Its unbounded terrain has no
// finite light volume to download.
const sizes = (zone: Zone) =>
  zone === 'meadow' ? [0, 0, 0] : [208 * 40 * 208 * 4, 416 * 80 * 416, 832 * 832]

// GPU-friendly float32s are grouped by field before compression. Model colours
// are 24-bit integers and are exactly representable in the same format.
export function encode(zone: Zone, { bricks, baked }: PackData) {
  const layerSizes = sizes(zone)
  const total = head + bricks.length * fields.length * 4 + layerSizes.reduce((a, b) => a + b)
  const bytes = new Uint8Array(total)
  const header = new Uint32Array(bytes.buffer, 0, 8)
  header.set([magic, 1, zoneKeys.indexOf(zone), bricks.length, ...layerSizes, total])
  const data = new Float32Array(bytes.buffer, head, bricks.length * fields.length)
  let j = 0
  for (const key of fields) for (const b of bricks) data[j++] = b[key]
  let offset = head + data.byteLength
  if (zone === 'meadow') return bytes
  if (!baked) throw Error('缺少光照层')
  for (const [i, key] of layers.entries()) {
    if (baked[key].byteLength !== layerSizes[i]) throw Error('光照数据尺寸不符')
    bytes.set(baked[key], offset)
    offset += baked[key].length
  }
  return bytes
}
export function decode(zone: Zone, buffer: ArrayBuffer): PackData {
  const layerSizes = sizes(zone)
  const header = new Uint32Array(buffer, 0, 8),
    n = header[3]
  const expected = head + n * fields.length * 4 + layerSizes.reduce((a, b) => a + b)
  if (
    header[0] !== magic ||
    header[1] !== 1 ||
    header[2] !== zoneKeys.indexOf(zone) ||
    n < 1 ||
    n > 150000 ||
    header[7] !== buffer.byteLength ||
    expected !== buffer.byteLength ||
    layerSizes.some((v, i) => v !== header[4 + i])
  )
    throw Error('资源包格式或分区不符')
  const data = new Float32Array(buffer, head, n * fields.length)
  const bricks: Brick[] = []
  for (let i = 0; i < n; i++) {
    bricks.push({
      x: data[i],
      y: data[n + i],
      z: data[2 * n + i],
      w: data[3 * n + i],
      h: data[4 * n + i],
      d: data[5 * n + i],
      angle: data[6 * n + i],
      color: data[7 * n + i],
      kind: data[8 * n + i],
    })
  }
  if (zone === 'meadow') return { bricks }
  const baked = {} as Baked
  let offset = head + data.byteLength
  for (const [i, key] of layers.entries()) {
    // Copy compact layers so a device without the high-resolution AO grid can
    // release the large decompressed buffer immediately.
    baked[key] = new Uint8Array(buffer.slice(offset, offset + layerSizes[i]))
    offset += layerSizes[i]
  }
  return { bricks, baked }
}
