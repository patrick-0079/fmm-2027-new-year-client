import { challengeLayout } from './core/catalog.ts'
import { safeContacts, safeTrace } from './core/extensions.ts'
import { readEvent } from './core/session.ts'
import type { Listener, Topic } from './core/hooks.ts'
import type { Game } from './game.ts'
import { HooksBus, type PeerId, type Unregister } from './core/hooks.ts'
import { publicDress, validTime, validPose, validMark, type RoomEvent, type Pose } from './core/events.ts'
import type { PrepareMovement } from './core/movement.ts'
import type { SnowTrace } from './core/flight.ts'
import type { Mark } from './core/timeline.ts'
import { landZones, clamp, type LandZone } from './rules.ts'
import { Visitors } from './presentation/visitors.ts'
import { sceneKey } from './core/events.ts'
export type {
  Listener,
  Topic,
  Context,
  Data,
  Handler,
  Finish,
  Operation,
  Unregister,
  PeerId,
} from './core/hooks.ts'
export type { RoomEvent, GameCommand, Pose, LocalEvent, Dress, Carry } from './core/events.ts'
export type { SceneEvent, SceneIntent } from './core/scene-events.ts'
export type { Flight, SnowTrace } from './core/flight.ts'
export type { Challenge } from './core/trials.ts'
export type { PrepareMovement, Controls } from './core/movement.ts'
export type { Action, Seat } from './core/seats.ts'
export type { Mark } from './core/timeline.ts'

const report = (error: unknown) => console.error('[game hooks]', error)
const copy = <T extends object>(value: T) => ({ ...value })
const same = (a: Pose | undefined, b: Pose | undefined) =>
  a === b ||
  !!(
    a &&
    b &&
    a.x === b.x &&
    a.y === b.y &&
    a.z === b.z &&
    a.yaw === b.yaw &&
    a.crouching === b.crouching &&
    a.grounded === b.grounded
  )
function provider<T>() {
  let current: T | undefined
  return {
    read: () => current,
    set(fn: T): Unregister {
      if (current) throw Error('Callback already registered')
      current = fn
      return () => {
        if (current === fn) current = undefined
      }
    },
  }
}

