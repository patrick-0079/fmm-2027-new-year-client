import * as T from 'three'
import type { Game } from './game.ts'
import { Build, batch, LIGHT, NEON, model } from './blocks.ts'
import { greetings, type Gallery } from './core/new-year.ts'
import { blockMaterial } from './lighting.ts'
import { cameraLimit, clamp, samePage, SHOW, smooth } from './rules.ts'
import { Sparks } from './trinkets.ts'
import { FLIPPER, FLUKE, starWhale, WHALE } from './whale.ts'

// One articulated body, two mirrored fins, a fluke and seven independent
// lanterns. The lights form a procession and stretch out into a constellation.
const colors = [0xff8c92, 0x72dfff, 0xffb647, 0xc0a6ff, 0xff8fcb, 0x7affdf, 0xffea89]
class Procession {
  readonly root = new T.Group()
  readonly swimmer = new T.Group()
  private readonly sparks: Sparks
  private readonly lights: T.Mesh[]
  constructor(g: Game) {
    const material = blockMaterial(g.u, true)
    const b = new Build()
    starWhale(b.root)
    const piece = (index: number) =>
      batch(
        b.bricks
          .filter((brick) => Math.round(brick.x / 8) === index)
          .map((brick) => ({ ...brick, x: brick.x - index * 8 })),
        material
      )
    const tail = piece(FLUKE)
    tail.position.set(1.822, 0.462, 0)
    this.swimmer.add(piece(WHALE), tail)
    const fin = piece(FLIPPER)
    for (const k of [-1, 1]) {
      const q = k < 0 ? fin : fin.clone()
      q.position.set(-0.29, -0.374, k * 1.075)
      q.scale.z = k
      this.swimmer.add(q)
    }
    this.lights = colors.map((c) =>
      model(material, (p) => {
        p.box(0, 0, 0, 0.29, 0.32, 0.29, c, NEON)
        p.box(0, 0, 0, 0.321, 0.15, 0.32, c, LIGHT)
        for (const k of [-1, 1]) {
          p.box(0, 0.193 * k, 0, 0.195, 0.063, 0.195, 0xffc557, LIGHT)
          p.box(0.152 * k, 0, 0, 0.027, 0.37, 0.037, 0xffecb5, LIGHT)
        }
        p.box(0, -0.304, 0, 0.039, 0.17, 0.039, 0xff6e57, NEON)
        p.cube(0, -0.422, 0, 0.085, 0xffc04b, LIGHT)
      })
    )
    this.sparks = new Sparks(material)
    this.root.name = 'star-whale-procession'
    this.root.add(this.swimmer, ...this.lights, this.sparks.mesh)
    g.scene.add(this.root)
  }
  pose(age: number, reduced: boolean, low: boolean) {
    const t = reduced ? 4 : age
    this.swimmer.rotation.z = -0.112 * Math.cos(t * 0.97)
    this.swimmer.children[1].rotation.z = 0.398 * Math.sin(t * 1.9)
    for (let i = 0; i < 2; i++)
      this.swimmer.children[2 + i].rotation.x = (2 * i - 1) * (0.23 + 0.39 * Math.sin(t * 1.9 + 1.1))
    const arc = smooth(7, 13, t) * (1 - smooth(21, 29, t))
    this.lights.forEach((lamp, i) => {
      const a = 0.37 * t + i * ((Math.PI * 2) / 7)
      const j = i - 3
      lamp.position.set(
        (1 - arc) * (2.83 + i * 0.608) + arc * 3.09 * Math.cos(a),
        (1 - arc) * (0.55 + 0.51 * Math.sin(i * 0.86 - t)) + arc * (1.7 - 0.096 * j * j + 0.42 * Math.sin(a)),
        (1 - arc) * 0.43 * Math.cos(i * 0.85 + t) + arc * 1.84 * Math.sin(a)
      )
      lamp.rotation.set(0.047 * Math.sin(a), a, 0.097 * Math.sin(a - t))
    })
    const n = low ? 20 : 42
    for (let i = 0; i < n; i++) {
      const u = (i / n + t * 0.24) % 1,
        a = i * 2.4 + u * 5.5
      const r = 0.16 + u * 0.92,
        w = 0.089 * Math.sin(u * Math.PI)
      this.sparks.add(1.36 + u * 6.15, 0.47 + r * Math.cos(a) - u * u * 0.74, r * Math.sin(a), w, w, w, t + u)
    }
    this.sparks.draw()
  }
}

// The physical midnight parade travels from the snowy summit through the
// amusement park and behind the clock, then sails out over the harbour.
const route = new T.CatmullRomCurve3(
  [
    [115, 29, 34],
    [96, 31, 53],
    [87, 31, 87],
    [55, 24, 99],
    [15, 25, 83],
    [-16, 26, 76],
    [-32, 22, 103],
    [-9, 24, 129],
    [19, 26, 146],
    [33, 34, 185],
  ].map(([x, y, z]) => new T.Vector3(x, y, z))
)

export const galaTime = (seconds: number) => seconds >= -10 && seconds < SHOW
export class Gala {
  private seat?: Gallery
  private show?: Procession
  private readonly tangent = new T.Vector3()
  private readonly lens = new T.PerspectiveCamera(52, 1, 0.12, 180)
  private azimuth = 0
  private last = Infinity
  private previous = Infinity

