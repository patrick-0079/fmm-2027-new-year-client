import { buds, litBuds, targets } from './core/scene-events.ts'
import { SHOW } from './rules.ts'
import { stationItem } from './core/profile.ts'
import type { Game } from './game.ts'
import { Catalog } from './core/catalog.ts'
import { actionScope, type SceneEvent } from './core/scene-events.ts'
import { slotsFor, type Action } from './core/seats.ts'
import { sameForm } from './avatar-models.ts'
import { sameAppearance } from './wardrobe.ts'
import { isPiece, isStamp } from './core/collection.ts'
import type { Toy } from './core/flight.ts'
import type { Item, Slot } from './core/items.ts'
import type { Carry, Dress, Notice, Pose, VisibleItem } from './core/events.ts'
import { samePage } from './rules.ts'
import { isDreamAction } from './dream-layout.ts'
import { isKeepsake } from './keepsake-plan.ts'

// Game-specific application of accepted events. Neither messages nor the
// authority need access to meshes, audio, storage, dialogs or key bindings.
const souvenir = (id: string) =>
  id === 'florist'
    ? 'flowers'
    : id === 'balloons'
      ? 'helium'
      : id === 'gift' || id === 'craft'
        ? 'clip'
        : id === 'wreath'
          ? 'crown'
          : null
