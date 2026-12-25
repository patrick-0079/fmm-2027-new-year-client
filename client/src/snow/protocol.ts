import type { Dress } from '../../../src/hooks.ts'

export const teamSizes = [2, 3, 4, 5] as const
export type TeamSize = (typeof teamSizes)[number]
export type Mode = 'practice' | 'duel' | 'free' | 'team'
export type Participant = {
  id: number
  name: string
  team: number
  bot?: boolean
  gone?: boolean
  away?: boolean
  dress?: Dress
  art?: number[]
}
export type Lobby = {
  type: 'snow'
  op: 'lobby'
  at: number
  closed: boolean
  nearby: { id: number; name: string; retry: number }[]
  counts: Record<Mode, number>
}
export type Invite = { type: 'snow'; op: 'invite' | 'sent'; key: number; until: number; name: string }
export const formats = [1, 3, 5, 7, 0] as const
export type Format = (typeof formats)[number]
export const formatNames: Record<Format, string> = {
  1: '单局制',
  3: '先赢 2 局',
  5: '先赢 3 局',
  7: '先赢 4 局',
  0: '无尽模式',
}
// The round counter includes draws. In free-for-all every player has an
// independent win count, so the format never caps the number of rounds.
export function roundProgress(mode: Mode, round: number, wins: number, opponent: number) {
  const turn = '第 ' + round + ' 局 · '
  if (mode === 'free') return turn + '我已赢 ' + wins + ' 局'
  const left = mode === 'duel' ? '我' : '我方'
  const right = mode === 'practice' ? '雪人' : '对方'
  return turn + left + ' ' + wins + ' 胜 / ' + right + ' ' + opponent + ' 胜'
}
export function cancelled(result: Pick<Result, 'winners' | 'reason'>) {
  return result.reason === 'load' || (result.reason === 'leave' && !result.winners.length)
}
export function matchTotals(result: Result, id: number, last?: Pick<Fighter, 'wins' | 'hits'>) {
  const line = result.lines?.find(([pid]) => pid === id)
  const hits = line ? '全场命中 ' + line[2][3] : '末局命中 ' + (last?.hits ?? 0)
  return (
    '累计胜局 ' +
    (line?.[1] ?? last?.wins ?? 0) +
    ' · ' +
    hits +
    ' 次 · 总用时 ' +
    Math.ceil(result.elapsed / 1000) +
    ' 秒'
  )
}
export type Start = {
  type: 'snow'
  op: 'start'
  key: number
  code: number
  map: number
  rounds: Format
  teamSize: TeamSize | 0
  private?: boolean
  fill?: boolean
  difficulty?: import('../tables/protocol.ts').Difficulty
  players: Participant[]
  mode: Mode
}
export type Round = { round: number; reason: Result['reason']; winners: number[]; score: number[] }
export type Line = [
  id: number,
  wins: number,
  stats: [kos: number, lost: number, throws: number, hits: number, blocked: number],
  team: number,
  robot: boolean,
  gone: boolean,
]
export type Result = {
  rounds?: Round[]
  lines?: Line[]
  type: 'snow'
  op: 'result'
  key: number
  winners: number[]
  reason: 'leave' | 'time' | 'show' | 'score' | 'load'
  elapsed: number
}
export type SnowMessage =
  | Lobby
  | Invite
  | Start
  | Result
  | IceFrame
  | { type: 'snow'; op: 'roster'; key: number; players: Participant[] }
  | { type: 'snow'; op: 'notice'; message: string }
export type Point = { x: number; y: number; z: number }
export type Fighter = Point & {
  id: number
  ack: number
  yaw: number
  hp: number
  maxHp: number
  wins: number
  won: boolean
  ammo: number
  crouched: boolean
  offline: boolean
  gone: boolean
  ready: boolean
  vote: boolean
  kos: number
  lost: number
  shield: number
  respawn: number
  refill: number
  cooldown: number
  hits: number
  vy: number
}
export type Ball = Point & { id: number; owner: number; v: Point }
export type Impact = Point & { id: number; owner: number; target: number; kind: number }
export type IceFrame = {
  type: 'snow'
  op: 'frame'
  key: number
  at: number
  left: number
  phase: number
  roundReason?: 'time' | 'score'
  round: number
  red: number
  blue: number
  players: Fighter[]
  balls: Ball[]
  impacts: Impact[]
}

// Little-endian 25-byte header followed by three bounded arrays. This decoder
// is also exercised against the Rust release binary by the loopback tests.
export function readIce(v: DataView): IceFrame {
  const key = v.getUint32(1, true),
    at = Number(v.getBigUint64(5, true)),
    left = v.getUint32(13, true)
  const flag = v.getUint8(17),
    phase = flag & 127,
    red = v.getUint8(18),
    blue = v.getUint8(19)
  const n = v.getUint8(20),
    b = v.getUint8(21),
    hits = v.getUint8(22)
  if (
    !key ||
    (flag !== phase && phase !== 6) ||
    phase > 6 ||
    n < 1 ||
    n > 10 ||
    v.byteLength !== 25 + 26 * n + 16 * b + 13 * hits
  )
    throw Error('雪场快照长度异常')
  const round = v.getUint16(23, true)
  if (!round) throw Error('雪场局数异常')
  let offset = 25
  const byte = () => v.getUint8(offset++)
  function short() {
    offset += 2
    return v.getUint16(offset - 2, true)
  }
  function signed() {
    offset += 2
    return v.getInt16(offset - 2, true)
  }
  const point = () => ({ x: signed() / 100, y: signed() / 100, z: signed() / 100 })
  const players: Fighter[] = [],
    balls: Ball[] = [],
    impacts: Impact[] = []
  for (let i = 0; i < n; i++) {
    const id = short(),
      ack = short(),
      pos = point(),
      yaw = signed() / 10000,
      hp = byte(),
      ammo = byte(),
      flags = byte()
    const maxHp = flags & 32 ? 6 : 5
    if (hp > maxHp || ammo > 3 || flags > 127) throw Error('雪场角色状态异常')
    players.push({
      id,
      ack,
      ...pos,
      yaw,
      hp,
      ammo,
      crouched: !!(flags & 1),
      offline: !!(flags & 2),
      gone: !!(flags & 4),
      ready: !!(flags & 8),
      vote: !!(flags & 16),
      maxHp,
      won: !!(flags & 64),
      kos: byte(),
      lost: byte(),
      shield: 20 * byte(),
      respawn: 20 * byte(),
      refill: 20 * byte(),
      cooldown: 20 * byte(),
      hits: short(),
      vy: v.getInt8(offset++) / 12,
      wins: short(),
    })
  }
  for (let i = 0; i < b; i++) balls.push({ id: short(), owner: short(), ...point(), v: point() })
  for (let i = 0; i < hits; i++)
    impacts.push({ id: short(), owner: short(), target: short(), ...point(), kind: byte() })
  return {
    type: 'snow',
    op: 'frame',
    key,
    at,
    left,
    phase,
    roundReason: phase === 6 ? (flag & 128 ? 'time' : 'score') : undefined,
    round,
    red,
    blue,
    players,
    balls,
    impacts,
  }
}
