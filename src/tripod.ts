import type { Stand } from './core/events.ts'
import * as T from 'three'
import { model, gold, cream, BEAM, LIGHT, type Part } from './blocks.ts'
import { heldModel } from './apparel.ts'
import { blockMaterial, type Uniforms } from './lighting.ts'
import {
  inPlaza,
  cameraLimit,
  clamp,
  collider,
  heightAt,
  onMap,
  overlaps,
  support,
  type Box,
} from './rules.ts'
import type { Game } from './game.ts'

const ink = 0x39354b,
  rose = 0xc74a68
const legs = [0, 2.0943951, -2.0943951]
const axis = 1.48
function base(p: Part) {
  for (const a of legs) {
    const leg = p.at(0, 0, 0, a)
    leg.box(0, 0.046, 0.361, 0.134, 0.092, 0.131, ink, BEAM)
    for (let j = 0; j < 11; j++) {
      const h = 0.109 + j * 0.099,
        r = 0.346 - j * 0.0297
      const w = j < 5 ? 0.067 : 0.083
      leg.box(0, h, r, w, 0.126, w, j === 5 || j === 9 ? gold : j < 5 ? cream : ink, BEAM)
    }
    leg.box(0, 0.53, 0.23, 0.092, 0.073, 0.096, rose)
  }
  p.box(0, 1.116, 0, 0.218, 0.12, 0.213, ink)
  p.box(0, 1.198, 0, 0.198, 0.049, 0.193, gold)
  p.box(0, 1.28, 0, 0.081, 0.22, 0.079, cream)
  p.box(0, 1.36, 0, 0.203, 0.098, 0.164, rose)
  p.box(0, 1.395, 0, 0.281, 0.048, 0.192, ink)
  p.cube(0, 1.353, 0.092, 0.044, 0x78f1df, LIGHT)
}
function camera(p: Part) {
  // The held model looks down +Z. Centre its optical axis on the pan head.
  heldModel(p.at(0.02, -0.044, 0, Math.PI), 'camera')
  p.box(0, -0.105, 0, 0.136, 0.094, 0.129, ink)
}

