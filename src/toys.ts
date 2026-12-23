import { particleBudget } from './core/effect-load.ts'
import { voices } from './picture-show.ts'
import { isPicture } from './core/items.ts'
import { joinStars, handArt, type Stroke } from './wand-effects.ts'
import { perform } from './show-toys.ts'
import { parts, automaton } from './automata.ts'
import { isStrand, strands, type Mount, type HangingSite } from './core/hanging.ts'
import {
  isTendable,
  reachFor,
  canTend,
  respond,
  offering,
  freshResponse,
  type Response,
  type Offering,
} from './core/tending.ts'
import type { GameCommand } from './core/events.ts'
import { cameraLimit } from './rules.ts'
import { isWand, isAutomaton, type Automaton } from './inventory.ts'
import { buildHanging, hangCounts } from './fuses.ts'
import { mountAt, type LaunchContext } from './core/flight.ts'
import { fly, planFlight, flightBounds, hits, type Flight, type Toy, type SnowTrace } from './core/flight.ts'
export type { Toy, SnowTrace } from './core/flight.ts'
import { standardBody } from './avatar-models.ts'
import * as T from 'three'
import { model, cream, LIGHT, WOOD } from './blocks.ts'
import { heldModel, rotor } from './apparel.ts'
import {
  isFuse,
  isRocket,
  isDisplay,
  isLauncher,
  type Display,
  type Launcher,
  type Fuse,
} from './inventory.ts'
import { displayParticles, projectiles, tracer, handBurst } from './pyro-effects.ts'
import { displayModel, platforms, flowerWheel } from './pyro-models.ts'
import { fuses, buildFuse, kickCasing } from './fuses.ts'
import { doubleLift, kickHeight, wishHeight } from './core/pyro.ts'
import { bloom, makeShell, liftTime, shellHeight, type Shell } from './shells.ts'
import { blockMaterial, color3, type Uniforms } from './lighting.ts'
import { origins, clamp, heightAt, support, smooth, seeded, type Box } from './rules.ts'
import { shopAt } from './surfaces.ts'
import type { Game } from './game.ts'

export type Cue =
  | 'fuse'
  | 'lift'
  | 'crackle'
  | 'gold'
  | 'bloom'
  | 'throw'
  | 'powder'
  | 'wheel'
  | 'double'
  | 'ice'
  | 'petals'
  | 'shoot'
  | 'twinkle'
  | 'rain'
  | 'swirl'
  | 'paper'
  | 'kick'
  | 'roll'
  | 'knock'
  | 'shake'
  | 'croak'
  | 'giggle'
  | 'pfft'
  | 'whistle'
  | 'sing'
  | 'chord'
  | 'thump'
  | 'deep'
  | 'gong'
  | 'sneeze'
export type PyroProp = {
  id: Toy
  remote: boolean
  floor?: number
  shooter: string | number | null
  lag: number
  mesh: ReturnType<typeof model>
  solid?: Box
  frame?: Box[]
  distance: number
  pos: T.Vector3
  velocity: T.Vector3
  age: number
  seed: number
  yaw: number
  stage: number
  mount?: Mount
  waiting: boolean
  response: Response
  stroke?: Stroke
  notes?: number
  shell?: Shell
}
const rose = color3(0xff869a),
  amber = color3(0xffad39),
  light = color3(0xffffdb),
  red = color3(0xda273d),
  snow = color3(0xe0f6ff),
  mint = color3(0x71ffe5)
