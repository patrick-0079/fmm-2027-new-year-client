import {
  type Part,
  WOOD,
  BEAM,
  SOFT,
  GINGHAM,
  LIGHT,
  pine,
  cream,
  walnut,
  oak,
  pink,
  gold,
  heart,
  star,
} from './blocks.ts'
import { bouquet } from './props.ts'

// Paint the pictures in a tiny indexed grid first. Run-length strips make
// a complete framed landscape about as cheap to draw as a single flower bed.
function landscape(id: number) {
  const palettes = [
    [0x303266, 0x534b92, 0x876cb7, 0xf39cb3, 0xffdbab, 0x654b8d, 0x353968],
    [0x4976a5, 0x82b3c2, 0xffc295, 0xfe956a, 0xffe28e, 0xb86a73, 0x583e60],
    [0x29325e, 0x284976, 0x34758f, 0x56b1b8, 0xaaf2cc, 0x267790, 0x213962],
    [0x654477, 0xa5507c, 0xe6707d, 0xf99778, 0xffc685, 0xb74461, 0x663252],
    [0x191d4f, 0x352d6f, 0x6550a1, 0x8d7ec8, 0xadb9ee, 0x615aa7, 0x383168],
  ]
  const col = palettes[id],
    w = 32,
    h = 19
  const grid = Array.from({ length: h }, (_, y) => Array<number>(w).fill(col[Math.min(4, Math.floor(y / 3))]))
  const dot = (x: number, y: number, color: number) => {
    if (x >= 0 && y >= 0 && x < w && y < h) grid[y][x] = color
  }
  function shape(x: number, y: number, color: number, rows: string[]) {
    rows.forEach((row, j) =>
      [...row].forEach((c, i) => {
        if (c === '#') dot(x + i, y + j, color)
      })
    )
  }
  for (let i = 0; i < 18; i++) dot((7 * i + id * 3) % w, (3 * i + i * i + id) % 9, 0xffefcc)
  if (id < 2 || id === 3) {
    const x = id === 1 ? 19 : 7
    shape(x, 2, 0xffebac, ['.###.', '#####', '#####', '#####', '.###.'])
    if (id === 0) shape(x + 2, 1, col[0], ['.###.', '#####', '#####', '#####', '.###.'])
  }
  for (let x = 0; x < w; x++) {
    const y = 8 + Math.round(Math.abs(((x + id * 5) % 13) - 6) * 0.916)
    for (let j = y; j < h; j++) dot(x, j, j < y + 2 && y <= 10 ? 0xffe5d9 : col[5])
    for (let j = 13 + Math.round(1.8 * Math.sin(x * 0.28 + id)); j < h; j++) dot(x, j, col[6])
  }
  if (id === 2) {
    // Floating whale above an aurora.
    shape(5, 2, 0x97d3dc, [
      '....................##',
      '.....######......#.###',
      '...###########...#####',
      '.##############...###',
      '####################.',
      '###################..',
      '###########..####....',
      '.###########.........',
      '..####..####.........',
    ])
    shape(5, 7, 0xfff2cf, ['##########........', '.######.###.......', '..####...##.......'])
    dot(9, 6, 0x362f57)
    for (let i = 0; i < 5; i++) dot(3 + i * 6, 15 - (i % 2), 0x80b3c2)
  } else if (id === 3) {
    shape(10, 4, 0xfc8749, [
      '##........##',
      '###......###',
      '############',
      '############',
      '############',
      '############',
      '.##########.',
      '..########..',
    ])
    shape(10, 9, cream, ['###......###', '.####..####.', '..########..', '....####....'])
    for (const x of [13, 18]) dot(x, 8, 0x461e3a)
    dot(15, 10, 0x461e3a)
    dot(16, 10, 0x461e3a)
  } else if (id === 4) {
    for (const [x, y, color] of [
      [9, 6, 0xffacb8],
      [23, 4, 0xffd087],
    ]) {
      shape(x - 4, y - 4, color, [
        '....#....',
        '.#..#..#.',
        '..#...#..',
        '....#....',
        '##.#.#.##',
        '....#....',
        '..#...#..',
        '.#..#..#.',
        '....#....',
      ])
      dot(x, y, cream)
    }
  } else {
    for (const x of [2, 6, 26, 29])
      shape(x - 2, 10 + (x % 3), col[6], ['..#..', '.###.', '..#..', '.###.', '#####', '..#..'])
    if (id === 0) {
      shape(15, 8, 0xe8cbea, ['...##...', '..####..', '.######.', '########'])
      shape(16, 11, 0x9a4b49, ['######', '######', '######', '######'])
      shape(17, 12, 0xffcf77, ['##..#', '##..#'])
    } else
      for (let x = 8; x < 22; x++)
        for (let y = 14; y < 19; y++)
          if (x > 11 - (y - 14) && x < 18 + y - 14) dot(x, y, (x + y) % 7 ? 0xe99584 : 0xfed89f)
  }
  return grid
}
const pictures = Array.from({ length: 5 }, (_, i) => landscape(i))
export function painting(q: Part, id: number, s = 1) {
  const pixels = pictures[id],
    pixel = 0.069 * s,
    w = 32 * pixel,
    h = 19 * pixel
  q.block(0, 0.047, w + 0.329 * s, 0.194, h / 2 + 0.165 * s, -h / 2 - 0.165 * s)
  q.box(0, 0, 0, w + 0.329 * s, h + 0.329 * s, 0.122, walnut, WOOD)
  q.box(0, 0, 0.065, w + 0.209 * s, h + 0.209 * s, 0.029, 0xefbd79)
  q.box(0, 0, 0.085, w + 0.159 * s, h + 0.159 * s, 0.024, cream)
  for (const a of [-1, 1])
    for (const b of [-1, 1]) q.cube(a * (w / 2 + 0.106 * s), b * (h / 2 + 0.106 * s), 0.091, 0.072 * s, gold)
  pixels.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      let end = x + 1
      while (end < row.length && row[end] === row[x]) end++
      q.box(
        ((end + x) / 2 - 16) * pixel,
        (9 - y) * pixel,
        0.11,
        (end - x) * pixel,
        pixel,
        0.028,
        row[x],
        SOFT
      )
      x = end
    }
  })
}
export function library(p: Part) {
  p.solid(0, 1.353, 0, 3.029, 2.694, 0.883, pine, WOOD)
  for (const s of [-1, 0, 1]) {
    p.box(s * 1.433, 1.334, 0.41, 0.153, 2.661, 0.285, oak, BEAM)
    for (let j = 0; j < 4; j++) {
      const y = 0.22 + 0.614 * j
      if (s === 0) continue
      const q = p.at(0.716 * s, y, 0.463)
      for (let i = 0; i < 7; i++) {
        const h = 0.258 + 0.199 * p.rnd()
        const b = q.at((i - 3) * 0.168, 0, 0.014 * p.rnd())
        b.box(
          0,
          h / 2,
          0,
          0.157,
          h,
          0.154,
          [0xa6485b, 0x369885, 0xf5bd6e, 0x5777b3, 0x994d72, 0x92c6ae][(i + j + s + 1) % 6],
          SOFT
        )
        for (const k of [0.176, 0.787]) b.box(0, h * k, 0.081, 0.146, 0.026, 0.016, cream)
      }
    }
  }
  for (let j = 0; j <= 4; j++) p.solid(0, 0.164 + j * 0.614, 0.386, 3.069, 0.111, 0.416, 0xdb9569, WOOD)
  p.block(0, 0.491, 2.827, 0.118, 2.67, 0.22)
  p.action('bookcase', '抽出一本星图', 0.58, 1.46, 0.557, 1.84)
}

