type Label = { tag: HTMLElement; x: number; y: number; depth: number; half: number }
// Pool per-frame placements. Avoid offsetWidth/layout reads after changing a
// transform. Hold the previous winner at the occlusion boundary to avoid flicker.
export class Nameplates {
  private labels: Label[] = []
  private placed: Label[] = []
  private count = 0
  private width = new WeakMap<HTMLElement, { value: string; half: number }>()
  add(tag: HTMLElement, x: number, y: number, depth: number) {
    const index = this.count++
    const p = this.labels[index] ?? (this.labels[index] = { tag, x, y, depth, half: 0 })
    p.tag = tag
    p.x = x * innerWidth
    p.y = y * innerHeight
    p.depth = depth * (tag.hidden ? 1.08 : 1)
    const value = tag.textContent ?? '',
      cached = this.width.get(tag)
    if (cached?.value === value) p.half = cached.half
    else {
      p.half = 21 + Array.from(value).reduce((width, c) => width + (c.charCodeAt(0) < 128 ? 5.4 : 7.6), 0)
      this.width.set(tag, { value, half: p.half })
    }
  }
  flush() {
    const placed = this.placed
    this.labels.length = this.count
    this.labels.sort((a, b) => a.depth - b.depth)
    for (const p of this.labels) {
      const { tag, x, y, half } = p
      const hidden =
        placed.length >= 12 ||
        placed.some(
          (q) =>
            Math.abs(q.x - x) < q.half + half + (tag.hidden ? 4 : 0) &&
            Math.abs(q.y - y) < (tag.hidden ? 37 : 34)
        )
      if (tag.hidden !== hidden) tag.hidden = hidden
      if (hidden) continue
      placed.push(p)
      tag.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-100%)'
    }
    this.count = placed.length = 0
  }
}
