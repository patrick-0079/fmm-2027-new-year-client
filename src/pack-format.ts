import { grids } from './probes.ts'
import { zoneKeys, type Zone } from './rules.ts'
import type { Brick, Baked, Lamp } from './lighting.ts'

export interface PackData {
  bricks: Brick[]
  baked?: Pick<Baked, 'occupancy' | 'contact'> & { lamps: Lamp[] }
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
const layers = ['occupancy', 'contact'] as const
const head = 32
// A meadow pack is a reusable set of models. Its unbounded terrain has no
// finite light volume to download.
const lampStride = 5 * Float64Array.BYTES_PER_ELEMENT
const sizes = (zone: Zone, lightBytes: number) =>
  zone === 'meadow' ? [0, 0, 0] : [lightBytes, grids[zone].occupancyBytes, grids[zone].contactBytes]

// GPU-friendly float32s are grouped by field before compression. Model colours
// are 24-bit integers and are exactly representable in the same format.
export function encode(zone: Zone, { bricks, baked }: PackData) {
  const layerSizes = sizes(zone, (baked?.lamps.length ?? 0) * lampStride)
  const total = head + bricks.length * fields.length * 4 + layerSizes.reduce((a, b) => a + b)
  const bytes = new Uint8Array(total)
  const header = new Uint32Array(bytes.buffer, 0, 8)
  header.set([magic, 2, zoneKeys.indexOf(zone), bricks.length, ...layerSizes, total])
  const data = new Float32Array(bytes.buffer, head, bricks.length * fields.length)
  let j = 0
  for (const key of fields) for (const b of bricks) data[j++] = b[key]
  let offset = head + data.byteLength
  if (zone === 'meadow') return bytes
  if (!baked) throw Error('缺少光照层')
  // Keep source lights at build precision. The final RGBA8 volume is
  // reproducible from this small table, including at overlapping lights.
  const table = new Float64Array(baked.lamps.length * 5)
  baked.lamps.forEach(({ x, y, z, r, power }, i) => table.set([x, y, z, r, power], 5 * i))
  bytes.set(new Uint8Array(table.buffer), offset)
  offset += table.byteLength
  for (const [i, key] of layers.entries()) {
    if (baked[key].byteLength !== layerSizes[i + 1]) throw Error('光照数据尺寸不符')
    bytes.set(baked[key], offset)
    offset += baked[key].length
  }
  return bytes
}
export function decode(zone: Zone, buffer: ArrayBuffer): PackData {
  if (buffer.byteLength < head) throw Error('资源包头部不完整')
  const header = new Uint32Array(buffer, 0, 8),
    n = header[3]
  const layerSizes = sizes(zone, header[4])
  const expected = head + n * fields.length * 4 + layerSizes.reduce((a, b) => a + b)
  if (
    header[0] !== magic ||
    header[1] !== 2 ||
    header[4] % lampStride !== 0 ||
    header[4] > 4096 * lampStride ||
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
    if (!(data[3 * n + i] > 0 && data[4 * n + i] > 0 && data[5 * n + i] > 0)) throw Error('方块尺寸无效')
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
  let offset = head + data.byteLength
  const table = new Float64Array(buffer.slice(offset, offset + layerSizes[0]))
  const lamps: Lamp[] = []
  for (let i = 0; i < table.length; i += 5) {
    const lamp = { x: table[i], y: table[i + 1], z: table[i + 2], r: table[i + 3], power: table[i + 4] }
    if (!Object.values(lamp).every(Number.isFinite) || lamp.r <= 0 || lamp.power < 0)
      throw Error('光源记录损坏')
    lamps.push(lamp)
  }
  offset += table.byteLength
  const baked = { lamps } as NonNullable<PackData['baked']>
  for (const [i, key] of layers.entries()) {
    // Copy compact layers so a device without the high-resolution AO grid can
    // release the large decompressed buffer immediately.
    baked[key] = new Uint8Array(buffer.slice(offset, offset + layerSizes[i + 1]))
    offset += layerSizes[i + 1]
  }
  return { bricks, baked }
}
