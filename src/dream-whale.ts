import * as T from 'three'
import { type Part, LIGHT, NEON, SOFT, model, star } from './blocks.ts'
import type { Motion } from './district.ts'
import type { Game } from './game.ts'
import { blockMaterial } from './lighting.ts'
import { dreamX, dreamZ } from './dream-layout.ts'
import { animate } from './dream-stage.ts'
import { dreamRides, tau } from './dream-routes.ts'
import { gilt, ice, ink, page } from './dream-paper.ts'

// The top of the back is the local origin. Cross-sections widen toward
// the head, taper at the tail stock and meet the two moving lobes.
function body(q: Part) {
  const ribs = [
    [0.38, -0.86, 0.48],
    [0.59, -0.85, 0.71],
    [0.78, -0.87, 1.06],
    [0.94, -0.84, 1.3],
    [1.18, -0.83, 1.53],
    [1.36, -0.84, 1.74],
    [1.54, -0.85, 1.92],
    [1.69, -0.94, 2.04],
    [1.79, -1.05, 2.15],
    [1.85, -1.09, 2.2],
    [1.92, -1.123, 2.246],
    [1.92, -1.13, 2.26],
    [1.92, -1.11, 2.22],
    [1.89, -1.09, 2.18],
    [1.85, -1.07, 2.14],
    [1.76, -1.035, 2.07],
    [1.69, -1.005, 2.01],
    [1.55, -1.04, 1.86],
    [1.43, -1.06, 1.64],
    [1.18, -1.04, 1.4],
    [0.87, -1.08, 0.92],
  ]
  const pitch = 0.326
  for (const [i, [w, y, h]] of ribs.entries()) {
    const z = (i - 10) * pitch
    const top = y + h / 2
    // End the ribs edge to edge. Stagger each trim run along the body so
    // its end faces are distinct from the cut faces of the ribs.
    q.box(0, y, z, w * 1.99, h, pitch, i % 5 === 2 ? 0xceebff : 0xd6efff, NEON)
    q.box(0, top - 0.064, z + 0.012, w * 1.68, 0.156, pitch, 0xf9f5ff, LIGHT)
    q.box(0, y - h * 0.36, z + 0.012, w * 2.02, 0.148, pitch, i % 2 ? ice : 0x80c9e7, LIGHT)
    for (const side of [-1, 1]) {
      q.box(side * w, y - h * 0.17, z - 0.012, 0.044, 0.163, pitch, 0x79afe4, NEON)
      if (i % 3 === 1 && i < 14) q.cube(side * w, y + h * 0.21, z, 0.137, gilt, LIGHT)
    }
  }
  for (const side of [-1, 1]) {
    q.box(side * 1.718, -0.947, 1.934, 0.19, 0.397, 0.435, ink)
    q.cube(side * 1.828, -0.871, 1.993, 0.14, page, LIGHT)
    q.box(side * 1.742, -1.214, 1.643, 0.162, 0.138, 0.459, 0xff9baf, LIGHT)
    q.at(side * 1.905, -0.658, 0.321, (side * Math.PI) / 2).glyph(star, 0, 0, 0, 0.097, 0.088, gilt, LIGHT)
    q.box(side * 0.45, -1.344, 3.431, 0.729, 0.102, 0.067, ink, SOFT, side * 0.081)
    q.box(side * 0.84, -1.256, 3.361, 0.165, 0.153, 0.114, ink, SOFT)
  }
  q.box(0, 0.02, 0, 1.36, 0.061, 1.64, 0xa27ee2, SOFT)
  for (const d of [-1, 1]) q.box(d * 0.607, 0.056, 0, 0.057, 0.058, 1.587, gilt, LIGHT)
  q.box(0, 0.244, -1.731, 0.271, 0.64, 0.733, 0x9dc4f8, NEON)
  q.glyph(star, 0, 0.743, -1.817, 0.116, 0.158, gilt, LIGHT)
}

