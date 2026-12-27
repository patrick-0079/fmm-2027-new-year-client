export type Box = { x: number; y: number; w: number; h: number }
export type TouchKey = Box & { id: string; name: string; icon?: string; stick?: boolean }
export type TouchFrame = { area: Box; reserved: Box[]; keys: TouchKey[] }
export type Placement = { x: number; y: number; size: number; opacity: number }
export type TouchLayout = Record<string, Placement>
export type PlacedKey = TouchKey & Pick<Placement, 'size' | 'opacity'>

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const gap = 4

export function readLayout(data: unknown, keys: TouchKey[]): TouchLayout | undefined {
  if (!data || typeof data !== 'object') return
  const result: TouchLayout = {}
  for (const { id } of keys) {
    const key = (data as TouchLayout)[id]
    if (!key) return
    const { x, y, size, opacity } = key
    if (![x, y, size, opacity].every(Number.isFinite)) return
    if (x < 0 || x > 1 || y < 0 || y > 1 || size < 80 || size > 140 || opacity < 30 || opacity > 100) return
    result[id] = { x, y, size, opacity }
  }
  return result
}

// Store the fraction of each key's available travel. A key flush against
// the right edge stays there after rotation, even if its diameter changes.
export function relative(area: Box, keys: PlacedKey[]): TouchLayout {
  const layout: TouchLayout = {}
  for (const { id, x, y, w, h, size, opacity } of keys) {
    layout[id] = {
      x: clamp((x - area.x) / Math.max(1, area.w - w), 0, 1),
      y: clamp((y - area.y) / Math.max(1, area.h - h), 0, 1),
      size,
      opacity,
    }
  }
  return layout
}

// The closest legal position is either the requested position, an edge,
// or an intersection of edges. Do not move the other keys during a drag.
export function nearest<T extends Box>(area: Box, key: T, occupied: Box[]): T | undefined {
  const { w, h } = key
  if (w > area.w || h > area.h) return
  const xs = [clamp(key.x, area.x, area.x + area.w - w)]
  const ys = [clamp(key.y, area.y, area.y + area.h - h)]
  for (const b of occupied) {
    xs.push(b.x - w - gap, b.x + b.w + gap)
    ys.push(b.y - h - gap, b.y + b.h + gap)
  }
  let distance = Infinity
  let best: T | undefined
  for (const x of xs) {
    if (x < area.x || x + w > area.x + area.w) continue
    for (const y of ys) {
      if (y < area.y || y + h > area.y + area.h) continue
      const d = (x - key.x) ** 2 + (y - key.y) ** 2
      if (d >= distance) continue
      if (
        occupied.some(
          (b) => x < b.x + b.w + gap && x + w + gap > b.x && y < b.y + b.h + gap && y + h + gap > b.y
        )
      )
        continue
      best = { ...key, x, y }
      distance = d
    }
  }
  return best
}

export function sized(key: TouchKey, size: number) {
  const min = key.stick ? 76 : 44
  return {
    w: Math.max(min, Math.round((key.w * size) / 100)),
    h: Math.max(min, Math.round((key.h * size) / 100)),
  }
}

export function arrange({ area, reserved, keys }: TouchFrame, layout?: TouchLayout): PlacedKey[] | undefined {
  // A small screen may not fit a layout saved on a tablet. Try
  // progressively smaller controls without overwriting the stored sizes.
  for (const factor of [1, 0.9, 0.8, 0.7, 0.6, 0.5]) {
    const desired = keys.map((key) => {
      const saved = layout?.[key.id]
      const size = saved?.size ?? 100
      const { w, h } = sized(key, size * factor)
      return {
        ...key,
        w,
        h,
        size,
        opacity: saved?.opacity ?? 100,
        x: Math.round(saved ? area.x + (area.w - w) * saved.x : key.x),
        y: Math.round(saved ? area.y + (area.h - h) * saved.y : key.y),
      }
    })
    const occupied = [...reserved]
    // Place larger targets first. Smaller keys can still fit in the gaps.
    for (const key of [...desired].sort((a, b) => b.w * b.h - a.w * a.h)) {
      const placed = nearest(area, key, occupied)
      if (!placed) break
      Object.assign(key, placed)
      occupied.push(key)
    }
    if (occupied.length === reserved.length + keys.length) return desired
  }
}
