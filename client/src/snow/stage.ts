import { Nameplates } from '../tags.ts'
import * as T from 'three'
import { snowInput } from '../wire.ts'
import type { Dress } from '../../../src/hooks.ts'
import type { Access } from './club.ts'
import { Hud, type Exit } from './hud.ts'
import { Model } from './players.ts'
import { Effects } from './effects.ts'
import { selectMap } from './layout.ts'
import { castle, disposeObject } from './rink.ts'
import type { IceFrame, Start, Result, Participant, Fighter, Point } from './protocol.ts'
import { aim, origin, velocity, clamp, Prediction, solid } from './motion.ts'

type Throw = { p: Point; v: Point; yaw: number; pitch: number; team: number; time: number; seq?: number }
const cameraTo = new T.Vector3()
const interactive = (f: IceFrame) => f.phase === 1 || f.phase === 2 || f.phase === 5

export class SnowStage {
  private plates = new Nameplates()
  private scene = new T.Scene()
  private camera = new T.PerspectiveCamera(57, 1, 0.046, 168)
  private snow: ReturnType<typeof castle>
  private access: Access
  private root: HTMLElement
  private exit: Exit
  private hud?: Hud
  private effects: Effects
  private map = 0
  private match?: Start
  private heroes = new Map<number, Model>()
  private frame?: IceFrame
  private me?: Fighter
  private foes: Fighter[] = []
  private outcome?: Result
  private seq = 0
  private flight?: Throw
  private lock = 0
  private sent = 0
  private next = 0
  private last = -1000
  private predict = new Prediction()
  private elapsed = 0
  private lastEffect = 0
  constructor(access: Access, root: HTMLElement, exit: Exit) {
    this.access = access
    this.root = root
    this.exit = exit
    selectMap(0)
    this.scene.add(this.camera)
    this.snow = castle(this.scene)
    this.effects = new Effects(this.scene)
  }
  private clear() {
    for (const h of this.heroes.values()) h.dispose()
    this.heroes.clear()
    this.hud?.dispose()
    this.hud = undefined
    this.predict.reset()
    this.flight = this.frame = this.me = this.outcome = undefined
    this.seq = this.lock = this.sent = this.next = 0
    this.last = -1000
    this.foes = []
  }
  start(m: Start) {
    this.clear()
    this.match = m
    if (m.map !== this.map) {
      this.camera.removeFromParent()
      disposeObject(this.scene)
      this.scene = new T.Scene()
      this.scene.add(this.camera)
      selectMap(m.map)
      this.map = m.map
      this.snow = castle(this.scene, m.map)
      this.effects = new Effects(this.scene)
    }
    this.hud = new Hud(this.root, this.access, m, this.exit, this.throw)
    this.roster(m.players)
  }
  roster(players: Participant[]) {
    if (!this.match || !this.hud) return
    this.match.players = players
    for (const [id, h] of this.heroes)
      if (!players.some((p) => p.id === id)) {
        h.dispose()
        this.heroes.delete(id)
      }
    for (const p of players) {
      if (!this.heroes.has(p.id))
        this.heroes.set(
          p.id,
          new Model(
            this.access.host.graphics,
            this.scene,
            this.camera,
            this.hud.tags,
            p,
            p.id === this.access.self,
            this.match.mode === 'team'
          )
        )
      else if (p.dress) {
        this.heroes.get(p.id)?.rename(p.name)
        this.repaint(p.id, p.dress)
      }
    }
  }
  repaint(id: number, dress: Dress) {
    this.heroes.get(id)?.wear(dress)
  }
  end(m: Result) {
    this.outcome = m
    this.hud?.end(m)
  }
  private team = (id: number) => this.match?.players.find((p) => p.id === id)?.team ?? 0
  snapshot(f: IceFrame) {
    const id = this.access.self,
      hud = this.hud
    const me = f.players.find((p) => p.id === id)
    if (!me || !hud || f.key !== this.match?.key) return
    const previous = this.frame,
      before = this.me
    const restart =
      !before ||
      (!before.hp && !!me.hp) ||
      (!before.ready && me.ready) ||
      previous?.round !== f.round ||
      (previous?.phase === 5 && f.phase === 1)
    const side = this.team(id)
    this.me = me
    this.frame = f
    const others = f.players.filter((p) => p.id !== id)
    this.foes = others.filter((p) => side === 0 || this.team(p.id) !== side)
    if (restart) {
      this.flight = undefined
      this.lock = 0
      hud.keys.yaw = me.yaw
      hud.keys.pitch = -0.017
      hud.keys.consume()
    }
    this.predict.confirm(me, others, restart || !interactive(f) || !me.hp || !me.ready)
    if (this.flight?.seq !== undefined && ((me.ack - this.flight.seq) & 65535) < 32768) {
      this.flight = undefined
      if (!me.cooldown) this.lock = 0
    }
    if (!interactive(f) || !me.hp) {
      this.flight = undefined
      this.lock = 0
    }
    const host = this.access.host
    const s = Math.sin(hud.keys.yaw),
      c = Math.cos(hud.keys.yaw)
    for (const q of f.impacts) {
      this.effects.impact(q, host.graphics.lightEffects, host.graphics.reduced)
      const mine = q.owner === id || q.target === id
      const dx = q.x - me.x,
        dz = q.z - me.z
      const gain = mine ? 0.61 : 0.34 / (1 + Math.hypot(dx, dz) * 0.24)
      if (mine || f.at - this.lastEffect > 100) {
        host.sound.toy(
          q.kind === 1 ? 'ice' : q.kind === 3 ? 'twinkle' : 'powder',
          clamp((dx * c + dz * s) / 9, -1, 1),
          gain,
          !mine
        )
        this.lastEffect = f.at
      }
    }
    for (const ball of f.balls) {
      if (ball.owner === id || previous?.balls.some((b) => b.id === ball.id)) continue
      this.heroes.get(ball.owner)?.swing()
      if (f.at - this.lastEffect > 90) {
        host.sound.toy('throw', 0, 0.19, true)
        this.lastEffect = f.at
      }
    }
    hud.update(f, me)
  }
  private throw = () => {
    const f = this.frame,
      me = this.me,
      ui = this.hud,
      at = this.access.now()
    if (
      !ui ||
      ui.blocked ||
      !me?.ready ||
      !f ||
      !me.hp ||
      !me.ammo ||
      this.flight ||
      this.lock > at ||
      (f.phase !== 2 && f.phase !== 5) ||
      me.cooldown > Math.max(0, at - f.at)
    )
      return
    const keys = ui.keys,
      p = origin(this.predict.point ?? me)
    const { pitch } = aim(p, keys.yaw, keys.pitch, this.foes)
    this.flight = { p, yaw: keys.yaw, pitch, v: velocity(keys.yaw, pitch), team: this.team(me.id), time: at }
    this.lock = at + 600
    this.heroes.get(me.id)?.swing()
    this.access.host.sound.toy('throw', 0, 0.61)
    this.pulse(performance.now())
  }
  pulse(t: number) {
    const f = this.frame,
      me = this.me,
      h = this.hud
    if (!f || !h || !me?.hp || !me.ready || !interactive(f) || this.outcome || document.hidden) return
    const k = h.keys
    const shooting = this.flight && this.flight.seq === undefined
    const flags = k.flags | (shooting ? 128 : 0)
    if (t - this.sent < 29 || (!shooting && t < this.next)) return
    this.next = Math.max(t + 27, Math.min(this.next + 50, t + 50))
    if (!flags && !this.last && Math.abs(me.yaw - k.yaw) < 0.001 && t - this.sent < 230) return
    const seq = (this.seq = (this.seq + 1) & 65535 || 1)
    // The next send window may be a few milliseconds after the click.
    // Send the same aim as the local arc, even if the mouse has moved.
    const { yaw, pitch } = shooting && this.flight ? this.flight : k
    if (this.access.send(snowInput(f.key, seq, flags, yaw, pitch))) {
      if (shooting && this.flight) this.flight.seq = seq
      this.sent = t
      this.last = flags
      this.predict.sent({ seq, yaw, flags })
      k.consume()
    }
  }
  private lens(fov: number) {
    const cam = this.camera,
      w = innerWidth / innerHeight
    if (w !== cam.aspect || cam.fov !== fov) {
      cam.aspect = w
      cam.fov = fov
      cam.updateProjectionMatrix()
    }
  }
  private follow(origin: Point, target: Point, yaw: number, look: number, first: boolean) {
    const camera = this.camera,
      eye = camera.position
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      length = 5.16 * Math.cos(look)
    eye.set(origin.x, origin.y + 0.056, origin.z)
    if (!first) {
      // Shorten the boom when a wall is behind us. The camera cannot see
      // through the cover, and automatically falls back to eye level.
      cameraTo.set(-s * length + 0.73 * c, 1.16 - Math.sin(look) * 5.16, c * length + 0.73 * s)
      const n = Math.max(1, Math.ceil(cameraTo.length() / 0.1))
      for (let i = 1; i <= n; i++) {
        const at = i / n
        const p = {
          x: origin.x + cameraTo.x * at,
          y: origin.y + cameraTo.y * at,
          z: origin.z + cameraTo.z * at,
        }
        if (solid(p, 0.125)) break
        eye.set(p.x, p.y, p.z)
      }
      first = eye.distanceTo(cameraTo.set(origin.x, origin.y, origin.z)) < 1.32
    }
    if (first) eye.set(origin.x, origin.y + 0.038, origin.z)
    this.lens(first ? 67 : 59)
    camera.lookAt(target.x, target.y, target.z)
    camera.updateMatrixWorld()
    return first
  }
  draw(dt: number) {
    this.elapsed += dt
    const { host, self } = this.access,
      g = host.graphics
    const low = g.lightEffects || g.effectLevel > 0
    const t = this.elapsed
    this.snow(t, low, g.reduced)
    const ui = this.hud,
      f = this.frame,
      me = this.me
    if (!ui || !f || !me) {
      const pan = g.reduced ? 0 : Math.sin(t * 0.109)
      this.lens(53)
      this.camera.position.set(-8.28 + pan * 1.36, 5.51 + pan * 0.3, 10.3)
      this.camera.lookAt(3.9, 1.96, -2.96)
      g.renderer.render(this.scene, this.camera)
      return
    }
    const at = this.access.now()
    const age = interactive(f) ? clamp((at - f.at) / 1000, 0, 0.105) : 0
    const keys = ui.keys
    keys.tick(dt)
    const moving = interactive(f) && !!me.hp && me.ready
    const p = moving ? (this.predict.draw({ flags: keys.flags, yaw: keys.yaw }, dt) ?? me) : me
    const from = origin(p)
    const target = aim(from, keys.yaw, keys.pitch, this.foes)
    const first = this.follow(
      from,
      target.point,
      keys.yaw,
      keys.pitch,
      keys.first && !!me.hp && !this.outcome
    )
    for (const other of f.players) {
      const mine = other.id === self
      this.heroes
        .get(other.id)
        ?.draw(
          other,
          mine ? p : other,
          mine ? keys.yaw : other.yaw,
          dt,
          t,
          mine && first,
          mine && !!this.outcome,
          this.outcome?.winners.includes(other.id) ?? false,
          g.reduced,
          this.camera,
          this.plates
        )
    }
    this.plates.flush()
    const shot = this.flight,
      delta = shot ? (at - shot.time) / 1000 : 0
    const forecast = shot && delta >= 0 && delta < 0.24 ? { ...shot, age: delta } : undefined
    const guide =
      moving && !ui.blocked && me.ammo > (shot ? 1 : 0)
        ? { p: from, v: velocity(keys.yaw, target.pitch), team: this.team(self), age: 0 }
        : undefined
    this.effects.draw(dt, low, g.reduced, f.balls, this.team, age, forecast, guide)
    ui.draw(at, Math.max(this.lock - at, me.cooldown - age * 1000))
    g.renderer.render(this.scene, this.camera)
  }
  dispose() {
    this.clear()
    disposeObject(this.scene)
  }
}
