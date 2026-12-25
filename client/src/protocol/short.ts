import { boxes } from '../../../src/core/items.ts'
import { seal, view } from './binary.ts'

export const games = ['mahjong', 'doudizhu', 'property', 'snow']
const items: readonly string[] = boxes
const uint = (n: unknown, max = 0xffffffff): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max
const map = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const own = (v: object, keys: string[]) => Object.keys(v).every((k) => keys.includes(k))

// Unknown shapes stay on the strict MessagePack path. Don't silently drop
// extensions, invalid fields or precision just to fit a short packet.
export function compact(value: object, pose?: Uint8Array) {
  if (!map(value)) return
  if (value.type === 'go') return launch(value, pose)
  if (pose) return
  if (value.type === 'ping' && own(value, ['type', 'ts']) && uint(value.ts)) {
    const bytes = new Uint8Array(9)
    bytes[0] = 0x73
    view(bytes).setUint32(1, value.ts, true)
    return seal(bytes)
  }
  if (value.type === 'players' && own(value, ['type'])) return seal(Uint8Array.of(0x74, 0, 0, 0, 0))
  const c = value.cmd
  if (!map(c) || !own(value, ['type', 'cmd'])) return
  if (
    value.type === 'arcade' &&
    c.op === 'list' &&
    typeof c.game === 'string' &&
    uint(c.request) &&
    own(c, ['op', 'game', 'request'])
  ) {
    const game = games.indexOf(c.game)
    if (game < 0) return
    const bytes = new Uint8Array(10)
    bytes[0] = 0x75
    bytes[1] = game
    view(bytes).setUint32(2, c.request, true)
    return seal(bytes)
  }
  const { key, hand, step, op } = c
  if (!uint(key) || !uint(hand) || !uint(step)) return
  const keys = ['key', 'hand', 'step', 'op']
  let tag: number, extra: number[]
  if ((value.type === 'mahjong' || value.type === 'property') && op === 'act' && uint(c.choice, 65535)) {
    keys.push('choice')
    tag = Number(value.type === 'property')
    extra = [c.choice & 255, c.choice >>> 8]
  } else if (value.type === 'doudizhu' && op === 'bid' && uint(c.value, 255)) {
    keys.push('value')
    tag = 2
    extra = [c.value]
  } else if (value.type === 'doudizhu' && op === 'pass') {
    tag = 3
    extra = []
  } else if (
    value.type === 'doudizhu' &&
    op === 'play' &&
    Array.isArray(c.cards) &&
    c.cards.length > 0 &&
    c.cards.length <= 20 &&
    [...c.cards].every((v) => uint(v, 255))
  ) {
    keys.push('cards')
    tag = 4
    extra = c.cards
  } else return
  if (!own(c, keys)) return
  const bytes = new Uint8Array(18 + extra.length)
  bytes.set([0x76, tag])
  const v = view(bytes)
  v.setUint32(2, key, true)
  v.setUint32(6, hand, true)
  v.setUint32(10, step, true)
  bytes.set(extra, 14)
  return seal(bytes)
}

function launch(value: Record<string, unknown>, pose?: Uint8Array) {
  const c = value.command
  if (
    !map(c) ||
    c.type !== 'launch' ||
    !map(c.flight) ||
    !uint(value.seq) ||
    !own(value, ['type', 'seq', 'command']) ||
    !own(c, ['type', 'flight'])
  )
    return
  const f = c.flight
  const { item, pos, velocity, yaw, seed, mount } = f
  if (
    typeof item !== 'string' ||
    !map(pos) ||
    !map(velocity) ||
    !uint(seed) ||
    !own(f, ['item', 'pos', 'velocity', 'yaw', 'seed', 'mount']) ||
    !own(pos, ['x', 'y', 'z']) ||
    !own(velocity, ['x', 'y', 'z'])
  )
    return
  const index = item === 'snowball' ? 255 : items.indexOf(item)
  if (index < 0 || index > 255) return
  let flags = mount === undefined ? 0 : mount === 'wall' ? 1 : mount === 'ceiling' ? 2 : -1
  if (flags < 0) return
  const numbers = [pos.x, pos.y, pos.z, yaw]
  for (const [j, n] of [velocity.x, velocity.y, velocity.z].entries()) {
    if (!Object.is(n, 0)) {
      numbers.push(n)
      flags |= 4 << j
    }
  }
  if (!numbers.every(Number.isFinite)) return
  if (pose && pose.length !== 17 && pose.length !== 27) throw Error('无效位置合包')
  const p = pose ? pose.length - 3 : 0
  const bytes = new Uint8Array(p + 15 + numbers.length * 8)
  if (pose) {
    bytes[0] = 0x61
    bytes.set(pose.subarray(0, -4), 1)
  }
  const v = view(bytes)
  bytes[p] = 0x77
  v.setUint32(p + 1, value.seq, true)
  bytes[p + 5] = index
  bytes[p + 6] = flags
  v.setUint32(p + 7, seed, true)
  numbers.forEach((n, j) => v.setFloat64(p + 11 + 8 * j, n as number, true))
  return seal(bytes)
}
