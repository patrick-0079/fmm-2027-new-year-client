import * as T from 'three'
import { model, cream, gold, LIGHT, WOOD } from './blocks.ts'
import { heldModel } from './apparel.ts'
import { blockMaterial, color3, type Uniforms } from './lighting.ts'
import { cameraLimit, clamp, heightAt, onMap, overlaps, smooth, collider, seeded, type Box } from './rules.ts'
import { shopAt } from './surfaces.ts'
import type { Game } from './game.ts'

export type Toy = 'sakura' | 'comet' | 'fountain' | 'crackers' | 'snowball'
export type Cue = 'fuse' | 'lift' | 'crackle' | 'gold' | 'bloom' | 'throw' | 'powder'
type Prop = {
  id: Toy
  mesh: T.Mesh
  solid?: Box
  pos: T.Vector3
  velocity: T.Vector3
  age: number
  seed: number
  yaw: number
  stage: number
  travel: number
}
const pink = color3(0xff648b),
  pearl = color3(0xffdcf0),
  rose = color3(0xff869a),
  amber = color3(0xffad39),
  light = color3(0xffffdb),
  red = color3(0xda273d),
  blue = color3(0x64b4fc),
  snow = color3(0xe0f6ff),
  lilac = color3(0xaba4ff)
const TAU = 2 * Math.PI
const tooNear = '前面放不下，找一块平坦的空地吧'
const ground = (g: Game, x: number, z: number) => (g.away ? g.field!.floor(x, z) : heightAt(x, z))
function hits(blocks: Box[], x: number, y: number, z: number, r: number) {
  return blocks.find((b) => b.solid && b.lo < y + r && b.hi > y - r && overlaps(b, x, z, r))
}
const throwSpeed = 16.75,
  fall = 10.6
function throwVelocity(g: Game, origin: T.Vector3, velocity: T.Vector3, blocks: Box[]) {
  // Aim along the actual view, including the over-shoulder camera. Start
  // at the player's depth, so scenery behind the hand never steals a throw.
  const dir = g.camera.getWorldDirection(new T.Vector3())
  velocity.copy(dir).multiplyScalar(throwSpeed)
  const from = g.camera.position.clone()
  const delta = origin.clone().sub(from)
  from.addScaledVector(dir, Math.max(0, delta.dot(dir)))
  const range = 11.5
  let reach = cameraLimit(from.x, from.y, from.z, dir.x, dir.y, dir.z, range, blocks, 'aim')
  for (let t = 0.11; t < reach; t += 0.11) {
    if (from.y + t * dir.y <= ground(g, from.x + t * dir.x, from.z + t * dir.z)) {
      reach = t
      break
    }
  }
  if (reach < 0.11) return
  delta.copy(from).addScaledVector(dir, reach).sub(origin)
  const distance2 = delta.lengthSq()
  if (distance2 < 0.025 || delta.dot(dir) <= 0.07) return
  // Solve the low arc only at short range. Beyond it a snowball still
  // drops naturally. The swept collision uses this initial velocity once.
  const k = throwSpeed * throwSpeed - fall * delta.y
  const t = Math.sqrt((2 * distance2) / (k + Math.sqrt(Math.max(0, k * k - fall * fall * distance2))))
  velocity.copy(delta).divideScalar(t)
  velocity.y += fall * t * 0.5
}
function shellHeight(f: number) {
  return 0.31 + f * (17.2 - 4.1 * f)
}
function shellForward(f: number) {
  return f * f * f
}

