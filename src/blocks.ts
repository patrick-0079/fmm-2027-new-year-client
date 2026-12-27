import type { Action } from './core/seats.ts'
import { dreamChapter } from './dream-layout.ts'
import { fitFaces } from './fit-faces.ts'
export type { Action } from './core/seats.ts'
import * as T from 'three'
import { type Box, type LandZone, collider, seeded } from './rules.ts'
import {
  type Brick,
  type Lamp,
  type Flare,
  color3,
  halos,
  lightUniforms,
  blockMaterial,
  bake,
  type Baked,
} from './lighting.ts'

export const STONE = 0,
  WOOD = 1,
  BEAM = 2,
  SOFT = 3,
  CHECK = 4,
  GINGHAM = 5,
  SNOW = 6,
  NEON = 7,
  LIGHT = 8,
  STAR = 9,
  LEAF = 10,
  SKIRT = 12,
  CASCADE = 13,
  SPRAY = 14
export const snow = 0xf4f6ff,
  oak = 0xb46a3d,
  walnut = 0x703a29,
  pine = 0x80482a,
  cream = 0xffeacc,
  gold = 0xffb13c,
  pink = 0xff82ab,
  violet = 0xbc8ae4
export const R = Math.PI / 2
export const heart = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']
export const star = ['...#...', '..###..', '#######', '.#####.', '..###..', '.##.##.', '.#...#.']

export class Build {
  skipGeometry = false
  bricks: Brick[] = []
  lights: Lamp[] = []
  flares: Flare[] = []
  blocks: Box[] = []
  actions: Action[] = []
  random = seeded(2027)
  root = new Part(this)
  detail: Chunk[] = []
  finish(scene: T.Scene, zone: LandZone = 'garden', baked?: Baked, compact = false, textureLimit = Infinity) {
    const uniforms = lightUniforms(baked ?? bake(this.bricks, this.lights, zone), zone, compact, textureLimit)
    const material = blockMaterial(uniforms)
    for (const { type, bands } of partition(this.bricks, zone).values()) {
      // Each instance belongs to exactly one buffer, including large buildings
      // and the ground that must remain visible from the sky.
      const list = bands.length === 1 ? bands[0] : bands.flat()
      const mesh = batch(list, material)
      mesh.matrixAutoUpdate = false
      if (zone === 'dream') mesh.userData.pageZ = list[0].z
      if (type === 'floor') mesh.geometry.setIndex(groundFace.clone())
      else {
        mesh.layers.enable(1)
        if (type === 'detail') {
          const counts = [list.length]
          for (let i = limits.length; i > 0; i--) {
            counts.push(counts[counts.length - 1] - (bands[i]?.length ?? 0))
          }
          this.detail.push({ mesh, geometry: mesh.geometry, counts, box: mesh.geometry.boundingBox! })
        }
      }
      scene.add(mesh)
    }
    if (zone === 'dream') {
      for (const i of [1, 2, 3]) {
        const lights = this.flares.filter((f) => dreamChapter(f.z) === i)
        if (!lights.length) continue
        const glow = halos(lights, uniforms)
        glow.userData.pageZ = lights[0].z
        scene.add(glow)
      }
    } else scene.add(halos(this.flares, uniforms))
    this.bricks.length = 0
    return uniforms
  }
}

