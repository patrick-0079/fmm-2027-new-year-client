import { slotsFor, type Seat } from './core/seats.ts'
import { Timeline } from './core/timeline.ts'
import * as T from 'three'
import { Build, batch, type Action } from './blocks.ts'
import { BloomGardens } from './bloom-gardens.ts'
import { Motion } from './district.ts'
import { camp, hearth } from './camp.ts'
import { color3, halos, type Brick, type Uniforms, tint } from './lighting.ts'
import { clamp, seeded, smooth, type Box } from './rules.ts'
import { CAMP, SIDE, grow, catalog, meadowHeight, LAMB, FACE, ROCK, SHELL, type Specimen } from './wild.ts'
import { grassBatch, grassMaterial, fieldMaterial } from './meadow-material.ts'

type Animal = { shape: T.Mesh; face?: T.Mesh; point: Specimen; key: string; action?: Action; box?: Box }
type Tile = {
  group: T.Group
  cx: number
  cz: number
  terrain: T.Mesh<T.InstancedBufferGeometry>
  grass: T.Mesh<T.InstancedBufferGeometry>
  counts: number[]
  guests: Animal[]
  scenery: Specimen[]
  wreath?: Specimen
  sprigs: number
}

function paintKit(kit: Brick[], into: Brick[], item: Specimen, far = false) {
  const s = item.scale,
    c = Math.cos(item.rotation),
    a = Math.sin(item.rotation)
  for (const b of kit) {
    const height = b.y * s
    const blossom = item.kind < 7
    if (far && b.kind === 10) continue
    into.push({
      x: item.x + (b.x * c + b.z * a) * s,
      y: item.y + height,
      z: item.z + (b.z * c - b.x * a) * s,
      w: b.w * s,
      h: b.h * s,
      d: b.d * s,
      angle: item.rotation + b.angle,
      color: b.color,
      kind: blossom ? 20 + height : b.kind,
    })
  }
}

// Chunks are identified by stable integers. All GPU positions, collisions
// and animations stay within a few dozen metres of the moving origin.
export class Meadow {
  readonly scene = new T.Scene()
  readonly build = new Build()
  readonly motion: Motion
  readonly tiles = new Map<string, Tile>()
  private models: T.Mesh[]
  private field: T.ShaderMaterial
  private grasses: T.ShaderMaterial
  private u: Uniforms
  private kit: Brick[][]
  private cx = Infinity
  private cz = Infinity
  private radius = -1
  seed: number
  ox = 0
  oz = 0
  revision = 0
  private gardens: BloomGardens
  private shelter = new Build()
  private seats = new Map<string, Seat>()
  seat(key: string) {
    const seat = this.seats.get(key)
    if (seat) return { ...seat, x: seat.x - this.ox, z: seat.z - this.oz }
  }
  private campsite = new T.Scene()
  private campMotion: Motion

