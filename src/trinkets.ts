import * as T from 'three'
import type { Game } from './game.ts'
import type { Trinket } from './core/passport.ts'
import { blockMaterial, type Uniforms } from './lighting.ts'
import { LIGHT, NEON, model } from './blocks.ts'
import { cameraLimit, ceiling, clamp, fitsHull, smooth, support } from './rules.ts'
import { trinketRig } from './trinket-art.ts'

export type { Trinket } from './core/passport.ts'

const tau = 2 * Math.PI
const palette = [0xffc465, 0xff7d94, 0x7ce4fc, 0xc9a2ff, 0x63efd6, 0xffeca6]
const up = new T.Vector3(0, 1, 0)
const eyeScale = { hare: 0.81, kite: 0.84, fish: 0.68, comet: 0.86, wheel: 0.81, jelly: 0.63, whale: 0.73 }

// Confetti, bubbles and footprints reuse the same 48 slots. Positions and
// extents use the game's existing voxel shader, including fog and night light.
export class Sparks {
  readonly mesh: ReturnType<typeof model>
  private offset: T.InstancedBufferAttribute
  private extent: T.InstancedBufferAttribute
  count = 0
  constructor(material: T.Material) {
    this.mesh = model(material, (q) => {
      for (let i = 0; i < 48; i++) q.cube(0, 0, 0, 0.01, palette[i % 6], i % 3 ? LIGHT : NEON)
    })
    this.mesh.frustumCulled = false
    const attr = (name: string) =>
      (this.mesh.geometry.getAttribute(name) as T.InstancedBufferAttribute).setUsage(T.DynamicDrawUsage)
    this.offset = attr('offset')
    this.extent = attr('extent')
  }
  add(x: number, y: number, z: number, w: number, h = w, d = w, angle = 0) {
    if (this.count >= 48 || w <= 0.0004) return
    this.offset.setXYZW(this.count, x, y, z, Math.cos(angle))
    this.extent.setXYZW(this.count, w, h, d, Math.sin(angle))
    this.count++
  }
  draw() {
    this.mesh.visible = this.count > 0
    this.mesh.geometry.instanceCount = this.count
    if (this.count > 0) {
      this.offset.needsUpdate = true
      this.extent.needsUpdate = true
    }
    this.count = 0
  }
}

class Companion {
  root: T.Group
  sparks: Sparks
  prev = new T.Vector3()
  delta = new T.Vector3()
  follow = new T.Vector3()
  // A small circular buffer records the actual path, so the trail curves
  // around corners without extrapolating a straight line through the wall.
  steps = new Float32Array(16 * 4)
  feet = 0
  count = 0
  time = 0
  age = Infinity
  phase = 0
  broken = true
  first = false
  sequence = 0
  id: Trinket
  constructor(id: Trinket, material: T.Material) {
    this.id = id
    this.root = trinketRig(id, material)
    this.sparks = new Sparks(material)
    this.root.add(this.sparks.mesh)
  }
  play() {
    this.age = 0
    this.sequence++
  }

  private pose(g: Game) {
    const root = this.root,
      p = g.hero.root.position
    const lens = g.tripod.viewing ? g.tripod.lens : g.camera
    if (!this.first) {
      const scale = g.body.width * (g.compact ? 0.861 : 1)
      root.position.copy(p)
      root.rotation.set(0, Math.atan2(lens.position.x - p.x, lens.position.z - p.z), 0)
      root.scale.setScalar(scale)
      return
    }
    // A toy at arm's length uses only the lower-left or upper-left corner
    // of the view. Scale with the shorter viewport dimension and eye-to-wall
    // clearance. Real depth testing is retained for mirrors and window frames.
    const slope = Math.tan((lens.fov * Math.PI) / 360) / lens.zoom
    const dx = -Math.min(0.47, 0.568 * lens.aspect * slope)
    const dy = (this.id === 'kite' || this.id === 'jelly' ? 0.302 : -0.379) * slope
    const v = this.delta.set(dx, dy, -1).applyQuaternion(lens.quaternion).normalize()
    const room = cameraLimit(
      lens.position.x,
      lens.position.y,
      lens.position.z,
      v.x,
      v.y,
      v.z,
      1.58,
      g.nearby(p.x, p.z),
      'aim'
    )
    const reach = 0.621 * room
    if (reach < 0.102) {
      root.visible = false
      return
    }
    root.position.copy(lens.position).addScaledVector(v, reach)
    root.quaternion.copy(lens.quaternion)
    const size = reach * slope * Math.min(1, lens.aspect * 0.684) * eyeScale[this.id] * (g.compact ? 0.88 : 1)
    root.scale.setScalar(size)
  }

