import * as T from 'three'
import { LIGHT, SOFT, WOOD, cream, gold } from './blocks.ts'
import { color3 } from './lighting.ts'
import { honey, ruby, tau } from './ridge-kit.ts'

// Revolve the section once. Consecutive bands and both ends of every stripe
// share identical positions, including the join between the first and last.
// Only the outside of the deck and canopy needs to be drawn.
export const panels = 24
export function carouselShell() {
  const positions: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    paint: number[] = [],
    indices: number[] = []
  const pitch = tau / panels
  const corners = Array.from({ length: panels }, (_, i) => {
    const a = pitch * (i - 0.5)
    return [Math.sin(a) / Math.cos(pitch * 0.5), Math.cos(a) / Math.cos(pitch * 0.5)]
  })
  function band(r: number, y: number, end: number, height: number, kind: number, even: number, odd = even) {
    const length = Math.hypot(end - r, height - y)
    const ny = (end - r) / length,
      radial = (y - height) / length
    for (let i = 0; i < panels; i++) {
      const k = positions.length / 3
      const [x, z] = corners[i],
        [u, v] = corners[(i + 1) % panels]
      positions.push(r * x, y, r * z, end * x, height, end * z, end * u, height, end * v, r * u, y, r * v)
      const a = pitch * i,
        color = color3(i % 2 ? odd : even)
      for (let j = 0; j < 4; j++) {
        normals.push(radial * Math.sin(a), ny, radial * Math.cos(a))
        paint.push(...color, kind)
      }
      // Keep cut edges on the planks. Narrow gold inlays are flush.
      uv.push(0, 0, 0, 1, 1, 1, 1, 0)
      if (end > 0) indices.push(k, k + 1, k + 2)
      if (r > 0) indices.push(k, k + 2, k + 3)
    }
  }
  const plank = 0xe4907d
  band(0, 0.21, 1.26, 0.21, WOOD, cream, plank)
  band(1.26, 0.21, 1.32, 0.21, SOFT, gold)
  band(1.32, 0.21, 4.64, 0.21, WOOD, cream, plank)
  band(4.64, 0.21, 4.69, 0.21, SOFT, gold)
  band(4.69, 0.21, 4.88, 0.21, WOOD, cream, plank)
  band(4.88, 0.21, 4.92, 0.24, SOFT, gold)
  band(4.92, 0.24, 5, 0.24, LIGHT, honey)
  band(5, 0.24, 5.025, 0.21, SOFT, gold)
  band(5.025, 0.21, 5.025, 0, SOFT, gold)
  for (let j = 0; j < 7; j++) {
    const start = j * 0.75,
      end = (j + 1) * 0.75,
      top = 5.405 - 0.253 * j
    band(start, top, end, top, SOFT, cream, 0xe75a7a)
    band(end, top, end, top - 0.253, SOFT, cream, 0xc84666)
    const under = top - 0.271
    if (j === 4) {
      // The seat poles slide inside this race even at the crest of a bob.
      band(end, under, 3.67, under, SOFT, cream, 0xe75a7a)
      band(3.67, under, 3.67, 3.94, SOFT, gold)
      band(3.67, 3.94, 3.32, 3.94, LIGHT, honey)
      band(3.32, 3.94, 3.32, under, SOFT, gold)
      band(3.32, under, start, under, SOFT, cream, 0xe75a7a)
    } else band(j === 6 ? 4.94 : end, under, j ? start : 0.7, under, SOFT, cream, 0xe75a7a)
    if (j > 0) band(start, under, start, under + 0.253, SOFT, cream, 0xce5f74)
  }
  // Pleated valance joining the underside to the central pillar.
  band(0.7, 5.134, 0.7, 4.66, SOFT, ruby, 0xd14368)
  band(0.7, 4.66, 0.97, 4.66, SOFT, gold)
  band(0.97, 4.66, 0.97, 4.49, SOFT, gold)
  band(0.97, 4.49, 0.8, 4.43, LIGHT, honey)
  band(0.8, 4.43, 0.8, 3.8, SOFT, ruby, 0xd14368)
  band(5.25, 3.634, 5.28, 3.634, SOFT, gold)
  band(5.28, 3.634, 5.28, 3.45, SOFT, ruby)
  band(5.28, 3.45, 5.28, 3.375, LIGHT, honey)
  band(5.28, 3.375, 4.94, 3.375, SOFT, ruby)
  band(4.94, 3.375, 4.94, 3.616, SOFT, ruby)
  const g = new T.InstancedBufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('paint', new T.Float32BufferAttribute(paint, 4))
  // One instance uses the regular landscape shader and its depth-only pass.
  g.setAttribute('extent', new T.InstancedBufferAttribute(new Float32Array([1, 1, 1, 0]), 4))
  g.setAttribute('offset', new T.InstancedBufferAttribute(new Float32Array([0, 0, 0, 1]), 4))
  g.instanceCount = 1
  return g
}
