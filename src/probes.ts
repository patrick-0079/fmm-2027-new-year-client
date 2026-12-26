import type { LandZone } from './rules.ts'
export type Lamp = { x: number; y: number; z: number; r: number; power: number }
// Tight local bounds keep the three-storey cottage and the enlarged town
// lit while reducing texture memory in the smaller districts.
function grid(
  left: number,
  back: number,
  width: number,
  height: number,
  depth: number,
  density = 8,
  floors = 1,
  bottom = 0
) {
  const area = width * depth
  return {
    left,
    back,
    width,
    height,
    depth,
    density,
    floors,
    bottom,
    contactBytes: area * 16 * 16 * floors,
    occupancyBytes: area * height * density ** 3,
  }
}
export const grids = {
  garden: grid(-21, -72, 48, 24, 92, 4, 2, -4),
  town: grid(-58, -74, 116, 20, 102, 4),
  courage: grid(-23, -30, 84, 28, 50, 4, 1, -10),
  hill: grid(-43, -36, 57, 18, 56, 4),
  ridge: grid(54, 18, 72, 26, 102, 4),
  dream: grid(-117, 144, 62, 26, 176, 2),
  tide: grid(-50, 116, 176, 52, 86, 2, 1, -13),
} satisfies Record<LandZone, ReturnType<typeof grid>>
export const maxTextureSize = Math.max(
  ...Object.values(grids).map((g) => Math.max(g.width, g.height, g.depth) * g.density)
)

// Store a light probe grid once. Each texel holds irradiance and the direction
// of its first moment. The cost per fragment is independent of lantern count.
export function irradiance(lights: Lamp[], zone: LandZone = 'garden') {
  const { width, height, depth, left, back, bottom, density } = grids[zone]
  const k = density / 2,
    w = width * k,
    h = height * k,
    d = depth * k
  const f = new Float32Array(w * h * d * 4)
  for (const { x, y, z, r, power } of lights) {
    const cx = (x - left) * k - 0.5,
      cy = (y - bottom) * k - 0.5,
      cz = (z - back) * k - 0.5,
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