export class Part {
  c: number
  s: number
  world: Build
  x: number
  y: number
  z: number
  angle: number
  constructor(world: Build, x = 0, y = 0, z = 0, angle = 0) {
    this.world = world
    this.x = x
    this.y = y
    this.z = z
    this.angle = angle
    this.c = Math.cos(angle)
    this.s = Math.sin(angle)
  }
  at(x: number, y: number, z: number, angle = 0) {
    return new Part(
      this.world,
      this.x + x * this.c + z * this.s,
      this.y + y,
      this.z + z * this.c - x * this.s,
      this.angle + angle
    )
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    kind = STONE,
    angle = 0
  ) {
    if (this.world.skipGeometry) return
    this.world.bricks.push({
      x: this.x + x * this.c + z * this.s,
      y: this.y + y,
      z: this.z + z * this.c - x * this.s,
      w,
      h,
      d,
      color,
      kind,
      angle: angle + this.angle,
    })
  }
  cube(x: number, y: number, z: number, l: number, color: number, kind = STONE) {
    this.box(x, y, z, l, l, l, color, kind)
  }
  // Geometry and collision share the same transform even if the mesh comes
  // from a downloaded pack. Use this for isolated solids and walkable slabs.
  solid(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    kind = STONE,
    camera = true
  ) {
    this.box(x, y, z, w, h, d, color, kind)
    return this.block(x, z, w, d, y + h / 2, y - h / 2, camera)
  }
  // Pixel silhouettes are extruded runs, so ornaments also have thickness from the side.
  glyph(
    pattern: string[],
    x: number,
    y: number,
    z: number,
    pixel: number,
    depth: number,
    color: number,
    kind = SOFT
  ) {
    pattern.forEach((row, j) => {
      for (const m of row.matchAll(/#+/g)) {
        const width = m[0].length
        this.box(
          x + (m.index + width / 2 - row.length / 2) * pixel,
          y + ((pattern.length - 1) / 2 - j) * pixel,
          z,
          width * pixel,
          pixel,
          depth,
          color,
          kind
        )
      }
    })
  }
  bar(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    r: number,
    color: number,
    kind = WOOD
  ) {
    const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1)
    const steps = Math.ceil(len / r)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      this.cube(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, z1 + (z2 - z1) * t, r * 1.1, color, kind)
    }
  }
  light(x: number, y: number, z: number, r: number, power: number) {
    const p = this.at(x, y, z)
    this.world.lights.push({ x: p.x, y: p.y, z: p.z, r, power })
  }
  glow(x: number, y: number, z: number, size: number, alpha = 0.45, color = 0xff840d, festoon = false) {
    const p = this.at(x, y, z)
    this.world.flares.push({ x: p.x, y: p.y, z: p.z, size, alpha, color, festoon })
  }
  block(x: number, z: number, w: number, d: number, hi: number, lo = -0.2, camera = true, solid = true) {
    const p = this.at(x, 0, z)
    const box = collider(p.x, p.z, w, d, this.angle, lo + this.y, hi + this.y, camera, solid)
    this.world.blocks.push(box)
    return box
  }
  action(id: string, title: string, x: number, y: number, z: number, range = 2) {
    const p = this.at(x, y, z)
    this.world.actions.push({ id, title, x: p.x, y: p.y, z: p.z, angle: this.angle, range })
  }
  rnd() {
    return this.world.random()
  }
}

const cube = new T.BoxGeometry(1, 1, 1)
const groundFace = new T.BufferAttribute(cube.index!.array.slice(12, 18), 1)
export type Chunk = {
  mesh: T.Mesh<T.InstancedBufferGeometry>
  geometry: T.InstancedBufferGeometry
  counts: number[]
  box: T.Box3
}
const limits = [17 ** 2, 30 ** 2, 43 ** 2, 56 ** 2, 72 ** 2]
export function detailAt(chunks: Chunk[], x: number, z: number, low: boolean, y = 0) {
  const scale = low ? 1.64 : 1
  for (const {
    mesh,
    geometry,
    counts,
    box: { min, max },
  } of chunks) {
    const dx = Math.max(0, x - max.x, min.x - x),
      dz = Math.max(0, z - max.z, min.z - z),
      dy = Math.max(0, y - max.y, min.y - y)
    const d2 = (dx * dx + dy * dy + dz * dz) * scale
    let level = 0
    while (level < limits.length && d2 >= limits[level]) level++
    geometry.instanceCount = counts[level]
    mesh.visible = counts[level] > 0
  }
}
export function batch(bricks: Brick[], material: T.Material) {
  const g = new T.InstancedBufferGeometry()
  // Three releases every attached WebGL buffer when its geometry is
  // disposed. Chunks and clothes have independent lifetimes, so even
  // their small base-cube attributes need independent buffer identities.
  g.index = cube.index!.clone()
  for (const attr of ['position', 'normal', 'uv']) g.setAttribute(attr, cube.attributes[attr].clone())
  const count = bricks.length
  const offset = new Float32Array(count * 4),
    extent = new Float32Array(count * 4),
    paint = new Float32Array(count * 4)
  const bounds = new T.Box3(),
    pt = new T.Vector3()
  bricks.forEach(({ x, y, z, w, h, d, angle, color, kind }, i) => {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    offset.set([x, y, z, c], 4 * i)
    extent.set([w, h, d, s], 4 * i)
    paint.set([...color3(color), kind], 4 * i)
    const dx = (Math.abs(c * w) + Math.abs(s * d)) / 2,
      dz = (Math.abs(c * d) + Math.abs(s * w)) / 2
    bounds.expandByPoint(pt.set(x - dx, y - h / 2, z - dz))
    bounds.expandByPoint(pt.set(x + dx, y + h / 2, z + dz))
  })
  g.setAttribute('offset', new T.InstancedBufferAttribute(offset, 4))
  g.setAttribute('extent', new T.InstancedBufferAttribute(extent, 4))
  g.setAttribute('paint', new T.InstancedBufferAttribute(paint, 4))
  g.boundingBox = bounds
  g.boundingSphere = bounds.getBoundingSphere(new T.Sphere())
  g.instanceCount = count
  return new T.Mesh(g, material)
}

