import type { Clip } from '../core/emotes.ts'
import { SparklerTrail } from '../sparkler.ts'
import * as T from 'three'
import { player } from '../actors.ts'
import { bodyFor, seatOffset, standardBody } from '../avatar-models.ts'
import { ensemble } from '../wardrobe.ts'
import { Track } from '../core/tracking.ts'
import type { Player, Pose, RoomEvent, Dress } from '../core/events.ts'
import type { Game } from '../game.ts'
import { zoneAt, samePage } from '../rules.ts'
import { isRide, type GuestRide } from '../rides.ts'

type Rig = ReturnType<typeof player>
const initial = ensemble('berry')
class Visitor {
  track = new Track()
  dress?: Dress
  shape = standardBody
  rig?: Rig
  clip?: Clip
  wave = -Infinity
  trail?: SparklerTrail
  strike = -Infinity
  distance = Infinity
  actor: number
  constructor(id: number) {
    this.actor = id
  }
}

// Allocated only if an integration actually supplies another player. Keep
// histories small, reuse rigs and avoid rebuilding clothing on pose updates.
export class Visitors {
  private passengers: GuestRide[] = []
  private projected = new T.Vector3()
  private active = new Map<number, Visitor>()
  private visible: Visitor[] = []
  private spare: Rig[] = []
  private g: Game
  constructor(g: Game) {
    this.g = g
  }
  get size() {
    return this.active.size
  }
  shift(offset: number) {
    for (const guest of this.active.values()) {
      guest.track.shift(offset)
      guest.wave += offset
      if (guest.clip) guest.clip.at += offset
      guest.strike += offset
    }
  }
  setPose(actor: number, pose: Pose, at: number) {
    let guest = this.active.get(actor)
    if (!guest) {
      guest = new Visitor(actor)
      this.active.set(actor, guest)
    }
    return guest.track.add(pose, at)
  }
  restore(actor: number, pose: Pose, at: number) {
    this.active.get(actor)?.track.reset()
    return this.setPose(actor, pose, at)
  }
  observe(actor: number, e: RoomEvent, at = this.g.session.time) {
    const guest = this.active.get(actor)
    if (!guest) return
    const now = Math.min(this.g.session.time, at)
    if (e.type === 'gesture' && e.kind !== 'swing') guest.clip = { kind: e.kind, at: now }
    else if (
      e.type === 'gesture' ||
      e.type === 'fable' ||
      e.type === 'launch' ||
      e.type === 'sit' ||
      e.type === 'use' ||
      e.type === 'tend'
    )
      guest.clip = undefined
    if (e.type === 'interact' || (e.type === 'gesture' && e.kind === 'wave')) guest.wave = now
    if (
      e.type === 'launch' ||
      e.type === 'fable' ||
      e.type === 'tend' ||
      e.type === 'use' ||
      (e.type === 'gesture' && e.kind === 'swing')
    )
      guest.strike = now
    if (e.type === 'leave' || (e.type === 'presence' && !e.visible)) this.remove(actor)
  }
  private release(q: Visitor) {
    if (!q.rig) return
    q.rig.root.removeFromParent()
    if (this.spare.length < 3) this.spare.push(q.rig)
    else q.rig.dispose()
    q.rig = undefined
  }
  remove(actor: number) {
    const q = this.active.get(actor)
    if (q) this.release(q)
    this.active.delete(actor)
    if (!this.active.size) {
      for (const rig of this.spare) rig.dispose()
      this.spare.length = this.visible.length = 0
    }
  }
  // Normalized coordinates for optional name labels owned by the host.
  project(actor: number) {
    const q = this.active.get(actor)
    if (!q?.rig?.root.visible || this.g.away || this.g.gala?.active) return
    const camera = this.g.tripod.viewing ? this.g.tripod.lens : this.g.camera
    const v = this.projected.copy(q.rig.root.position)
    v.y += q.shape.height + 0.28 - q.track.point.crouch * (q.shape.height - q.shape.crouch)
    camera.updateWorldMatrix(true, false)
    v.project(camera)
    if (Math.abs(v.z) > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return
    return { x: (1 + v.x) * 0.5, y: (1 - v.y) * 0.5 }
  }
  update(dt: number, delay: number) {
    const g = this.g,
      time = g.session.time
    const list = this.visible,
      roster = g.session.roster
    list.length = 0
    this.passengers.length = 0
    if (g.rides) g.rides.guests = this.passengers
    for (const q of this.active.values()) {
      const p = roster.get(q.actor)
      const point = p?.visible && !g.away ? q.track.sample(time - delay, dt) : undefined
      if (!point || !samePage(point, g.pos)) {
        this.release(q)
        continue
      }
      const x = point.x - g.pos.x,
        z = point.z - g.pos.z
      q.distance = x * x + z * z
      if (q.distance > 54 * 54) {
        this.release(q)
        continue
      }
      list.push(q)
    }
    const cap = g.lightMode ? 10 : 22
    if (list.length > cap) list.sort((a, b) => a.distance - b.distance)
    let builds = 0
    for (let i = 0; i < list.length; i++) {
      const q = list[i]
      if (i >= cap) {
        this.release(q)
        continue
      }
      if (!q.rig) {
        if (!this.spare.length && builds++ >= 2) continue
        q.rig = this.spare.pop() ?? player(g.scene, new T.Camera(), g.u)
        if (!q.rig.root.parent) g.scene.add(q.rig.root)
      }
      this.draw(q, q.rig, roster.get(q.actor)!, dt, time)
    }
  }
  private draw(q: Visitor, rig: Rig, p: Player, dt: number, time: number) {
    const g = this.g,
      point = q.track.point
    const seat = p.seat && g.play.catalog.seats.get(p.seat)
    if (q.dress !== p.dress) {
      q.dress = p.dress
      q.shape = p.dress ? bodyFor(p.dress.form) : standardBody
    }
    const look = p.dress?.look ?? initial
    const { lamp, sparkUntil, balloon, bouquet } = p.carry
    const hand = (balloon >= 0 && p.hand === 'helium') || (p.tripod && p.hand === 'camera') ? null : p.hand
    const left = Math.max(0, Math.min(16, (sparkUntil - time) / 1000))
    const spark = left > 0
    const root = rig.root
    if (seat && !isRide(seat.id)) {
      root.position.set(seat.x, seat.y - seatOffset(q.shape), seat.z)
      root.rotation.y = seat.heading
    } else {
      root.position.set(point.x, point.y, point.z)
      root.rotation.y = point.yaw + Math.PI
      if (seat)
        this.passengers.push({
          id: seat.id,
          x: point.x,
          y: point.y + seatOffset(q.shape),
          z: point.z,
          heading: root.rotation.y,
        })
    }
    const local = g.districts.get(zoneAt(root.position.x, root.position.z))?.u
    if (local && rig.uniforms.uOrigin !== local.uOrigin) {
      const { uOrigin, uGridStart, uGridSize, uContact, uCottage, uLight, uOcclusion } = local
      Object.assign(rig.uniforms, { uOrigin, uGridStart, uGridSize, uContact, uCottage, uLight, uOcclusion })
    }
    rig.applyAppearance(q.shape, look, p.dress?.badge)
    rig.carry(hand, lamp, p.carry.lampStyle)
    const strike = (time - q.strike) / 383
    rig.update(
      dt,
      g.time,
      seat ? 0 : point.speed,
      !seat && !point.grounded,
      !!seat,
      false,
      1,
      balloon,
      left,
      Math.max(0, Math.min(1, (q.wave + 838 - time) / 500)),
      g.reduced,
      seat ? 0 : point.crouch,
      strike >= 0 && strike < 1 ? strike : 0,
      seat || undefined,
      q.clip,
      time
    )
    // A visitor can walk into the lens, especially at shared arrival points.
    // Hide just their model locally, leaving the passenger and pose in sync.
    const lens = (g.tripod.viewing ? g.tripod.lens : g.camera).position
    const dy = lens.y - root.position.y
    const radius = Math.max(0.33, q.shape.radius + 0.1)
    if (
      dy > -0.08 &&
      dy < q.shape.height + 0.16 &&
      (lens.x - root.position.x) ** 2 + (lens.z - root.position.z) ** 2 < radius ** 2
    )
      root.visible = false
    if (root.visible && spark && q.distance < 27 * 27)
      g.details.guestSpark(rig.wand, left, (q.trail ??= new SparklerTrail()))
    rig.wreath.visible = look.crown
    rig.starClip.visible = look.pin === 'clip'
    rig.flowers.visible = !rig.posed && bouquet && !spark && !hand
  }
}