function fluke(q: Part) {
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      q.box(
        s * (0.127 + 0.218 * i),
        0.127 * i,
        -0.506 - 0.074 * i,
        i ? 0.289 : 0.254,
        0.224,
        1.338 - i * 0.106,
        i < 6 ? 0xb2d3ff : ice,
        NEON
      )
      q.box(s * (0.127 + 0.218 * i), 0.142 * i, -0.996 - 0.014 * i, 0.226, 0.118, 0.156, page, LIGHT)
    }
  }
}

function fin(p: Part, s: number) {
  for (let j = 0; j < 9; j++) {
    p.box(
      s * (0.174 + j * 0.191),
      -0.08 * j,
      -0.124 * j,
      0.24,
      0.232,
      1.36 - j * 0.097,
      j < 6 ? 0xbde4ff : ice,
      NEON
    )
    p.box(s * (0.174 + j * 0.191), -0.08 * j, 0.569 - 0.169 * j, 0.201, 0.211, 0.167, page, LIGHT)
  }
}

function articulate(main: T.Mesh) {
  const material = main.material as T.Material
  const tail = model(material, fluke)
  tail.position.set(0, -0.86, -3.334)
  main.add(tail)
  const fins = [-1, 1].map((s) => {
    const wing = model(material, (q) => fin(q, s))
    wing.position.set(s * 1.668, -1.231, 0.66)
    main.add(wing)
    return wing
  })
  return (t: number) => {
    tail.rotation.x = 0.273 * Math.sin(t * 2.22)
    fins.forEach((f, i) => {
      f.rotation.z = (i ? 1 : -1) * 0.23 * Math.sin(t * 2.22 + 0.62)
    })
  }
}

export function seaWhale(m: Motion, p: Part) {
  let swim: ReturnType<typeof articulate> | undefined
  animate(m, p, body, (mesh, s, a) => {
    const riding = a.ride === 'dreamWhale'
    const here = dreamRides.dreamWhale.at(riding ? a.phase : 0)
    const phase = s.slow ? 0 : s.t
    if (!swim) swim = articulate(mesh)
    mesh.position.set(
      dreamX + here.x,
      here.y - 0.055 + (riding ? 0 : 0.135 * Math.sin(phase * 1.35)),
      dreamZ[3] + here.z
    )
    mesh.rotation.set(0, here.heading, 0.052 * Math.sin(phase * 1.5), 'YXZ')
    swim(phase)
  })
}

// An occasional sighting after finishing the book. Anchor the path once at
// launch, so turning the camera or walking cannot drag the whale along.
export class WhaleVisit {
  private readonly mesh: T.Mesh
  private readonly swim: (t: number) => void
  private start = -Infinity
  private readonly centre = new T.Vector3()
  private readonly axis = new T.Vector3()
  constructor(g: Game) {
    const material = blockMaterial(g.u)
    material.defines.MOVING = 1
    this.mesh = model(material, body)
    this.mesh.scale.setScalar(2.55)
    this.swim = articulate(this.mesh)
    g.scene.add(this.mesh)
  }
  update(g: Game, visible: boolean) {
    const t = g.time
    if (!visible || g.u.uDim.value > 0.01) {
      this.mesh.visible = false
      return
    }
    if (t - this.start > 135) {
      this.start = t
      this.axis.set(Math.cos(g.yaw), 0, -Math.sin(g.yaw))
      this.centre.set(
        g.pos.x - 24 * Math.sin(g.yaw),
        Math.max(g.pos.y + 15, 23),
        g.pos.z - 24 * Math.cos(g.yaw)
      )
      this.mesh.rotation.y = g.yaw + Math.PI / 2
    }
    const f = (t - this.start) / 31
    this.mesh.visible = f < 1
    if (f >= 1) return
    this.mesh.position.copy(this.centre).addScaledVector(this.axis, (f - 0.5) * 119)
    this.mesh.position.y += 4.35 * Math.sin(tau * f)
    this.mesh.rotation.x = -0.151 * Math.cos(tau * f)
    this.swim(g.reduced ? 0 : t * 0.61)
  }
}