  constructor(u: Uniforms, bricks: Brick[], seed: number, timeline = new Timeline()) {
    this.motion = new Motion(this.build, this.scene, timeline)
    this.campMotion = new Motion(this.shelter, this.campsite, timeline)
    this.u = u
    this.seed = seed
    this.kit = catalog(bricks)
    this.field = fieldMaterial(u)
    this.grasses = grassMaterial(u)
    this.models = this.kit.map((k) => (k.length ? batch(k, this.field) : new T.Mesh()))
    const fixed = this.shelter
    fixed.skipGeometry = true
    camp(this.campMotion, fixed.root.at(hearth.x, 0, hearth.z))
    this.campMotion.init(u)
    const model = this.models[CAMP]
    model.position.set(hearth.x, 0, hearth.z)
    this.campsite.add(model, halos(fixed.flares, u))
    this.gardens = new BloomGardens(u, this.field, timeline, seed)
    // Keep all seats in world coordinates, even when their tiles are not
    // streamed. The local origin is applied only when looking up a key.
    for (const q of [...fixed.actions, ...this.gardens.actions].flatMap(slotsFor)) this.seats.set(q.key, q)
    this.gardens.group.add(this.campsite)
    this.scene.add(this.gardens.group)
    this.scene.visible = false
  }
  guestModel(id: number) {
    return this.models[id].clone()
  }
  floor(x: number, z: number) {
    return meadowHeight(this.ox + x, this.oz + z, this.seed)
  }
  private tile(cx: number, cz: number) {
    const data = grow(cx, cz, this.seed)
    const group = new T.Group()
    const ground = new Build(),
      q = ground.root
    const roots: number[] = [],
      blades: number[] = []
    const rnd = seeded(data.seed ^ 6327)
    for (const c of data.cells) {
      const { x, y, z, grasses, frost } = c
      // Every cell carries snow. Over long grass, the last green of the
      // season shows through in cooler, thinner patches.
      const base = frost < 0.192 ? 0xafc9bf : frost < 0.37 ? 0xc4d6d6 : 0xe4e9ff
      q.box(x + 0.5, y - 0.238, z + 0.5, 1, 0.476, 1, tint(base, 0.935 + 0.067 * rnd()), 23)
      for (let i = 0; i < grasses; i++) {
        const w = (0.245 + rnd() * 0.511) * (1.22 - frost * 0.619)
        const tone = [0x618d79, 0x78a289, 0x80b099, 0x73a7a3, 0x98b29b, 0xadc68a][Math.floor(rnd() * 6)]
        const [r, g, b] = color3(tone)
        const cold = frost * 0.246
        roots.push(x + rnd(), y - 0.028, z + rnd(), w)
        blades.push(r + cold, g + cold, b + cold, rnd() * Math.PI)
      }
    }
    // Spatially shuffle before taking shorter instance prefixes, so
    // reduced density never makes empty stripes at a chunk boundary.
    const shuffle = seeded(data.seed ^ 24611)
    function mix(arr: number[], i: number, j: number) {
      for (let k = 0; k < 4; k++) {
        const v = arr[i * 4 + k]
        arr[i * 4 + k] = arr[j * 4 + k]
        arr[j * 4 + k] = v
      }
    }
    for (let i = roots.length / 4 - 1; i > 0; i--) {
      const j = Math.floor(shuffle() * (i + 1))
      mix(roots, i, j)
      mix(blades, i, j)
    }
    const flowers = data.flowers
    for (let i = flowers.length - 1; i > 0; i--) {
      const j = Math.floor(shuffle() * (i + 1))
      const tmp = flowers[j]
      flowers[j] = flowers[i]
      flowers[i] = tmp
    }
    if (data.wreath) {
      const ring = data.wreath
      q.box(ring.x, ring.y + 0.031, ring.z, 0.33, 0.089, 0.359, 0x96afb0, 1)
      q.glyph(
        ['...#...', '..###..', '#######', '..###..', '...#...'],
        ring.x,
        ring.y + 0.62,
        ring.z,
        0.049,
        0.062,
        0xffdf96,
        7
      )
    }
    const scenery = data.guests.filter((g) => g.kind === ROCK || g.kind === SHELL)
    for (const g of scenery) paintKit(this.kit[g.kind], ground.bricks, g)
    const counts = [ground.bricks.length]
    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i]
      paintKit(this.kit[f.kind], ground.bricks, f)
      if (i === Math.floor(flowers.length * 0.49)) counts.push(ground.bricks.length)
    }
    counts.push(ground.bricks.length)
    const terrain = batch(ground.bricks, this.field),
      grass = grassBatch(roots, blades, this.grasses)
    group.add(terrain, grass)
    const guests: Animal[] = []
    for (const g of data.guests) {
      if (g.kind === ROCK || g.kind === SHELL) continue
      const key = (g.kind === LAMB ? 'lamb' : 'jelly') + cx + '_' + cz + '_' + guests.length
      const body = this.models[g.kind].clone()
      body.position.set(g.x, g.y, g.z)
      body.scale.setScalar(g.scale)
      body.rotation.y = g.rotation
      let face: T.Mesh | undefined
      if (g.kind === LAMB) {
        face = this.models[FACE].clone()
        face.position.set(0, 0.864, 0.516)
        body.add(face)
      }
      group.add(body)
      guests.push({ shape: body, face, point: g, key })
    }
    this.scene.add(group)
    const tile: Tile = {
      cx,
      cz,
      group,
      grass,
      terrain,
      guests,
      scenery,
      counts,
      wreath: data.wreath,
      sprigs: roots.length / 4,
    }
    return tile
  }
  private remove(tile: Tile) {
    this.scene.remove(tile.group)
    tile.terrain.geometry.dispose()
    tile.grass.geometry.dispose()
    for (const g of tile.guests) this.motion.timeline.forget(g.key)
  }
  releaseGraphics() {
    for (const model of this.models) model.geometry.dispose()
  }
  clear() {
    for (const tile of this.tiles.values()) this.remove(tile)
    this.tiles.clear()
    this.build.actions.length = this.build.blocks.length = 0
    this.cx = this.cz = Infinity
    this.ox = this.oz = 0
    this.revision++
  }
  private link(tile: Tile) {
    const p = this.build.root.at(tile.cx * SIDE - this.ox, 0, tile.cz * SIDE - this.oz)
    tile.group.position.set(p.x, 0, p.z)
    const r = tile.wreath
    if (r) {
      p.action('wreath', '编一顶七色花环', r.x, r.y + 0.561, r.z, 1.824)
      p.at(r.x, r.y, r.z).block(0, 0, 0.33, 0.359, 0.075, 0, false)
    }
    for (const a of tile.scenery) {
      const q = p.at(a.x, a.y, a.z, a.rotation),
        s = a.scale
      if (a.kind === ROCK) {
        q.block(0, 0, 0.645 * s, 0.645 * s, 0.439 * s, -0.08 * s)
        q.block(0.357 * s, 0.212 * s, 0.383 * s, 0.393 * s, 0.193 * s, -0.02 * s)
      } else {
        q.block(0, 0, 1.277, 0.966, 0.649, -0.13)
        q.block(0, 0.056, 0.782, 0.454, 1.354, 0.648)
        q.action('echo', '听听石堆里的回声', 0, 0.927, 0, 2.215)
      }
    }
    for (const g of tile.guests) {
      const { x, y, z, rotation, scale } = g.point
      const q = p.at(x, y, z, rotation)
      if (g.point.kind === LAMB) {
        q.action(g.key, '给小羊顺毛', 0, 0.825, 0, 1.895)
        q.block(0, -0.039 * scale, 0.876 * scale, 1.256 * scale, 1.181 * scale)
        q.block(0, 0.568 * scale, 0.765 * scale, 0.542 * scale, 1.231 * scale, 0.456 * scale)
      } else {
        q.action(g.key, '轻触发光的水母', 0, 1.34, 0, 2.16)
        q.block(0, 0, 0.81 * scale, 0.742 * scale, 1.93, 1.37)
        g.box = this.build.blocks.at(-1)
      }
      g.action = this.build.actions.at(-1)
    }
  }
  stream(p: T.Vector3, low = false) {
    const cx = Math.floor((p.x + this.ox) / SIDE),
      cz = Math.floor((p.z + this.oz) / SIDE)
    const r = low ? 2 : 3
    if (cx === this.cx && cz === this.cz && r === this.radius) return
    this.cx = cx
    this.cz = cz
    this.radius = r
    if (Math.abs(p.x) > SIDE * 4 || Math.abs(p.z) > SIDE * 4) {
      const x = cx * SIDE,
        z = cz * SIDE
      p.x -= x - this.ox
      p.z -= z - this.oz
      this.ox = x
      this.oz = z
    }
    this.u.uShift.value.set(this.ox % 23552, this.oz % 23552)
    this.u.uReach.value = low ? 26 : 41
    for (const [id, tile] of this.tiles) {
      if (Math.abs(tile.cx - cx) > r || Math.abs(tile.cz - cz) > r) {
        this.remove(tile)
        this.tiles.delete(id)
      }
    }
    this.build.blocks.length = 0
    this.build.actions.length = 0
    this.gardens.link(this.build, this.ox, this.oz, (cx + 0.5) * SIDE, (cz + 0.5) * SIDE)
    this.u.uCamp.value.set(hearth.x - this.ox, 1, hearth.z - this.oz)
    if (Math.abs(cx) <= r + 1 && Math.abs(cz) <= r + 1) {
      for (const a of this.shelter.actions)
        this.build.actions.push({ ...a, x: a.x - this.ox, z: a.z - this.oz })
      for (const b of this.shelter.blocks)
        this.build.blocks.push({ ...b, x: b.x - this.ox, z: b.z - this.oz })
    }
    for (let i = cx - r; i <= cx + r; i++)
      for (let j = cz - r; j <= cz + r; j++) {
        const key = i + ',' + j
        let t = this.tiles.get(key)
        if (!t) {
          t = this.tile(i, j)
          this.tiles.set(key, t)
        }
        this.link(t)
      }
    this.revision++
  }
  update(p: T.Vector3, t: number, dt: number, hour: number, day: number, slow: boolean) {
    this.motion.update(t, dt, p.x, p.z, hour, day, slow)
    this.gardens.update(p.x + this.ox, p.z + this.oz, t, dt, hour, day, slow, this.u.uReach.value)
    const c = this.u.uCamp.value
    this.campsite.visible = Math.hypot(c.x - p.x, c.z - p.z) < this.u.uReach.value + 5
    const f = slow ? 0 : t
    if (this.campsite.visible) {
      this.campMotion.update(t, dt, p.x + this.ox, p.z + this.oz, hour, day, slow)
      c.y =
        (this.motion.state.count('camp') % 2 ? 0.52 : 1) *
        (0.965 + 0.066 * Math.sin(f * 7.15) + 0.041 * Math.sin(f * 2.87))
    }
    for (const tile of this.tiles.values()) {
      const { x, z } = tile.group.position
      const dx = p.x - x,
        dz = p.z - z,
        low = this.radius === 2
      const dist = Math.hypot(Math.max(0, Math.abs(dx - 8) - 8), Math.max(0, Math.abs(dz - 8) - 8))
      const d = dist * (low ? 1.56 : 1)
      tile.group.visible = d < 49
      if (!tile.group.visible) continue
      const { counts } = tile
      tile.terrain.geometry.instanceCount = d > 37 ? counts[0] : d > 21 ? counts[1] : counts[2]
      tile.grass.geometry.instanceCount = Math.round(
        tile.sprigs * (low ? 0.735 : 1) * (1 - 0.69 * smooth(13, 36, d))
      )
      for (const { key, point: a, shape, face, action, box } of tile.guests) {
        const age = this.motion.state.age(key)
        const xOffset = dx - a.x,
          zOffset = dz - a.z
        const near = 1 - smooth(1.7, 5.957, Math.hypot(xOffset, zOffset))
        const wave = f + a.phase
        if (face) {
          face.rotation.x = age < 2.89 ? -0.266 : (0.426 + 0.363 * Math.cos(wave * 0.946)) * (1 - near)
          face.rotation.y =
            clamp(
              Math.atan2(
                Math.sin(Math.atan2(xOffset, zOffset) - a.rotation),
                Math.cos(Math.atan2(xOffset, zOffset) - a.rotation)
              ),
              -0.73,
              0.73
            ) * near
          face.rotation.z = age < 2.89 ? 0.211 * Math.sin(age * 5.12) : 0
        } else {
          const rise = age < 3.142 ? Math.sin(age) * 1.345 : 0
          shape.position.set(
            a.x + 0.526 * Math.cos(wave * 0.48),
            a.y + 1.59 + 0.341 * Math.sin(wave * 0.945) + rise,
            a.z + 0.542 * Math.sin(wave * 0.614)
          )
          shape.rotation.y = near > 0.06 ? Math.atan2(xOffset, zOffset) : 0.554 * Math.cos(wave * 0.384)
          shape.scale.y = a.scale * (1 + 0.078 * Math.sin(wave * 2.439))
          if (box) {
            // The soft tentacles yield. A drifting bell lifts to clear a
            // passer-by instead of trapping their head against the ground.
            const d = Math.hypot(shape.position.x - dx, shape.position.z - dz)
            const gap = 1 - smooth(0.933, 1.416, d)
            const head = a.y + 2.19
            shape.position.y += Math.max(0, head - shape.position.y) * gap
            box.x = shape.position.x + x
            box.z = shape.position.z + z
            box.hi = shape.position.y + 0.347 * shape.scale.y
            box.lo = shape.position.y - 0.152 * shape.scale.y
            box.c = Math.cos(shape.rotation.y)
            box.s = Math.sin(shape.rotation.y)
          }
          if (action) {
            action.x = shape.position.x + x
            action.z = shape.position.z + z
            action.y = shape.position.y
          }
        }
      }
    }
  }
}
