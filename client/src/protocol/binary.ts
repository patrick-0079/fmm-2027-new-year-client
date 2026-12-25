import { encode, decode } from '@msgpack/msgpack'

// CRC32/IEEE covers the frame tag and payload. Authentication is performed
// separately by the server on every message. Multi-byte fields are LE.
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  let crc = i
  for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  return crc
})
export function crc32(data: Uint8Array) {
  let crc = -1
  for (let i = 0; i < data.length; i++) crc = (crc >>> 8) ^ table[(crc ^ data[i]) & 255]
  return (crc ^ -1) >>> 0
}
export const view = (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.byteLength)
export function seal<T extends Uint8Array>(data: T) {
  view(data).setUint32(data.length - 4, crc32(data.subarray(0, -4)), true)
  return data
}

export function checked(data: Uint8Array, limit: number) {
  if (data.length < 5 || data.length > limit) throw Error('消息长度错误')
  const body = data.subarray(0, -4)
  if (crc32(body) !== view(data).getUint32(body.length, true)) throw Error('消息校验失败')
  return body
}

// Auth and error messages use the same plain binary map as WS. Never
// compress login or ticket material, or put it in a gameplay dictionary.
export const media = 'application/octet-stream'
export function apiFrame(value: object) {
  const body = encode(value, { ignoreUndefined: true, maxDepth: 14 })
  if (body.length + 5 > 2048) throw Error('请求过长')
  const bytes = new Uint8Array(body.length + 5)
  bytes[0] = 0x60
  bytes.set(body, 1)
  return seal(bytes)
}
export async function apiValue(response: Response) {
  if (response.headers.get('Content-Type') !== media || Number(response.headers.get('Content-Length')) > 4096)
    throw Error('服务器响应格式错误')
  const body = checked(new Uint8Array(await response.arrayBuffer()), 4096)
  if (body[0] !== 0x60) throw Error('服务器响应格式错误')
  const value = decode(body.subarray(1), {
    maxStrLength: 2048,
    maxMapLength: 8,
    maxArrayLength: 0,
    maxBinLength: 0,
    maxExtLength: 0,
  })
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('服务器响应格式错误')
  return value as Record<string, unknown>
}
