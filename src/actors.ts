import { resting, type Action } from './core/seats.ts'
import { progress, type Clip } from './core/emotes.ts'
import { sparklerRod, spentSegments } from './sparkler.ts'
import * as T from 'three'
import {
  type Build,
  type Part,
  model,
  SOFT,
  LIGHT,
  cream,
  pink,
  violet,
  gold,
  heart,
  star,
} from './blocks.ts'
import { type Uniforms, blockMaterial } from './lighting.ts'
import { balloon, flower, bouquet } from './props.ts'
import { FLOOR, HOUSE_Z } from './rules.ts'
import { accessory, heldModel } from './apparel.ts'
import { badge } from './presentation/badge.ts'
import {
  isLauncher,
  isDisplay,
  isRocket,
  isLantern,
  isWand,
  isTrinket,
  isJourneyItem,
  type Lantern,
  type Slot,
} from './inventory.ts'
import { standardBody, rigFor, type AvatarModel } from './avatar-models.ts'
import {
  head,
  torso,
  leg as legMesh,
  sleeve,
  hair as locks,
  expression,
  shirtDetails,
  waist,
  footwear,
  skirtLap,
} from './avatar-geometry.ts'
import { pin, collar, charm, belt } from './ornaments.ts'
import { isTrouser, type Appearance } from './wardrobe.ts'
import { TILE, atlasHeight, paintAtlas } from './textiles.ts'

const rose = 0xfd779b,
  hair = 0xff91af,
  fringe = 0xf27c9d,
  red = 0xd82d5e,
  ivory = 0xfff6e6