export class Play {
  peerId?: (actor: number) => string | number | null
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
  private standRevision = -1
  private standVisible = false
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
    if (g.privateMeadow) return
    if (!g.away && g.tripod && this.standRevision !== g.tripod.revision) {
      this.standRevision = g.tripod.revision
      const stand = g.tripod.read()
      if (stand || this.standVisible) g.session.dispatch({ type: 'tripod', stand })
      this.standVisible = !!stand
    }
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
      g.session.dispatch({ type: 'dress', dress: g.wardrobe.worn() }, false, true)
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
    if (g.privateMeadow) return
    const { x, y, z } = g.seated && !g.rides?.active ? g.standAt : g.pos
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
  seat(key: string) {
    return this.g.away ? this.g.field!.seat(key) : this.catalog.seats.get(key)
  }
  // A visitor without the corresponding prop can still stamp their own book.
  // This branch never runs a room action or gives access to restricted gear.
  visitOnly(id: string) {
    const { pack, wardrobe } = this.g
    if (!pack.temporary) return false
    const item = stationItem(id)
    if (item) return pack.quantity(item) === 0
    const key = souvenir(id)
    if (key !== 'clip' && key !== 'crown') return false
    return !(
      (wardrobe.earned.has(key) || wardrobe.canEarn(key)) &&
      (key === 'clip' ? wardrobe.allows('pin', 'clip') : wardrobe.allows('crown', true))
    )
  }
  hideStation = (id: string) => {
    if (this.g.passport.collected.has(id) && isKeepsake(id)) return true
    if (!this.visitOnly(id)) return false
    const prize = souvenir(id)
    return !(isStamp(id) && !this.g.pack.stamps.has(id)) && (!prize || this.g.pack.rewards.has(prize))
  }
  private record(id: string) {
    const g = this.g
    if (g.trialVisit) return
    if (isStamp(id) && g.pack.stamp(id)) g.session.note({ type: 'collection', category: 'stamps', id })
    const prize = souvenir(id)
    if (prize && g.pack.reward(prize)) g.session.note({ type: 'collection', category: 'rewards', id: prize })
  }
  act(a: Action) {
    const g = this.g,
      s = g.session
    if (g.seated) {
      g.stand()
      return true
    }
    if (a.id === 'bayBook' || a.id === 'dreamDismount' || isDreamAction(a.id)) return g.dreamBook.act(g, a.id)
    if (isKeepsake(a.id)) {
      if (!g.passport.collect(a.id)) return false
      g.passport.pin(a.id)
      g.animateSwing()
      return true
    }
    if (a.id === 'bayMine' || a.id === 'ridgeStation') {
      const toMine = a.id === 'bayMine'
      if (toMine) g.go('ridge', 83, 43, -Math.PI / 2, -0.08, 4)
      else {
        g.addDistrict('town')
        g.teleport(21, 80.3, 0, -0.1, 0.08)
      }
      g.session.note({ type: 'travel', zone: g.zone })
      g.expeditionNotice(
        toMine ? '星光矿道' : '钟楼总站',
        toMine ? '顺着蓝灯下行，转动三枚棱镜，把星光送上山顶。' : '穿过大厅往南，就能看见海湾广场。'
      )
      return true
    }
    const scope = actionScope(a.id)
    if (this.visitOnly(a.id)) {
      if (this.hideStation(a.id)) return false
      this.record(a.id)
      return true
    }
    if (isPiece(a.id) && g.pieces.has(a.id)) return false
    const item = stationItem(a.id)
    if (!g.privateMeadow && item && g.pack.quantity(item) === 0) return false
    if (scope === 'seat') {
      const distance = (p: Action) => Math.hypot(p.x - g.pos.x, p.z - g.pos.z)
      const slot = slotsFor(a)
        .filter((q) => !s.occupied(q.key))
        .sort((a, b) => distance(a) - distance(b))[0]
      if (!slot) return false
      if (g.away) this.localSeat = slot
      return s.dispatch({ type: 'sit', key: slot.key }, g.privateMeadow)
    }
    if (scope === 'wardrobe') {
      s.note({ type: 'wardrobe', target: a.id })
      return true
    }
    const zone = g.away ? 'meadow' : this.catalog.zones.get(a.id)
    if (!zone || scope === 'unknown') return false
    const ok = s.dispatch({ type: 'interact', zone, target: a.id })
    // Meadow discoveries stay personal. Let neighbours see the hand motion.
    if (ok && g.away && g.sharedMeadow) s.dispatch({ type: 'gesture', kind: 'wave' })
    return ok
  }
  perform(kind: import('./core/emotes.ts').Emote) {
    return !this.g.seated && this.g.session.dispatch({ type: 'gesture', kind }, this.g.privateMeadow)
  }
  use(item: VisibleItem) {
    if (!this.g.privateMeadow && this.g.pack.quantity(item) === 0) return false
    return this.g.session.dispatch({ type: 'use', item }, this.g.privateMeadow)
  }
  launch(id: Toy) {
    if (this.g.rides?.active || this.g.dreamBook?.busy) return '抵达后再燃放或投掷吧'
    if (!this.g.privateMeadow && this.g.pack.quantity(id) === 0) return '这件道具已经用完了'
    const g = this.g,
      flight = g.toys.plan(g, id)
    if (typeof flight === 'string') return flight
    if (g.session.dispatch({ type: 'launch', flight }, g.privateMeadow)) return ''
    return id === 'snowball' ? '暂时无法投掷雪球' : '暂时无法燃放'
  }
  // Adopt values supplied by the host without emitting commands back to it.
  adopt(next: Carry, resetStand = false) {
    if (resetStand) {
      this.standRevision = this.g.tripod.revision
      this.standVisible = false
    }
    this.hand = this.g.pack.hand
    this.dress = this.g.wardrobe.state
    this.carry(next, true)
  }
  private carry(next: Carry, spark: boolean) {
    const g = this.g
    g.lamp = next.lamp
    g.lampStyle = next.lampStyle ?? 'lantern'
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
  private apply({ scope, actor, event: e, at }: Notice) {
    const g = this.g
    const self = actor === g.session.actor
    if (e.type === 'fable') {
      g.showFable(e, self, Math.max(0, (g.session.time - at) / 1000))
      return
    }
    if (e.type === 'tend') {
      if (self) g.animateSwing()
      if (g.privateMeadow === (scope === 'private'))
        g.toys.tend(g, e, Math.max(0, (g.session.time - at) / 1000))
      return
    }
    if (e.type === 'launch') {
      if (!self && !g.away && !samePage(g.pos, e.flight.pos)) return
      if (self) g.animateSwing()
      if (g.privateMeadow === (scope === 'private'))
        g.toys.replay(
          g,
          e.flight,
          !self,
          self ? null : (this.peerId?.(actor) ?? null),
          (g.session.time - at) / 1000
        )
      return
    }
    if (e.type === 'interact' && e.target === 'fox') g.pet = 2.76
    if (!self) {
      if (e.type === 'tripod') g.tripod.setGuest(actor, e.stand)
      if (e.type === 'leave' || (e.type === 'presence' && !e.visible)) g.tripod.setGuest(actor, null)
      return
    }
    if (!g.trialVisit && (e.type === 'interact' || e.type === 'impact')) {
      if (e.outcome !== 'repeat') g.passport.collect(e.target)
      if (e.outcome === 'win' && (e.target.startsWith('ridgePrism') || e.target === 'ridgeSummit'))
        g.passport.collect('constellationMine')
    }
    switch (e.type) {
      case 'dress':
        if (!g.tryDress({ ...g.wardrobe.state, ...e.dress }, true)) this.dress = g.wardrobe.state
        break
      case 'menu':
        this.paused = e.page !== null
        break
      case 'travel': {
        this.standVisible = false
        g.session.dispatch({ type: 'presence', visible: !g.privateMeadow })
        const p = g.session.roster.get(actor)
        if (!g.privateMeadow && p) {
          this.carry(p.carry, true)
          this.sync()
        }
        break
      }
      case 'sit': {
        const seat = scope === 'private' ? this.localSeat : this.seat(e.key)
        if (seat && !g.seated) g.sit(seat)
        break
      }
      case 'rise':
        g.leaveSeat()
        break
      case 'gesture':
        if (e.kind === 'swing') g.animateSwing()
        else {
          if (e.kind === 'wave') g.wave = 0.838
          if (!g.seated) g.emote = { kind: e.kind, at }
        }
        break
      case 'use':
        g.animateSwing()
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
    this.record(id)
    if (!g.trialVisit && isPiece(id) && !g.pieces.has(id)) {
      g.pieces.add(id)
      g.pack.collect(id as Item, g.ready)
      g.session.note({ type: 'collection', category: 'pieces', id })
      g.session.note({ type: 'collect', piece: id, ready: g.ready })
    }
    if (id === 'gift' || id === 'craft' || id === 'wreath') {
      const applied = () => g.session.note({ type: 'accessory', target: id })
      const requested = id === 'wreath' ? g.toggleCrown(applied) : g.wardrobe.toggle('clip', applied)
      if (!requested) {
        const reason = g.wardrobe.wearProblem?.()
        if (reason) g.expeditionNotice(id === 'wreath' ? '七色花环' : '星星发饰', reason)
      }
    }
    if (id === 'range' || id === 'ridgeRange') g.pack.equip('snowball')
    if (
      buds.some((b) => b.id === id) ||
      (id === 'constellation' && litBuds(g.session.scenes.courage) < buds.length)
    )
      g.pack.equip('camera')
    const a = g.away ? g.build.actions.find((q) => q.id === id) : this.catalog.target(id)
    if (a) g.wonders.meet(g, a)
  }
}
