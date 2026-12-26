import { capabilities, challengeLayout } from './core/catalog.ts'
import { playerHooks } from './player-hooks.ts'
import { publicActor, updatePlayer, type ActorUpdate } from './core/players.ts'
import { actionScope } from './core/scene-events.ts'
import { safeContacts, safeTrace } from './core/extensions.ts'
import { readEvent } from './core/session.ts'
import type { Listener, Topic } from './core/hooks.ts'
import type { Game } from './game.ts'
import { HooksBus, type PeerId, type Unregister } from './core/hooks.ts'
import { publicDress, validTime, validPose, validMark, type RoomEvent, type Pose } from './core/events.ts'
import type { PrepareMovement } from './core/movement.ts'
import type { SnowTrace } from './core/flight.ts'
import type { Mark } from './core/timeline.ts'
import { landZones, clamp, zoneAt, type LandZone } from './rules.ts'
import { Visitors } from './presentation/visitors.ts'
import { sceneKey } from './core/events.ts'
import { isRide, rideDocks } from './rides.ts'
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
export type { RoomEvent, GameCommand, Pose, LocalEvent, Dress, Carry, Stand } from './core/events.ts'
export type { SceneEvent, SceneIntent } from './core/scene-events.ts'
export type { Mount, Strand } from './core/hanging.ts'
export type { Tendable } from './core/tending.ts'
export type { Lantern, Trinket } from './core/items.ts'
export type { Flight, SnowTrace } from './core/flight.ts'
export type { Challenge } from './core/trials.ts'
export type { PrepareMovement, Controls } from './core/movement.ts'
export type { Action, Seat } from './core/seats.ts'
export type { Mark } from './core/timeline.ts'
export type { Profile, Stock, Parts, SharedItem, SpecialSet } from './core/profile.ts'
export type { ActorUpdate } from './core/players.ts'
export type { Collection, Find } from './core/collection.ts'
export type { Supply, Item, Slot } from './core/items.ts'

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
export function createHooks(
  g: Game,
  blockInput: (blocked: boolean) => void,
  tip?: (message: string) => void,
  onProfileChange?: (scope?: object) => void,
  onProgress?: () => void
) {
  let pauses = 0
  const state = g.session
  const peers = new Map<PeerId, number>(),
    ids = new Map<number, PeerId>()
  let nextActor = 2
  const bus = new HooksBus(state, (id) => ids.get(id) ?? null, report)
  g.play.peerId = (id) => ids.get(id) ?? null
  const movement = provider<PrepareMovement>()
  let source: { read: () => number } | undefined
  let visitors: Visitors | undefined
  const stars = new Set<number>()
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
    stars.delete(key)
    peers.delete(id)
    state.apply(key, { type: 'leave' })
    ids.delete(key)
    visitors?.remove(key)
    if (!peers.size) visitors = undefined
    return true
  }
  state.subscribe((msg) => {
    if (msg.scope === 'room' && msg.actor !== state.actor) visitors?.observe(msg.actor, msg.event, msg.at)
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
  function loadSeat(key: string, pose?: Pose) {
    if (g.away) return !!g.play.seat(key)
    const seats = g.play.catalog.seats
    if (!seats.has(key)) {
      // A ship may already be flying above another district when its
      // passenger enters the roster. The booking still belongs to the dock.
      const ride = /^seatRide([a-zA-Z]+)\/[0-9]$/.exec(key)?.[1]
      const dock = ride && isRide(ride) ? rideDocks[ride].start : pose
      if (dock) g.addDistrict(zoneAt(dock.x, dock.z))
    }
    return seats.has(key)
  }
  function setPeer(id: PeerId, update: ActorUpdate, at = state.time) {
    const existing = peers.get(id)
    const actor = existing ?? nextActor
    const before = state.roster.get(actor)
    const next = updatePlayer(actor, before, update, at)
    if (!next) return false
    if (next.seat) {
      if (!loadSeat(next.seat, next.pose?.pose) || (before?.seat !== next.seat && state.occupied(next.seat)))
        return false
    }
    if (resolve(id) !== actor || !state.replacePlayer(next)) return false
    if (next.tripod !== before?.tripod) g.tripod.setGuest(actor, next.tripod)
    if (!next.visible) visitors?.remove(actor)
    else if (update.pose && next.pose) {
      visitors ??= new Visitors(g)
      visitors.restore(actor, next.pose.pose, at)
    }
    return true
  }
  function readPeer(id: PeerId) {
    const actor = peers.get(id)
    const value = actor !== undefined ? state.roster.get(actor) : undefined
    return value && publicActor(value)
  }
  function apply(id: PeerId, event: RoomEvent, stamp?: number) {
    if (!event || typeof event !== 'object') return false
    if (event.type === 'leave') return remove(id)
    if (event.type === 'sit' && !loadSeat(event.key, readPeer(id)?.pose)) return false
    const at = stamp ?? ('at' in event ? event.at : state.time)
    if (!peers.has(id) && (!validTime(at) || !readEvent(event, at) || event.type === 'rise')) return false
    const actor = resolve(id)
    if (!actor) return false
    if (event.type === 'join') return true
    return state.apply(actor, event, at)
  }
  function update(dt: number) {
    visitors?.update(dt, delay)
    if (!pauses && stars.size) {
      if (stars.has(state.actor) && g.hero.root.visible && !g.hideActor)
        g.details.starActor(g.hero.root.position, g.hero.posed)
      visitors?.starlight(stars)
    }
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
    ...playerHooks(g, bus, onProfileChange, onProgress),
    notify: (message: string) => {
      if (typeof message === 'string' && message.trim()) tip?.(message.slice(0, 240))
    },
    districts: () => [...g.sources.keys()],
    now: () => state.time,
    readPose: () => g.play.pose(),
    // Network interpolation uses the live passenger pose. Restoring a session
    // needs a walkable spot independent of the old seat reservation.
    readResumePose(): Pose | undefined {
      const p = g.play.pose()
      if (!p) return
      const reader = g.dreamBook.boardingPoint
      const dock = reader ?? (g.rides.active ? g.standAt : undefined)
      if (!dock) return p
      return {
        x: dock.x,
        y: dock.y,
        z: dock.z,
        yaw: p.yaw,
        grounded: true,
        crouching: reader?.crouching ?? false,
      }
    },
    correctPose: (pose: Pose) => validPose(pose) && g.correctPose(pose),
    starlight(id: PeerId | null, enabled: boolean) {
      const key = id === null ? state.actor : peers.get(id)
      if (key !== undefined) {
        if (enabled === true) stars.add(key)
        else stars.delete(key)
      }
    },
    readBody(id: PeerId | null) {
      if (id === null) {
        if (g.privateMeadow) return
        const { x, y, z } = g.pos
        return { x, y, z, height: g.crouching ? g.body.crouch : g.body.height, radius: g.body.radius }
      }
      const key = peers.get(id)
      return key === undefined ? undefined : visitors?.body(key)
    },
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
      return {
        hand: p.visible ? g.pack.hand : p.hand,
        dress: publicDress(p.visible ? g.wardrobe.worn() : (p.dress ?? g.wardrobe.worn())),
        seat: p.seat,
        carry: copy(p.carry),
        visible: p.visible,
        tripod: p.visible ? g.tripod.read() : null,
      }
    },
    catalog: () => ({
      ...capabilities(),
      actions: Array.from(g.play.catalog.actions.values(), (a) => ({
        ...a,
        scope: actionScope(a.id),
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
    setPeer,
    readPeer,
    peers: () => [...peers.keys()],
    apply,
    remove,
    clearPeers() {
      for (const id of peers.keys()) remove(id)
    },
    cancelPending: (type?: Exclude<import('./core/hooks.ts').Operation, 'action'>) => bus.cancelPending(type),
    setInterpolation(ms: number) {
      if (Number.isFinite(ms)) delay = clamp(ms, 0, 250)
    },
    clock: registerClock,
    // The embedding owns only the shared seed. Restore the solo seed, location
    // and timeline once its temporary profile is unmounted.
    shareMeadow(seed: number) {
      if (g.sharedMeadow || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
        throw Error('Invalid meadow')
      const previous = g.seed
      const before = g.away ? { x: g.worldX, z: g.worldZ, yaw: g.yaw, pitch: g.pitch } : undefined
      if (g.away) g.travel()
      const marks = state.scenes.meadow.snapshot()
      state.scenes.meadow.reset([])
      const setSeed = (value: number) => {
        g.seed = value
        if (g.field) {
          g.field.clear()
          g.field.seed = value
        }
      }
      setSeed(seed)
      g.sharedMeadow = true
      let active = true
      return () => {
        if (!active) return
        active = false
        if (g.away) g.travel()
        g.sharedMeadow = false
        setSeed(previous)
        state.scenes.meadow.reset(marks)
        if (before && g.travel()) g.teleport(before.x, before.z, before.yaw, before.pitch)
        onProgress?.()
      }
    },
    meadowOrigin: () => (g.away ? { x: g.field!.ox, z: g.field!.oz } : undefined),
    resumeMeadow(point?: Pose) {
      if (!g.sharedMeadow || !g.field || g.away || !g.ready) return false
      if (point && (!Number.isFinite(point.x) || !Number.isFinite(point.z) || !Number.isFinite(point.yaw)))
        return false
      if (!g.travel()) return false
      if (point) g.teleport(point.x, point.z, point.yaw)
      onProgress?.()
      return true
    },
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
  return { api, update, clock, contacts: movement.read, onlyLock: () => pauses === 1 }
}
export type Hooks = ReturnType<typeof createHooks>['api']
declare global {
  interface WindowEventMap {
    'fmm:ready': CustomEvent<Hooks>
  }
}
