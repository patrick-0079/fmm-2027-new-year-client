type Cube = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
  bright?: number
) => void
type Light = (x: number, y: number, z: number, size: number) => void
const cream = 0xfff3df,
  frost = 0xf7fcff,
  wood = 0x683951,
  ink = 0x343258,
  red = 0xe24b53,
  amber = 0xffc66f
export const themes = [
  { ice: 0xb9dbf7, snow: 0xd8e5fb, fog: 0xb7bada, brick: 0xc6def8, accent: 0x9cdeef },
  { ice: 0xeac5dc, snow: 0xede2ee, fog: 0xd6b3cf, brick: 0xffe6ea, accent: 0xcf6273 },
  { ice: 0xffd3a6, snow: 0xeee0cc, fog: 0xceadb9, brick: 0xf2bd7e, accent: 0xae5265 },
  { ice: 0x9be1e8, snow: 0xc5e9f3, fog: 0x9acbd9, brick: 0x78b4cc, accent: 0x5595b2 },
  { ice: 0xdec8f9, snow: 0xf0e7fd, fog: 0xc6b2e4, brick: 0xffd2ea, accent: 0xb798e5 },
]
// Local coordinates: x follows the sideline, z points out of the arena.
// Keep the skyline outside the simulated rectangle, baked into the terrain batch.
export function skyline(
  id: number,
  side: number,
  X: number,
  Z: number,
  box: Cube,
  light: Light,
  rand: () => number
) {
  const q: Cube = (x, y, z, w, h, d, c, b) => box(x, y, side * (Z + z), w, h, d, c, b)
  const lamp: Light = (x, y, z, s) => light(x, y, side * (Z + z), s)
  const sign = side < 0 ? 0xf2738c : 0x53c7ec
  if (id === 0) {
    for (const x of [-X + 4, 0, X - 4]) {
      for (const n of [-1, 0, 1]) {
        const h = (n ? 6 : 9) + (x === 0 ? 3 : 0)
        const cx = x + n * 2.8
        q(cx, h / 2, 5, 2.5, h, 2.5, 0x7f98de)
        for (let j = 0; j < 7; j++)
          q(cx, h + j * 0.47, 5, 3 - j * 0.4, 0.53, 3 - j * 0.4, j % 2 ? 0xa3dbff : 0xd6f9ff)
        q(cx, h + 0.5, 5, 2.65, 0.45, 2.65, sign)
        q(cx, h + 3.52, 5, 0.25, 0.92, 0.25, amber, 1.3)
        q(cx, h + 3.52, 5, 0.8, 0.26, 0.24, cream, 1.7)
        for (let r = 4; r < h - 0.2; r += 2) lamp(cx, r, 3.6, 0.48)
      }
    }
  } else if (id === 1) {
    // Snow-laden plum trees, tiled eaves and braided bell ropes.
    for (let n = -4; n <= 4; n++) {
      const x = (n * (X - 3)) / 4
      if (n % 3 === 0) {
        for (const t of [-1, 1]) {
          q(x + t * 3, 4.2, 5, 0.66, 8.4, 0.74, red)
          q(x + t * 3, 0.78, 5, 0.85, 1.56, 0.92, ink)
          q(x + t * 3, 5.8, 5, 0.73, 0.22, 0.82, amber)
          lamp(x + t * 4, 6.77, 5, 0.7)
        }
        q(x, 6.5, 5, 8.4, 0.42, 0.57, red)
        q(x, 7.9, 5, 10, 0.7, 1, red)
        for (let j = -6; j <= 6; j++) {
          const y = 8.3 + Math.max(0, Math.abs(j) - 4) * 0.21
          q(x + j * 0.84, y, 5, 0.86, 0.64, 1.42, ink)
          q(x + j * 0.84, y + 0.4, 5, 0.87, 0.18, 1.48, frost)
        }
        q(x, 7.03, 4.3, 1.4, 1.73, 0.32, amber)
        q(x, 7.03, 4.1, 1.15, 1.51, 0.18, ink)
        lamp(x, 7.03, 3.97, 0.38)
        for (let j = -12; j <= 12; j++) {
          const y = 5.3 + 0.005 * j * j
          q(x + j * 0.24, y, 4.62, 0.255, 0.11, 0.1, amber)
          if (j % 4 === 0) q(x + j * 0.24, y - 0.37, 4.62, 0.16, 0.57, 0.06, cream)
        }
      } else {
        q(x, 2.6, 6, 1, 5.2, 0.86, wood)
        for (let j = 0; j < 13; j++) {
          const dx = rand() * 6 - 3,
            y = 5 + rand() * 3.8,
            z = 5 + rand() * 2
          q(x + dx / 2, y * 0.77, z, Math.abs(dx) + 0.34, 0.47, 0.55, wood)
          q(x + dx, y * 0.865, z, 0.41, y * 0.27, 0.52, wood)
          q(x + dx, y, z, 2.2, 1.44, 2.4, j % 2 ? 0xf681a8 : 0xffb1bf)
          q(x + dx, y + 0.83, z, 2, 0.32, 2.1, j % 3 ? 0xffdae5 : frost)
        }
        lamp(x, 3.7, 4, 0.48)
      }
    }
  } else if (id === 2) {
    for (let n = -4; n <= 4; n++) {
      const x = n * 6.4,
        c = [red, 0x4fa9b7, 0xd8786b, 0x937bc2][(n + 4) % 4]
      q(x, 2.7, 6, 5.8, 5.4, 4, wood)
      q(x, 3, 3.96, 5.2, 3, 0.16, 0xffb862, 1.3)
      for (let j = -4; j <= 4; j++) q(x + j * 0.57, 3, 3.84, 0.1, 3.12, 0.14, wood)
      for (const y of [2, 3.6]) q(x, y, 3.8, 5.3, 0.1, 0.22, wood)
      for (let j = 0; j < 5; j++) {
        q(x, 5 + j * 0.48, 6, 6.32, 0.51, 6.5 - j, ink)
        q(x, 5.22 + j * 0.48, 6, 6.33, 0.15, 6.6 - j, frost)
      }
      for (let j = -4; j <= 4; j++) {
        q(x + j * 0.67, 4, 3, 0.66, 1.1, 1, j % 2 ? c : cream)
        q(x + j * 0.67, 4.45, 3.4, 0.66, 0.17, 2, j % 2 ? c : cream)
        if (j % 3 === 0) lamp(x + j * 0.67, 3.16, 2.75, 0.55)
      }
      q(x, 6.2, 2.84, 2.15, 1.64, 0.2, c)
      q(x, 6.23, 2.7, 0.3, 1.1, 0.1, amber, 1.5)
      q(x, 6.23, 2.69, 1.3, 0.3, 0.11, amber, 1.5)
    }
  } else if (id === 3) {
    for (const sx of [-1, 1]) {
      const x = sx * (X - 6)
      for (let j = 0; j < 12; j++) {
        const r = 4 - j * 0.14
        q(x, 0.47 + j * 0.93, 6, r, 0.94, r, j % 4 < 2 ? red : frost)
      }
      q(x, 11.4, 6, 4.1, 0.6, 4.1, ink)
      lamp(x, 12.7, 6, 1.6)
      for (let j = 0; j < 4; j++) q(x, 14.15 + j * 0.45, 6, 4 - j, 0.48, 4 - j, 0x36698c)
    }
    for (let n = -1; n <= 1; n++) {
      const x = n * 14,
        z = n ? 7 : 9
      for (let j = 0; j < 4; j++)
        q(x, 1.1 + j * 0.78, z, 8 + j * 1.4, 0.8, 3 + j * 0.4, [red, 0x314d7d, cream, 0x294366][j])
      q(x, 8.3, z, 0.32, 11.3, 0.32, wood)
      for (let j = 0; j < 10; j++) {
        const w = 5 - j * 0.45
        q(x + w / 2 + 0.26, 5.3 + j * 0.8, z, w, 0.81, 0.14, j % 4 === 0 ? sign : frost)
        q(x - w * 0.38 - 0.2, 5.8 + j * 0.63, z, w * 0.7, 0.64, 0.16, 0x83c6df)
      }
      for (const dx of [-4, -2, 0, 2, 4]) lamp(x + dx, 3.45, z - 2.2, 0.41)
    }
  } else {
    for (let n = -4; n <= 4; n++) {
      const x = (n * (X - 4)) / 4,
        s = n % 2 === 0 ? 1 : -1,
        c = [0xe55889, 0x8479d9, 0xff985b, 0x5cc7bd][(n + 4) % 4]
      if (n % 2) {
        for (let j = 0; j < 16; j++) q(x, 0.32 + j * 0.63, 5, 1.33, 0.64, 1.33, j % 3 ? cream : c)
        for (let i = 0; i < 10; i++) {
          const a = (Math.PI * i) / 9
          q(
            x + s * (1 - Math.cos(a)) * 1.74,
            10.12 + Math.sin(a) * 1.74,
            5,
            0.89,
            1.34,
            1.34,
            i % 4 < 2 ? c : cream
          )
        }
        lamp(x + s * 3.5, 8.96, 5, 0.75)
      } else {
        q(x, 3.8, 5, 0.46, 7.6, 0.46, cream)
        for (let i = -5; i <= 5; i++) {
          const h = Math.round(Math.sqrt(30 - i * i))
          for (let j = -h; j <= h; j++) {
            const a = Math.atan2(j, i) + Math.hypot(i, j) * 0.66
            q(x + 0.44 * i, 9 + 0.44 * j, 5, 0.443, 0.443, 0.96, Math.cos(a * 2) > 0 ? c : cream)
          }
        }
        lamp(x, 9, 4.42, 0.52)
      }
    }
  }
}
