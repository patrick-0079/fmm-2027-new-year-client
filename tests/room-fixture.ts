import { Catalog, type District } from '../src/core/catalog.ts'
import { Session } from '../src/core/session.ts'
import {
  readCommand,
  type GameCommand,
  type Player,
  type Pose,
  type PoseSample,
  type Envelope,
} from '../src/core/events.ts'

type Policy = (player: Player, command: GameCommand, now: number) => boolean

// In-process test fixture only. No transport or server implementation.
export class Room {
  readonly state = Session.room()
  readonly catalog: Catalog
  private allow: Policy
  constructor(districts: District[], allow: Policy) {
    this.catalog = new Catalog(districts)
    this.allow = allow
  }
  join(actor: number, now: number) {
    return this.state.commit(actor, { type: 'join' }, now)
  }
  leave(actor: number, now: number) {
    return this.state.commit(actor, { type: 'leave' }, now)
  }
  pose(actor: number, pose: Pose, now: number): PoseSample | undefined {
    if (this.state.pose({ actor, at: now, pose })) return this.state.roster.get(actor)!.pose
  }
  handle(actor: number, raw: unknown, now: number): Envelope | undefined {
    const m = readCommand(raw),
      p = this.state.roster.get(actor)
    if (!p || !m) return
    if ((m.type === 'interact' || m.type === 'sit') && (!p.pose || p.seat)) return
    if (m.type === 'launch' && p.seat) return
    if (!this.catalog.allows(m, p.pose?.pose, 0.18) || !this.allow(p, m, now)) return
    return this.state.commit(actor, m, now)
  }
}