export function player(scene: T.Scene, camera: T.Camera, u: Uniforms) {
  // Each actor has a private textile sampler, even under shared world lights.
  const mat = blockMaterial({ ...u }, true)
  const pixels = new Uint8Array(TILE * atlasHeight * 4)
  const textile = new T.DataTexture(pixels, TILE, atlasHeight)
  textile.magFilter = T.NearestFilter
  textile.minFilter = T.NearestMipmapLinearFilter
  textile.generateMipmaps = true
  mat.defines.AVATAR = 1
  mat.uniforms.uTextile = { value: textile }
  let shape = standardBody
  let rig = rigFor(shape)
  const root = new T.Group()
  root.rotation.order = 'YXZ'
  let posed = false
  const face = model(mat, head)
  const body = model(mat, torso)
  const limbs: T.Mesh[] = []
  root.add(face, body)
  for (const i of [-1, 1]) {
    const arm = model(mat, sleeve),
      leg = model(mat, legMesh)
    arm.position.x = i
    leg.position.x = i
    root.add(arm, leg)
    limbs.push(arm, leg)
  }
  const hand = model(mat, sleeve)
  camera.add(hand)
  scene.add(root)
  const balloons = [pink, 0x85d8ff, violet, 0xffd46d].map((c) =>
    model(mat, (p) => balloon(p, c, 0.85, 1.274))
  )
  for (const b of balloons) {
    b.visible = false
    root.add(b)
  }
  const wand = model(mat, (p) => sparklerRod(p, true))
  const wireCount = wand.geometry.instanceCount
  const wandFirst = wand.clone()
  root.add(wand)
  camera.add(wandFirst)
  let phase = 0
  const wreath = model(mat, (p) => {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      const q = p.at(0.371 * Math.sin(a), 0.249, 0.372 * Math.cos(a), a)
      q.box(0, 0, 0, 0.214, 0.078, 0.082, 0x5fa443, SOFT)
      flower(q, 0, 0.022, 0.051, 0.056, [pink, gold, cream, violet][i % 4])
    }
  })
  const starClip = model(mat, (p) => p.glyph(star, 0, 0, 0.016, 0.026, 0.056, gold, LIGHT))
  const flowers = model(mat, (p) => bouquet(p, 0.612))
  face.add(wreath, starClip)
  root.add(flowers)
  const love = model(mat, (p) => p.glyph(heart, 0, 0, 0, 0.058, 0.048, 0xff517f, LIGHT))
  love.visible = false
  root.add(love)
  let smile: T.Mesh | undefined, sleepy: T.Mesh | undefined
  function expressionFor(bliss: boolean, asleep: boolean) {
    // Create alternative eyelids once, only for actors that use them. Changing
    // clothes mid-clip must leave the player's own expression intact.
    if (bliss && !smile) {
      smile = model(mat, (p) => expression(p, 'smile', worn!.eyes))
      face.add(smile)
    }
    if (asleep && !sleepy) {
      sleepy = model(mat, (p) => expression(p, 'sleepy', worn!.eyes))
      face.add(sleepy)
    }
    if (smile) smile.visible = bliss
    if (sleepy) sleepy.visible = asleep
    if (attachments.face) attachments.face.visible = !(bliss || asleep)
  }
  let worn: Appearance | undefined,
    held: Slot = null,
    lit = false
  const lamp = model(mat, (p) => heldModel(p, 'lantern'))
  lamp.scale.setScalar(0.798)
  root.add(lamp)
  const lampFirst = lamp.clone()
  lampFirst.scale.setScalar(0.432)
  camera.add(lampFirst)
  const tool = new T.Group(),
    toolFirst = new T.Group()
  root.add(tool)
  camera.add(toolFirst)
  type Layer =
    | 'badge'
    | 'hair'
    | 'face'
    | 'shirt'
    | 'collar'
    | 'waist'
    | 'lap'
    | 'belt'
    | 'head'
    | 'back'
    | 'pin'
    | 'charm'
    | 'shoeL'
    | 'shoeR'
  const attachments: Partial<Record<Layer, T.Mesh>> = {}
  function attach(layer: Layer, joint: T.Object3D, draw?: (p: Part) => void) {
    const previous = attachments[layer]
    if (previous) {
      previous.removeFromParent()
      previous.geometry.dispose()
      delete attachments[layer]
    }
    if (!draw) return
    const mesh = model(mat, draw)
    mesh.name = layer
    attachments[layer] = mesh
    joint.add(mesh)
  }
  let mark: number | undefined
  function applyAppearance(next: AvatarModel, look: Appearance, emblem?: number) {
    if (mark !== emblem) {
      mark = emblem
      attach('badge', limbs[2], emblem === undefined ? undefined : (p) => badge(p, emblem))
    }
    if (shape === next && worn === look) return
    if (shape !== next || !worn) {
      shape = next
      rig = rigFor(shape)
      const { head: scale, width: w, torso, arm, leg } = rig
      face.scale.set(0.864 * scale, 0.875 * scale, 0.878 * scale)
      body.scale.set(1.154 * w, torso, 1.16 * w)
      for (let i = 0; i < 2; i++) {
        const sign = i ? 1 : -1
        limbs[2 * i].scale.set(1.274 * w, arm, 1.233 * w)
        limbs[2 * i].position.x = sign * 0.349 * w
        limbs[2 * i + 1].scale.set(1.231 * w, leg, 1.205 * w)
        limbs[2 * i + 1].position.x = sign * 0.122 * w
      }
      // Keep reach comfortable in first person while preserving sleeve proportions.
      hand.scale.set((0.612 * w) / rig.scale, (0.815 * arm) / (1.015 * rig.scale), (0.628 * w) / rig.scale)
    }
    if (worn === look) return
    if (
      !worn ||
      worn.skin !== look.skin ||
      worn.designs !== look.designs ||
      worn.hair !== look.hair ||
      worn.head !== look.head ||
      worn.back !== look.back ||
      worn.top !== look.top ||
      worn.bottom !== look.bottom ||
      worn.shoes !== look.shoes ||
      worn.socks !== look.socks
    ) {
      paintAtlas(pixels, look)
      textile.needsUpdate = true
    }
    if (worn?.style !== look.style || worn.head !== look.head)
      attach('hair', face, (p) => locks(p, look.style, look.head))
    if (worn?.face !== look.face || worn.eyes !== look.eyes)
      attach('face', face, (p) => expression(p, look.face, look.eyes))
    if (worn?.top !== look.top) attach('shirt', body, (p) => shirtDetails(p, look.top))
    if (worn?.neck !== look.neck)
      attach('collar', body, look.neck === 'none' ? undefined : (p) => collar(p, look.neck))
    const band = look.belt
    if (worn?.belt !== band) attach('belt', body, band === 'none' ? undefined : (p) => belt(p, band))
    if (worn?.shoes !== look.shoes) {
      attach('shoeL', limbs[1], (p) => footwear(p, look.shoes))
      attach('shoeR', limbs[3], (p) => footwear(p, look.shoes))
    }
    const ornament = look.pin
    if (worn?.pin !== ornament)
      attach('pin', face, ornament === 'none' || ornament === 'clip' ? undefined : (p) => pin(p, ornament))
    if (worn?.charm !== look.charm) {
      attach('charm', body, look.charm === 'none' ? undefined : (p) => charm(p, look.charm))
      attachments.charm?.position.set(-0.158, 0.876, 0.218)
    }
    if (worn?.bottom !== look.bottom) {
      attach('waist', body, (p) => waist(p, look.bottom))
      attach('lap', root, isTrouser(look.bottom) ? undefined : skirtLap)
    }
    for (const part of ['head', 'back'] as const) {
      const suit = look[part]
      if (worn?.[part] !== suit)
        attach(
          part,
          part === 'head' ? face : body,
          suit === 'none' ? undefined : (p) => accessory(p, suit, part)
        )
    }
    const wide = look.head === 'nova' || look.head === 'tide'
    const covered = look.head !== 'berry' && look.head !== 'plum' && look.head !== 'none'
    wreath.scale.setScalar(wide ? 1.54 : covered ? 1.32 : 1.14)
    wreath.position.y = wide ? -0.116 : covered ? -0.072 : -0.024
    // Hat brims extend beyond the bangs. A pin attaches below the brim,
    // never at the brim's depth. Only the visor needs a separate front plane.
    const visor = look.head === 'aurora' && !look.crown
    const low =
      look.crown ||
      ['bunny', 'ember', 'tide', 'forest', 'nova', 'sailor', 'citrus', 'aurora'].includes(look.head)
    const y = visor ? 0.203 : look.head === 'aurora' ? 0.047 : low ? 0.098 : 0.151
    const scale = look.head === 'aurora' ? 0.65 : low ? 0.82 : 1
    const depth = visor ? 0.496 : 0.352
    starClip.position.set(-0.2, y, depth)
    starClip.scale.setScalar(scale)
    if (attachments.pin) {
      attachments.pin.position.set(look.head === 'plum' ? -0.196 : 0.196, y, depth)
      attachments.pin.scale.setScalar(scale)
    }
    worn = look
  }
  let lampStyle: Lantern = 'lantern'
  function carry(id: Slot, light = false, style: Lantern = 'lantern') {
    const changed = light !== lit || style !== lampStyle
    if (light && style !== lampStyle) {
      lamp.geometry.dispose()
      lampStyle = style
      lamp.geometry = lampFirst.geometry = model(mat, (p) => heldModel(p, style, true)).geometry
    }
    lit = light
    if (held === id && !(changed && isLantern(id))) return
    held = id
    if (tool.children.length) {
      ;(tool.children[0] as T.Mesh).geometry.dispose()
      tool.clear()
      toolFirst.clear()
    }
    if (!id) return
    const prop = model(mat, (p) => heldModel(p, id, lit && id === style))
    tool.add(prop)
    toolFirst.add(prop.clone())
  }
  return {
    root,
    get posed() {
      return posed
    },
    uniforms: mat.uniforms,
    dispose() {
      const shapes = new Set<T.BufferGeometry>()
      for (const part of [root, hand, wandFirst, lampFirst, toolFirst]) {
        part.removeFromParent()
        part.traverse((child) => {
          if (child instanceof T.Mesh) shapes.add(child.geometry)
        })
      }
      for (const shape of shapes) shape.dispose()
      textile.dispose()
      mat.dispose()
    },
    hand,
    wreath,
    starClip,
    flowers,
    wand,
    wandFirst,
    applyAppearance,
    carry,
    tool,
    toolFirst,
    rightArm: limbs[0],
    leftArm: limbs[2],
    lamp,
    lampFirst,
    update(
      dt: number,
      t: number,
      walk: number,
      air: boolean,
      seated: boolean,
      first: boolean,
      aspect: number,
      balloonIndex: number,
      remaining: number,
      wave: number,
      reduced: boolean,
      crouch = 0,
      strike = 0,
      seat?: Action,
      clip?: Clip,
      now = 0
    ) {
      const rest = resting(seat?.id)
      const f = seated ? 0 : progress(clip, now)
      posed = rest || !!f
      const kind = clip?.kind
      const lively = !seated && f > 0.16 && f < 0.86
      if (worn)
        expressionFor(
          lively && (kind === 'laugh' || kind === 'soar' || kind === 'cheer' || kind === 'heart'),
          rest || (lively && (kind === 'kowtow' || kind === 'shy'))
        )
      if (rest) seated = false
      love.visible = false
      root.rotation.x = root.rotation.z = 0
      const ease = (x: number) => {
        const n = Math.min(1, Math.max(0, x))
        return n * n * (3 - 2 * n)
      }
      // Dip into takeoff, follow a short arc, and soften the landing using the
      // existing crouch joints. The feet stay planted during both dips.
      const bouncing = clip?.kind === 'soar' && f > 0
      const jump = Math.min(1, Math.max(0, (f - 0.184) / 0.528))
      const lift = bouncing ? 4 * jump * (1 - jump) : 0
      if (bouncing) {
        const preload = ease(f / 0.115) * ease((0.184 - f) / 0.069)
        const settle = ease((f - 0.712) / 0.079) * ease((1 - f) / 0.209)
        crouch = Math.max(crouch, (reduced ? 0.22 : 0.54) * (preload + settle * 0.85))
      }
      const spark = remaining > 0
      phase += (dt * walk * 2.91) / rig.leg
      const stride = air ? 0.23 : Math.sin(phase) * Math.min(0.69, walk * 0.129)
      const bob = reduced ? 0 : Math.abs(stride) * 0.089 * rig.leg
      root.visible = !first
      hand.visible = first
      const arc = Math.sin(Math.PI * strike),
        cross = Math.sin(Math.PI * 2 * strike)
      const lean = crouch * 0.542
      const squat = 0.276 * rig.leg * crouch
      const down = rig.drop * crouch
      const hip = shape.hip + bob - squat
      const pivot = 0.67 * rig.torso
      face.rotation.y = Math.sin(t * 1.73) * 0.029 - 0.083 * arc
      face.position.y = shape.headY + bob + (reduced ? 0 : 0.009 * Math.sin(t * 2.42)) - down
      face.position.z = 0.193 * crouch * rig.scale
      face.rotation.z = 0
      face.rotation.x = 0.108 * crouch
      if (attachments.charm) attachments.charm.rotation.z = reduced ? 0 : stride * 0.26
      body.rotation.x = lean
      body.rotation.y = 0.241 * arc
      body.position.set(0, hip - pivot * Math.cos(lean), -0.122 * crouch * rig.scale - pivot * Math.sin(lean))
      // When sitting, the front fold follows the thighs, not the vertical torso.
      const lap = attachments.lap
      if (lap) {
        lap.visible = seated
        if (seated) {
          lap.position.set(0, hip, 0)
          lap.scale.set(1.154 * rig.width, rig.leg, 1.16 * rig.width)
          lap.rotation.x = -1.381
        }
      }
      flowers.position.set(-0.421 * rig.width, hip + 0.276 * rig.scale, 0.39 * rig.width + 0.163 * crouch)
      for (let i = 0; i < 2; i++) {
        const sign = i ? 1 : -1,
          arm = limbs[i * 2],
          leg = limbs[i * 2 + 1]
        arm.rotation.y = 0
        arm.rotation.x = sign * stride + (seated ? -0.463 : 0)
        arm.rotation.z = sign * (0.069 + 0.028 * Math.cos(t * 2.831) + (seated ? 0.055 : 0))
        arm.position.y = shape.shoulder + bob - down * 0.817
        arm.position.z = 0.174 * crouch * rig.scale
        leg.rotation.x = seated ? -1.381 : -sign * stride * (1 - 0.52 * crouch) - 0.595 * crouch
        leg.scale.y = rig.leg * (1 - 0.271 * crouch)
        leg.position.y = hip
        leg.position.z = -0.122 * crouch * rig.scale
      }
      if (flowers.visible) limbs[0].rotation.x = -0.764
      if (wave > 0) {
        limbs[0].rotation.x = -1.288 * wave
        limbs[0].rotation.z = -0.28 * wave
      }
      const sway = reduced ? 0 : bob
      const arm = limbs[0]
      const offer = !spark && isJourneyItem(held)
      if (held || spark) {
        arm.rotation.x = (offer ? -1.281 : -1.154) + 0.094 * stride
        // Swing the right wrist clear of the hair in the chase camera.
        arm.rotation.z -= spark ? 0.439 : offer ? 0.49 : 0.248
      }
      arm.rotation.x = arm.rotation.x * (1 - arc) - arc * 1.679 - 0.322 * cross
      arm.rotation.y = arc * 0.367
      arm.rotation.z -= 0.241 * arc
      const hx = Math.min(0.42, aspect * 0.18)
      // Offer a souvenir forward. The full sideways punching arc would
      // take it past the left edge of a portrait view.
      const swing = offer ? 0.286 * arc : arc
      hand.position.set(hx - 0.147 * swing, -0.367 + sway * 0.17 + 0.069 * swing, -0.074 - 0.146 * arc)
      hand.rotation.set(
        1.881 + sway * 0.42 + wave * 0.261 - 0.209 * swing + (offer ? 0.028 : 0.158) * cross,
        -0.303 + 0.466 * swing,
        0.074 - 0.401 * swing
      )
      tool.visible = !!held && !first && !spark
      toolFirst.visible = !!held && first && !spark
      if (held) {
        tool.position
          .set(0, (-0.567 * rig.arm) / 1.015, 0.069 * rig.width)
          .applyEuler(arm.rotation)
          .add(arm.position)
        tool.rotation.set(-0.262 - 0.632 * arc, 0.21 * arc, 0.153 - 0.137 * arc)
        if (offer && first) {
          // Keep the grip inside the frustum even with short arms, long
          // legs or a wide screen. Move the whole sleeve with the hand.
          const reach = hand.scale.y - 0.815
          hand.position.x -= Math.min(0.062, Math.max(0, (aspect - 1) * 0.055))
          hand.position.y += Math.min(0.019, Math.max(0, (aspect - 1) * 0.031)) - reach * 0.177
          hand.position.z += reach * 0.53 - 0.071
        }
        toolFirst.position
          .set(0, -0.553, 0.046)
          .multiply(hand.scale)
          .applyEuler(hand.rotation)
          .add(hand.position)
        toolFirst.rotation.set(-0.328 - 0.691 * arc, -0.147 + arc * 0.41, -0.154 + arc * 0.22)
        toolFirst.scale.setScalar(isRocket(held) ? 0.492 : 0.62)
        if (isDisplay(held)) toolFirst.scale.setScalar(0.53)
        if (offer) {
          // Tilt the keepsake towards the eyes while its grip stays on the
          // wrist. Leave the centre of the view clear for aiming a charm.
          tool.rotation.set(-0.14 - 0.45 * arc, -0.31 + 0.43 * arc, 0.115 - 0.14 * arc)
          toolFirst.position.x -= 0.026
          toolFirst.position.y += 0.04
          toolFirst.position.z -= 0.024
          toolFirst.rotation.set(-0.157 - 0.23 * arc, -0.31 + 0.16 * arc, 0.066 - 0.19 * arc)
          toolFirst.scale.setScalar(Math.min(0.557, aspect * 0.983, 0.365 + 0.109 * aspect))
        } else if (isTrinket(held)) {
          const twist = (held === 'drum' ? 1.07 : 0.66) * Math.sin(6 * Math.PI * arc) * arc
          tool.rotation.y += twist
          toolFirst.rotation.y += twist
          toolFirst.rotation.x = -0.22 - 0.193 * arc
        } else if (isWand(held)) {
          toolFirst.rotation.set(-0.37 - 0.59 * arc, -0.29, -0.21 + 0.23 * arc)
          toolFirst.scale.setScalar(0.48)
        } else if (isLauncher(held)) {
          // The local +Y axis is the muzzle. Keep it on the same side as
          // the throwing hand in the world and in the first-person view.
          tool.rotation.set(1.36 - 0.16 * arc, 0.034, -0.07)
          toolFirst.position.x -= 0.032
          toolFirst.position.y += 0.022
          toolFirst.rotation.set(-1.31 + 0.18 * arc, 0.241, -0.13)
        }
        if (held === 'camera') {
          tool.rotation.set(-0.04 - 0.4 * arc, 0, 0)
          toolFirst.position.x -= 0.043
          toolFirst.position.y += 0.073
          toolFirst.position.z -= 0.041
          toolFirst.scale.setScalar(0.513)
          toolFirst.rotation.set(-0.184 - 0.36 * arc, Math.PI + 0.277, 0.047 + arc * 0.15)
        }
      }
      balloons.forEach((b, i) => {
        b.visible = balloonIndex === i
        b.position.set(
          0.91 * rig.width + 0.05 * Math.sin(t),
          2.366 + shape.shoulder - 1.244 + 0.066 * Math.sin(t * 2),
          0.157
        )
        b.rotation.z = -0.265
      })
      if (balloonIndex >= 0) limbs[2].rotation.z = 0.294
      // A lit lantern can stay in the free hand while using a map,
      // snowball or bell. Its light follows the physical handle.
      const left = lit && (held !== lampStyle || spark)
      lamp.visible = left && !first
      lampFirst.visible = left && first
      if (left) {
        limbs[2].rotation.x = -0.68 - 0.083 * stride
        limbs[2].rotation.z = 0.284
        lamp.position
          .set(0, (-0.625 * rig.arm) / 1.015, 0.066 * rig.width)
          .applyEuler(limbs[2].rotation)
          .add(limbs[2].position)
        lamp.rotation.z = 0.186 * stride
        lamp.rotation.y = lampStyle === 'koi' && !reduced ? 0.18 * Math.sin(t * 3.4) : 0
        lampFirst.position.set(-hx, -0.194 + sway * 0.26, -0.486)
        lampFirst.rotation.y = 0.462
        lampFirst.rotation.z = 0.122 * stride
      }
      wand.visible = spark && !first
      wandFirst.visible = spark && first
      if (spark) {
        wand.position
          .set(0, (-0.561 * rig.arm) / 1.015, 0.047 * rig.width)
          .applyEuler(arm.rotation)
          .add(arm.position)
        wand.geometry.instanceCount = wireCount - spentSegments(remaining)
        wand.rotation.z = 0.472 + (reduced ? 0 : 0.145 * Math.sin(t * 5.27) - 0.71 * arc)
        wand.rotation.x = -0.47 * arc
        wandFirst.position
          .set(0, -0.553, 0.046)
          .multiply(hand.scale)
          .applyEuler(hand.rotation)
          .add(hand.position)
        wandFirst.rotation.z = 0.312 + (reduced ? 0 : 0.056 * Math.sin(t * 4.37) + 0.639 * arc)
        wandFirst.scale.setScalar(0.601)
        wandFirst.rotation.x = -0.69 * arc
      }
      if (!posed) return
      tool.visible =
        toolFirst.visible =
        lamp.visible =
        lampFirst.visible =
        wand.visible =
        wandFirst.visible =
          false
      for (const b of balloons) b.visible = false
      flowers.visible = false
      // Physics and the camera use the seat centre. Put the soles half a body
      // length towards the foot of the bed and rotate about the local side axis.
      if (rest && seat) {
        const slope = seat.id.startsWith('benchLounger') ? 0.128 : 0
        const d = shape.height * 0.51 * Math.cos(slope)
        root.position.set(
          seat.x + Math.sin(seat.angle) * d,
          seat.y + 0.306 * rig.width,
          seat.z + Math.cos(seat.angle) * d
        )
        root.rotation.set(-Math.PI / 2 + slope, seat.angle, 0, 'YXZ')
        face.rotation.x = 0.07
        face.rotation.y = 0.11
        for (let i = 0; i < 2; i++) {
          limbs[i * 2].rotation.set(-0.193, 0, (i ? 1 : -1) * 0.075)
          limbs[i * 2 + 1].rotation.x = -0.047
        }
        return
      }
      const a = ease(f / 0.22) * ease((1 - f) / 0.24)
      const beat = Math.sin(f * Math.PI * 6)
      const giggle = reduced ? 0.2 : Math.sin(Math.PI * 14 * f)
      const kneel = ease(f / 0.221) * ease((1 - f) / 0.239)
      const fold = ease((f - 0.18) / 0.224) * ease((0.8 - f) / 0.212)
      const jab = ease((f - 0.242) / 0.127) * ease((0.702 - f) / 0.292)
      // Visual gestures never displace the movement hull or rotate the player's view.
      const tilt = (pitch: number) => {
        root.rotation.x = pitch
        root.position.y += shape.hip * (1 - Math.cos(pitch))
        root.position.x -= Math.sin(root.rotation.y) * shape.hip * Math.sin(pitch)
        root.position.z -= Math.cos(root.rotation.y) * shape.hip * Math.sin(pitch)
      }
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1
        const sleeve = limbs[2 * i]
        sleeve.rotation.set(sleeve.rotation.x * (1 - a), 0, sleeve.rotation.z * (1 - a))
        switch (kind) {
          case 'wave':
            if (!i) {
              sleeve.rotation.x -= 0.55 * a
              sleeve.rotation.z -= (2.54 + 0.29 * beat) * a
            }
            break
          case 'spin':
            sleeve.rotation.z += side * 1.34 * a
            limbs[2 * i + 1].rotation.x += side * 0.31 * a
            break
          case 'soar':
            // One arm leads the wave, the opposite heel kicks back.
            sleeve.rotation.x += 0.56 * a - (i ? 0.36 : 1.09) * lift
            sleeve.rotation.z +=
              side * (i ? 1.27 : 2.51 + 0.25 * beat) * ease((f - 0.095) / 0.214) * ease((0.953 - f) / 0.265)
            limbs[2 * i + 1].rotation.x += (i ? 1.01 : -0.4) * lift
            break
          case 'heart':
            sleeve.rotation.x -= 1.46 * a
            sleeve.rotation.z -= side * 0.274 * a
            break
          case 'laugh':
            sleeve.rotation.x -= (0.783 + 0.067 * giggle) * a
            sleeve.rotation.z -= side * 0.477 * a
            break
          case 'kowtow':
            // Shins fold back first. Counter-rotate the hips as the shoulders
            // descend, keeping both shins parallel to the floor at full bow.
            limbs[2 * i + 1].rotation.x =
              limbs[2 * i + 1].rotation.x * (1 - kneel) + 1.457 * kneel - 1.425 * fold
            sleeve.rotation.x -= (0.671 + 1.985 * fold) * kneel
            sleeve.rotation.z += side * 0.18 * kneel
            break
          case 'punch':
            sleeve.rotation.x += i ? -1.07 * a + 0.67 * jab : 0.405 * a - 1.98 * jab
            sleeve.rotation.y += i ? -0.35 * a : 0.134 * jab
            sleeve.rotation.z += side * 0.165 * (a - jab)
            limbs[2 * i + 1].rotation.x += side * 0.306 * a
            break
          case 'shy':
            sleeve.rotation.x -= 2.024 * a
            sleeve.rotation.z -= side * 0.382 * a
            break
          case 'bow':
            sleeve.rotation.x += 0.54 * a
            limbs[2 * i + 1].rotation.x -= 0.74 * a
            break
          case 'cheer':
            sleeve.rotation.z += side * (2.34 + 0.26 * beat) * a
            break
        }
      }
      if (kind === 'spin') {
        root.rotation.y += reduced ? 0.26 * beat * a : Math.PI * 2 * ease(f)
        root.rotation.z = 0.11 * a
      } else if (kind === 'soar') {
        root.rotation.z = -0.137 * lift
        root.rotation.y += 0.21 * lift
        face.rotation.x -= 0.161 * lift
        face.rotation.z = -0.102 * lift
        root.position.y += lift * (reduced ? 0.13 : 0.81)
      } else if (kind === 'laugh') {
        tilt(a * (0.355 + 0.098 * giggle))
        face.rotation.z = 0.101 * a * beat
        face.rotation.x = -0.15 * a
        body.rotation.y = 0.126 * a * beat
      } else if (kind === 'kowtow') {
        tilt(1.425 * fold)
        root.position.y -= Math.max(0, shape.hip - 0.255 * rig.scale) * kneel
        face.rotation.x = 0.173 * kneel
      } else if (kind === 'punch') {
        root.rotation.y += 0.476 * a - 0.775 * jab
        face.rotation.y -= 0.36 * a - 0.526 * jab
        tilt(0.179 * jab)
      } else if (kind === 'shy') {
        tilt(0.109 * a)
        face.rotation.z = 0.13 * beat * a
        face.rotation.x = 0.123 * a
        face.rotation.y = 0.159 * beat * a
      } else if (kind === 'heart') {
        love.visible = true
        love.position.set(0, shape.shoulder - 0.03 * a, 0.657 * rig.width)
        love.scale.setScalar(a * (reduced ? 1 : 1 + 0.107 * beat))
        face.rotation.z = 0.092 * a
      } else if (kind === 'bow') tilt(0.74 * a)
      else if (kind === 'cheer' && !reduced)
        root.position.y += 0.258 * a * Math.abs(Math.sin(f * Math.PI * 3))
      else if (kind === 'wave') face.rotation.z = -0.124 * a
      if (first) {
        hand.rotation.x += a * (kind === 'soar' ? 1.21 : 0.39) + a * 0.1 * beat
        if (kind === 'punch') hand.position.z -= 0.457 * jab
      }
    },
  }
}

