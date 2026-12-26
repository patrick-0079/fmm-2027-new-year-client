import { bayRoofs } from './bay-plan.ts'
import { valleyRoofs } from './valley-plan.ts'
import { tideRoofs } from './tide-plan.ts'
import { skyRoofs } from './sky-plan.ts'
import { ridgeRoofs } from './ridge-layout.ts'
import { SHOP, shopData } from './surfaces.ts'
import { FLOOR, HOUSE_Z, THIRD, TOWER, globalPoint } from './rules.ts'

// One quarter-metre roof height atlas for all districts. Snow, skylight,
// the camera boom and interior ambience use the same eaves. No per-building
// shader loops or extra resources are needed when the town grows.
const west = -80,
  north = -72,
  width = 208,
  depth = 272,
  density = 4
export const roofWidth = width * density,
  roofDepth = depth * density
export const roofCoordinates = `(p.xz+vec2(${-west}.,${-north}.))/vec2(${width}.,${depth}.)`
let roof: Uint8Array | undefined
export function roofHeights() {
  if (roof) return roof
  const map = new Uint8Array(roofWidth * roofDepth)
  function raster(x: number, z: number, rx: number, rz: number, sample: (u: number, v: number) => number) {
    const j0 = Math.max(0, Math.floor((z - rz - north) * density)),
      j1 = Math.min(roofDepth, Math.ceil((z + rz - north) * density))
    const i0 = Math.max(0, Math.floor((x - rx - west) * density)),
      i1 = Math.min(roofWidth, Math.ceil((x + rx - west) * density))
    for (let j = j0; j < j1; j++) {
      const v = north + (j + 0.5) / density - z
      for (let i = i0; i < i1; i++) {
        const index = i + j * roofWidth
        const y = sample(west + (i + 0.5) / density - x, v)
        map[index] = Math.max(map[index], Math.min(255, Math.round(y * 8)))
      }
    }
  }
  raster(0, HOUSE_Z - 6.46, 8.2, 7.62, (_, v) => FLOOR + THIRD + 7.43 - 0.465 * Math.abs(v))
  raster(0, globalPoint('town', 0, TOWER.z).z, 5.6, 5.6, () => 14.44)
  for (const [sx, sz, a] of shopData) {
    const { x, z } = globalPoint('town', sx, sz)
    const c = Math.cos(a),
      s = Math.sin(a)
    raster(x, z, 10.5, 10.5, (u, v) => {
      const dx = -u * c + v * s,
        dz = -u * s - v * c
      if (Math.abs(dx) < SHOP.width / 2 + 0.24 && Math.abs(dz) < SHOP.depth / 2 + 0.34)
        return 10.36 - 0.626 * Math.abs(dx)
      return Math.abs(dx) < 7.16 && dz > 5.72 && dz < 7.5 ? 4.31 : 0
    })
  }
  for (const [x, z, rx, rz, height] of [
    ...valleyRoofs,
    ...bayRoofs,
    ...ridgeRoofs,
    ...tideRoofs,
    ...skyRoofs,
  ]) {
    if (height > 0) raster(x, z, rx, rz, () => height)
  }
  return (roof = map)
}
export function roofAt(x: number, z: number) {
  const i = Math.floor((x - west) * density),
    j = Math.floor((z - north) * density)
  if (i < 0 || j < 0 || i >= roofWidth || j >= roofDepth) return 0
  return roofHeights()[i + j * roofWidth] / 8
}