  // An intermission can keep the player's hands locked while yielding just
  // the sky camera. Any other input lock still takes priority.
  intermission?: () => boolean
  blocked(g: Game) {
    return g.play.inputBlocked && !this.intermission?.()
  }

  get active() {
    return !!this.seat
  }
  get camera() {
    return this.active ? this.lens : undefined
  }
  get yaw() {
    return this.azimuth
  }
  close() {
    this.seat = undefined
  }
  toggle(g: Game, seconds: number) {
    if (this.seat || !galaTime(seconds)) {
      this.close()
      return
    }
    // Select once, so a moving ride can't pull the audience across galleries.
    let best = Infinity
    for (const q of greetings) {
      if (g.away) {
        this.seat = greetings[0]
        break
      }
      if (!samePage(g.pos, { x: q.px, z: q.pz })) continue
      const distance = Math.hypot(g.pos.x - q.px, g.pos.z - q.pz, 0.58 * (g.pos.y - (q.py ?? 0)))
      if (distance < best) {
        this.seat = q
        best = distance
      }
    }
    if (!this.seat) return
    const { px, pz, x, z } = this.seat
    this.azimuth = Math.atan2(px - x, pz - z)
    this.last = seconds
  }
  frame(g: Game, seconds: number) {
    if (!this.active) return
    if (
      !galaTime(seconds) ||
      seconds < this.last - 0.5 ||
      this.blocked(g) ||
      g.takingPhoto ||
      g.dreamBook.turning
    ) {
      this.close()
      return
    }
    this.last = seconds
    const q = this.seat!,
      c = this.lens
    const aspect = g.camera.aspect
    if (c.aspect !== aspect) {
      c.aspect = aspect
      c.fov = clamp((2 * Math.atan(0.506 / Math.min(1, aspect)) * 180) / Math.PI, 49, 105)
      c.updateProjectionMatrix()
    }
    const x = g.away ? g.pos.x : 0,
      z = g.away ? g.pos.z : 0
    const h = (q.py ?? 0) + 10
    c.position.set(x + q.px, h, z + q.pz)
    c.lookAt(x + q.x, q.y - 5, z + q.z)
    c.updateWorldMatrix(true, false)
    return c
  }
  animate(g: Game, seconds: number, lens: T.PerspectiveCamera) {
    const festival = seconds >= 12 && seconds < 46
    const personal = !festival && g.celebrationAge < 34
    const age = personal ? g.celebrationAge : seconds - 12
    if (!personal && !festival) {
      if (this.show) this.show.root.visible = false
      this.previous = Infinity
      return
    }
    const shared = festival && !g.away && g.zone !== 'dream'
    const progress = g.reduced ? 0.53 : clamp(age / 34, 0, 1)
    const center = this.tangent
    if (shared) {
      route.getPoint(progress, center)
      if (center.distanceToSquared(lens.position) > (g.lightMode ? 78 : 99) ** 2) {
        if (this.show) this.show.root.visible = false
        return
      }
    }
    const display = (this.show ??= new Procession(g))
    const w = display.root
    const weight = smooth(0, 1.74, age) * (1 - smooth(30, 34, age))
    w.visible = weight > 0.002
    const t = g.reduced ? 5 : age
    if (shared) {
      w.position.copy(center)
      w.position.y += Math.sin(t * 0.91) * 0.78
      route.getTangent(progress, this.tangent)
      w.rotation.set(0, Math.atan2(this.tangent.z, -this.tangent.x), -0.08 * Math.sin(t * 0.63), 'YXZ')
      w.scale.setScalar(3.21 * weight)
    } else if (personal && (g.indoors || g.zone === 'dream')) {
      // A small, fully depth-tested paper theatre fits below ceilings.
      const slope = Math.tan((lens.fov * Math.PI) / 360) / lens.zoom
      const dir = this.tangent
        .set(0.24 * Math.cos(t * 0.37) * slope, 0.05 * slope, -1)
        .applyQuaternion(lens.quaternion)
        .normalize()
      const p = lens.position
      const reach = 0.62 * cameraLimit(p.x, p.y, p.z, dir.x, dir.y, dir.z, 2.73, g.nearby(p.x, p.z), 'aim')
      w.position.copy(p).addScaledVector(dir, reach)
      w.quaternion.copy(lens.quaternion)
      w.scale.setScalar(Math.max(0.025, reach) * slope * Math.min(1, lens.aspect) * 0.153 * weight)
      if (reach < 0.097) w.visible = false
    } else {
      if (age < this.previous || festival) this.bearing = festival && this.active ? this.azimuth : g.yaw
      const s = Math.sin(this.bearing),
        c = Math.cos(this.bearing)
      const across = 14 * Math.cos(progress * Math.PI * 1.63 + 0.52)
      const depth = 16 + Math.sin(progress * 2 * Math.PI) * 3.35
      w.position.set(
        lens.position.x + across * c - depth * s,
        lens.position.y + 6.9 + 1.24 * Math.sin(t * 0.616),
        lens.position.z - across * s - depth * c
      )
      w.rotation.set(0, this.bearing + 0.21 * Math.sin(t * 0.4) + Math.PI * smooth(19, 23, t), 0, 'YXZ')
      w.scale.setScalar(weight * 1.38)
    }
    this.previous = age
    if (w.visible) display.pose(age, g.reduced, g.lightMode)
  }
  private bearing = 0
}
