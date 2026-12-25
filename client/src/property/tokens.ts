import * as T from 'three'
import { player } from '../../../src/actors.ts'
import { bodyFor } from '../../../src/avatar-models.ts'
import { snowman, disposeObject, crown } from '../snow/rink.ts'
import type { ActivityHost } from '../../../src/start.ts'
import type { Dress } from '../../../src/hooks.ts'
import { pawnBase } from './landscape.ts'
import { colors } from './models.ts'
import { palette, type Piece, type Board, type Play } from './protocol.ts'
import { square } from './tiles.ts'

export class Token {
  private readonly base = new T.Group()
  private readonly crown = crown()
  private readonly label = document.createElement('span')
  private readonly hero?: ReturnType<typeof player>
  private readonly npc?: T.InstancedMesh
  private height = 1.62
  private direction = 0
  private moving = false
  private tip = new T.Vector3()
  private scale = 1
  private wearScale = 1
  readonly position = new T.Vector3()
  constructor(
    private i: number,
    scene: T.Scene,
    ui: HTMLElement,
    graphics: ActivityHost['graphics'],
    piece: Piece | null,
    name: string
  ) {
    this.label.className = 'st-marker'
    this.label.style.setProperty('--pawn', palette[i])
    this.label.textContent = name
    ui.append(this.label)
    if (piece) {
      // Keep the exact model, badge, wardrobe textures and bone animation. The
      // miniatures use their own lights; never move the player's world rig.
      const h = (this.hero = player(scene, new T.Camera(), {
        ...graphics.u,
        uDay: { value: 0.87 },
        uDusk: { value: 0.24 },
        uQuality: { value: 0 },
        uCottage: { value: 0 },
        uWand: { value: new T.Vector4() },
        uLantern: { value: new T.Vector4() },
        uFlash: { value: new T.Vector3() },
        uCamp: { value: new T.Vector3() },
        uMeadow: { value: 1 },
        uShift: { value: new T.Vector2() },
      }))
      h.hand.visible = false
      this.wear(piece.dress)
    } else {
      const npc = (this.npc = snowman(colors[i], i % 2 ? 0x424979 : 0x5d3e64))
      npc.position.y = 0.133
      npc.scale.setScalar(0.91)
      this.base.add(npc)
    }
    this.crown.visible = false
    this.base.add(pawnBase(i), this.crown)
    scene.add(this.base)
  }
  wear(d: Dress) {
    if (!this.hero) return
    const h = this.hero,
      body = bodyFor(d.form)
    h.applyAppearance(body, d.look, d.badge)
    this.wearScale = this.height / body.height
    h.flowers.visible = false
    h.starClip.visible = d.look.pin === 'clip'
    h.wreath.visible = d.look.crown
  }
  place(p: Play, b: Board, now: number, dt: number, reduced: boolean) {
    const i = this.i,
      current = p.players[i],
      motion = p.motion
    this.moving = false
    const list = p.players.map((v, k) => (v.pos === current.pos && !v.bust ? k : -1)).filter((k) => k >= 0)
    const target = square(b.tiles[current.pos])
    const packed = list.length > 1
    const isBuilt = p.plots.some((v) => v[0] === current.pos)
    const r = packed ? (list.length > 3 ? 0.618 : 0.548) : 0
    const s = packed ? (list.length > 3 ? 0.49 : 0.66) : 1
    this.scale += (s - this.scale) * Math.min(1, dt * 13)
    const angle = (list.indexOf(i) / Math.max(1, list.length)) * Math.PI * 2
    target.x += Math.sin(angle) * r
    target.z += Math.cos(angle) * r
    if (isBuilt) {
      target.z = target.z - r * Math.cos(angle) * 0.66 + 0.674
      target.y += 0.11
    }
    if (p.phase === 'walking' && (motion.who === i || motion.swap === i) && motion.path.length > 1) {
      const amount = Math.max(0, (now - motion.start) / motion.ms),
        seg = Math.min(motion.path.length - 1, amount)
      const k = Math.floor(seg),
        fraction = seg - k
      const idx = (q: number) => (motion.swap === i ? 1 - q : q)
      const last = motion.path.length - 1
      if (k < last) {
        const a = square(b.tiles[motion.path[idx(k)]]),
          z = k + 1 === last ? target : square(b.tiles[motion.path[k + 1]])
        this.position.lerpVectors(a, z, fraction)
        if (!reduced) this.position.y += Math.sin(Math.PI * fraction) * (motion.warp ? 1.86 : 0.245)
        this.direction = Math.atan2(z.x - a.x, z.z - a.z)
        this.moving = amount > 0
        return
      }
    }
    this.position.copy(target)
  }
  podium(k: number, win: boolean) {
    const x = [0, -1.7, 1.7, -3.08, 3.08, -4.31][k] ?? 0
    this.position.set(x, [1.402, 0.992, 0.673, 0.06, 0.06, 0.06][k] ?? 0, 2.57)
    this.scale = win ? 1.06 : 0.86
    this.moving = false
    this.crown.visible = win
  }
  draw(
    camera: T.OrthographicCamera,
    t: number,
    dt: number,
    hidden: boolean,
    active: boolean,
    win: boolean,
    close: boolean,
    reduced: boolean
  ) {
    const pos = this.position
    const yaw = this.moving
      ? this.direction
      : Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z)
    this.base.position.copy(pos)
    this.base.visible = !hidden
    this.base.scale.setScalar(this.scale)
    this.crown.position.y = this.height + 0.4 + (reduced ? 0 : Math.sin(t * 3) * 0.045)
    if (this.npc) this.npc.rotation.y = yaw
    const h = this.hero
    if (h) {
      h.root.scale.setScalar(this.wearScale * this.scale)
      h.root.position.copy(pos)
      h.root.position.y += 0.14 * this.scale
      h.root.rotation.y = yaw
      h.update(
        dt,
        t,
        this.moving ? 4 : 0,
        this.moving,
        false,
        false,
        innerWidth / innerHeight,
        -1,
        0,
        win ? 1 : 0,
        reduced
      )
      h.root.visible = !hidden
      h.hand.visible = h.tool.visible = h.toolFirst.visible = false
    }
    this.tip.copy(pos)
    this.tip.y += (this.height + (win ? 0.84 : 0.39)) * this.scale
    this.tip.project(camera)
    this.label.hidden =
      hidden || Math.abs(this.tip.x) > 0.99 || Math.abs(this.tip.y) > 0.98 || (!active && !close)
    if (!this.label.hidden) {
      this.label.classList.toggle('active', active)
      this.label.style.transform = `translate3d(${Math.round((this.tip.x + 1) * 0.5 * innerWidth)}px,${Math.round((1 - this.tip.y) * 0.5 * innerHeight)}px,0) translate(-50%,-132%)`
    }
  }
  dispose() {
    this.hero?.dispose()
    this.label.remove()
    disposeObject(this.base)
  }
}
