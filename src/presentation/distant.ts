import * as T from 'three'
import { baseDye, dyes, outfits, skinTones, type Appearance } from '../wardrobe.ts'
import type { AvatarModel } from '../avatar-models.ts'
import type { Track } from '../core/tracking.ts'

const partsPerVisitor = 20
// Distant visitors share one draw call. Keep the silhouette, facing, clothes
// and walk / wave animation, without a skeleton or individual texture atlas.
export class DistantVisitors {
  private readonly mesh = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial(),
    100 * partsPerVisitor
  )
  private readonly color = new T.Color()
  private readonly matrix = new T.Matrix4()
  private used = 0
  constructor(scene: T.Scene) {
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  begin() {
    this.used = 0
  }
  add(
    point: Track['point'],
    shape: AvatarModel,
    look: Appearance,
    t: number,
    wave: boolean,
    day: number,
    distance: number
  ) {
    if (this.used + partsPerVisitor > this.mesh.instanceMatrix.count) return
    const angle = point.yaw + Math.PI,
      sin = Math.sin(angle),
      cos = Math.cos(angle)
    const h = (shape.height + (shape.crouch - shape.height) * point.crouch) / 1.92
    const w = shape.width
    const hue = outfits[look.top],
      skirt = outfits[look.bottom],
      skin = skinTones[look.skin][1]
    const coat = look.designs.top?.base ?? hue.fabric
    const hair = dyes[look.hair][1]
    const mist = Math.min(0.94, Math.max(0, (Math.sqrt(distance) - 17) / 58))
    const light = (0.64 + 0.24 * day) * (1 - mist)
    const block = (
      x: number,
      y: number,
      z: number,
      width: number,
      height: number,
      depth: number,
      tint: number
    ) => {
      this.matrix.set(
        cos * w * width,
        0,
        sin * w * depth,
        point.x + w * (cos * x + sin * z),
        0,
        h * height,
        0,
        point.y + h * y,
        -sin * w * width,
        0,
        cos * w * depth,
        point.z + w * (-sin * x + cos * z),
        0,
        0,
        0,
        1
      )
      this.color.setHex(tint).multiplyScalar(light)
      this.color.r += mist * (0.12 + 0.55 * day)
      this.color.g += mist * (0.22 + 0.59 * day)
      this.color.b += mist * (0.49 + 0.47 * day)
      this.mesh.setColorAt(this.used, this.color)
      this.mesh.setMatrixAt(this.used++, this.matrix)
    }
    const step = Math.min(0.14, point.speed * 0.042) * Math.sin(t * 10)
    block(0, 1.56, -0.02, 0.73, 0.72, 0.67, hair)
    block(0, 1.46, 0.32, 0.55, 0.4, 0.09, skin)
    // Distinguish silhouettes in the mid-distance without another draw call.
    if (distance < 36 ** 2) {
      block(-0.083, 1.665, 0.357, 0.32, 0.116, 0.06, hair)
      block(0.08, 1.116, 0.193, 0.23, 0.13, 0.065, hue.trim)
      block(0, 0.82, 0.02, 0.59, 0.065, 0.362, hue.lining)
      if (look.head !== 'none') {
        const hat = look.designs.head?.base ?? baseDye('head', look.head)
        const band = look.head === 'berry' || look.head === 'plum'
        block(0, 1.901, 0, band ? 0.49 : 0.763, band ? 0.07 : 0.185, band ? 0.25 : 0.727, hat)
        if (
          look.head === 'bunny' ||
          look.head === 'ember' ||
          look.head === 'cocoa' ||
          look.head === 'spring'
        ) {
          const bunny = look.head === 'bunny'
          for (const side of [-1, 1])
            block(side * 0.227, bunny ? 2.146 : 2.038, 0, 0.159, bunny ? 0.386 : 0.151, 0.215, hat)
        } else if (!band) block(0, 1.823, 0.375, 0.741, 0.057, 0.15, outfits[look.head].trim)
      }
    }
    for (const side of [-1, 1]) {
      block(0.14 * side, 1.5, 0.37, 0.073, 0.096, 0.024, 0x412a44)
      block(0.137 * side, 0.31, step * side, 0.22, 0.54, 0.24, skirt.lining)
      block(0.137 * side, 0.095, 0.032 + step * side, 0.235, 0.19, 0.31, hue.trim)
      block(0.375 * side, wave && side === 1 ? 1.38 : 0.96, -step * side, 0.195, 0.57, 0.255, coat)
    }
    block(0, 0.96, 0, 0.56, 0.62, 0.34, coat)
    block(0, 0.64, 0, 0.61, 0.25, 0.375, look.designs.bottom?.base ?? skirt.hem)
  }
  finish() {
    this.mesh.count = this.used
    this.mesh.visible = this.used > 0
    if (this.used) {
      for (const buffer of [this.mesh.instanceMatrix, this.mesh.instanceColor!]) {
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0, this.used * buffer.itemSize)
        buffer.needsUpdate = true
      }
    }
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }
}