  update(g: Game, dt: number) {
    const p = g.hero.root.position,
      root = this.root,
      id = this.id
    this.age += dt
    const first = !g.hero.root.visible && !g.tripod.viewing
    const hidden =
      g.hideActor ||
      !!g.seated ||
      !!g.rides.active ||
      g.dreamBook.riding ||
      (!g.hero.root.visible && (g.tripod.viewing || g.takingPhoto || g.pack.hand === 'camera'))
    root.visible = !hidden
    if (hidden) {
      this.broken = true
      return
    }
    const reset = this.broken || this.first !== first || this.prev.distanceToSquared(p) > 6.25
    this.first = first
    this.broken = false
    this.pose(g)
    if (!root.visible) {
      this.broken = true
      return
    }
    const small = g.lightMode || g.compact
    const reduced = g.reduced
    if (!reduced) {
      this.time += dt
      this.phase += dt * (2.207 + Math.min(5, g.speed) * 1.36)
    }
    const t = reduced ? 0 : this.time,
      age = this.age
    const active = age < 2.82
    const u = reduced ? (active ? 0.47 : 1) : Math.min(1, age / 2.82)
    const flourish = active ? Math.sin(u * Math.PI) : 0
    const w = root.scale.x
    const [a, b, c] = root.children
    const bodyHeight = (g.body.height + (g.body.crouch - g.body.height) * g.crouchBlend) / w
    const side = first ? 0 : g.body.radius / w + 0.494
    const shoulder = first ? 0 : bodyHeight * 0.54
    const sparks = this.sparks
    const particles = reduced ? 0 : small ? 14 : 36
    const beat = reduced ? 0 : Math.sin(this.phase)
    const speed = clamp(g.speed / 4, 0, 1)
    const sway = reduced ? 0 : Math.sin(t * 2.529)
    const cs = Math.cos(root.rotation.y),
      sn = Math.sin(root.rotation.y)
    if (reset) {
      this.prev.copy(p)
      this.count = this.feet = 0
    }
    if (id === 'hare') {
      const spin = reduced ? 0 : smooth(0, 1, u) * tau
      let x = first ? 0.144 * Math.sin(spin) : -side * Math.cos(spin),
        z = side * Math.sin(spin)
      let floor = first ? -0.384 : 0
      if (!first) {
        this.delta.set(p.x + (cs * x + sn * z) * w, p.y, p.z + (-sn * x + cs * z) * w)
        this.follow.lerp(this.delta, reset || reduced ? 1 : 1 - Math.exp(-11 * dt))
        const { x: localX, z: localZ } = this.follow
        x = ((localX - p.x) * cs - (localZ - p.z) * sn) / w
        z = ((localX - p.x) * sn + (localZ - p.z) * cs) / w
        const blocks = g.nearby(localX, localZ)
        const ground = support(localX, localZ, g.pos.y, g.terrain(localX, localZ), blocks, 0.38, 0.146 * w)
        if (
          ground < p.y - 1.18 ||
          !fitsHull(localX, localZ, ground, blocks, {
            height: 0.997 * w,
            crouch: 0.997 * w,
            radius: 0.187 * w,
          })
        ) {
          root.visible = false
          this.broken = true
          return
        }
        floor = (ground - p.y) / w
      }
      const jump = Math.abs(beat) * (0.041 + speed * 0.252) + flourish * (first ? 0.321 : 0.412)
      const y = floor + jump
      a.position.set(x, y, z)
      a.rotation.y = first ? 0.334 + 0.453 * Math.sin(spin) : 0.501 + 0.261 * sway - spin
      a.scale.y = 1 + 0.126 * jump
      b.position.set(x, y + 0.627 * a.scale.y, z)
      b.rotation.set(0.18 * beat, a.rotation.y, 0.091 * sway, 'YXZ')
      if (!reduced)
        for (let j = 0; j < (small ? 4 : 8); j++) {
          const f = (t * 1.69 + j * 0.139) % 1
          sparks.add(
            x + (j % 2 ? 0.21 : -0.21),
            y + 0.143 + f * 0.412,
            z - 0.167,
            0.034 * (1 - f) * (0.36 + speed + flourish)
          )
        }
    } else if (id === 'kite') {
      const line = c
      const theta = t * 1.371
      const loop = u * tau
      const high = first ? 0 : bodyHeight + 0.402
      const x = first ? 0 : -side - 0.23
      const flight = first ? 0.344 : 0.614
      const cap = first ? Infinity : (ceiling(p.x, p.z, p.y, g.nearby(p.x, p.z), 1.33) - p.y) / w - 0.219
      const y = Math.min(cap, high + 0.118 * sway + speed * 0.15 + (first ? 0.273 : 0.682) * flourish)
      a.position.set(
        x + 0.097 * Math.cos(theta) + Math.sin(loop) * flight * flourish,
        y + 0.201 * Math.sin(loop * 2) * flourish,
        first ? 0 : 0.204
      )
      a.rotation.set(-0.192 - 0.081 * beat, 0.928 + 0.141 * sway, 0.23 * Math.cos(theta), 'YXZ')
      a.scale.setScalar(1.116)
      b.position.set(0, 0, -0.374).applyQuaternion(a.quaternion).add(a.position)
      b.rotation.copy(a.rotation)
      b.rotation.y += 0.519 * sway
      const anchor = this.delta.set(first ? 0.296 : -side * 0.62, first ? -0.896 : shoulder, 0.061)
      line.position.copy(anchor).lerp(a.position, 0.5)
      anchor.sub(a.position)
      line.scale.y = anchor.length()
      line.quaternion.setFromUnitVectors(up, anchor.normalize())
      if (active && !reduced)
        for (let i = 0; i < particles / 2; i++) {
          const v = (t * 0.977 + i * 0.153) % 1
          sparks.add(
            b.position.x - v * 0.424,
            b.position.y - v * 0.47 + 0.141 * Math.sin(v * 7),
            b.position.z,
            0.049 * (1 - v)
          )
        }
    } else if (id === 'fish') {
      const angle = t * 1.438 + Math.PI + 0.317 * beat + (reduced ? 0 : u * tau)
      b.visible = active
      for (let j = 0; j < (active ? 2 : 1); j++) {
        const mesh = j ? b : a
        const h = angle + j * Math.PI
        const r = first ? 0.453 : side + 0.143
        const y = (first ? 0 : bodyHeight * 0.46) + 0.139 * Math.sin(2 * h) + (j ? -0.234 : 0.133) * flourish
        mesh.position.set(r * Math.cos(h), y, r * Math.sin(h))
        mesh.rotation.set(0.131 * beat, -h, 0.146 * sway, 'YXZ')
        if (!reduced)
          for (let k = 0; k < (small ? 4 : 9); k++) {
            const v = (k * 0.163 + t) % 1
            sparks.add(
              mesh.position.x + 0.15 * Math.sin(k),
              y + v * 0.39,
              mesh.position.z + 0.196 * Math.cos(k),
              0.034 * (1 - v)
            )
          }
      }
    } else if (id === 'comet') {
      const jump = reduced ? 0 : Math.abs(beat) * 0.062
      a.position.set(first ? 0 : -side * 0.58, (first ? 0 : 0.223) + jump, first ? 0 : 0.28)
      a.scale.setScalar(first ? 1 : 0.517)
      a.rotation.set(0.16, first ? -0.278 : 0, 0.179 * beat)
      if (!first && !reduced && g.grounded && this.prev.distanceToSquared(p) > 0.028) {
        const i = (this.feet % 16) * 4
        this.steps[i] = p.x
        this.steps[i + 1] = g.pos.y + 0.157
        this.steps[i + 2] = p.z
        this.steps[i + 3] = t
        this.feet++
        this.count = Math.min(16, this.count + 1)
        this.prev.copy(p)
      }
      if (!reduced) {
        if (first) {
          for (let j = 0; j < 9; j++) {
            const v = (t * (0.63 + speed) + j * 0.127) % 1
            sparks.add(
              -v * 0.59,
              -v * 0.36 + 0.102 * Math.sin(v * 4),
              0,
              0.051 * (1 - v),
              0.046 * (1 - v),
              0.042
            )
          }
        } else
          for (let i = 0; i < this.count; i++) {
            const n = i * 4
            const life = 1 - (t - this.steps[n + 3]) / 0.879
            if (life <= 0) continue
            const x = this.steps[n] - p.x,
              z = this.steps[n + 2] - p.z
            const y = (this.steps[n + 1] - p.y) / w
            const side = i % 2 ? 0.161 : -0.161
            sparks.add(
              (cs * x - sn * z) / w + side,
              y,
              (sn * x + cs * z) / w,
              0.127 * life,
              0.046,
              0.214 * life,
              i * 0.177
            )
            sparks.add(
              (cs * x - sn * z) / w + side * 1.58,
              y + 0.173 * (1 - life),
              (sn * x + cs * z) / w,
              0.068 * life
            )
          }
      }
      if (active)
        for (let j = 0; j < (small ? 12 : 16); j++) {
          const h = (j * tau) / (small ? 12 : 16) + u * 1.32
          const r = (first ? 0.481 : 1.049) * flourish
          sparks.add(
            r * Math.cos(h),
            first ? 0.11 * Math.sin(h) : 0.128 + 0.244 * flourish,
            r * Math.sin(h),
            0.097 * flourish,
            0.077,
            0.154,
            h
          )
        }
    } else if (id === 'wheel') {
      const x = -side * 0.903
      const y = shoulder + 0.218 + 0.039 * beat
      a.position.set(x, y, 0)
      a.rotation.z = 0.083 * sway
      b.position.set(x, y + 0.126, 0.204)
      b.rotation.z =
        t * (reduced ? 0 : 1.443) +
        this.phase * 0.52 +
        (reduced ? flourish * 0.493 : smooth(0, 1, u) * tau * 6)
      if (active) {
        for (let j = 0; j < (reduced ? 6 : particles); j++) {
          const f = u * 1.51 - (j % 6) * 0.071
          if (f < 0 || f > 1) continue
          const angle = j * 2.399963 + this.sequence * 0.685
          const r = (first ? 0.932 : 1.897) * f
          const lift = (first ? 2.079 : 3.863) * f * (1 - f)
          const size = 0.084 * (1 - f * f)
          sparks.add(
            x + Math.cos(angle) * r,
            y + 0.1 + lift - (j % 5) * f * 0.181,
            Math.sin(angle) * r * 0.734,
            size,
            size * (0.72 + 1.04 * Math.abs(Math.sin(f * 18 + j))),
            size * 0.33,
            angle + f * 9
          )
        }
      }
    } else if (id === 'jelly') {
      const head = first ? 0 : bodyHeight
      const cap = first ? Infinity : (ceiling(p.x, p.z, p.y, g.nearby(p.x, p.z), 0.734) - p.y) / w
      const y = Math.min(cap - 0.622, head + (first ? 0 : 0.485) + 0.041 * sway + 0.161 * flourish)
      const x = first ? 0 : -0.167
      if (y < head + 0.126 && !first) {
        root.visible = false
        return
      }
      a.position.set(x, y, first ? 0 : -0.067)
      const diameter = 0.851 + 0.033 * beat + 0.183 * flourish
      a.scale.set(diameter, 1 - 0.221 * flourish, diameter)
      b.position.copy(a.position)
      b.scale.set(diameter, 1 + 0.13 * sway, diameter)
      b.rotation.y = 0.167 * beat
      if (active && !reduced)
        for (let j = 0; j < particles; j++) {
          const h = j * 2.4
          const f = (u * 1.82 + j * 0.137) % 1
          const r = (0.54 + 0.313 * f) * diameter
          sparks.add(
            x + r * Math.cos(h),
            y - 0.591 + f * (first ? 0.923 : 1.251),
            r * Math.sin(h),
            0.084 * (1 - f) * flourish
          )
        }
    } else {
      const x = -side - 0.072,
        y = shoulder - 0.134 + 0.054 * sway
      a.position.set(x, y, 0.122)
      a.rotation.x = 0.331
      b.position.set(x, y + 0.099, 0.127)
      b.rotation.set(0.331, 0, -Math.PI * smooth(0, 0.776, u), 'XYZ')
      const jump = flourish * (first ? 0.486 : 0.672)
      c.position.set(x + Math.sin(u * tau) * 0.138, y + 0.321 + jump, 0.109)
      c.scale.setScalar(0.689 + 0.319 * flourish)
      c.rotation.set(-0.435 * Math.sin(u * tau) + 0.083 * beat, 0.98 + 0.152 * sway, 0.17 * beat, 'YXZ')
      if (active && !reduced)
        for (let j = 0; j < particles / 2; j++) {
          const f = (u * 1.617 + j * 0.151) % 1
          const r = f * 0.458
          sparks.add(
            c.position.x + Math.cos(j * 2.01) * r,
            c.position.y + 0.164 + f * (1 - f) * 1.33,
            c.position.z + Math.sin(j * 2.01) * r,
            0.042 * (1 - f)
          )
        }
    }
    if (reduced && active && id !== 'wheel' && id !== 'comet') {
      for (let i = 0; i < 5; i++)
        sparks.add(
          a.position.x - 0.32 + i * 0.16,
          a.position.y + 0.471 + Math.sin((i * Math.PI) / 4) * 0.139,
          a.position.z,
          0.042
        )
    }
    sparks.draw()
    if (id !== 'comet') this.prev.copy(p)
  }
  dispose() {
    this.root.removeFromParent()
    for (const item of this.root.children) if (item instanceof T.Mesh) item.geometry.dispose()
  }
}

// Purely local companions. No colliders, inventory effects or simulation
// writes. Keep construction and the default unequipped update allocation-free.
export class Trinkets {
  private scene: T.Scene
  private uniforms: Uniforms
  private material?: T.ShaderMaterial
  private toy?: Companion
  constructor(scene: T.Scene, u: Uniforms) {
    this.scene = scene
    this.uniforms = u
  }
  private equip(id: Trinket) {
    if (this.toy?.id === id) return this.toy
    this.toy?.dispose()
    this.material ??= blockMaterial(this.uniforms, true)
    this.toy = new Companion(id, this.material)
    this.scene.add(this.toy.root)
    return this.toy
  }
  play(g: Game, id: Trinket) {
    const toy = this.equip(id)
    toy.play()
    toy.update(g, 0)
  }
  update(g: Game, id: Trinket | null, dt: number) {
    if (id) this.equip(id).update(g, dt)
    else if (this.toy) {
      this.toy.dispose()
      this.toy = undefined
    }
  }
  dispose() {
    this.toy?.dispose()
    this.toy = undefined
    this.material?.dispose()
    this.material = undefined
  }
}
