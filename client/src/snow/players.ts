import type { Nameplates } from '../tags.ts'
import * as T from 'three'
import { player } from '../../../src/actors.ts'
import { bodyFor } from '../../../src/avatar-models.ts'
import type { Dress } from '../../../src/hooks.ts'
import type { ActivityHost } from '../../../src/start.ts'
import { floorAt, height, solid, wrap, type Physical, clamp } from './motion.ts'
import { Blocks, snowman, crown, disposeObject, teams, rink } from './rink.ts'
import type { Fighter, Participant } from './protocol.ts'

const projected = new T.Vector3(),
  ray = new T.Vector3()
// Visible from both sides, including while carrying and throwing. Attach to
// the rig instead of overwriting the player's clothes or custom textures.
function armband(side: number) {
  const b = new Blocks()
  b.box(0, -0.167, 0, 0.187, 0.215, 0.21, teams[side], 1.15)
  for (const k of [-1, 1]) b.box(0, -0.167 + k * 0.103, 0, 0.191, 0.025, 0.215, 0xffffff)
  for (const k of [-1, 1]) {
    if (side === 1) {
      for (let i = -1; i <= 1; i++)
        b.box(i * 0.038, -0.167, k * 0.109, 0.038, 0.117 - 0.076 * Math.abs(i), 0.011, 0xffffff)
    } else {
      b.box(0, -0.167, k * 0.109, 0.111, 0.072, 0.011, 0xffffff)
      b.box(0, -0.167, k * 0.108, 0.072, 0.111, 0.011, 0xffffff)
    }
  }
  return b.build()
}
export class Model {
  private bands: T.InstancedMesh[] = []
  private hero?: ReturnType<typeof player>
  private base = new T.Group()
  private doll: T.InstancedMesh
  private crown = crown()
  private shield = new T.Mesh(
    new T.SphereGeometry(0.75, 12, 8),
    new T.MeshBasicMaterial({
      color: 0x8cffff,
      opacity: 0.23,
      transparent: true,
      depthWrite: false,
      side: T.BackSide,
    })
  )
  private ring: T.Mesh<T.RingGeometry, T.MeshBasicMaterial>
  private tag?: HTMLDivElement
  private pos = new T.Vector3()
  private yaw = 0
  private last?: Fighter
  private initialized = false
  private crouch = 0
  private ground = new T.Group()
  private speed = 0
  private strike = 0
  private self: boolean
  private height = 1.92
  constructor(
    graphics: ActivityHost['graphics'],
    scene: T.Scene,
    camera: T.PerspectiveCamera,
    labels: HTMLElement,
    p: Participant,
    self: boolean,
    teamMatch: boolean
  ) {
    this.self = self
    if (p.id !== 0 && !p.bot) {
      this.hero = player(scene, self ? camera : new T.Camera(), {
        ...graphics.u,
        uDay: { value: 0.8 },
        uDusk: { value: 0.25 },
        uQuality: { value: 0 },
        uCottage: { value: 0 },
        uWand: { value: new T.Vector4() },
        uLantern: { value: new T.Vector4() },
        uFlash: { value: new T.Vector3() },
        uCamp: { value: new T.Vector3() },
        uMeadow: { value: 1 },
        uShift: { value: new T.Vector2() },
      })
      this.hero.carry('snowball')
      if (teamMatch && p.team) {
        for (const arm of [this.hero.leftArm, this.hero.rightArm]) {
          const band = armband(p.team)
          this.bands.push(band)
          arm.add(band)
        }
      }
      if (p.dress) this.wear(p.dress)
    }
    if (!self) {
      const tag = (this.tag = document.createElement('div'))
      tag.textContent = p.name
      tag.dataset.side = String(p.team)
      tag.hidden = true
      labels.append(tag)
    }
    this.doll = snowman(teams[p.team])
    this.ring = new T.Mesh(
      teamMatch
        ? new T.RingGeometry(0.47, 0.617, p.team === 1 ? 4 : 32)
        : new T.RingGeometry(0.423, 0.483, 32),
      new T.MeshBasicMaterial({ color: teams[p.team], transparent: true, opacity: 0.97, depthWrite: false })
    )
    this.ring.rotation.x = -Math.PI / 2
    this.ring.position.y = 0.033
    const shadow = new T.Mesh(
      new T.CircleGeometry(0.52, 24),
      new T.MeshBasicMaterial({ color: 0x242e65, opacity: 0.34, transparent: true, depthWrite: false })
    )
    shadow.position.y = 0.032
    shadow.rotation.x = -Math.PI / 2
    this.ground.add(shadow, this.ring)
    this.base.add(this.ground, this.shield, this.doll, this.crown)
    this.base.visible = false
    scene.add(this.base)
  }
  rename(name: string) {
    if (this.tag && this.tag.textContent !== name) this.tag.textContent = name
  }
  wear(dress: Dress) {
    const model = bodyFor(dress.form)
    this.hero?.applyAppearance(model, dress.look, dress.badge)
    const scale = rink.standing / model.height
    if (this.hero) {
      this.hero.root.scale.setScalar(scale)
      this.hero.flowers.visible = false
      this.hero.starClip.visible = dress.look.pin === 'clip'
      this.hero.wreath.visible = dress.look.crown
    }
  }
  swing() {
    this.strike = 0.0001
  }
  draw(
    p: Fighter,
    where: Physical,
    yaw: number,
    dt: number,
    t: number,
    first: boolean,
    celebrating: boolean,
    win: boolean,
    reduced: boolean,
    camera: T.PerspectiveCamera,
    labels: Nameplates
  ) {
    if (p.gone || p.offline || !p.ready) {
      this.base.visible = false
      if (this.hero) {
        this.hero.root.visible = false
        this.hero.hand.visible = false
        this.hero.toolFirst.visible = false
      }
      if (this.tag) this.tag.hidden = true
      this.initialized = false
      return
    }
    const alive = p.hp > 0
    const dx = where.x - this.pos.x,
      dz = where.z - this.pos.z
    const instant = !this.initialized || !!this.last?.hp !== alive || dx * dx + dz * dz > 4
    const ease = instant || this.self ? 1 : 1 - Math.exp(-dt * 20)
    this.initialized = true
    this.pos.x += dx * ease
    this.pos.z += dz * ease
    this.pos.y += (where.y - this.pos.y) * ease
    this.yaw += wrap(yaw - this.yaw) * ease
    this.crouch += (Number(where.crouched) - this.crouch) * (instant || reduced ? 1 : 1 - Math.exp(-dt * 22))
    const speed = instant ? 0 : clamp((Math.hypot(dx, dz) * ease) / Math.max(0.01, dt), 0, 6.65)
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt * 9))
    this.height = height(where)
    const pos = this.pos,
      turn = celebrating
        ? Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z)
        : Math.PI - this.yaw
    this.base.visible = !first
    this.base.position.set(pos.x, 0, pos.z)
    const floor = floorAt(where)
    this.ground.position.y = floor
    if (where.y >= floor - 0.01) pos.y = Math.max(pos.y, floor)
    this.doll.position.y = alive ? pos.y : floor
    this.doll.rotation.y = turn
    this.doll.visible = !alive || !this.hero
    this.shield.visible = p.shield > 0 && alive
    this.shield.position.y = pos.y + this.height / 2
    this.shield.scale.y = (this.height + 0.38) / 1.5
    this.ring.visible = alive
    this.crown.visible = win
    this.crown.position.y = pos.y + this.height + 0.16 + (reduced ? 0 : Math.sin(t * 3) * 0.04)
    this.crown.rotation.y = turn
    if (this.strike > 0) {
      this.strike += dt / 0.37
      if (this.strike > 1) this.strike = 0
    }
    if (this.hero) {
      const h = this.hero
      h.root.position.copy(pos)
      h.root.rotation.y = turn
      h.update(
        dt,
        t,
        this.speed,
        pos.y > floor + 0.028,
        false,
        first,
        camera.aspect,
        -1,
        0,
        0,
        reduced,
        this.crouch,
        this.strike
      )
      h.root.visible = alive && !first
      h.hand.visible = alive && first
      h.toolFirst.visible = alive && first && p.ammo > 0
      h.tool.visible = alive && !first && p.ammo > 0
    }
    this.last = p
    if (!this.tag) return
    this.tag.classList.toggle('ice-guard', this.shield.visible)
    projected.copy(pos)
    projected.y += this.height + (win ? 0.63 : 0.31)
    ray.subVectors(projected, camera.position)
    const n = Math.ceil(ray.length() / 0.35)
    // A nameplate cannot be used to see a player through a fortification.
    let hidden = false
    for (let i = 2; i < n - 1; i++) {
      const v = i / n
      if (
        solid(
          {
            x: camera.position.x + ray.x * v,
            y: camera.position.y + ray.y * v,
            z: camera.position.z + ray.z * v,
          },
          0
        )
      ) {
        hidden = true
        break
      }
    }
    projected.project(camera)
    hidden ||= Math.abs(projected.z) >= 1 || Math.abs(projected.x) > 1.05 || Math.abs(projected.y) > 1
    if (hidden) {
      if (!this.tag.hidden) this.tag.hidden = true
    } else labels.add(this.tag, projected.x * 0.5 + 0.5, 0.5 - projected.y * 0.5, ray.lengthSq())
  }
  dispose() {
    for (const band of this.bands) disposeObject(band)
    this.hero?.dispose()
    this.tag?.remove()
    disposeObject(this.base)
  }
}