// The embedding surface consists exclusively of game data and callbacks.
// Private engine objects, renderer, persistence and control bindings stay local.
export function createHooks(g: Game, blockInput: (blocked: boolean) => void) {
  let pauses = 0
  const state = g.session
  const peers = new Map<PeerId, number>(),
    ids = new Map<number, PeerId>()
  let nextActor = 2
  const bus = new HooksBus(state, (id) => ids.get(id) ?? null, report)
  const movement = provider<PrepareMovement>()
  let source: { read: () => number } | undefined
  let visitors: Visitors | undefined
  let delay = 70
  let lastPose: Pose | undefined
  let revision = -1
  let first = true
  function resolve(id: PeerId) {
    if (!(
      (typeof id === 'string' && id.length > 0 && id.length <= 256) ||
      (typeof id === 'number' && Number.isSafeInteger(id))
    ))
      return
    let key = peers.get(id)
    if (key === undefined) {
      key = nextActor++
      peers.set(id, key)
      ids.set(key, id)
      state.apply(key, { type: 'join' })
    }
    return key
  }
  function remove(id: PeerId) {
    const key = peers.get(id)
    if (key === undefined) return false
    peers.delete(id)
    state.apply(key, { type: 'leave' })
    ids.delete(key)
    visitors?.remove(key)
    if (!peers.size) visitors = undefined
    return true
  }
  state.subscribe((msg) => {
    if (msg.scope === 'room' && msg.actor !== state.actor) visitors?.observe(msg.actor, msg.event)
    if (msg.event.type === 'travel' || msg.event.type === 'respawn' || msg.event.type === 'context')
      bus.cancelPending()
  })
  function pose(id: PeerId, value: Pose, at = state.time) {
    if (!validTime(at) || !validPose(value)) return false
    const actor = resolve(id)
    if (!actor || !state.pose({ actor, pose: value, at })) return false
    visitors ??= new Visitors(g)
    return visitors.setPose(actor, value, at)
  }
  function apply(id: PeerId, event: RoomEvent) {
    if (!event || typeof event !== 'object') return false
    if (event.type === 'leave') return remove(id)
    if (event.type === 'sit' && !g.play.catalog.seats.has(event.key)) return false
    const at = 'at' in event ? event.at : state.time
    if (!peers.has(id) && (!validTime(at) || !readEvent(event, at) || event.type === 'rise')) return false
    const actor = resolve(id)
    if (!actor) return false
    if (event.type === 'join') return true
    return state.apply(actor, event, at)
  }
  function update(dt: number) {
    visitors?.update(dt, delay)
    if (revision !== g.pack.revision) {
      revision = g.pack.revision
      state.note({ type: 'inventory', revision })
    }
    if (bus.has('pose')) {
      const now = g.play.pose()
      if (first || !same(lastPose, now)) {
        first = false
        lastPose = now
        bus.emit('pose', now)
      }
    }
    if (bus.has('frame')) bus.emit('frame', { dt, time: state.time, zone: g.zone })
  }
  function detachClock() {
    source = undefined
    g.syncWorldTime = false
    const offset = state.rebase(g.time * 1000)
    visitors?.shift(offset)
  }
  function clock(now: number) {
    if (!source) return now
    try {
      const value = source.read()
      if (Number.isFinite(value) && value >= 0 && value <= 8.64e15) return value
      throw Error('Invalid clock value')
    } catch (error) {
      // A broken provider must not stall the render loop or log every frame.
      detachClock()
      report(error)
      return now
    }
  }
  function registerClock(read: () => number): Unregister {
    if (source) throw Error('Callback already registered')
    const slot = { read }
    source = slot
    const now = clock(Date.now())
    // A ready handler can immediately apply a snapshot in the new time base.
    if (source === slot) {
      const offset = state.rebase(now)
      visitors?.shift(offset)
      g.syncWorldTime = true
    }
    return () => {
      if (source === slot) detachClock()
    }
  }
  const api = Object.freeze({
    on<K extends Topic>(name: K, fn: Listener<K>) {
      if (name === 'pose' && !bus.has('pose')) first = true
      const off = bus.on(name, fn)
      if (name === 'input' && !g.beforeMove) {
        g.beforeMove = (controls, dt) => bus.emit('input', { ...controls, dt, yaw: g.yaw, pitch: g.pitch })
      }
      return () => {
        off()
        if (name === 'input' && !bus.has('input')) g.beforeMove = undefined
      }
    },
    handle: bus.handle,
    districts: () => [...g.sources.keys()],
    now: () => state.time,
    readPose: () => g.play.pose(),
    correctPose: (pose: Pose) => validPose(pose) && g.correctPose(pose),
    project(id: PeerId) {
      const key = peers.get(id)
      return key === undefined ? undefined : visitors?.project(key)
    },
    suspendInput() {
      if (++pauses === 1) {
        g.play.inputBlocked = true
        blockInput(true)
      }
      let active = true
      return () => {
        if (!active) return
        active = false
        if (--pauses === 0) {
          g.play.inputBlocked = false
          blockInput(false)
        }
      }
    },
    readSelf: () => {
      const p = state.roster.get(state.actor)!
      return { hand: g.pack.hand, dress: publicDress(g.wardrobe.state), seat: p.seat, carry: copy(p.carry) }
    },
    catalog: () => ({
      actions: Array.from(g.play.catalog.actions.values(), (a) => ({
        ...a,
        zone: g.play.catalog.zones.get(a.id)!,
      })),
      seats: Array.from(g.play.catalog.seats.values(), copy),
      impacts: [...g.play.catalog.impacts],
      challenges: challengeLayout(),
    }),
    readScene: (zone: LandZone) => state.scenes[zone].snapshot().filter((m) => sceneKey(m.key)),
    setScene: (zone: LandZone, marks: readonly Mark[]) => {
      if (
        !landZones.includes(zone) ||
        !Array.isArray(marks) ||
        !marks.every(validMark) ||
        new Set(marks.map((m) => m.key)).size !== marks.length
      )
        return false
      const scene = state.scenes[zone]
      scene.reset([...scene.snapshot().filter((m) => !sceneKey(m.key)), ...marks])
      return true
    },
    setPose: pose,
    apply,
    remove,
    clearPeers() {
      for (const id of peers.keys()) remove(id)
    },
    cancelPending: () => bus.cancelPending(),
    setInterpolation(ms: number) {
      if (Number.isFinite(ms)) delay = clamp(ms, 0, 250)
    },
    clock: registerClock,
    contacts(fn: PrepareMovement) {
      const guarded = safeContacts(fn, (error) => {
        off()
        report(error)
      })
      const off = movement.set(guarded)
      return off
    },
    trace(fn: SnowTrace) {
      if (g.toys.trace) throw Error('Trace already registered')
      const off = () => {
        if (g.toys.trace === guarded) g.toys.trace = undefined
      }
      const guarded = safeTrace(fn, (error) => {
        off()
        report(error)
      })
      g.toys.trace = guarded
      return off
    },
  })
  return { api, update, clock, contacts: movement.read }
}
export type Hooks = ReturnType<typeof createHooks>['api']
declare global {
  interface WindowEventMap {
    'fmm:ready': CustomEvent<Hooks>
  }
}
