export type Lamp = { x: number; y: number; z: number; r: number; power: number }
export const WIDTH = 52,
  DEPTH = 52,
  HEIGHT = 10,
  LEFT = -24,
  BACK = -29

// Store a light probe grid once. Each texel holds irradiance and the direction
// of its first moment. The cost per fragment is independent of lantern count.
export function irradiance(lights: Lamp[]) {
  const k = 4,
    w = WIDTH * k,
    h = HEIGHT * k,
    d = DEPTH * k
  const f = new Float32Array(w * h * d * 4)
  for (const { x, y, z, r, power } of lights) {
    const cx = (x - LEFT) * k - 0.5,
      cy = y * k - 0.5,
      cz = (z - BACK) * k - 0.5,
      rad = r * k
    const x1 = Math.min(w, cx + rad),
      y1 = Math.min(h, cy + rad),
      z1 = Math.min(d, cz + rad)
    for (let iz = Math.max(0, Math.ceil(cz - rad)); iz < z1; iz++) {
      for (let iy = Math.max(0, Math.ceil(cy - rad)); iy < y1; iy++) {
        for (let ix = Math.max(0, Math.ceil(cx - rad)); ix < x1; ix++) {
          const a = cx - ix,
            b = cy - iy,
            c = cz - iz
          const l = Math.sqrt(a * a + b * b + c * c)
          if (l >= rad) continue
          const p = (1 - l / rad) ** 2 * power,
            i = 4 * (ix + w * (iy + h * iz))
          const m = p / Math.max(1, l)
          f[i] += a * m
          f[i + 1] += b * m
          f[i + 2] += c * m
          f[i + 3] += p
        }
      }
    }
  }
  const buf = new Uint8Array(f.length)
  for (let i = 0; i < f.length; i += 4) {
    const m = 126 / Math.max(0.01, f[i + 3])
    buf[i] = 128 + f[i] * m
    buf[i + 1] = 128 + f[i + 1] * m
    buf[i + 2] = 128 + f[i + 2] * m
    buf[i + 3] = Math.min(255, 64 * f[i + 3])
  }
  return buf
}
