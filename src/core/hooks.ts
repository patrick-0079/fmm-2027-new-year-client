import type { Controls } from './movement.ts'
import { type Session } from './session.ts'
import type { GameCommand, RoomEvent, Notice, Pose } from './events.ts'
import type { Zone } from '../rules.ts'

// Domain events only contain simple objects, arrays and primitive values.
function copyData<T>(value: T): T {
  if (value == null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(copyData) as T
  const target = { ...value }
  for (const key of Object.keys(target) as Array<keyof T>) target[key] = copyData(value[key])
  return target
}
export type Unregister = () => void
export type PeerId = string | number
export type Context = Readonly<{ actor: PeerId | null; scope: 'private' | 'room'; at: number }>
type Payload = Notice['event']
type Observation = {
  event: Payload
  own: RoomEvent
  command: GameCommand
  input: Readonly<Controls & { dt: number; yaw: number; pitch: number }>
  pose: Pose | undefined
  frame: Readonly<{ dt: number; time: number; zone: Zone }>
}
export type Topic = keyof Observation | Payload['type']
export type Data<K extends Topic> = K extends keyof Observation
  ? Observation[K]
  : Extract<Payload, { type: K }>
export type Listener<K extends Topic> = (value: Data<K>, context: Context) => void
type Taken = Extract<
  GameCommand,
  { type: 'interact' | 'impact' | 'align' | 'sit' | 'gesture' | 'use' | 'launch' }
>
export type Operation = Taken['type'] | 'action'
type Request<K extends Operation> = K extends 'action' ? Taken : Extract<Taken, { type: K }>
export type Finish<K extends Operation> = {
  accept: (confirmed?: Extract<RoomEvent, { type: Request<K>['type'] }>) => boolean
  cancel: () => boolean
}
export type Handler<K extends Operation> = (
  command: Request<K>,
  finish: Finish<K>
) => boolean | void | Promise<boolean | void>
export type Report = (error: unknown) => void
type Pending = { cancel: () => boolean; owner: Operation }

// Listening is side-effect free. Only an explicitly installed handler may
// defer a decision. A deferred continuation is valid once, until unregistered.
export class HooksBus {
  private listeners = new Map<Topic, Set<Listener<Topic>>>()
  private handlers = new Map<Operation, Handler<Operation>>()
  private pending = new Set<Pending>()
  private state: Session
  private source: (actor: number) => PeerId | null
  private report: Report
  constructor(state: Session, source: (actor: number) => PeerId | null, report: Report) {
    this.state = state
    this.source = source
    this.report = report
    state.subscribe((msg) => this.observe(msg))
  }
  private observe(m: Notice) {
    if (!this.listeners.size) return
    const context: Context = { scope: m.scope, at: m.at, actor: this.source(m.actor) }
    const e = m.event
    this.emit('event', e, context)
    this.emit(e.type, e, context)
    if (m.scope === 'room' && m.actor === this.state.actor) this.emit('own', e as RoomEvent, context)
  }
  has = (name: Topic) => !!this.listeners.get(name)?.size
  on = <K extends Topic>(name: K, fn: Listener<K>): Unregister => {
    const set = this.listeners.get(name) ?? new Set<Listener<Topic>>()
    this.listeners.set(name, set)
    set.add(fn as unknown as Listener<Topic>)
    if (name === 'command') this.refresh()
    return () => {
      set.delete(fn as unknown as Listener<Topic>)
      if (set.size === 0 && this.listeners.get(name) === set) this.listeners.delete(name)
      if (name === 'command') this.refresh()
    }
  }
  emit<K extends Topic>(name: K, value: Data<K>, ctx?: Context) {
    const set = this.listeners.get(name)
    if (!set) return
    const c = ctx ?? { scope: 'room', at: this.state.time, actor: null }
    // Render and pose observers can run every frame. Keep delivery allocation
    // free for them, and isolate writable nested event values from gameplay.
    const fast = name === 'frame' || name === 'pose' || name === 'input'
    if (fast && value) Object.freeze(value)
    Object.freeze(c)
    for (const fn of set)
      try {
        fn(fast ? value : copyData(value), c)
      } catch (error) {
        this.report(error)
      }
  }
  handle = <K extends Operation>(name: K, fn: Handler<K>): Unregister => {
    if (this.handlers.has(name)) throw Error('Duplicate handler ' + name)
    const wrapped = fn as unknown as Handler<Operation>
    this.handlers.set(name, wrapped)
    this.refresh()
    return () => {
      if (this.handlers.get(name) !== wrapped) return
      this.handlers.delete(name)
      for (const item of this.pending) if (item.owner === name) item.cancel()
      this.refresh()
    }
  }
  private refresh() {
    this.state.intercept = this.has('command') || this.handlers.size ? this.request : undefined
  }
  cancelPending() {
    for (const item of this.pending) item.cancel()
  }
  private request = (m: GameCommand) => {
    const s = this.state
    this.emit('command', m)
    // Changes already committed by local inventory or movement are observations.
    if (m.type === 'dress' || m.type === 'held' || m.type === 'presence' || m.type === 'rise')
      return !!s.commit(s.actor, m)
    const owner = this.handlers.has(m.type) ? m.type : 'action'
    const handler = this.handlers.get(owner)
    if (!handler) return !!s.commit(s.actor, m)
    if (this.pending.size >= 128) return false
    const pending: Pending = { owner, cancel: () => this.pending.delete(pending) }
    let ok = true
    const cancel = () => {
      if (!pending.cancel()) return false
      ok = false
      return true
    }
    const accept: Finish<'action'>['accept'] = (event) => {
      if (!pending.cancel()) return false
      if (event === undefined) return (ok = !!s.commit(s.actor, m))
      if (!event || !sameRequest(m, event)) return (ok = false)
      return (ok = s.apply(s.actor, event, 'at' in event ? event.at : s.time))
    }
    this.pending.add(pending)
    try {
      const result = handler(copyData(m), { accept, cancel })
      const complete = (result: boolean | void) => {
        if (result === true) accept()
        if (result === false) cancel()
      }
      if (result && typeof result === 'object') {
        void Promise.resolve(result).then(complete, (error) => {
          cancel()
          this.report(error)
        })
      } else complete(result)
    } catch (error) {
      cancel()
      this.report(error)
    }
    return ok
  }
}
function sameRequest(m: Taken, e: RoomEvent) {
  if (e.type !== m.type) return false
  switch (m.type) {
    case 'align':
    case 'impact':
    case 'interact':
      return (
        (e.type === 'align' || e.type === 'impact' || e.type === 'interact') &&
        m.zone === e.zone &&
        m.target === e.target
      )
    case 'use':
      return e.type === 'use' && m.item === e.item
    case 'gesture':
      return e.type === 'gesture' && m.kind === e.kind
    case 'launch':
      return e.type === 'launch' && m.flight.item === e.flight.item
    case 'sit':
      return e.type === 'sit' && m.key === e.key
  }
}