function anchorsAt(a: number, b: number, yaw: number) {
  return legs.map((t) => [a + Math.sin(yaw + t) * 0.361, b + Math.cos(yaw + t) * 0.361])
}
function standBoxes(a: number, h: number, b: number, yaw: number, feet = anchorsAt(a, b, yaw)) {
  const blocks: Box[] = []
  for (const [px, pz] of feet) {
    for (let i = 0; i < 3; i++) {
      const r = 0.89 - 0.296 * i
      blocks.push(
        collider(
          a + (px - a) * r,
          b + (pz - b) * r,
          0.153,
          0.153,
          yaw,
          h + 0.365 * i,
          h + 0.368 * (i + 1),
          false
        )
      )
    }
  }
  blocks.push(
    collider(a, b, 0.204, 0.204, yaw, h + 1.06, h + 1.39, false),
    collider(a, b, 0.474, 0.422, yaw, h + 1.345, h + 1.703)
  )

  return blocks
}
// One rigid stand and one lens, re-used for every placement. Shooting uses
// the normal render loop; there is no second running renderer or video feed.
export class Tripod {
  readonly lens = new T.PerspectiveCamera(51, 1, 0.047, 165)
  readonly blocks: Box[] = []
  private base: ReturnType<typeof model>
  private head: ReturnType<typeof model>
  private ox = 0
  private oz = 0
  private pitch = 0
  yaw = 0
  revision = 0
  viewing = false
  locked = false
  get placed() {
    return !!this.blocks.length
  }
  constructor(scene: T.Scene, u: Uniforms) {
    const material = blockMaterial(u, true)
    this.base = model(material, base)
    this.head = model(material, camera)
    this.base.add(this.head)
    this.head.position.y = axis
    scene.add(this.base)
    this.base.visible = false
  }
  read(): Stand | null {
    if (!this.placed) return null
    const { x, y, z } = this.base.position
    return { x, y, z, yaw: this.base.rotation.y }
  }
  guestRevision = 0
  readonly otherBlocks: Box[] = []
  private guests = new Map<
    number,
    { stand: Stand; blocks: Box[]; mesh?: ReturnType<typeof model>; solid: boolean }
  >()
  setGuest(id: number, stand: Stand | null | undefined) {
    const was = this.guests.get(id)
    if (was) {
      was.mesh?.removeFromParent()
      this.guests.delete(id)
      if (was.solid) this.refreshBlocks()
    }
    if (!stand) return
    const { x, y, z, yaw } = stand
    this.guests.set(id, { stand, blocks: standBoxes(x, y, z, yaw), solid: false })
  }
  private refreshBlocks() {
    this.otherBlocks.length = 0
    for (const guest of this.guests.values()) if (guest.solid) this.otherBlocks.push(...guest.blocks)
    this.guestRevision++
  }
  updateGuests(g: Game) {
    if (!this.guests.size) return
    let dirty = false
    for (const guest of this.guests.values()) {
      const { x, y, z, yaw } = guest.stand
      const distance = (x - g.pos.x) ** 2 + (z - g.pos.z) ** 2
      const visible = !g.away && distance < 36 ** 2
      if (visible && !guest.mesh) {
        // Clone only transforms. Geometry and materials belong to the local camera.
        guest.mesh = this.base.clone()
        guest.mesh.position.set(x, y, z)
        guest.mesh.rotation.set(0, yaw, 0)
        guest.mesh.children[0].rotation.set(0, 0, 0)
        g.scene.add(guest.mesh)
      }
      if (guest.mesh) guest.mesh.visible = visible
      // Do not displace a player already occupying this spot when a snapshot arrives.
      const solid =
        visible &&
        distance < 21 ** 2 &&
        (guest.solid || distance > (g.body.radius + 0.46) ** 2 || Math.abs(y - g.pos.y) > 2)
      if (solid !== guest.solid) {
        guest.solid = solid
        dirty = true
      }
    }
    if (dirty) this.refreshBlocks()
  }
  clear() {
    this.viewing = this.locked = this.base.visible = false
    this.blocks.length = 0
    this.revision++
  }
  group = false
  place(g: Game) {
    if (!g.grounded || g.seated) return '先在平地上站稳，再架起相机'
    const { x, y, z } = g.pos
    const dir = g.eyeMode ? -1 : 1
    const dx = dir * Math.sin(g.yaw),
      dz = dir * Math.cos(g.yaw)
    const blocks = g.build.blocks
    const wide = !g.away && !g.eyeMode && !g.selfie && inPlaza(x, z) && y < 0.15
    const reach = cameraLimit(x, y + 1.09, z, dx, 0, dz, wide ? 12.24 : 4.82, blocks, 'aim')
    const floor = (a: number, b: number) =>
      support(a, b, y, g.away ? g.field!.floor(a, b) : heightAt(a, b), blocks, 0.25, 0.042)
    const anchors = g.eyeMode
      ? [1.27, 1.02]
      : g.selfie
        ? [3.19, 3.66, 2.73, 2.38]
        : [...(wide ? [11.61, 10.17, 8.97, 7.8] : []), 4.04, 3.68, 3.21, 2.76, 2.38]
    for (const d of anchors) {
      if (d + 0.323 > reach) continue
      const a = x + dx * d,
        b = z + dz * d,
        h = floor(a, b)
      if (Math.abs(h - y) > 0.336) continue
      const blocked = (box: Box) =>
        box.solid && box.hi > h + 0.036 && box.lo < h + 1.834 && overlaps(box, a, b, 0.425)
      if (blocks.some(blocked) || g.toys.blocks.some(blocked) || this.otherBlocks.some(blocked)) continue
      const feet = anchorsAt(a, b, g.yaw)
      if (feet.some(([px, pz]) => (!g.away && !onMap(px, pz)) || Math.abs(floor(px, pz) - h) > 0.064))
        continue
      this.clear()
      this.group = wide && d > 7
      this.lens.fov = this.group ? 54 : 51
      this.lens.updateProjectionMatrix()
      this.base.position.set(a, h, b)
      this.base.rotation.y = this.yaw = g.yaw
      // A level third-person boom frames the person, even on shorter models.
      this.pitch = clamp(
        this.group
          ? clamp(0.236 + (g.pitch + 0.106) * 0.22, 0.12, 0.255)
          : g.eyeMode
            ? g.pitch
            : Math.atan2(y + g.body.height * 0.534 - h - axis, d) + g.pitch + 0.106,
        -1.16,
        1.28
      )
      this.ox = g.away ? g.field!.ox : 0
      this.oz = g.away ? g.field!.oz : 0
      this.blocks.push(...standBoxes(a, h, b, g.yaw, feet))
      this.viewing = true
      g.selfie = false
      this.aim(0, 0)
      return ''
    }
    return g.eyeMode ? '前方放不下支架，找一块平地吧' : '背后空间不足，转个方向或切到第一人称再架设'
  }
  aim(x: number, y: number) {
    if (!this.locked) {
      this.yaw -= x
      this.pitch = clamp(this.pitch - y, -1.16, 1.28)
    }
    this.head.rotation.set(this.pitch, this.yaw - this.base.rotation.y, 0, 'YXZ')
    this.lens.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
    this.lens.position.copy(this.base.position)
    this.lens.position.y += axis
    this.lens.translateZ(-0.242)
  }
  update(g: Game) {
    if (!this.placed) return false
    const ox = g.away ? g.field!.ox : 0,
      oz = g.away ? g.field!.oz : 0
    if (ox !== this.ox || oz !== this.oz) {
      const dx = this.ox - ox,
        dz = this.oz - oz
      this.base.position.x += dx
      this.base.position.z += dz
      for (const b of this.blocks) {
        b.x += dx
        b.z += dz
      }
      this.ox = ox
      this.oz = oz
      this.aim(0, 0)
    }
    if (this.base.position.distanceToSquared(g.pos) > 18 * 18) {
      this.clear()
      return false
    }
    if (this.lens.aspect !== g.camera.aspect) {
      this.lens.aspect = g.camera.aspect
      this.lens.updateProjectionMatrix()
    }
    const using = this.viewing || g.takingPhoto
    this.base.visible = !using
    return using
  }
}
