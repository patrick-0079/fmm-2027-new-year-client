// One palette and one inlaid mark per arena. Keep side details flush with
// their cover: players and projectiles see the same silhouette as the server.
import { rink } from './layout.ts'

type Box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: number,
  bright?: number
) => void
const white = 0xfffbec
const styles = [
  {
    base: 0x637eb7,
    wall: 0x98bbe8,
    edge: 0xf9ce70,
    top: 0xd9f5ff,
    ink: 0x3355a4,
    mark: [
      '....#....',
      '....#....',
      '...###...',
      '#########',
      '.#######.',
      '..#####..',
      '..##.##..',
      '.#.....#.',
      '.........',
    ],
  },
  {
    base: 0x60283c,
    wall: 0xc84451,
    edge: 0xffc464,
    top: 0xffeadf,
    ink: 0xd93d64,
    mark: [
      '...###...',
      '...###...',
      '##.###.##',
      '####.####',
      '###...###',
      '..##.##..',
      '.#######.',
      '.###.###.',
      '..#...#..',
    ],
  },
  {
    base: 0x653653,
    wall: 0xab5745,
    edge: 0xffca5d,
    top: 0xffebad,
    ink: 0xcc3240,
    mark: [
      '..#####..',
      '...###...',
      '.#######.',
      '##.###.##',
      '##.###.##',
      '.#######.',
      '...###...',
      '..#####..',
      '....#....',
    ],
  },
  {
    base: 0x234262,
    wall: 0x337ca5,
    edge: 0x61ffe6,
    top: 0xb3e5f6,
    ink: 0x195778,
    mark: [
      '...###...',
      '...#.#...',
      '...###...',
      '....#....',
      '..#####..',
      '#...#...#',
      '##..#..##',
      '.###.###.',
      '...###...',
    ],
  },
  {
    base: 0x853f75,
    wall: 0xe985af,
    edge: 0xffde9f,
    top: 0xffeff5,
    ink: 0xb05198,
    mark: [
      '......#..',
      '.....###.',
      '...##.##.',
      '..####...',
      '.##.###..',
      '..##.##..',
      '##.###...',
      '###......',
      '.#.......',
    ],
  },
]

