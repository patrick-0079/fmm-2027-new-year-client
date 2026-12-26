import type { Scene } from 'three'
import { type Part, model, snow, SNOW, gold, BEAM, LIGHT, SOFT, walnut } from './blocks.ts'
import { charges, stations } from './core/new-year.ts'
import { blockMaterial, type Uniforms } from './lighting.ts'
import { origins, type LandZone } from './rules.ts'

const lacquer = 0xb6202e,
  vermilion = 0xf5422e,
  cord = 0x912630,
  flame = 0xffb342

// Scenery, lighting and hulls are baked into the same district as the paving.
// Neither walking across a zone boundary nor seeking the clock rebuilds them.
export function paradeStands(root: Part, zone: LandZone) {
  const o = origins[zone]
  for (const site of stations) {
    if (site.zone !== zone) continue
    const p = root.at((site.x - o.x) * o.d, site.y, (site.z - o.z) * o.d, site.yaw - (o.d < 0 ? Math.PI : 0))
    p.block(0, 0, 0.656, 0.384, 0.36, 0)
    p.block(0, -0.062, 0.493, 0.206, 1.66, 0.36)
    p.box(0, 0.062, 0, 0.655, 0.124, 0.384, walnut, BEAM)
    p.box(0, 0.168, 0, 0.603, 0.119, 0.344, lacquer, SOFT)
    p.box(0, 0.231, 0, 0.617, 0.034, 0.365, gold)
    p.box(0, 0.306, -0.042, 0.401, 0.122, 0.221, lacquer, SOFT)
    p.box(0, 0.381, -0.042, 0.42, 0.032, 0.234, walnut)
    for (const k of [-1, 1]) {
      p.box(k * 0.198, 0.953, -0.097, 0.061, 1.187, 0.077, walnut, BEAM)
      for (const y of [0.455, 1.419]) p.box(k * 0.198, y, -0.097, 0.076, 0.038, 0.091, gold)
      // Twin brass-rimmed tubes face away from the woodwork.
      p.box(k * 0.245, 0.307, 0.09, 0.121, 0.141, 0.137, vermilion, SOFT)
      p.box(k * 0.245, 0.379, 0.09, 0.14, 0.032, 0.146, gold)
      p.cube(k * 0.245, 0.37, 0.09, 0.078, 0x57262d)
      p.box(k * 0.242, 1.508, -0.06, 0.046, 0.154, 0.059, vermilion, SOFT)
      p.cube(k * 0.242, 1.554, -0.06, 0.068, flame, LIGHT)
    }
    p.box(0, 0.959, -0.046, 0.019, 1.156, 0.02, cord)
    p.box(0, 1.53, -0.056, 0.457, 0.09, 0.133, lacquer)
    p.box(0, 1.603, -0.054, 0.563, 0.063, 0.218, walnut, BEAM)
    p.box(0, 1.65, -0.054, 0.531, 0.048, 0.195, snow, SNOW)
    p.box(0, 1.555, 0.022, 0.107, 0.157, 0.062, gold)
    p.box(0, 1.554, 0.051, 0.068, 0.092, 0.026, flame, LIGHT)
    p.light(0, 1.382, 0.07, 1.75, 0.328)
    p.glow(0, 1.555, 0.095, 0.369, 0.226)
  }
}

// All hanging packets share one static GPU buffer. The earliest packet is
// last, so a single count can burn them away, even after a backwards seek.
export function paradeChains(scene: Scene, u: Uniforms) {
  const mesh = model(blockMaterial(u, true), (root) => {
    for (let i = charges.length - 1; i >= 0; i--) {
      const { site, side, y } = charges[i]
      const p = root.at(site.x, y, site.z, site.yaw)
      p.box(0.04 * side, 0.042, -0.046, 0.094, 0.017, 0.021, cord)
      p.box(0.078 * side, -0.014, -0.046, 0.092, 0.148, 0.091, i % 3 ? vermilion : lacquer, SOFT)
      for (const dy of [-0.065, 0.033]) p.box(0.078 * side, dy, -0.046, 0.098, 0.023, 0.098, gold)
    }
  })
  mesh.name = 'parade-chains'
  const perLink = mesh.geometry.instanceCount / charges.length
  scene.add(mesh)
  return (t: number, book = false) => {
    let first = 0,
      last = charges.length
    while (first < last) {
      const mid = (first + last) >>> 1
      if (charges[mid].t <= t) first = mid + 1
      else last = mid
    }
    mesh.geometry.instanceCount = (charges.length - first) * perLink
    mesh.visible = !book && !u.uMeadow.value && mesh.geometry.instanceCount > 0
  }
}
