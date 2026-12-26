import { landZones, zoneKeys, type LandZone, type Zone } from '../rules.ts'
import { actionScope, decideScene, relatedChange, type SceneIntent } from './scene-events.ts'
import { Timeline } from './timeline.ts'
import { isLantern, isTrinket } from './items.ts'
import {
  emptyCarry,
  copyCarry,
  validStand,
  copyStand,
  validTime,
  validId,
  poseSample,
  publicDress,
  validHand,
  validMark,
  sceneKey,
  validCarry,
  validPose,
  readCommand,
  type RoomEvent,
  type Envelope,
  type Player,
  type GameCommand,
  type Notice,
  type Snapshot,
  type PoseSample,
  type LocalEvent,
  type Carry,
  type VisibleItem,
} from './events.ts'

type Listener = (message: Notice) => void
type Result = 'applied' | 'stale' | 'gap' | 'invalid'
export type HostCommand = GameCommand | { type: 'join' } | { type: 'leave' }
export type Decisions = {
  actor?: number
  intercept?: (command: GameCommand, observed?: boolean) => boolean
  onGap?: (expected: number, received: number) => void
}
const player = (actor: number): Player => ({
  actor,
  visible: true,
  hand: null,
  seat: null,
  carry: emptyCarry(),
})
function use(p: Carry, item: VisibleItem, at: number): Carry {
  if (isLantern(item)) {
    const { lampStyle = 'lantern', ...rest } = p
    const lamp = !(p.lamp && lampStyle === item)
    return lamp && item !== 'lantern' ? { ...rest, lamp, lampStyle: item } : { ...rest, lamp }
  }
  if (isTrinket(item)) return p
  switch (item) {
    case 'helium':
      return { ...p, balloon: p.balloon === 3 ? -1 : p.balloon + 1 }
    case 'flowers':
      return { ...p, bouquet: !p.bouquet }
    case 'sparkler':
      return { ...p, sparkUntil: at + 16000 }
  }
}
function decide(m: HostCommand, base: Timeline | undefined, p: Player, at: number): RoomEvent {
  switch (m.type) {
    case 'interact':
    case 'impact':
    case 'align': {
      const scene = decideScene(base!, m, at)
      const item =
        m.target === 'balloons'
          ? 'helium'
          : m.target === 'florist'
            ? 'flowers'
            : m.target === 'sparks'
              ? 'sparkler'
              : null
      return item ? { ...scene, carry: use(p.carry, item, at) } : scene
    }
    case 'use':
      return { ...m, carry: use(p.carry, m.item, at) }
    default:
      return m
  }
}
export function readEvent(event: RoomEvent, at: number): RoomEvent | undefined {
  if (event?.type === 'join' || event?.type === 'leave') return { type: event.type }
  const cmd = readCommand(event)
  if (!cmd) return
  if (event.type === 'interact' || event.type === 'impact' || event.type === 'align') {
    if (
      !Array.isArray(event.changes) ||
      event.changes.length > 8 ||
      event.at !== at ||
      !event.changes.every(
        (row, i) =>
          row && event.changes.findIndex((r) => r?.key === row.key) === i && relatedChange(event, row.key)
      ) ||
      !['ok', 'wait', 'win', 'hit', 'miss', 'repeat'].includes(event.outcome) ||
      !event.changes.every(
        (r) =>
          r && typeof r.key === 'string' && (r.count === null ? sceneKey(r.key) : validMark(r) && r.at === at)
      ) ||
      (event.carry !== undefined && !validCarry(event.carry))
    )
      return
    return {
      type: event.type,
      zone: event.zone,
      target: event.target,
      at,
      outcome: event.outcome,
      changes: event.changes.map((r) =>
        r.count === null ? { key: r.key, count: null } : { key: r.key, count: r.count, at }
      ),
      ...(event.carry ? { carry: copyCarry(event.carry) } : {}),
    }
  }
  if (event.type === 'use' && validCarry(event.carry))
    return { type: 'use', item: event.item, carry: copyCarry(event.carry) }
  if (cmd.type !== 'use' && cmd.type !== 'interact' && cmd.type !== 'impact' && cmd.type !== 'align')
    return cmd
}
export function readPlayer(p: Player): Player | undefined {
  if (
    !validId(p?.actor) ||
    typeof p.visible !== 'boolean' ||
    !validHand(p.hand) ||
    !validCarry(p.carry) ||
    (p.tripod != null && (!p.visible || !validStand(p.tripod))) ||
    (p.seat !== null && !readCommand({ type: 'sit', key: p.seat })) ||
    (p.pose && (!validTime(p.pose.at) || p.pose.actor !== p.actor || !validPose(p.pose.pose))) ||
    (p.dress && !readCommand({ type: 'dress', dress: p.dress }))
  )
    return
  return {
    actor: p.actor,
    visible: p.visible,
    hand: p.hand,
    seat: p.seat,
    carry: copyCarry(p.carry),
    ...(p.tripod ? { tripod: copyStand(p.tripod) } : {}),
    ...(p.pose ? { pose: poseSample(p.pose) } : {}),
    ...(p.dress ? { dress: publicDress(p.dress) } : {}),
  }
}
export class Session {
  readonly scenes: Record<Zone, Timeline> = {
    garden: new Timeline(),
    town: new Timeline(),
    courage: new Timeline(),
    hill: new Timeline(),
    ridge: new Timeline(),
    dream: new Timeline(),
    tide: new Timeline(),
    meadow: new Timeline(),
  }
  readonly actor: number
  intercept?: Decisions['intercept']
  private onGap?: Decisions['onGap']
  private players = new Map<number, Player>()
  private listeners = new Set<Listener>()
  private restored = new Set<() => void>()
  private queued: Notice[] = []
  private notifying = false
  private localCarry?: Carry
  private seq = 0
  time = 0
  constructor(options: Decisions = {}) {
    this.actor = options.actor ?? 1
    if (!validId(this.actor)) throw Error('Invalid actor')
    this.intercept = options.intercept
    this.onGap = options.onGap
    this.players.set(this.actor, player(this.actor))
  }
  get roster(): ReadonlyMap<number, Player> {
    return this.players
  }
  get sequence() {
    return this.seq
  }
  tick(ms: number) {
    if (!Number.isFinite(ms) || ms < 0) return
    this.time = Math.round(ms)
    for (const zone of zoneKeys) this.scenes[zone].t = ms / 1000
  }
  // Switching the time base must also move sampled poses and active timers.
  // Otherwise an old absolute timestamp can block subsequent local poses.
  rebase(ms: number) {
    const next = Math.round(ms)
    if (!validTime(next) || next === this.time) return 0
    const offset = next - this.time
    const adjust = (p: Carry) =>
      p.sparkUntil > this.time ? { ...p, sparkUntil: p.sparkUntil + offset } : { ...p, sparkUntil: 0 }
    for (const zone of zoneKeys) this.scenes[zone].shift(offset)
    for (const [id, p] of this.players) {
      const pose = p.pose && { ...p.pose, at: Math.max(0, p.pose.at + offset) }
      this.players.set(id, { ...p, carry: adjust(p.carry), pose })
    }
    if (this.localCarry) this.localCarry = adjust(this.localCarry)
    this.tick(next)
    return offset
  }
  subscribe(fn: Listener) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  onRestore(fn: () => void) {
    this.restored.add(fn)
    return () => this.restored.delete(fn)
  }
  // Subscribers may request a follow-up action, e.g. wearing a found hairpin.
  // Always finish the current notification before delivering that follow-up.
  private emit(msg: Notice) {
    this.queued.push(msg)
    if (this.notifying) return
    this.notifying = true
    try {
      while (this.queued.length) {
        const next = this.queued.shift()!
        for (const fn of this.listeners) fn(next)
      }
    } finally {
      this.notifying = false
    }
  }
  note(event: LocalEvent) {
    if (event.type === 'travel') this.localCarry = undefined
    this.emit({ scope: 'private', actor: this.actor, at: this.time, event })
  }
  private base(m: HostCommand) {
    if (m.type === 'interact' || m.type === 'impact' || m.type === 'align') return this.scenes[m.zone]
  }
  // Only the host resolves a game command. The caller supplies its authenticated
  // actor, validated command, and room clock. A solo session is its own host.
  commit(actor: number, input: HostCommand, at = this.time): Envelope | undefined {
    if (!validId(actor) || !validTime(at)) return
    const cmd = input?.type === 'join' || input?.type === 'leave' ? input : readCommand(input)
    if (!cmd) return
    const p = this.players.get(actor) ?? player(actor)
    const event = decide(cmd, this.base(cmd), p, at)
    if (at > this.time) this.tick(at)
    const packet: Envelope = { scope: 'room', actor, seq: this.seq + 1, at, event }
    return this.receive(packet) === 'applied' ? packet : undefined
  }