export function mosaic(id: number, q: Box, x: number, y: number, z: number, size: number) {
  const { mark, ink } = styles[id]
  mark.forEach((row, i) =>
    [...row].forEach((c, k) => {
      if (c === '#') q(x + (k - 4) * size, y, z + (i - 4) * size, size * 0.99, 0.012, size * 0.99, ink)
    })
  )
}
export function terraces(id: number, q: Box, cast: (x: number, z: number, w: number, d: number) => void) {
  const { base, wall, edge, top } = styles[id]
  // The first piece is a landing. The next eight form the flight of stairs.
  for (const [i, [x, z, w, d, h]] of rink.platforms.entries()) {
    const deck = i % 9 === 0
    if (deck) cast(x, z, w, d)
    q(x, (h - 0.095) / 2, z, w - 0.012, h - 0.095, d - 0.012, deck ? wall : base)
    q(x, h - 0.078, z, w - 0.004, 0.047, d - 0.004, deck ? base : edge, 1.08)
    q(x, h - 0.028, z, w, 0.056, d, top)
    if (!deck) {
      const alongX = w < d
      for (const k of [-1, 1]) {
        q(
          x + (alongX ? 0 : k * 1.19),
          h + 0.003,
          z + (alongX ? k * 1.19 : 0),
          alongX ? w : 0.15,
          0.009,
          alongX ? 0.15 : d,
          wall
        )
      }
      continue
    }
    mosaic(id, q, x, h + 0.006, z, 0.177)
    for (const k of [-1, 1]) {
      q(x + k * (w / 2 - 0.12), h + 0.003, z, 0.085, 0.01, d - 0.24, edge)
      q(x, h + 0.003, z + k * (d / 2 - 0.12), w - 0.24, 0.01, 0.085, edge)
    }
    for (let face = 0; face < 4; face++) {
      const side = face < 2,
        sign = face % 2 ? 1 : -1,
        length = side ? w : d
      const panel = (
        u: number,
        v: number,
        width: number,
        tall: number,
        color: number,
        depth = 0.035,
        bright = 1
      ) => {
        q(
          x + (side ? u : sign * (w / 2 - 0.004)),
          v,
          z + (side ? sign * (d / 2 - 0.004) : u),
          side ? width : depth,
          tall,
          side ? depth : width,
          color,
          bright
        )
      }
      panel(0, h * 0.13, length - 0.055, h * 0.24, base)
      panel(0, h - 0.24, length - 0.04, 0.08, edge)
      for (const s of [-1, 1]) {
        panel((length / 2 - 0.17) * s, h * 0.47, 0.21, h * 0.93, base, 0.07)
        panel((length / 2 - 0.17) * s, h * 0.78, 0.21, 0.075, edge, 0.08)
      }
      if (id === 0) {
        // Star keep. Tall inset windows, amber diamond mullions.
        for (const u of [-0.27, 0, 0.27]) {
          const offset = u * length
          panel(offset, h * 0.5, 0.56, h * 0.53, base, 0.038)
          panel(offset, h * 0.49, 0.365, h * 0.4, 0xffde84, 0.05, 1.24)
          panel(offset, h * 0.704, 0.183, 0.145, 0xfff3ae, 0.054, 1.4)
          panel(offset, h * 0.54, 0.041, h * 0.45, base, 0.06)
          panel(offset, h * 0.49, 0.416, 0.043, base, 0.061)
        }
      } else if (id === 1) {
        // Lacquered shrine balusters and a white paper prayer rope.
        panel(0, h * 0.67, length - 0.5, 0.132, base, 0.059)
        for (let i = -5; i <= 5; i++) {
          const u = (i * (length - 0.83)) / 10
          panel(u, h * 0.43, 0.094, h * 0.44, 0x9e2032, 0.063)
          panel(u, h * 0.62 + 0.013 * i * i, 0.31, 0.05, edge, 0.075)
          if (i % 2 === 0) panel(u, h * 0.56 + 0.013 * i * i, 0.122, 0.231, white, 0.076)
        }
      } else if (id === 2) {
        // Night stalls, striped awning, hanging lanterns and lit counter.
        panel(0, h * 0.49, length - 0.54, h * 0.42, 0x462843, 0.043)
        for (let i = -4; i <= 4; i++) {
          panel(
            (i * (length - 0.36)) / 9,
            h * 0.756,
            (length - 0.36) / 9 - 0.008,
            0.287,
            i % 2 ? 0xee4850 : white,
            0.064
          )
          if (i % 2 === 0) panel((i * (length - 0.92)) / 9, h * 0.399, 0.176, 0.24, edge, 0.052, 1.23)
        }
        for (const u of [-0.263, 0, 0.263]) {
          panel(u * length, h * 0.581, 0.243, 0.336, 0xfe6144, 0.06, 1.28)
          panel(u * length, h * 0.581, 0.16, 0.24, 0xffce5a, 0.071, 1.4)
        }
        panel(0, h * 0.305, length - 0.5, 0.1, 0xe69851, 0.076)
      } else if (id === 3) {
        // Steel caissons, light strips and a lifesaver.
        for (let i = -4; i <= 4; i++) panel((i * (length - 0.87)) / 8, h * 0.515, 0.068, h * 0.542, base)
        for (let i = 0; i < 16; i++) {
          const angle = (i * Math.PI) / 8
          panel(
            0.37 * Math.cos(angle),
            h * 0.49 + 0.37 * Math.sin(angle),
            0.175,
            0.174,
            i % 4 < 2 ? 0xff6143 : white,
            0.064
          )
        }
        for (const s of [-1, 1]) panel(s * length * 0.33, 0.61 * h, 0.56, 0.113, edge, 0.061, 1.28)
      } else {
        // Sponge cake with jam, sprinkles and a scalloped icing edge.
        panel(0, h * 0.421, length - 0.42, 0.218, 0xffdf98, 0.058)
        panel(0, h * 0.51, length - 0.44, 0.087, 0xc1306f, 0.054)
        for (let i = -4; i <= 4; i++) {
          const u = ((length - 0.54) * i) / 9
          panel(u, h * 0.742, (length - 0.54) / 9, 0.29, white, 0.059)
          panel(u, h * 0.671, (length - 0.54) / 9 - 0.08, i % 2 ? 0.23 : 0.37, white, 0.069)
          panel(u, h * 0.711, 0.08, 0.092, [0xf97988, 0x9edddb, 0xfec54b][(i + 4) % 3], 0.08)
        }
      }
    }
  }
}