const villagers = [
  { x: -7.832, z: 1.674, hat: 0x61a2cd, coat: 0x4895b7, id: 'rabbit', name: '棉糖', rabbit: true },
  { x: 12.172, z: -10.576, hat: 0xee667c, coat: 0xcc5059, id: 'bear', name: '栗子', rabbit: false },
]

export function registerResidents(b: Build) {
  for (const { x, z, id, name } of villagers) {
    b.root.block(x, z, 0.719, 0.627, 1.562)
    b.root.action(id, '和' + name + '聊聊', x, 1.19, z, 2.32)
  }
}
export function residents(scene: T.Scene, u: Uniforms) {
  const mat = blockMaterial(u, true)
  const fox = new T.Group()
  const foxHead = model(mat, (p) => {
    p.box(0, 0, 0, 0.566, 0.375, 0.392, 0xff8aa5, SOFT)
    p.box(0, -0.098, 0.17, 0.435, 0.155, 0.169, cream, SOFT)
    p.box(0, -0.106, 0.262, 0.19, 0.105, 0.064, ivory)
    p.cube(0, -0.063, 0.303, 0.047, 0x603242)
    for (const i of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const x = i * (0.196 + 0.019 * j),
          y = 0.213 + j * 0.058,
          w = 0.187 - j * 0.042,
          depth = 0.142 - 0.012 * j
        p.box(x, y, 0, w, 0.061, depth, rose, SOFT)
        if (j < 3) p.box(x, y, depth / 2 + 0.003, w * 0.639, 0.059, 0.016, cream)
      }
      p.glyph(['.###.', '#...#'], i * 0.132, -0.031, 0.264, 0.022, 0.023, 0x54213a)
      p.box(i * 0.29, -0.088, 0.034, 0.115, 0.081, 0.316, hair)
    }
    p.glyph(heart, 0.207, 0.171, 0.211, 0.021, 0.043, red)
    p.glyph(['.####.', '##..##', '#...##', '...##.', '..##..'], 0, 0.298, -0.107, 0.047, 0.071, hair)
  })
  foxHead.position.set(-0.17, 0.453, 0.011)
  const curl = model(mat, (p) => {
    p.box(0.073, 0.215, -0.181, 0.706, 0.352, 0.529, fringe, SOFT)
    for (const i of [-1, 1]) p.box(-0.322 + i * 0.129, 0.095, 0.29, 0.204, 0.16, 0.285, hair, SOFT)
    for (let j = 0; j < 10; j++) {
      const a = j * 0.272 - 0.317
      const s = 0.342 - 0.008 * Math.abs(j - 4)
      p.box(
        0.115 + 0.42 * Math.cos(a),
        0.167 + 0.051 * Math.sin(a),
        0.011 + 0.334 * Math.sin(a),
        0.171,
        s,
        s,
        j < 7 ? hair : cream,
        SOFT,
        -a
      )
    }
  })
  fox.add(foxHead, curl)
  fox.scale.setScalar(0.612)
  fox.position.set(-1.204, FLOOR + 0.071, HOUSE_Z - 4.493)
  scene.add(fox)

  const folk = villagers.map(({ x, z, hat, coat, rabbit }) => {
    const group = new T.Group()
    const fur = rabbit ? cream : 0xc58855
    const face = model(mat, (p) => {
      p.box(0, 0, 0, 0.654, 0.539, 0.569, fur, SOFT)
      p.box(0, 0.241, 0, 0.696, 0.13, 0.616, hat, SOFT)
      p.box(0, 0.332, 0, 0.593, 0.115, 0.53, coat, SOFT)
      p.cube(0, 0.42, 0, 0.155, ivory)
      for (const i of [-1, 1]) {
        if (rabbit) {
          p.box(i * 0.21, 0.54, 0, 0.152, 0.411, 0.157, cream, SOFT)
          p.box(i * 0.21, 0.559, 0.084, 0.079, 0.247, 0.022, pink, SOFT)
        } else {
          p.box(i * 0.321, 0.218, -0.194, 0.178, 0.207, 0.208, fur, SOFT)
          p.cube(i * 0.321, 0.218, -0.079, 0.094, 0x7f473f)
        }
        p.box(i * 0.148, 0.012, 0.296, 0.063, 0.086, 0.037, 0x3d2936, SOFT)
        p.cube(i * 0.148, 0.036, 0.318, 0.017, ivory)
        p.box(i * 0.209, -0.085, 0.298, 0.103, 0.042, 0.023, pink, SOFT)
      }
      p.box(0, -0.103, 0.302, 0.188, 0.14, 0.069, ivory)
      p.box(0, -0.059, 0.348, 0.082, 0.056, 0.029, rabbit ? pink : 0x583235)
    })
    const torso = model(mat, (p) => {
      p.box(0, 0.612, 0, 0.525, 0.601, 0.392, coat, SOFT)
      p.box(0, 0.873, 0, 0.597, 0.151, 0.482, rabbit ? 0xff829e : gold)
      p.box(0.166, 0.726, 0.247, 0.144, 0.287, 0.071, rabbit ? pink : gold)
      for (let j = 0; j < 3; j++) p.cube(0, 0.44 + j * 0.127, 0.198, 0.061, gold)
      for (const i of [-1, 1]) {
        p.box(i * 0.149, 0.175, 0, 0.214, 0.29, 0.233, 0x593950)
        p.box(i * 0.149, 0.085, 0.041, 0.248, 0.17, 0.354, 0x764734)
        p.box(i * 0.334, 0.643, 0, 0.174, 0.386, 0.264, hat)
        p.cube(i * 0.334, 0.422, 0, 0.188, fur)
      }
      if (rabbit) {
        p.box(-0.267, 0.547, 0.219, 0.241, 0.192, 0.074, ivory)
        p.glyph(heart, -0.267, 0.548, 0.26, 0.014, 0.02, red)
      }
    })
    face.position.y = 1.211
    group.add(face, torso)
    scene.add(group)
    group.position.set(x, 0, z)
    return { group, face, x, z }
  })
  return (t: number, x: number, z: number, pet: number) => {
    foxHead.rotation.z = 0.221 + Math.sin(t * 4.475) * pet * 0.163
    foxHead.position.y = 0.456 + Math.sin(t * 2.345) * 0.014 + pet * 0.166
    curl.scale.y = 1 + 0.026 * Math.cos(t * 2.345)
    for (const npc of folk) {
      const dx = x - npc.x,
        dz = z - npc.z
      const target = Math.hypot(dx, dz) < 5 ? Math.atan2(dx, dz) : npc.x < 0 ? 1.065 : -0.91
      const yaw = npc.group.rotation.y
      npc.group.rotation.y += Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)) * 0.1
      npc.face.rotation.z = Math.sin(t * 1.732 + npc.z) * 0.056
      npc.face.position.y = 1.211 + Math.sin(t * 2.81 + npc.x) * 0.019
    }
  }
}
