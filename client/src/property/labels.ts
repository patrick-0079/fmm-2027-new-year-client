type Rect = { left: number; right: number; top: number; bottom: number }

// The indicator must point back to this exact plot. Try either edge of the
// building, then its sides, then a numbered pin. Earlier targets take priority.
export function placeSign(
  x: number,
  roof: number,
  base: number,
  width: number,
  height: number,
  pin: number,
  screenWidth: number,
  screenHeight: number,
  taken: Rect[]
) {
  if (x < 0 || x > screenWidth || roof > screenHeight || base < 0) return
  for (const size of [width, pin]) {
    const range = Math.max(0, size / 2 - 7)
    for (const position of ['above', 'below', 'left', 'right', 'on']) {
      if (position === 'on' && size !== pin) continue
      const top = Math.round(
        position === 'above' ? roof - height : position === 'below' ? base + 6 : (roof + base - height) / 2
      )
      const bottom = top + height
      if (top < 3 || bottom > screenHeight - 3) continue
      const side = position === 'left' ? -1 : position === 'right' ? 1 : 0
      for (const dx of side
        ? [12, 27, 39].map((gap) => side * (size / 2 + gap))
        : [0, -range / 2, range / 2, -range, range]) {
        const left = Math.round(x + dx - size / 2)
        const right = left + size
        if (left < 3 || right > screenWidth - 3) continue
        if (
          taken.some(
            (r) => left < r.right + 3 && right > r.left - 3 && top < r.bottom + 3 && bottom > r.top - 3
          )
        )
          continue
        taken.push({ left, right, top, bottom })
        return {
          left,
          top,
          position,
          tip: Math.round(x - left),
          line: side ? Math.abs(dx) - size / 2 - 8 : 0,
          compact: size !== width,
        }
      }
    }
  }
}
