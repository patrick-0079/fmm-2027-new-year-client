import * as T from 'three'
import { type Box, collider, seeded } from './rules.ts'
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
  CASCADE = 13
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

export interface Action {
  id: string
  x: number
  y: number
  z: number
  range: number
  title: string
  angle: number
}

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
  finish(scene: T.Scene, cottage = true, baked?: Baked, compact = false) {
    const uniforms = lightUniforms(baked ?? bake(this.bricks, this.lights, cottage), cottage, compact)
    const material = blockMaterial(uniforms)
    const chunks = partition(this.bricks)
    for (const { list, flat } of chunks.values()) {
      if (!flat) list.sort((a, b) => importance(b) - importance(a))
      const mesh = batch(list, material)
      if (flat) {
        mesh.geometry.setIndex(groundFace.clone())
      } else {
        mesh.layers.enable(1)
        const counts = [
          list.length,
          ...[0.13, 0.247, 0.401].map((n) => {
            const index = list.findIndex((b) => importance(b) < n)
            return index < 0 ? list.length : index
          }),
        ]
        this.detail.push({ geometry: mesh.geometry, counts, box: mesh.geometry.boundingBox! })
      }
      scene.add(mesh)
    }
    scene.add(halos(this.flares, uniforms))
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
export type Chunk = { geometry: T.InstancedBufferGeometry; counts: number[]; box: T.Box3 }
function importance(b: Brick) {
  // Keep light pixels at a distance. Thinner petals and trim fade into the
  // fog first. Prefixes of a single buffer avoid allocating replacement LODs.
  return b.kind >= NEON && b.kind <= STAR ? 1 : Math.max(b.w, b.h, b.d)
}
export function detailAt(chunks: Chunk[], x: number, z: number, low: boolean) {
  for (const {
    geometry,
    counts,
    box: { min, max },
  } of chunks) {
    const dx = Math.max(0, x - max.x, min.x - x),
      dz = Math.max(0, z - max.z, min.z - z)
    const d2 = (dx * dx + dz * dz) * (low ? 1.84 : 1)
    geometry.instanceCount = counts[d2 < 17 * 17 ? 0 : d2 < 30 * 30 ? 1 : d2 < 46 * 46 ? 2 : 3]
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

function partition(boxes: Brick[]) {
  const chunks = new Map<number, { list: Brick[]; flat: boolean }>()
  for (const b of boxes) {
    const flat =
      b.y < 0 &&
      b.y + b.h / 2 < 0.04 &&
      b.y + b.h / 2 >= -0.05 &&
      Math.min(b.w, b.d) > 0.322 &&
      Math.max(b.w, b.d) < 2.2
    const size = flat ? 21 : Math.max(Math.abs(b.x), Math.abs(b.z)) > 30 ? 32 : 9
    const key =
      Math.floor(b.x / size) + Math.floor(b.z / size) * 100 + (size === 32 ? 10000 : flat ? 20000 : 0)
    let group = chunks.get(key)
    if (!group) {
      group = { list: [], flat }
      chunks.set(key, group)
    }
    group.list.push(b)
  }
  return chunks
}

export function model(material: T.Material, build: (p: Part) => void) {
  const b = new Build()
  build(b.root)
  return batch(b.bricks, material)
}
