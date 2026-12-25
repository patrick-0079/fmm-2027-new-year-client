import * as T from 'three'
import { Blocks, disposeObject, snowman } from '../snow/rink.ts'
import {
  squareStage,
  awardSteps,
  island,
  horizon,
  type Glow,
  parcelModel,
  trapModel,
  colors,
} from './models.ts'
import { clock, glowBatch, Sparkles } from './effects.ts'
import { pathPreview, markTargets } from './explain.ts'
import { streets, square } from './tiles.ts'
import { timeText, type Board, type Play, type Owned } from './protocol.ts'
import { seeded } from '../../../src/rules.ts'

export class Landscape {
  readonly scene = new T.Scene()
  private readonly props = new Map<number, { mesh: ReturnType<typeof parcelModel>; type: string }>()
  private readonly traps = new Map<number, T.InstancedMesh>()
  private readonly scenery: T.Object3D[]
  private readonly sky
  private readonly ground
  private readonly glow
  private readonly fan
  private readonly faces
  private readonly fx
  private readonly label = clock()
  private readonly walker = snowman(0xe94c72, 0x674f98)
  private readonly routes = new T.InstancedMesh(
    new T.RingGeometry(1.08, 1.36, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ toneMapped: false, side: T.DoubleSide }),
    56
  )
  private readonly rims = new T.InstancedMesh(
    new T.RingGeometry(0.98, 1.46, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x31203d, toneMapped: false, side: T.DoubleSide }),
    56
  )
  private readonly arrow = new T.Mesh(
    new T.RingGeometry(0.78, 0.86, 4, 1, Math.PI / 4),
    new T.MeshBasicMaterial({ color: 0xffed94, side: T.DoubleSide })
  )
  private readonly rand = seeded(123)
  private sceneTime = 0
  constructor(readonly b: Board) {
    const { scene } = this
    const sky = new Blocks(),
      ground = new Blocks(),
      lamps: Glow[] = []
    horizon(sky, b.map, lamps)
    this.fan = island(ground, scene, b, lamps)
    this.faces = streets(b, ground, scene)
    this.ground = ground.build()
    this.sky = sky.build()
    this.glow = glowBatch(lamps)
    const fog = b.map === 'ice' ? 0x687cbd : b.map === 'meadow' ? 0x625897 : 0x484885
    scene.background = new T.Color(fog)
    scene.fog = new T.Fog(fog, 45, 74)
    this.arrow.rotation.x = -Math.PI * 0.5
    this.arrow.visible = false
    scene.add(this.sky, this.ground, this.glow, this.label.tag, ...this.fan, this.arrow)
    for (const mesh of [this.rims, this.routes]) {
      mesh.frustumCulled = false
      mesh.count = 0
      scene.add(mesh)
    }
    this.scenery = [...scene.children]
    this.fx = new Sparkles(scene, b.map)
    this.walker.scale.setScalar(0.395)
    this.walker.position.x = this.rand()
    scene.add(this.walker)
  }
  award(count: number) {
    const lamps: Glow[] = []
    for (const obj of this.scenery) obj.visible = false
    for (const { mesh } of this.props.values()) mesh.visible = false
    for (const trap of this.traps.values()) trap.visible = false
    this.scene.background = new T.Color(0x181d53)
    const podium = awardSteps(count)
    podium.position.set(0, 0.02, 2.57)
    this.scene.add(squareStage(this.scene, this.b.map, lamps), glowBatch(lamps), podium)
    this.arrow.visible = false
  }
  update(plots: Owned[], traps: [number, number][]) {
    const { b, scene } = this
    this.faces.update(plots.map((o) => o[0]))
    for (const [k, { mesh, type }] of this.props) {
      if (!plots.some(([j, o, l, m]) => k === j && type === [o, l, m].join('/'))) {
        disposeObject(mesh)
        this.props.delete(k)
      }
    }
    for (const [k, o, l, m] of plots) {
      if (this.props.has(k)) continue
      const mesh = parcelModel(l, o, m)
      mesh.position.copy(square(b.tiles[k]))
      mesh.userData.born = this.sceneTime
      this.props.set(k, { mesh, type: [o, l, m].join('/') })
      scene.add(mesh)
    }
    for (const [k, v] of this.traps)
      if (!traps.some(([j]) => k === j)) {
        disposeObject(v)
        this.traps.delete(k)
      }
    for (const [k, j] of traps)
      if (!this.traps.has(k)) {
        const v = trapModel(j === 6)
        v.position.copy(square(b.tiles[k]))
        v.position.z += 0.45
        scene.add(v)
        this.traps.set(k, v)
      }
  }
  markers(p: Play, slot = -1, focus = -1) {
    const colors = new Map<number, number>()
    if (p.phase === 'fork') {
      const routes = (p.choices ?? []).filter((a) => a.op === 'road')
      routes.forEach((a, index) => {
        if (a.op !== 'road' || (focus >= 0 && a.tile !== focus)) return
        const preview = pathPreview(p, this.b, a.tile)
        for (const k of preview.tiles) colors.set(k, index ? 0x6be8ff : 0xffc859)
        for (const k of preview.ends) colors.set(k, 0xa1ffd1)
        for (const k of preview.risks) colors.set(k, 0xff6674)
      })
    }
    if (slot >= 0)
      for (const k of markTargets(p, slot).squares) colors.set(k, k === focus ? 0xffffff : 0xffd047)
    const mat = new T.Matrix4(),
      ink = new T.Color()
    this.routes.count = this.rims.count = 0
    for (const [k, c] of colors) {
      const n = this.routes.count++
      const { x, z } = square(this.b.tiles[k])
      this.routes.setMatrixAt(n, mat.makeTranslation(x, 0.359, z))
      this.rims.setMatrixAt(this.rims.count++, mat.makeTranslation(x, 0.338, z))
      this.routes.setColorAt(n, ink.setHex(c))
    }
    this.rims.instanceMatrix.needsUpdate = true
    this.routes.instanceMatrix.needsUpdate = true
    if (this.routes.instanceColor) this.routes.instanceColor.needsUpdate = true
  }
  highlight(i: number) {
    this.arrow.visible = i >= 0
    if (i >= 0) this.arrow.position.copy(square(this.b.tiles[i], 0.32))
  }
  draw(dt: number, now: number, p: Play | null, won: boolean, low: boolean, reduced: boolean) {
    this.sceneTime += dt
    const t = this.sceneTime
    if (won) {
      this.walker.visible = false
      this.fx.draw(t, 0, undefined, true, low || reduced, false)
      return
    }
    const dark = p?.dark
    this.glow.visible = !dark
    this.ground.material.color.setScalar(dark ? 0.29 : 1)
    this.sky.material.color.setScalar(dark ? 0.2 : 0.58)
    this.faces.material.color.setScalar(dark ? 0.69 : 1)
    this.arrow.scale.setScalar(1.56 + (reduced ? 0 : 0.054 * Math.sin(t * 6)))
    for (const fan of this.fan) if (!reduced) fan.rotation.z = t * 0.68
    this.walker.visible = !won
    this.walker.position.set(
      Math.sin(t * 0.42) * 2.74,
      0.01 + (reduced ? 0 : Math.abs(Math.sin(t * 5)) * 0.081),
      0.51
    )
    this.walker.rotation.y = Math.cos(t * 0.42) > 0 ? 1.44 : -1.44
    const left = p?.end == null ? null : p.end - now
    this.label.set(won ? '★' : left === null ? '∞' : timeText(left), left !== null && left <= 60000)
    for (const { mesh } of this.props.values()) {
      const age = Math.min(1, (t - mesh.userData.born) * 2.61)
      mesh.scale.y = reduced ? 1 : Math.max(0.04, 1 - (1 - age) ** 2 * Math.cos(age * 4.72))
      mesh.material.color.setScalar(dark ? 0.53 : 1)
    }
    const e = p?.event
    this.fx.draw(t, e ? (now - e.at) / 1000 : -1, e?.kind, won, low || reduced, !!p?.storm)
  }
  dispose() {
    this.label.dispose()
    this.faces.tex.dispose()
    disposeObject(this.scene)
  }
}
export function pawnBase(i: number) {
  const b = new Blocks()
  b.box(0, 0.02, 0, 0.96, 0.079, 0.96, 0x2b2845)
  b.box(0, 0.073, 0, 0.98, 0.093, 0.98, colors[i], 1.25)
  b.box(0, 0.118, 0, 0.812, 0.047, 0.812, 0xfff1cc)
  return b.build()
}