// Each active prop has a model and a small amount of simulation state.
// A seeded trajectory is sampled at the requested time, independent of FPS.
// Point sprites share the already allocated sparkler/footprint draw call.
export class Toys {
  private cache = new Map<Toy, T.Mesh>()
  private material: T.ShaderMaterial
  private scene: T.Scene
  private last = -100
  private ox = 0
  private oz = 0
  private serial = 0
  private force = 0
  active: Prop[] = []
  blocks: Box[] = []
  revision = 0
  onSound?: (cue: Cue, pan: number, volume: number) => void
  onHit?: (id: string) => void
  constructor(scene: T.Scene, u: Uniforms) {
    this.scene = scene
    this.material = blockMaterial(u, true)
  }
  private shape(id: Toy) {
    if (!this.cache.has(id)) {
      this.cache.set(
        id,
        model(this.material, (p) => {
          if (id === 'crackers') {
            p.box(0, 0.028, 0, 2.105, 0.039, 0.041, 0xc03226, WOOD)
            for (let i = 0; i < 14; i++) {
              const q = p.at((i - 6.5) * 0.147, 0.07, i % 2 ? 0.063 : -0.063, i % 2 ? 0.39 : -0.39)
              q.box(0, 0, 0, 0.108, 0.104, 0.184, 0xe62739)
              for (const k of [-1, 1]) q.box(0, 0.002, k * 0.063, 0.114, 0.11, 0.023, gold)
            }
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
    }
    return this.cache.get(id)!.clone()
  }
  clear() {
    for (const q of this.active) q.mesh.removeFromParent()
    this.active.length = this.blocks.length = 0
    this.last = -100
    this.revision++
  }
  private cue(g: Game, q: Prop, cue: Cue) {
    const { x, y, z } = q.mesh.position
    const dx = x - g.pos.x,
      dz = z - g.pos.z
    const pan = clamp((dx * Math.cos(g.yaw) - dz * Math.sin(g.yaw)) / 8, -0.88, 0.88)
    const d = Math.hypot(dx, dz, y - g.pos.y)
    this.onSound?.(cue, pan, Math.min(1, (cue === 'bloom' ? 18 : 4.5) / Math.max(1, d)))
  }
  launch(g: Game, id: Toy) {
    if (g.seated) return '先站起来再用吧'
    if (this.active.length >= 7) return '等这一轮火花落下再试试'
    if (g.time - this.last < 0.274) return '休息一下，再来一发'
    const p = g.pos,
      s = Math.sin(g.yaw),
      c = Math.cos(g.yaw)
    let yaw = g.yaw
    const third = !g.first && g.distance >= 1.463
    const vel = new T.Vector3()
    const pos = new T.Vector3()
    let solid: Box | undefined
    let travel = 13.9
    const blocks = g.build.blocks.concat(this.blocks)
    if (id === 'snowball') {
      // Offset from the hand only as far as the intervening geometry allows.
      pos.set(p.x, p.y + 1.5 - 0.46 * g.crouchBlend, p.z)
      let side = 0
      if (third)
        for (let i = 1; i <= 6; i++) {
          const d = i * 0.072
          if (hits(blocks, p.x + d * c, pos.y, p.z - d * s, 0.109)) break
          side = d
        }
      pos.x += side * c
      pos.z -= side * s
      throwVelocity(g, pos, vel, blocks)
    } else {
      if (!g.grounded) return '落地之后再放烟花吧'
      if (g.indoors || (g.zone === 'town' && shopAt(-p.x, 37 - p.z))) return '去开阔的室外放吧'
      const rocket = id === 'sakura' || id === 'comet'
      const reach = rocket ? 2.68 : 3.26
      const span = id === 'crackers' ? 1.02 : 0
      // Keep low fountains and fuses beside the avatar silhouette. On a
      // narrow path fall back to a straight placement only if it also fits.
      const place = (side: number) => {
        const x = p.x - reach * s + c * side,
          z = p.z - reach * c - s * side,
          y = ground(g, x, z)
        if ((!g.away && !onMap(x, z)) || Math.abs(p.y - y) > 0.43) return false
        for (let j = 1; j < 18; j++) {
          const k = j / 18
          if (
            hits(blocks, p.x + (x - p.x) * k, p.y + 1.24 + (y - p.y - 0.99) * k, p.z + (z - p.z) * k, 0.113)
          )
            return false
        }
        yaw = g.yaw + (side && span ? 1.423 : 0)
        const ax = Math.cos(yaw),
          az = Math.sin(yaw)
        for (let i = -span; i <= span + 0.001; i += 0.17) {
          const a = x + ax * i,
            b = z - az * i
          if (
            (!g.away && !onMap(a, b)) ||
            Math.abs(ground(g, a, b) - y) > 0.107 ||
            blocks.some(
              (block) =>
                block.solid && block.hi > y + 0.046 && block.lo < y + 2.94 && overlaps(block, a, b, 0.199)
            )
          )
            return false
        }
        pos.set(x, y + 0.013, z)
        return true
      }
      if (!(third && !rocket && place(span ? 1.233 : 1.318)) && !place(0)) return tooNear
      const { x, z } = pos,
        y = pos.y - 0.013
      if (rocket) {
        for (; travel >= 0; travel -= 2.31) {
          let blocked = false
          for (let j = 1; j <= 52; j++) {
            const f = j / 52,
              d = shellForward(f) * travel
            if (hits(blocks, x - d * s, y + shellHeight(f), z - d * c, 0.23)) {
              blocked = true
              break
            }
          }
          if (!blocked) break
        }
        if (travel < 0) return '头顶有遮挡，换个地方再放吧'
      }
      solid = collider(
        x,
        z,
        span ? 2.105 : 0.331,
        span ? 0.334 : 0.331,
        yaw,
        y,
        y + (span ? 0.131 : rocket ? 0.961 : 0.493),
        false
      )
      this.blocks.push(solid)
      this.revision++
    }
    if (!this.active.length) {
      this.ox = g.away ? g.field!.ox : 0
      this.oz = g.away ? g.field!.oz : 0
    }
    const mesh = this.shape(id)
    mesh.rotation.y = yaw
    mesh.position.copy(pos)
    if (id === 'sakura' || id === 'comet') mesh.position.y += 0.31
    if (id === 'fountain') mesh.scale.setScalar(1.44)
    const q = {
      id,
      mesh,
      solid,
      pos,
      velocity: vel,
      age: 0,
      seed: 96048 + this.serial++ * 191,
      yaw,
      stage: 0,
      travel,
    }
    this.active.push(q)
    this.scene.add(mesh)
    this.last = g.time
    this.cue(g, q, id === 'snowball' ? 'throw' : 'fuse')
    return ''
  }
  private detach(q: Prop) {
    if (!q.solid) return
    this.blocks.splice(this.blocks.indexOf(q.solid), 1)
    q.solid = undefined
    this.revision++
  }
  private light(g: Game, x: number, y: number, z: number, w: number) {
    if (g.reduced || w <= this.force || g.spark > 0) return
    this.force = w
    g.u.uWand.value.set(x, y, z, w)
  }
  private snow(g: Game, q: Prop, dt: number) {
    const p = q.pos
    if (!q.stage) {
      const n = Math.max(1, Math.ceil((dt * q.velocity.length()) / 0.076))
      for (let i = 0; i < n; i++) {
        q.velocity.y -= (fall * dt) / n
        p.addScaledVector(q.velocity, dt / n)
        const object = hits(g.build.blocks, p.x, p.y, p.z, 0.105) ?? hits(this.blocks, p.x, p.y, p.z, 0.105)
        if (object || p.y <= ground(g, p.x, p.z) + 0.109) {
          p.addScaledVector(q.velocity, -dt / n)
          q.age = 0
          q.stage = 1
          q.mesh.visible = false
          this.cue(g, q, 'powder')
          if (object?.impact) this.onHit?.(object.impact)
          break
        }
      }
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
  private fountain(g: Game, q: Prop) {
    const { x, y, z } = q.pos
    const t = q.age - 0.414
    if (t < 0) {
      g.details.dot(x, y + 0.44, z, 0.162, amber, 1)
      return true
    }
    const rnd = seeded(q.seed)
    const n = g.reduced ? 21 : g.lightMode ? 88 : 168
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
      for (let k = 0; k < (g.reduced ? 1 : 3); k++) {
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
    if (t > 5) q.mesh.scale.setScalar(1.44 * (1 - smooth(5, 5.37, t)))
    return t < 5.363
  }
  private crackers(g: Game, q: Prop) {
    const { x, y, z } = q.pos,
      t = q.age - 0.413
    const c = Math.cos(q.yaw),
      s = Math.sin(q.yaw)
    const index = Math.min(14, Math.max(0, Math.floor(t / 0.151) + 1))
    if (q.stage < index) {
      this.cue(g, q, 'crackle')
      q.stage = index
      if (index === 14) this.detach(q)
      else if (q.solid) {
        const d = (1.05 * index) / 14
        q.solid.x = x + c * d
        q.solid.z = z - s * d
        q.solid.w = 1.0525 * (1 - index / 14)
        this.revision++
      }
    }
    const offset = (1.05 * index) / 14
    q.mesh.position.set(x + c * offset, y, z - s * offset)
    q.mesh.scale.x = 1 - index / 14
    q.mesh.visible = index < 14
    const rnd = seeded(q.seed)
    for (let i = 0; i < 14; i++) {
      const a = t - i * 0.151,
        u = (i - 6.5) * 0.147
      if (a < 0) break
      const px = x + u * c,
        pz = z - u * s
      if (a < 0.238) {
        this.light(g, px, y + 0.29, pz, 0.87 * (1 - smooth(0, 0.185, a)))
        g.details.dot(px, y + 0.133, pz, g.reduced ? 0.18 : 0.537, light, 1 - smooth(0, 0.21, a))
      }
      for (let j = 0; j < (g.reduced ? 3 : 18); j++) {
        const angle = TAU * rnd(),
          spread = rnd() * 2.61 + 0.24,
          vy = 1.83 + rnd() * 3.16
        const b = Math.min(a, vy / 6.7)
        const r = spread * b
        const h = b * (vy - b * 6.7)
        g.details.dot(
          px + r * Math.cos(angle),
          y + 0.029 + h,
          pz + r * Math.sin(angle),
          0.026 + 0.043 * rnd(),
          j % 5 ? red : amber,
          1 - smooth(1.43, 2.7, a),
          3
        )
      }
    }
    return t < 4.75
  }
  private rocket(g: Game, q: Prop) {
    const { x, y, z } = q.pos
    const c = Math.cos(q.yaw),
      s = Math.sin(q.yaw),
      t = q.age - 0.586
    const f = clamp(t / 1.31, 0, 1),
      r = shellForward(f) * q.travel
    const px = x - s * r,
      py = y + shellHeight(f),
      pz = z - c * r
    q.mesh.position.set(px, py, pz)
    if (t < 0) {
      g.details.dot(x, y + 0.08, z, 0.207, amber, 0.9)
      this.light(g, x, y + 0.29, z, 0.711)
      return true
    }
    if (q.stage === 0) {
      this.detach(q)
      this.cue(g, q, 'lift')
      q.stage = 1
    }
    q.mesh.rotation.x = -Math.atan2(q.travel * 3 * f * f, 17.2 - 8.2 * f)
    q.mesh.visible = f < 1
    const n = g.reduced ? 7 : g.lightMode ? 37 : 68
    for (let i = 0; i < n; i++) {
      const age = i / n
      const k = (t - age * 0.831) / 1.31
      if (k < 0 || k > 1) continue
      const d = q.travel * shellForward(k)
      g.details.dot(
        x - d * s + age * 0.206 * Math.cos(i * 6.875),
        y + shellHeight(k) - age * 0.31,
        z - d * c + age * 0.194 * Math.sin(i * 4.338),
        0.227 + 0.151 * Math.sin(i * 2.43),
        i % 2 ? light : amber,
        1 - age
      )
    }
    if (f < 1) {
      this.light(g, px, py, pz, 1.258)
      return true
    }
    if (q.stage === 1) {
      q.stage = 2
      this.cue(g, q, 'bloom')
    }
    const a = t - 1.31,
      heart = q.id === 'sakura'
    const glow = g.reduced ? 0 : 0.146 * Math.exp(-3.192 * a)
    const flash = g.u.uFlash.value
    flash.x += glow * (heart ? 1 : 0.48)
    flash.y += glow * (heart ? 0.42 : 0.85)
    flash.z += glow * (heart ? 0.596 : 1)
    const tilt = Math.atan2(11.5, q.travel + 2.68),
      up = Math.cos(tilt),
      toward = Math.sin(tilt)
    const total = g.reduced ? 64 : g.lightMode ? 128 : 220
    const rnd = seeded(q.seed)
    for (let j = 0; j < total; j++) {
      const angle = (j / total) * TAU
      const inner = j % 3 === 0
      const dx = heart ? Math.sin(angle) ** 3 : Math.cos(angle)
      const dy = heart
        ? (13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle)) /
          16
        : Math.sin(angle)
      const delay = (inner ? 0.164 : 0) + rnd() * 0.057
      const radius = (inner ? (heart ? 0.69 : 0.576) : 1) * (4.37 + rnd() * 0.296)
      const depth = (rnd() - 0.5) * (inner ? 0.926 : 0.47) + (heart ? 0 : dx * (inner ? 2.391 : -1.343))
      const color = inner ? (j % 6 ? light : amber) : heart ? (j % 4 ? pink : pearl) : j % 4 ? blue : lilac
      const duration = 2.03 + rnd() * 0.76
      const size = 0.227 + rnd() * 0.23
      const drift = rnd() * 0.54 + 0.513
      for (let i = 0; i < (g.reduced ? 1 : g.lightMode ? 3 : 6); i++) {
        const b = a - delay - i * 0.033
        if (b < 0 || b > duration) continue
        const k = 1 - Math.exp(-3.06 * b)
        const h = (radius * dy * up - depth * toward) * k - b * b * drift
        const near = (radius * dy * toward + depth * up) * k
        const across = radius * k * dx + b * b * 0.137
        const opacity = (1 - smooth(0.984, duration, b)) * (1 - i * 0.154)
        g.details.dot(
          px + c * across + s * near,
          py + h,
          pz - s * across + c * near,
          size * (1 - i * 0.123),
          color,
          opacity
        )
      }
    }
    return a < 3.14
  }
  update(g: Game, dt: number) {
    if (!this.active.length) return
    this.force = 0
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
          q.solid.x = q.pos.x
          q.solid.z = q.pos.z
        }
      }
      q.age += dt
      const playing =
        q.id === 'snowball'
          ? this.snow(g, q, dt)
          : q.id === 'crackers'
            ? this.crackers(g, q)
            : q.id === 'fountain'
              ? this.fountain(g, q)
              : this.rocket(g, q)
      if (!playing) {
        this.detach(q)
        q.mesh.removeFromParent()
        this.active.splice(i, 1)
      }
    }
    this.ox = ox
    this.oz = oz
  }
}
