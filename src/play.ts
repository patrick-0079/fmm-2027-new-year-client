import { buds, litBuds, targets } from './core/scene-events.ts'
import { SHOW } from './rules.ts'
import type { Game } from './game.ts'
import { Catalog } from './core/catalog.ts'
import { actionScope, type SceneEvent } from './core/scene-events.ts'
import { slotsFor, type Action } from './core/seats.ts'
import { sameForm } from './avatar-models.ts'
import { sameAppearance } from './wardrobe.ts'
import { isPiece } from './bell.ts'
import type { Toy } from './core/flight.ts'
import type { Item, Slot } from './core/items.ts'
import type { Carry, Dress, Notice, Pose, VisibleItem } from './core/events.ts'

// Game-specific application of accepted events. Neither messages nor the
// authority need access to meshes, audio, storage, dialogs or key bindings.
export class Play {
  readonly catalog = new Catalog()
  private lastSecond?: number
  inputBlocked = false
  private paused = false
  private readonly direction = { x: 0, y: 0, z: 0 }
  resetTrials() {
    this.g.focus.reset()
    const event = this.g.trail.reset()
    if (event) this.g.session.note(event)
  }
  advance(dt: number) {
    const g = this.g
    if (g.zone === 'town' || g.trail.current) {
      const msg = g.trail.advance(g.pos, g.grounded && !g.seated, dt)
      if (msg) g.session.note(msg)
    }
    if (g.zone !== 'courage') {
      if (g.focus.near) g.focus.reset()
      return
    }
    // The last displayed view is the one the player is actually lining up.
    // Hand the simulation plain vectors, never a Three camera or a UI object.
    const holding =
      !this.paused && !this.inputBlocked && g.pack.hand === 'camera' && !g.selfie && !g.tripod.placed
    const dir = this.direction
    if (holding) {
      const horizontal = Math.cos(g.camera.rotation.x)
      dir.x = -Math.sin(g.camera.rotation.y) * horizontal
      dir.z = -Math.cos(g.camera.rotation.y) * horizontal
      dir.y = Math.sin(g.camera.rotation.x)
    }
    const target = g.focus.advance(
      g.pos,
      holding ? { from: g.camera.position, dir } : undefined,
      g.session.scenes.courage,
      dt
    )
    if (target) g.session.dispatch({ type: 'align', target, zone: 'courage' })
  }
  private progress(event: SceneEvent) {
    const g = this.g,
      s = g.session.scenes[event.zone]
    const { target, outcome } = event
    if (outcome === 'repeat') return
    const phase = outcome === 'win' ? 'finish' : 'step'
    if ((event.type === 'impact' && targets.includes(target)) || target === 'range') {
      const current = targets.filter((id) => s.count(id) > 0).length
      g.session.note({
        type: 'challenge',
        game: 'hoops',
        phase: current ? phase : 'start',
        current,
        total: targets.length,
      })
    }
    if (
      event.type === 'align' ||
      event.changes.some((change) => change.key === 'bloom' && change.count === null)
    ) {
      const current = litBuds(s)
      g.session.note({
        type: 'challenge',
        game: 'focus',
        phase: current ? phase : 'reset',
        current,
        total: buds.length,
      })
    }
  }
  private g: Game
  publish() {
    this.hand = undefined
    this.dress = undefined
    this.sync()
  }
  private hand?: Slot
  private dress?: Dress
  private localSeat?: Action
  constructor(g: Game) {
    this.g = g
    g.session.subscribe((message) => this.apply(message))
    g.session.onRestore(() => this.restore())
    g.toys.onHit = (id) => {
      const zone = this.catalog.zones.get(id)
      if (!g.away && zone && this.catalog.impacts.has(id))
        g.session.dispatch({ type: 'impact', zone, target: id })
    }
  }
  // Only the selected item and worn parts change the public model.
  sync() {
    const g = this.g
    if (g.away) return
    const hand = g.pack.hand
    if (this.hand !== hand) {
      this.hand = hand
      g.session.dispatch({ type: 'held', item: hand })
    }
    const next = g.wardrobe.state,
      prev = this.dress
    if (next === prev) return
    this.dress = next
    if (!prev || !sameForm(prev.form, next.form) || !sameAppearance(prev.look, next.look))
      g.session.dispatch({ type: 'dress', dress: { form: next.form, look: next.look } })
  }
  festival(seconds: number) {
    const previous = this.lastSecond
    this.lastSecond = seconds
    if (previous === undefined || seconds <= previous) return
    for (const [at, phase] of [
      [-10, 'countdown'],
      [0, 'midnight'],
      [SHOW, 'finish'],
    ] as const)
      if (previous < at && seconds >= at && seconds - at < 1) this.g.session.note({ type: 'festival', phase })
  }
  pose(): Pose | undefined {
    const g = this.g
    if (g.away) return
    const { x, y, z } = g.seated ? g.standAt : g.pos
    const yaw = g.eyeMode && !g.seated ? g.yaw : g.facing - Math.PI
    return {
      x,
      y,
      z,
      yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)),
      grounded: g.grounded,
      crouching: g.crouching,
    }
  }
  act(a: Action) {
    const g = this.g,
      s = g.session
    if (g.seated) {
      g.stand()
      return true
    }
    const scope = actionScope(a.id)
    if (scope === 'seat') {
      const distance = (p: Action) => Math.hypot(p.x - g.pos.x, p.z - g.pos.z)
      const slot = slotsFor(a)
        .filter((q) => !s.occupied(q.key))
        .sort((a, b) => distance(a) - distance(b))[0]
      if (!slot) return false
      if (g.away) this.localSeat = slot
      return s.dispatch({ type: 'sit', key: slot.key }, g.away)
    }
    if (scope === 'wardrobe') {
      s.note({ type: 'wardrobe', target: a.id })
      return true
    }
    const zone = g.away ? 'meadow' : this.catalog.zones.get(a.id)
    if (!zone || scope === 'unknown') return false
    return s.dispatch({ type: 'interact', zone, target: a.id })
  }
  use(item: VisibleItem) {
    return this.g.session.dispatch({ type: 'use', item }, this.g.away)
  }
  launch(id: Toy) {
    const g = this.g,
      flight = g.toys.plan(g, id)
    if (typeof flight === 'string') return flight
    return g.session.dispatch({ type: 'launch', flight }, g.away) ? '' : '暂时无法燃放'
  }
  private carry(next: Carry, spark: boolean) {
    const g = this.g
    g.lamp = next.lamp
    g.balloon = next.balloon
    g.bouquet = next.bouquet
    if (spark) {
      g.ignite()
      g.spark = Math.max(0, Math.min(16, (next.sparkUntil - g.session.time) / 1000))
    }
  }
  private restore() {
    const g = this.g,
      p = g.session.roster.get(g.session.actor)
    g.toys.clear()
    if (!p || g.away) return
    this.carry(p.carry, true)
    const seat = p.seat && this.catalog.seats.get(p.seat)
    if (g.seated) g.leaveSeat()
    if (seat) g.sit(seat)
  }
  private apply({ scope, actor, event: e }: Notice) {
    const g = this.g
    const self = actor === g.session.actor
    if (e.type === 'launch') {
      if (g.away === (scope === 'private')) g.toys.replay(g, e.flight, !self)
      return
    }
    if (e.type === 'interact' && e.target === 'fox') g.pet = 2.76
    if (!self) return
    switch (e.type) {
      case 'menu':
        this.paused = e.page !== null
        break
      case 'travel': {
        g.session.dispatch({ type: 'presence', visible: !g.away })
        const p = g.session.roster.get(actor)
        if (!g.away && p) {
          this.carry(p.carry, true)
          this.sync()
        }
        break
      }
      case 'sit': {
        const seat = scope === 'private' ? this.localSeat : this.catalog.seats.get(e.key)
        if (seat && !g.seated) g.sit(seat)
        break
      }
      case 'rise':
        g.leaveSeat()
        break
      case 'gesture':
        if (e.kind === 'wave') g.wave = 0.838
        else g.animateSwing()
        break
      case 'use':
        this.carry(e.carry, e.item === 'sparkler')
        break
      case 'interact':
        if (e.carry) this.carry(e.carry, e.target === 'sparks')
        this.reward(e)
        break
      case 'align':
      case 'impact':
        this.progress(e)
        if (e.target === 'bell') g.wonders.meet(g, this.catalog.target(e.target)!)
        break
      case 'shell':
        if (g.away) g.wonders.listen(g)
        break
    }
  }
  private reward(event: SceneEvent) {
    const g = this.g,
      id = event.target
    g.wave = 0.838
    if (isPiece(id) && !g.pieces.has(id)) {
      g.pieces.add(id)
      g.pack.collect(id as Item, g.ready)
      g.session.note({ type: 'collect', piece: id, ready: g.ready })
    }
    if (!g.trialVisit) {
      if (id === 'florist') g.pack.add('flowers')
      if (id === 'balloons') g.pack.add('helium')
    }
    if (id === 'gift' || id === 'craft') g.wardrobe.toggle('clip')
    if (id === 'wreath') g.toggleCrown()
    if (id === 'range') g.pack.equip('snowball')
    if (
      buds.some((b) => b.id === id) ||
      (id === 'constellation' && litBuds(g.session.scenes.courage) < buds.length)
    )
      g.pack.equip('camera')
    const a = g.away ? g.build.actions.find((q) => q.id === id) : this.catalog.target(id)
    if (a) g.wonders.meet(g, a)
  }
}