type BatchType = 'floor' | 'landmark' | 'detail'
function detailBand(weight: number) {
  if (weight >= 0.36) return 1
  if (weight >= 0.13) return 2
  if (weight >= 0.049) return 3
  if (weight >= 0.014) return 4
  return 5
}

function partition(boxes: Brick[], zone: LandZone) {
  const chunks = new Map<number, { type: BatchType; bands: Brick[][] }>()
  for (const b of boxes) {
    const { w, h, d } = b
    const flat =
      b.y < 0 && b.y + h / 2 < 0.04 && b.y + h / 2 >= -0.05 && Math.min(w, d) > 0.322 && Math.max(w, d) < 2.2
    // A long hairline and a wall have the same length but very different
    // screen footprints. Rank by largest face and keep lanterns for longer.
    const area = Math.max(w * d, w * h, h * d)
    const lit = b.kind >= NEON && b.kind <= STAR
    const span = Math.max(w, h, d)
    const weight = lit
      ? Math.max(area >= 0.015 ? 0.36 : 0.135, area * 8)
      : span > 1.1 && area >= 0.068
        ? Math.max(area, 0.13)
        : area
    // Keep stepped support trusses, standing columns and continuous decks.
    const permanent =
      weight >= 0.74 ||
      span >= 4.8 ||
      w * d >= 0.52 ||
      (h > 1.5 && Math.min(w, d) >= 0.12) ||
      (b.kind === WOOD && Math.min(w, h, d) >= 0.35)
    // Only one small book page is ever drawn. Its landmarks share one
    // buffer with the details instead of costing an extra draw per cell.
    const type = flat ? 'floor' : permanent && zone !== 'dream' ? 'landmark' : 'detail'
    const size = type !== 'detail' ? 36 : zone === 'dream' ? 16 : zone === 'garden' ? 10 : 15
    const page = zone === 'dream' ? dreamChapter(b.z) : 0
    const layer = flat ? 0 : type === 'landmark' ? 1 : 2
    const key = Math.floor(b.x / size) + Math.floor(b.z / size) * 128 + (page * 3 + layer) * 16384
    let chunk = chunks.get(key)
    if (!chunk) {
      chunk = { type, bands: [] }
      chunks.set(key, chunk)
    }
    const rank = flat || permanent ? 0 : detailBand(weight)
    const group = (chunk.bands[rank] ??= [])
    group.push(b)
  }
  return chunks
}

export function model(material: T.Material, build: (p: Part) => void) {
  const b = new Build()
  build(b.root)
  // Clothes and limbs are fitted together in the avatar rig. Moving just
  // one attachment would undo its clearance from neighbouring garments.
  if (!(material instanceof T.ShaderMaterial && material.defines.AVATAR)) fitFaces(b.bricks)
  return batch(b.bricks, material)
}