export function readingNook(q: Part) {
  // A compact velvet loveseat, side table and a shaded standing lamp.
  q.solid(0, 0.349, 0, 2.48, 0.637, 1.193, 0x63548e, SOFT)
  q.solid(0, 0.945, -0.488, 2.486, 0.932, 0.321, 0x857ac4, SOFT)
  for (const s of [-1, 1]) {
    q.solid(s * 0.51, 0.709, 0.107, 0.99, 0.225, 0.933, 0xbbb0e8, GINGHAM)
    q.solid(s * 1.138, 0.754, 0.03, 0.246, 0.616, 1.167, 0x7864ad, SOFT)
    const c = q.at(s * 0.736, 1.095, -0.18, -0.22 * s)
    c.solid(0, 0, 0, 0.537, 0.564, 0.294, s > 0 ? cream : pink, SOFT)
    c.glyph(heart, 0, 0, 0.165, 0.052, 0.047, s > 0 ? pink : cream)
  }
  q.action('benchNook', '坐进紫藤双人椅', 0, 0.813, 0.317, 1.934)
  const t = q.at(-0.12, 0, 2.043)
  t.solid(0, 0.365, 0, 0.29, 0.723, 0.29, oak, BEAM)
  for (const y of [0.088, 0.716]) t.solid(0, y, 0, 0.836, 0.123, 0.859, pine, WOOD)
  bouquet(t.at(0, 0.78, 0), 1.1)
  const light = q.at(1.854, 0, -0.13)
  light.solid(0, 0.066, 0, 0.608, 0.132, 0.608, walnut, WOOD)
  light.solid(0, 1.03, 0, 0.129, 1.992, 0.129, oak, BEAM)
  for (let i = 0; i < 6; i++) {
    const w = 0.84 - 0.078 * i
    light.solid(0, 1.785 + 0.115 * i, 0, w, 0.117, w, i === 0 ? gold : 0xffdb9e, LIGHT)
  }
  light.glow(0, 1.962, 0, 2.233, 0.36)
  light.light(0, 1.951, 0.269, 4.472, 1.821)
}
export function skyRug(p: Part) {
  // Stepped oval with a crescent, constellations and a woven border.
  for (let i = -12; i <= 12; i++) {
    const w = Math.sqrt(1 - (i / 13) ** 2) * 3.8
    for (const [j, color] of [0x654676, 0xe3a478, 0x965689, 0x7265a2].entries()) {
      p.box(0, 0.021 + j * 0.009, i * 0.227, w * 2 - j * 0.313, 0.018, 0.227, color, SOFT)
    }
  }
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      p.box(0, 0.061, s * (2.554 + 0.093 * t), 2.577, 0.014, 0.086, t > 0 ? gold : cream, SOFT)
      for (const x of [1.245, 2.068, 2.651]) {
        const z = s * (2.204 - (x - 1) * 0.612)
        p.box(t * x, 0.062, z, 0.209, 0.022, 0.209, cream, SOFT, Math.PI / 4)
      }
    }
  }
  for (const [x, z, k, icon] of [
    [-1.802, 0.223, 0.112, star],
    [1.729, -0.47, 0.14, star],
    [1.478, 0.83, 0.089, star],
    [
      0,
      0,
      0.211,
      [
        '...####..',
        '..###....',
        '.###.....',
        '###......',
        '###....#.',
        '.###..###',
        '.########',
        '..######.',
        '...####..',
      ],
    ],
  ] as const) {
    icon.forEach((row, i) => {
      for (const m of row.matchAll(/#+/g))
        p.box(
          x + (m.index + m[0].length / 2 - row.length / 2) * k,
          0.074,
          z + (i - icon.length / 2) * k,
          m[0].length * k,
          0.021,
          k,
          k > 0.17 ? 0xffcd72 : cream,
          SOFT
        )
    })
  }
}