  static room() {
    const authority = new Session()
    authority.players.clear()
    return authority
  }
  dispatch(command: GameCommand, privateOnly = false, observed = false) {
    const intent =
      command.type === 'interact' || command.type === 'impact' || command.type === 'align'
        ? (command as SceneIntent)
        : undefined
    if (intent && actionScope(intent.target) === 'unknown') return false
    if (privateOnly || (intent && (intent.zone === 'meadow' || actionScope(intent.target) !== 'scene'))) {
      const base = this.base(command)
      const p = this.players.get(this.actor) ?? player(this.actor)
      const event = decide(command, base, { ...p, carry: this.localCarry ?? p.carry }, this.time)
      if (event.type === 'use') this.localCarry = event.carry
      if (event.type === 'interact' || event.type === 'impact' || event.type === 'align')
        base!.apply(event.changes)
      this.emit({ scope: 'private', actor: this.actor, at: this.time, event })
      return true
    }
    const cleaned = readCommand(command)
    if (!cleaned) return false
    if (this.intercept) return this.intercept(cleaned, observed)
    return !!this.commit(this.actor, cleaned)
  }
  apply(actor: number, event: RoomEvent, at = this.time) {
    return this.receive({ scope: 'room', actor, at, seq: this.seq + 1, event }) === 'applied'
  }
  receive(message: Envelope): Result {
    if (
      message?.scope !== 'room' ||
      !validId(message.seq) ||
      !validId(message.actor) ||
      !validTime(message.at)
    )
      return 'invalid'
    const { seq, actor, at } = message
    if (seq <= this.seq) return 'stale'
    if (seq !== this.seq + 1) {
      this.onGap?.(this.seq + 1, seq)
      return 'gap'
    }
    const e = readEvent(message.event, at)
    if (!e) return 'invalid'
    const p = this.players.get(actor)
    if (e.type === 'join') {
      if (p) return 'invalid'
      this.players.set(actor, player(actor))
    } else {
      if (!p) return 'invalid'
      switch (e.type) {
        case 'presence':
          this.players.set(actor, {
            ...p,
            visible: e.visible,
            ...(!e.visible ? { seat: null, pose: undefined, tripod: undefined } : {}),
          })
          break
        case 'tripod':
          if (!p.visible && e.stand) return 'invalid'
          this.players.set(actor, { ...p, tripod: e.stand })
          break
        case 'leave':
          this.players.delete(actor)
          break
        case 'sit':
          if (p.seat || this.occupied(e.key)) return 'invalid'
          this.players.set(actor, { ...p, seat: e.key })
          break
        case 'rise':
          if (!p.seat) return 'invalid'
          this.players.set(actor, { ...p, seat: null })
          break
        case 'held':
          this.players.set(actor, {
            ...p,
            hand: e.item,
            carry: { ...p.carry, sparkUntil: e.item !== p.hand ? 0 : p.carry.sparkUntil },
          })
          break
        case 'dress':
          this.players.set(actor, { ...p, dress: e.dress })
          break
        case 'interact':
        case 'impact':
        case 'align':
          this.scenes[e.zone].apply(e.changes)
          if (e.carry) this.players.set(actor, { ...p, carry: e.carry })
          break
        case 'use':
          this.players.set(actor, { ...p, carry: e.carry })
          break
      }
    }
    this.seq = seq
    this.emit({ scope: 'room', at, actor, seq, event: e })
    return 'applied'
  }
  occupied(key: string) {
    for (const p of this.players.values()) if (p.seat === key) return true
    return false
  }
  // A snapshot is a value, not a new command or an interaction to replay.
  replacePlayer(value: Player) {
    const p = readPlayer(value)
    if (!p || (!p.visible && p.seat)) return false
    if (p.seat && this.players.get(p.actor)?.seat !== p.seat && this.occupied(p.seat)) return false
    this.players.set(p.actor, p)
    return true
  }
  // Pose packets are intentionally independent of the reliable room sequence.
  pose(sample: PoseSample) {
    const p = this.players.get(sample?.actor)
    if (!p?.visible || !validTime(sample.at) || !validPose(sample.pose) || (p.pose && p.pose.at >= sample.at))
      return false
    this.players.set(p.actor, { ...p, pose: poseSample(sample) })
    return true
  }
  snapshot(): Snapshot {
    const scenes = {} as Record<LandZone, ReturnType<Timeline['snapshot']>>
    for (const zone of landZones) scenes[zone] = this.scenes[zone].snapshot().filter((m) => sceneKey(m.key))
    return {
      seq: this.seq,
      at: this.time,
      players: Array.from(this.players.values(), (p) => readPlayer(p)!),
      scenes,
    }
  }
  restore(s: Snapshot): Result {
    if (!validTime(s?.seq) || !validTime(s.at) || !Array.isArray(s.players) || !s.scenes) return 'invalid'
    if (s.seq < this.seq) return 'stale'
    const next = new Map<number, Player>(),
      seats = new Set<string>()
    for (const entry of s.players) {
      const p = readPlayer(entry)
      if (!p || next.has(p.actor) || (p.seat && seats.has(p.seat))) return 'invalid'
      if (p.seat) seats.add(p.seat)
      next.set(p.actor, p)
    }
    for (const z of landZones) {
      const marks = s.scenes[z]
      if (
        !Array.isArray(marks) ||
        !marks.every(validMark) ||
        new Set(marks.map((v) => v.key)).size !== marks.length
      )
        return 'invalid'
    }
    // A replacement is atomic. Keep personal entries and existing Timeline
    // objects so unloaded districts and already-bound animations both work.
    this.players = next
    this.seq = s.seq
    this.tick(s.at)
    for (const z of landZones) {
      const base = this.scenes[z]
      base.reset([...base.snapshot().filter((m) => !sceneKey(m.key)), ...s.scenes[z]])
    }
    for (const fn of this.restored) fn()
    return 'applied'
  }
}