const TAU = 2 * Math.PI
const issues = {
  seated: '先站起来再用吧',
  clearance: '这里挂不下，试试更高或更宽的平面',
  indoor: '去开阔的室外放吧',
  airborne: '离地太高或需要挂放，请靠近地面再试',
  blocked: '前面放不下，找一块平坦的空地吧',
  overhead: '头顶有遮挡，换个地方再放吧',
}
const ground = (g: Game, x: number, z: number) => (g.away ? g.field!.floor(x, z) : heightAt(x, z))
// Each active prop has a model and a small amount of simulation state.
// A seeded trajectory is sampled at the requested time, independent of FPS.
// Point sprites share the already allocated sparkler/footprint draw call.
export class Toys {
  private cache = new Map<string, ReturnType<typeof model>>()
  private spare = new Map<string, ReturnType<typeof model>[]>()
  private material: T.ShaderMaterial
  private scene: T.Scene
  private ox = 0
  private oz = 0
  private serial = 0
  private attempts = 0
  private force = 0
  active: PyroProp[] = []
  blocks: Box[] = []
  revision = 0
  onSound?: (cue: Cue, pan: number, volume: number, remote: boolean) => void
  onHit?: (id: string) => void
  constructor(scene: T.Scene, u: Uniforms) {
    this.scene = scene
    this.material = blockMaterial(u, true)
  }
  private shape(id: Toy, mount?: Mount) {
    const key = mount ? mount + id : id
    if (!this.cache.has(key)) {
      this.cache.set(
        key,
        model(this.material, (p) => {
          if (mount && isStrand(id)) buildHanging(p, id, mount)
          else if (isFuse(id)) buildFuse(p, id)
          else if (isDisplay(id)) displayModel(p, id)
          else if (isLauncher(id)) p.cube(0, 0, 0, 0.097, projectiles[id].body, LIGHT)
          else if (id === 'wheel') {
            // Axially symmetric mounting, with the rotors above the pin.
            for (const a of [0, Math.PI / 4]) p.box(0, 0.047, 0, 0.317, 0.094, 0.317, 0x8c3546, WOOD, a)
            p.box(0, 0.229, 0, 0.092, 0.375, 0.092, 0xd88a4a, WOOD)
            rotor(p.at(0, 0.417, 0))
          } else if (id === 'snowball') heldModel(p.at(0, -0.066, 0), id)
          else if (id === 'fountain') {
            heldModel(p.at(0, 0.054, 0), id)
            p.box(0, 0, 0, 0.286, 0.054, 0.277, 0x891b2d)
          } else {
            heldModel(p, id)
            p.cube(0, -0.232, 0, 0.061, cream, LIGHT)
          }
        })
      )
      if (isAutomaton(id)) {
        for (let n = 0; n < parts[id]; n++) {
          const piece = model(this.material, (p) => automaton(p, id, n))
          piece.visible = n === 0
          this.cache.get(key)!.add(piece)
        }
      }
      if (id === 'doublekick') this.cache.get(key)!.add(model(this.material, kickCasing))
      if (id === 'pinwheel') {
        const disc = model(this.material, flowerWheel)
        disc.position.set(0, 0.901, 0.113)
        this.cache.get(key)!.add(disc)
      }
    }
    const base = this.cache.get(key)!
    // Only fuses have mutable instance counts. A recycled draw buffer
    // belongs exclusively to one firing until all of its paper has faded.
    const reuse = this.spare.get(key)?.pop()
    if (reuse) {
      reuse.visible = true
      if (isFuse(id)) reuse.geometry.instanceCount = base.geometry.instanceCount
      reuse.rotation.set(0, 0, 0)
      if (isAutomaton(id)) {
        reuse.scale.setScalar(1)
        reuse.children.forEach((piece, n) => {
          piece.visible = n === 0
          piece.rotation.set(0, 0, 0)
          piece.position.set(0, 0, 0)
        })
      }
      if (id === 'doublekick') reuse.children[0].visible = false
      if (id === 'pinwheel') reuse.children[0].rotation.z = 0
      return reuse
    }
    const mesh = base.clone()
    if (isFuse(id)) mesh.geometry = base.geometry.clone()
    if (id === 'doublekick') mesh.children[0].visible = false
    return mesh
  }
  private recycle(q: PyroProp) {
    q.mesh.removeFromParent()
    const key = q.mount ? q.mount + q.id : q.id
    if (!this.spare.has(key)) this.spare.set(key, [])
    this.spare.get(key)!.push(q.mesh)
  }
  // Pooled meshes are not attached to the scene when the GL context is lost.
  releaseGraphics() {
    const buffers = new Set<T.BufferGeometry>()
    for (const mesh of this.cache.values()) {
      mesh.traverse((node) => {
        if (node instanceof T.Mesh) buffers.add(node.geometry)
      })
    }
    for (const group of this.spare.values()) for (const mesh of group) buffers.add(mesh.geometry)
    for (const buffer of buffers) buffer.dispose()
    this.material.dispose()
  }
  clear() {
    for (const q of this.active) this.recycle(q)
    this.active.length = this.blocks.length = 0
    this.site = undefined
    this.siteItem = undefined
    this.revision++
  }
  private cue(g: Game, q: PyroProp, cue: Cue) {
    const { x, y, z } = q.mesh.position
    const dx = x - g.pos.x,
      dz = z - g.pos.z
    const pan = clamp((dx * Math.cos(g.yaw) - dz * Math.sin(g.yaw)) / 8, -0.88, 0.88)
    const d = Math.hypot(dx, dz, y - g.pos.y)
    this.onSound?.(
      cue,
      pan,
      Math.min(1, (cue === 'bloom' || cue === 'ice' || cue === 'petals' ? 18 : 4.5) / Math.max(1, d)),
      q.remote
    )
  }
  trace?: SnowTrace
  site?: HangingSite
  private siteAt = -Infinity
  private siteItem?: Toy
  private guide(g: Game) {
    const id = g.pack?.hand
    if (!isStrand(id) || g.seated || g.hideActor || g.selfie || g.tripod?.viewing) {
      this.site = undefined
      this.siteItem = undefined
      return
    }
    // Preview is sampled at 30 Hz. Placement always rechecks the current ray.
    if (g.time - this.siteAt >= 1 / 30 || id !== this.siteItem) {
      this.siteItem = id
      this.siteAt = g.time
      this.site = mountAt(this.context(g, id), id)
      if (this.site?.occupied) this.site = undefined
      if (this.site && !g.grounded) this.site.clear = false
    }
    if (!this.site) return
    const { pos, yaw, clear } = this.site
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      ink = clear ? mint : red
    const plan = strands[id]
    g.details.dot(pos.x, pos.y, pos.z, 0.131, ink, 0.9)
    for (const beat of plan.beats)
      for (const q of beat) g.details.dot(pos.x + q.x * c, pos.y + q.y, pos.z - q.x * s, 0.081, ink, 0.76, 3)
  }
  target(g: Game) {
    if (!this.active.length || g.seated || g.selfie || g.tripod?.viewing) return
    const dir = g.camera.getWorldDirection(this.aim)
    const from = g.camera.position
    let best = Infinity,
      pick: PyroProp | undefined
    for (const q of this.active) {
      if (!q.waiting && !(isAutomaton(q.id) && canTend(q.id, q.age, q.response))) continue
      const p = q.pos
      const y = q.solid ? (q.solid.hi + q.solid.lo) * 0.5 : p.y
      const d = Math.hypot(g.pos.x - p.x, g.pos.y + 1.4 - y, g.pos.z - p.z)
      if (d > reachFor(!!q.waiting)) continue
      const x = p.x - from.x,
        h = y - from.y,
        z = p.z - from.z
      const depth = x * dir.x + h * dir.y + z * dir.z
      if (depth < 0) continue
      const lateral = Math.hypot(x - dir.x * depth, h - dir.y * depth, z - dir.z * depth)
      const score = lateral + 0.084 * d
      if (score > best || (lateral > (q.waiting ? 1.19 : 1.45) && d > 2.38)) continue
      const length = Math.hypot(x, h, z)
      if (
        length > 0.1 &&
        cameraLimit(
          from.x,
          from.y,
          from.z,
          x / length,
          h / length,
          z / length,
          length,
          g.build.blocks,
          'aim'
        ) <
          length - 0.07
      )
        continue
      pick = q
      best = score
    }
    if (!pick || !isTendable(pick.id)) return
    const { id, pos, seed, response } = pick
    const label = isStrand(id)
      ? '点燃挂鞭'
      : id === 'milkfrog'
        ? '逗奶蛙唱歌'
        : id === 'lion'
          ? '挠挠狮鼻'
          : (id === 'express' ? '给列车装星星' : '点亮爪印') + ' · ' + response.taps + '/3'
    return {
      label,
      command: { type: 'tend' as const, item: id, seed, pos: { x: pos.x, y: pos.y, z: pos.z } },
    }
  }
  private aim = new T.Vector3()
  private react(g: Game, q: PyroProp, id: Automaton, via: Offering) {
    const next = respond(id, q.age, q.response, via)
    if (!next) return
    q.response = next
    this.cue(
      g,
      q,
      next.sang
        ? 'sing'
        : id === 'lion'
          ? 'sneeze'
          : next.taps === 3
            ? 'chord'
            : id === 'express'
              ? 'whistle'
              : 'twinkle'
    )
  }
  tend(g: Game, e: Extract<GameCommand, { type: 'tend' }>, age: number) {
    const q = this.active.find(
      (q) =>
        q.seed === e.seed &&
        q.id === e.item &&
        Math.hypot(q.pos.x - e.pos.x, q.pos.y - e.pos.y, q.pos.z - e.pos.z) < 0.09
    )
    if (!q) return
    if (q.waiting) {
      q.waiting = false
      q.lag = Math.min(12, age)
      if (age < 0.275) this.cue(g, q, 'fuse')
    } else if (isAutomaton(q.id)) this.react(g, q, q.id, 'tap')
  }
  private context(g: Game, id: Toy): LaunchContext {
    const aim =
      id === 'snowball' || isLauncher(id) || isStrand(id)
        ? { from: g.camera.position, dir: g.camera.getWorldDirection(new T.Vector3()) }
        : undefined
    return {
      pos: g.pos,
      body: g.body ?? standardBody,
      yaw: g.yaw,
      third: !g.first && g.distance >= (g.nearView ?? 1.463),
      crouchBlend: g.crouchBlend,
      grounded: g.grounded,
      motion: g.velocity && { x: g.velocity.x, z: g.velocity.y },
      seated: !!g.seated,
      inside: g.indoors || (g.zone === 'town' && !!shopAt(-g.pos.x, origins.town.z - g.pos.z)),
      away: g.away,
      terrain: (x, z) => ground(g, x, z),
      blocks: g.obstacles?.() ?? g.build.blocks.concat(this.blocks),
      aim,
      dynamic: isStrand(id)
        ? [...this.blocks, ...(g.tripod?.blocks ?? []), ...(g.tripod?.otherBlocks ?? [])]
        : undefined,
      trace: g.privateMeadow ? undefined : this.trace,
    }
  }
  plan(g: Game, id: Toy): Flight | string {
    const flight = planFlight(this.context(g, id), id, 96048 + this.attempts++ * 191)
    return typeof flight === 'string' ? issues[flight] : flight
  }
  launch(g: Game, id: Toy) {
    const result = this.plan(g, id)
    return typeof result === 'string' ? result : this.replay(g, result, false)
  }
  // Leave room for nearby effects even if the first packets in a volley
  // come from the far side of the meadow. Never evict a placed collider.
  private canReplay(g: Game, flight: Flight) {
    const field = g.away && !g.privateMeadow
    const cap = field ? (g.reduced ? 6 : g.lightMode ? 9 : 14) : 14
    const far = field && (flight.pos.x - g.pos.x) ** 2 + (flight.pos.z - g.pos.z) ** 2 > 32 ** 2
    const limit = far ? Math.ceil(cap * 0.55) : cap
    if (this.active.length < limit) return true
    let count = 0
    for (const q of this.active) {
      if (q.remote && ++count >= limit) return false
    }
    return true
  }
  replay(g: Game, flight: Flight, remote = true, shooter: string | number | null = null, elapsed = 0) {
    if (remote && !this.canReplay(g, flight)) return '场上烟花太多了'
    const { item: id, seed, yaw } = flight
    const moving = id === 'snowball' || isLauncher(id)
    if (!Number.isFinite(elapsed) || (!flight.mount && elapsed > (moving ? 4 : 12))) return '道具效果已结束'
    if (!remote) {
      // Bound live geometry, never input frequency. Retire the oldest visual
      // effect first. A row of placed ornaments must not prevent a snowball.
      const category = (q: PyroProp) => !q.remote && (q.id === 'snowball' || isLauncher(q.id)) === moving
      const limit = moving ? 10 : g.sharedMeadow ? 20 : 7
      const local = this.active.filter(category)
      if (local.length >= limit) {
        const old = local.find((q) => !q.solid) ?? local.find((q) => !q.waiting) ?? local[0]
        this.detach(old)
        this.recycle(old)
        this.active.splice(this.active.indexOf(old), 1)
      }
    }
    const pos = new T.Vector3().copy(flight.pos),
      vel = new T.Vector3().copy(flight.velocity)
    const { solid, frame } = flightBounds(flight)
    if (solid) {
      if (frame) this.blocks.push(...frame)
      this.blocks.push(solid)
      this.revision++
    }
    if (!this.active.length) {
      this.ox = g.away ? g.field!.ox : 0
      this.oz = g.away ? g.field!.oz : 0
    }
    const mesh = this.shape(id, flight.mount)
    mesh.rotation.y = yaw
    mesh.position.copy(pos)
    if (isRocket(id)) mesh.position.y += shellHeight(0)
    if (id === 'fountain') mesh.scale.setScalar(1.44)
    if (!remote) this.serial++
    // Flat artwork is normally viewed from directly under the shell. At
    // long range that tilt turns it into a line. Keep the shooter's yaw.
    const range = remote && g.away && isRocket(id) ? Math.hypot(pos.x - g.pos.x, pos.z - g.pos.z) : 0
    const tilt = range > 8 ? Math.atan2(shellHeight(1) - 2.16, range - 4) : undefined
    const q = {
      id,
      remote,
      shooter,
      // Bounded catch-up prevents a long pause from becoming a costly physics loop.
      mount: flight.mount,
      waiting: !!flight.mount,
      response: freshResponse(),
      // Let paper come to rest on an upstairs floor as well as on the snow.
      floor:
        flight.mount && solid
          ? support(pos.x, pos.z, solid.lo, ground(g, pos.x, pos.z), g.build.blocks, 0, 0.025)
          : undefined,
      lag: flight.mount ? 0 : clamp(elapsed, 0, moving ? 0.45 : 12),
      mesh,
      solid,
      frame,
      distance: 0,
      pos,
      velocity: vel,
      age: 0,
      seed,
      yaw,
      stage: 0,
      shell: isRocket(id) ? makeShell(id, yaw, seed, g.reduced, g.lightEffects, tilt) : undefined,
    }
    this.active.push(q)
    this.scene.add(mesh)
    this.cue(g, q, flight.mount ? 'knock' : id === 'snowball' ? 'throw' : isLauncher(id) ? 'shoot' : 'fuse')
    return ''
  }
  private detach(q: PyroProp) {
    if (!q.solid) return
    this.blocks.splice(this.blocks.indexOf(q.solid), 1)
    if (q.frame) for (const box of q.frame) this.blocks.splice(this.blocks.indexOf(box), 1)
    q.frame = undefined
    q.solid = undefined
    this.revision++
  }
  private light(g: Game, x: number, y: number, z: number, w: number) {
    if (g.reduced || w <= this.force || g.spark > 0) return
    this.force = w
    g.u.uWand.value.set(x, y, z, w)
  }
  private fly(g: Game, q: PyroProp, id: Launcher | 'snowball', dt: number) {
    const contact = fly(
      q,
      id,
      dt,
      (x, z) => ground(g, x, z),
      (p, r) => {
        const box = this.impact(g, p, r)
        if (box) {
          const hit = this.active.find((item) => item.solid === box)
          if (hit && isAutomaton(hit.id)) this.react(g, hit, hit.id, offering(id))
        }
        return box
      },
      g.privateMeadow || (q.remote && q.shooter === null) ? undefined : this.trace,
      !g.away,
      q.shooter
    )
    if (contact) {
      q.age = 0
      q.stage = 1
      q.mesh.position.copy(q.pos)
      q.mesh.visible = false
      const closed = id === 'skywriter' && joinStars(q, this.active)
      this.cue(
        g,
        q,
        closed
          ? 'chord'
          : id === 'mic'
            ? 'sing'
            : id === 'tidefan'
              ? 'swirl'
              : id === 'snap'
                ? 'crackle'
                : id === 'treasure'
                  ? 'paper'
                  : id === 'snowball'
                    ? 'powder'
                    : id === 'confetti'
                      ? 'paper'
                      : id === 'meteor'
                        ? 'ice'
                        : 'twinkle'
      )
      if (!q.remote && contact.impact) this.onHit?.(contact.impact)
    }
    return contact
  }
  private impact(g: Game, p: { x: number; y: number; z: number }, r: number) {
    return (
      hits(g.nearby?.(p.x, p.z) ?? g.build.blocks, p.x, p.y, p.z, r) ??
      hits(this.blocks, p.x, p.y, p.z, r) ??
      (g.tripod?.placed ? hits(g.tripod.blocks, p.x, p.y, p.z, r) : undefined) ??
      (g.tripod?.otherBlocks?.length ? hits(g.tripod.otherBlocks, p.x, p.y, p.z, r) : undefined)
    )
  }
  private snow(g: Game, q: PyroProp) {
    const p = q.pos
    if (!q.stage) {
      q.mesh.position.copy(p)
      q.mesh.rotation.x = q.age * 6
      if (!q.stage && !g.reduced)
        for (let i = 1; i <= 5; i++) {
          const t = 0.013 * i,
            v = q.velocity
          if (t > q.age) break
          g.details.dot(
            p.x - t * v.x,
            p.y - t * v.y - 5.3 * t * t,
            p.z - t * v.z,
            0.098 - 0.013 * i,
            i % 2 ? snow : light,
            0.68 - 0.091 * i,
            3
          )
        }
      return q.age < 3.78
    }
    const a = q.age,
      rnd = seeded(q.seed)
    for (let i = 0; i < (g.reduced ? 7 : 44); i++) {
      const r = rnd() * 1.84 * a,
        angle = TAU * rnd()
      const y = p.y + a * (rnd() * 2.54 + 0.5) - 5.86 * a * a
      g.details.dot(
        p.x + r * Math.cos(angle),
        y,
        p.z + r * Math.sin(angle),
        0.021 + rnd() * 0.063,
        i % 2 ? snow : light,
        1 - smooth(0.014, 0.522, a),
        3
      )
    }
    return a < 0.533
  }
  private shot(g: Game, q: PyroProp, id: Launcher) {
    if (q.stage) return isWand(id) ? handArt(g, q, id) : handBurst(g, q, id)
    const p = q.pos
    q.mesh.position.copy(p)
    tracer(g, q, id)
    return true
  }
  private display(g: Game, q: PyroProp, id: Display) {
    const t = q.age - 0.4
    const { x, y, z } = q.pos
    if (t < 0) {
      g.details.dot(x, y + platforms[id].height, z, 0.178, amber, 1)
      return true
    }
    if (isAutomaton(id)) {
      this.light(
        g,
        x,
        y + 0.568 + (id === 'wishlamp' ? wishHeight(t) : 0),
        z,
        id === 'wishlamp' ? 1.14 : 0.673
      )
      return perform(g, q, id, t, this.active.length, (cue) => this.cue(g, q, cue))
    }
    const beat = 1 + Math.floor(t / 0.681)
    if (q.stage < beat && t < 4.78) {
      this.cue(
        g,
        q,
        id === 'waterfall'
          ? 'rain'
          : id === 'pinwheel' || id === 'spiral'
            ? 'swirl'
            : id === 'lotus'
              ? 'twinkle'
              : 'gold'
      )
      q.stage = beat
    }
    this.light(
      g,
      x,
      y + Math.max(0.58, platforms[id].height * 0.76),
      z,
      (1.2 + 0.143 * Math.cos(t * 7.58)) * (1 - smooth(4.26, 5.284, t))
    )
    return displayParticles(g, q, id, t, this.active.length)
  }
  private fountain(g: Game, q: PyroProp) {
    const { x, y, z } = q.pos
    const t = q.age - 0.414
    if (t < 0) {
      g.details.dot(x, y + 0.44, z, 0.162, amber, 1)
      return true
    }
    const rnd = seeded(q.seed)
    const n = g.reduced ? 21 : g.lightEffects ? 88 : 168
    this.light(g, x, y + 0.694, z, (1.46 + 0.151 * Math.sin(t * 9.17)) * (1 - smooth(4.36, 5.27, t)))
    const epoch = Math.floor(t * n)
    if (q.stage < 1 + t / 0.52 && t < 4.65) {
      this.cue(g, q, 'gold')
      q.stage++
    }
    for (let i = 0; i < n; i++) {
      const angle = rnd() * TAU,
        vy = rnd() * 5.83 + 3.53,
        r = rnd() * 2.04 + 0.26
      const start = (epoch - ((epoch - i + n) % n)) / n
      if (start < 0 || start > 4.68) continue
      const strength = 0.45 + 0.55 * Math.sin(Math.min(1, start / 4.68) * Math.PI)
      const a = t - start
      const h = 0.391 + a * vy * strength - a * a * 7.79
      if (h < 0) continue
      const size = 0.12 + 0.083 * Math.cos(i * 17)
      for (let k = 0; k < (g.reduced ? 1 : g.effectLevel > 0 || this.active.length >= 5 ? 2 : 3); k++) {
        const b = a - k * 0.018
        if (b < 0) continue
        g.details.dot(
          x + r * b * Math.cos(angle),
          y + 0.391 + b * vy * strength - b * b * 7.79,
          z + r * b * Math.sin(angle),
          size * (1 - 0.23 * k),
          i % 9 === 0 ? rose : a < 0.27 ? light : amber,
          1 - smooth(0.492, 0.983, a)
        )
      }
    }
    return t < 5.363
  }
  private crackers(g: Game, q: PyroProp, id: Fuse) {
    const { x, y, z } = q.pos
    const plan = fuses[id],
      t = q.age - 0.413
    const hanging = q.mount && isStrand(id) ? strands[id] : undefined
    if (q.waiting) return true
    const c = Math.cos(q.yaw),
      s = Math.sin(q.yaw)
    const index = clamp(Math.floor(t / plan.delay) + 1, 0, plan.beats.length)
    if (index !== q.stage) {
      this.cue(
        g,
        q,
        id === 'doublekick'
          ? 'kick'
          : id === 'thunder'
            ? 'double'
            : id === 'salute'
              ? 'roll'
              : id === 'bamboo'
                ? 'knock'
                : 'crackle'
      )
      q.stage = index
      q.mesh.geometry.instanceCount = (q.mount && isStrand(id) ? hangCounts[id] : plan.counts)[index]
      q.mesh.visible = index < plan.beats.length
    }
    const kick = id === 'doublekick'
    const tall = id === 'thunder' || kick || id === 'salute' || id === 'bamboo'
    if (kick) {
      const casing = q.mesh.children[0]
      casing.visible = t >= 0 && t < doubleLift
      q.mesh.visible = t < doubleLift
      casing.position.y = kickHeight(clamp(t / doubleLift, 0, 1)) - 0.263
      casing.rotation.y = t * 7
    }
    for (let i = 0; i < plan.beats.length; i++) {
      const a = t - i * plan.delay
      if (i > index) break
      if (a >= 2.7) continue
      for (let k = 0; k < plan.beats[i].length; k++) {
        const charge = plan.beats[i][k]
        const f = hanging?.beats[i][k]
        const dx = f?.x ?? charge.x,
          dz = f ? 0 : charge.z,
          base = f ? y + f.y : y
        const px = x + dx * c + dz * s,
          pz = z - dx * s + dz * c
        if (a < 0) {
          g.details.dot(px, base + (f ? 0 : plan.height), pz, 0.125 + 0.029 * Math.sin(89 * a), amber, 0.97)
          continue
        }
        const rnd = seeded(q.seed + 31 * i + Math.round(charge.x * 2711 + charge.z * 1553))
        if (a < 0.238) {
          this.light(g, px, base + 0.29, pz, 0.87 * (1 - smooth(0, 0.185, a)))
          g.details.dot(
            px,
            base + (f ? 0 : plan.height),
            pz,
            g.reduced ? 0.18 : 0.537,
            light,
            1 - smooth(0, 0.21, a)
          )
        }
        if (tall && a < (kick ? 2.24 : 1.33)) {
          const up = kick ? doubleLift : id === 'salute' ? 0.424 : 0.304
          const height = (f: number) =>
            kick
              ? kickHeight(f)
              : 0.338 +
                f *
                  ((id === 'salute' ? 3.55 + 0.519 * i : id === 'bamboo' ? 2.14 + 0.156 * i : 3.197) -
                    0.779 * f)
          for (let k = 0; k < (g.reduced ? 1 : 14); k++) {
            const f = (a - k * 0.011) / up
            if (f >= 0 && f <= 1)
              g.details.dot(px, y + height(f), pz, 0.208 - 0.011 * k, k % 3 ? amber : light, 1 - k / 15)
          }
          const e = a - up
          if (e >= 0) {
            const apex = y + height(1)
            this.light(g, px, apex, pz, 0.921 * (1 - smooth(0, 0.264, e)))
            const total = (g.reduced ? 9 : g.lightEffects ? 28 : 46) * (kick ? 4 : 1)
            for (let j = 0; j < total; j++) {
              const h = 1 - (2 * (j + 0.5)) / total
              const r = (1 - Math.exp(-5.77 * e)) * (kick ? 2.238 : id === 'salute' ? 1.41 : 0.833)
              const width = r * Math.sqrt(1 - h * h),
                angle = j * 2.399963
              g.details.dot(
                px + Math.cos(angle) * width,
                apex + r * h - e * e * 1.631,
                pz + Math.sin(angle) * width,
                0.157,
                j % 3 === 0
                  ? light
                  : id === 'bamboo'
                    ? mint
                    : id === 'salute'
                      ? [amber, rose, snow, mint][i]
                      : j % 4 === 0
                        ? rose
                        : amber,
                1 - smooth(0.18, kick ? 1.41 : 0.763, e)
              )
            }
          }
        }
        const drop = Math.max(0, base - (q.floor ?? base))
        const n = g.reduced ? 3 : g.lightEffects ? 10 : kick ? 112 : tall ? 32 : 18
        for (let j = 0; j < n; j++) {
          const angle = TAU * rnd(),
            spread = rnd() * 2.61 + 0.24,
            vy = 1.83 + rnd() * 3.16
          const b = Math.min(a, f ? (vy + Math.sqrt(vy * vy + 26.8 * drop)) / 13.4 : vy / 6.7),
            r = spread * b,
            h = b * (vy - b * 6.7)
          g.details.dot(
            px + r * Math.cos(angle),
            base + 0.029 + h,
            pz + r * Math.sin(angle),
            0.026 + 0.043 * rnd(),
            j % 5 ? (id === 'bamboo' ? mint : id === 'plumfire' ? rose : red) : amber,
            1 - smooth(1.43, 2.7, a),
            3
          )
        }
      }
    }
    return t < (plan.beats.length - 1) * plan.delay + 2.7
  }
  private wheel(g: Game, q: PyroProp) {
    const { x, y, z } = q.pos
    const t = q.age - 0.443
    if (t < 0) {
      g.details.dot(x, y + 0.536, z, 0.138, amber, 1)
      return true
    }
    // Sample the angular position at emission, then let each spark fly
    // tangentially. Old sparks do not rotate with the vanes.
    function spin(time: number) {
      const v = Math.min(time, 4.3)
      return q.yaw + v * (3.47 + 1.58 * v)
    }
    q.mesh.rotation.y = spin(t)
    this.light(g, x, y + 0.519, z, (1.021 + 0.138 * Math.cos(16 * t)) * (1 - smooth(4.08, 4.87, t)))
    if (q.stage <= t / 0.637 && t < 4.3) {
      this.cue(g, q, 'wheel')
      q.stage++
    }
    const rate = g.reduced ? 9 : g.lightEffects ? 32 : 64
    const now = Math.floor(t * rate)
    for (let j = now; j >= Math.max(0, now - rate); j--) {
      const begin = j / rate
      if (begin > 4.3) continue
      const theta = spin(begin)
      const rnd = seeded(q.seed + j * 67)
      for (let k = 0; k < 4; k++) {
        const a = theta + (k * Math.PI) / 2,
          c = Math.cos(a),
          s = Math.sin(a)
        const px = x + 0.335 * c - 0.157 * s,
          pz = z - 0.335 * s - 0.157 * c
        const v = 1.392 + rnd() * 1.742,
          vy = 1.118 + rnd() * 2.74
        for (let i = 0; i < (g.reduced || g.lightEffects ? 1 : this.active.length >= 5 ? 2 : 3); i++) {
          const age = t - begin - i * 0.021
          const h = 0.418 + age * (vy - age * 5.941)
          if (age < 0 || h < 0) continue
          g.details.dot(
            px + (0.541 * c - v * s) * age,
            y + h,
            pz - (0.541 * s + v * c) * age,
            0.142 - i * 0.027,
            age < 0.075 ? light : k % 2 ? amber : mint,
            (1 - 0.223 * i) * (1 - smooth(0.351, 0.693, age))
          )
        }
      }
    }
    return t < 5.092
  }
  private rocket(g: Game, q: PyroProp, budget: number) {
    const { x, y, z } = q.pos
    const t = q.age - 0.586
    const f = clamp(t / liftTime, 0, 1)
    const py = y + shellHeight(f)
    q.mesh.position.set(x, py, z)
    if (t < 0) {
      g.details.dot(x, y + 0.08, z, 0.207, amber, 0.9)
      this.light(g, x, y + 0.29, z, 0.711)
      return true
    }
    if (q.stage === 0) {
      this.cue(g, q, 'lift')
      q.stage = 1
    }
    q.mesh.visible = f < 1
    const n = g.reduced ? 7 : g.lightEffects ? 37 : 68
    for (let i = 0; i < n; i++) {
      const age = i / n
      const k = (t - age * 0.831) / liftTime
      if (k < 0 || k > 1) continue
      g.details.dot(
        x + age * 0.126 * Math.cos(i * 6.875),
        y + shellHeight(k) - age * 0.31,
        z + age * 0.118 * Math.sin(i * 4.338),
        0.226 + 0.125 * Math.sin(i * 2.43),
        i % 2 ? light : amber,
        1 - age
      )
    }
    if (f < 1) {
      this.light(g, x, py, z, 1.258)
      return true
    }
    if (isPicture(q.id)) {
      q.stage = 2
      const cues = voices[q.id],
        age = t - liftTime
      let i = q.notes ?? 0
      while (i < cues.length && age >= cues[i][0]) {
        const [at, voice] = cues[i++]
        if (age - at < 0.25) this.cue(g, q, voice)
      }
      q.notes = i
    } else if (q.stage === 1) {
      q.stage = 2
      this.cue(g, q, q.id === 'frost' ? 'ice' : q.id === 'peony' ? 'petals' : 'bloom')
    }
    return bloom(
      g,
      q.shell!,
      x,
      py,
      z,
      t - liftTime,
      budget,
      q.remote && g.away ? Math.hypot(x - g.pos.x, z - g.pos.z) : 0
    )
  }
  update(g: Game, dt: number) {
    this.simulate(g, dt)
    this.present(g)
  }
  simulate(g: Game, dt: number) {
    if (!this.active.length) return
    const ox = g.away ? g.field!.ox : 0,
      oz = g.away ? g.field!.oz : 0
    for (let i = this.active.length - 1; i >= 0; i--) {
      const q = this.active[i]
      if (ox !== this.ox || oz !== this.oz) {
        q.pos.x += this.ox - ox
        q.pos.z += this.oz - oz
        q.mesh.position.x += this.ox - ox
        q.mesh.position.z += this.oz - oz
        if (q.solid) {
          q.solid.x += this.ox - ox
          q.solid.z += this.oz - oz
          if (q.frame)
            for (const box of q.frame) {
              box.x += this.ox - ox
              box.z += this.oz - oz
            }
        }
      }
      if (q.waiting) continue
      const elapsed = dt + q.lag
      q.lag = 0
      q.age += elapsed
      const id = q.id
      if (!q.stage && (id === 'snowball' || isLauncher(id))) this.fly(g, q, id, elapsed)
      if (
        q.solid &&
        ((isRocket(id) && q.age >= 0.586) || (id === 'wishlamp' && wishHeight(q.age - 0.4) > 0.05))
      )
        this.detach(q)
      if (q.solid && isFuse(id)) {
        const plan = fuses[id],
          index = clamp(Math.floor((q.age - 0.413) / plan.delay) + 1, 0, plan.beats.length)
        if (index === q.stage) continue
        const { x, z } = q.pos,
          c = Math.cos(q.yaw),
          s = Math.sin(q.yaw)
        const b = plan.bounds[index]
        if (!b) this.detach(q)
        else if (q.mount && isStrand(id)) {
          q.solid.lo = q.pos.y + strands[id].bottom[index]
          this.revision++
        } else if (q.solid) {
          q.solid.x = x + c * b.x + s * b.z
          q.solid.z = z - s * b.x + c * b.z
          q.solid.w = b.w
          q.solid.d = b.d
          this.revision++
        }
      }
    }
    this.ox = ox
    this.oz = oz
  }
  present(g: Game) {
    this.guide(g)
    if (!this.active.length) return
    this.force = 0
    const share = Math.floor(particleBudget(g.reduced, g.lightEffects, g.effectLevel) / this.active.length)
    for (let i = this.active.length - 1; i >= 0; i--) {
      const q = this.active[i]
      let budget = share
      if (q.remote && g.away) {
        const d2 = (q.pos.x - g.pos.x) ** 2 + (q.pos.z - g.pos.z) ** 2
        if (d2 > 75 ** 2) budget = Math.floor(share * 0.24)
        else if (d2 > 32 ** 2) budget = Math.floor(share * 0.55)
      }
      g.details.budget?.(budget)
      const playing =
        q.id === 'snowball'
          ? this.snow(g, q)
          : isLauncher(q.id)
            ? this.shot(g, q, q.id)
            : isDisplay(q.id)
              ? this.display(g, q, q.id)
              : isFuse(q.id)
                ? this.crackers(g, q, q.id)
                : q.id === 'wheel'
                  ? this.wheel(g, q)
                  : q.id === 'fountain'
                    ? this.fountain(g, q)
                    : this.rocket(g, q, budget)
      if (!playing) {
        this.detach(q)
        this.recycle(q)
        this.active.splice(i, 1)
      }
    }
    g.details.budget?.()
  }
}
