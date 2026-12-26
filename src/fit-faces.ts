import type { Brick } from './lighting.ts'

// A board crossing a wall, two rotated branches, or an inset resting exactly
// on its backing can submit *the same depth* with different colours. Resolve
// those ties when assembling the model, before chunking or packing it. This
// never changes collisions, scene order, materials, or the camera projection.
const edge = 0.00004
type Bounds = {
  box: Brick
  index: number
  c: number
  s: number
  left: number
  right: number
  back: number
  front: number
}

export function fitFaces(boxes: Brick[]) {
  if (boxes.length < 2) return
  const trim = new Float32Array(6 * boxes.length)
  // The head of a small adjacency list per face, using 1-based indices.
  const heads = new Int32Array(trim.length)
  const constraints: number[] = []
  const pending: number[] = []
  function depth(i: number) {
    const a = boxes[Math.floor(i / 6)]
    return i % 6 < 2 ? a.w : i % 6 < 4 ? a.h : a.d
  }
  // Signed plane distance in the outward normal of the first face. Preserve
  // the thinner trim on top, then favour the last detail in drawing order.
  function face(i: number, j: number, distance: number, depthA: number, depthB: number) {
    if (Math.abs(distance) > 0.0125) return
    if (depthA < depthB || (depthA === depthB && i > j)) {
      const first = i
      i = j
      j = first
      distance = -distance
    }
    if (!heads[i]) pending.push(i)
    constraints.push(heads[i], j, distance)
    heads[i] = constraints.length
  }
  function compare(a: Bounds, b: Bounds) {
    const A = a.box,
      B = b.box
    const dx = B.x - A.x,
      dy = B.y - A.y,
      dz = B.z - A.z
    if (Math.abs(dy) >= (A.h + B.h) * 0.5 - edge) return
    const c = a.c * b.c + a.s * b.s,
      s = a.c * b.s - a.s * b.c
    const ca = Math.abs(c),
      sa = Math.abs(s)
    const x = dx * a.c - dz * a.s,
      z = dx * a.s + dz * a.c
    // Separating axes of both footprints. Touching at a seam or corner is
    // intentional. Only a patch with positive area can fight for pixels.
    if (
      Math.abs(x) >= (A.w + ca * B.w + sa * B.d) * 0.5 - edge ||
      Math.abs(z) >= (A.d + sa * B.w + ca * B.d) * 0.5 - edge ||
      Math.abs(dx * b.c - dz * b.s) >= (B.w + ca * A.w + sa * A.d) * 0.5 - edge ||
      Math.abs(dx * b.s + dz * b.c) >= (B.d + sa * A.w + ca * A.d) * 0.5 - edge
    )
      return
    const i = a.index * 6,
      j = b.index * 6
    const h = (B.h - A.h) * 0.5
    face(i + 2, j + 2, h - dy, A.h, B.h)
    face(i + 3, j + 3, h + dy, A.h, B.h)
    if (ca > 0.000001 && sa > 0.000001) return
    const swap = ca < 0.5
    const w = swap ? B.d : B.w,
      d = swap ? B.w : B.d
    const bw = j + (swap ? 4 : 0),
      bd = j + (swap ? 0 : 4)
    const sx = Number((swap ? s : c) < 0),
      sz = Number((swap ? -s : c) < 0)
    face(i, bw + sx, (w - A.w) * 0.5 - x, A.w, w)
    face(i + 1, bw + 1 - sx, (w - A.w) * 0.5 + x, A.w, w)
    face(i + 4, bd + sz, (d - A.d) * 0.5 - z, A.d, d)
    face(i + 5, bd + 1 - sz, (d - A.d) * 0.5 + z, A.d, d)
  }

  const rows: Bounds[] = boxes.map((box, index) => {
    const c = Math.cos(box.angle),
      s = Math.sin(box.angle)
    const x = (Math.abs(c * box.w) + Math.abs(s * box.d)) * 0.5,
      z = (Math.abs(s * box.w) + Math.abs(c * box.d)) * 0.5
    return { box, index, c, s, left: box.x - x, right: box.x + x, back: box.z - z, front: box.z + z }
  })
  // Sweep along X in narrow strips. A pair spanning several strips is
  // visited only at the first strip they share.
  rows.sort((a, b) => a.left - b.left)
  const strips = new Map<number, Bounds[]>()
  for (const b of rows) {
    const begin = Math.floor(b.back),
      end = Math.floor(b.front)
    for (let z = begin; z <= end; z++) {
      let active = strips.get(z)
      if (!active) strips.set(z, (active = []))
      let keep = 0
      for (const a of active) {
        if (a.right <= b.left + edge) continue
        active[keep++] = a
        if (a.front > b.back + edge && b.front > a.back + edge && (z === begin || Math.floor(a.back) === z))
          compare(a, b)
      }
      active.length = keep
      active.push(b)
    }
  }
  // Pick the nearest free plane for each lower-priority surface. Multiple
  // panels on a long wall can reuse a depth as long as they don't intersect.
  pending.sort((i, j) => depth(i) - depth(j) || j - i)
  for (const i of pending) {
    const limit = Math.min(0.008, depth(i) * 0.2)
    let gap = Math.min(0.002, limit)
    let bias = 0
    for (let h = heads[i]; h;) {
      const d = constraints[h - 1] - trim[constraints[h - 2]]
      if (Math.abs(bias + d) >= gap - 1e-8) {
        h = constraints[h - 3]
        continue
      }
      bias = gap - d
      if (bias > limit + 1e-8) {
        gap *= 0.5
        bias = 0
        if (gap < edge) break
      }
      h = heads[i]
    }
    trim[i] = bias
  }
  for (const { box: b, c, s, index } of rows) {
    const i = index * 6
    const w = trim[i] + trim[i + 1],
      h = trim[i + 2] + trim[i + 3],
      d = trim[i + 4] + trim[i + 5]
    if (w + h + d === 0) continue
    const x = (trim[i] - trim[i + 1]) * 0.5,
      z = (trim[i + 4] - trim[i + 5]) * 0.5
    b.x += x * c + z * s
    b.y += (trim[i + 2] - trim[i + 3]) * 0.5
    b.z += z * c - x * s
    b.w -= w
    b.h -= h
    b.d -= d
  }
}
