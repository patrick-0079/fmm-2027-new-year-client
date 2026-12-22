// Player-made pixels are bounded numeric sRGB values. No URLs or executable
// content are accepted from a save. Index 0 is the upper left of the 16×16 editor.
export const TILE = 16
export const surfaces = ['top', 'bottom', 'shoes', 'head', 'back'] as const
export type Surface = (typeof surfaces)[number]
export const patterns = {
  original: '原织纹',
  solid: '纯色',
  check: '格纹',
  stripe: '条纹',
  heart: '爱心',
  star: '星星',
  snow: '雪花',
  wave: '海浪',
  bloom: '梅花',
  paw: '猫爪',
} as const
export type Pattern = keyof typeof patterns
export type Fabric = Readonly<{
  base: number
  thread: number
  pattern: Pattern
  pixels: Readonly<Record<number, number>>
}>
export type Designs = Readonly<Partial<Record<Surface, Fabric>>>
export const swatches = [
  0xfff1d8, 0xffc1ce, 0xfe719c, 0xcc2f53, 0x9c3151, 0x8c482c, 0xff8745, 0xffca4a, 0x9ece6d, 0x44b297,
  0x206365, 0x6fe5dc, 0x88c1ff, 0x4171c7, 0x383b76, 0xa67ae6, 0xe0b7f3, 0x201e36,
] as const
export const hexColor = (rgb: number) => '#' + rgb.toString(16).padStart(6, '0')
const isRgb = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 0xffffff
export function readDesigns(raw: unknown): Designs {
  const out: Partial<Record<Surface, Fabric>> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const id of surfaces) {
    const fabric = (raw as Designs)[id]
    if (!fabric || !isRgb(fabric.base) || !isRgb(fabric.thread)) continue
    const pattern =
      typeof fabric.pattern === 'string' && Object.hasOwn(patterns, fabric.pattern)
        ? fabric.pattern
        : 'original'
    const pixels: Record<number, number> = {}
    if (fabric.pixels && typeof fabric.pixels === 'object')
      for (let i = 0; i < TILE * TILE; i++) {
        const value = fabric.pixels[i]
        if (isRgb(value)) pixels[i] = value
      }
    out[id] = Object.freeze({
      base: fabric.base,
      thread: fabric.thread,
      pattern,
      pixels: Object.freeze(pixels),
    })
  }
  return Object.freeze(out)
}
export function sameDesigns(a: Designs, b: Designs) {
  return (
    a === b ||
    surfaces.every((key) => {
      const l = a[key],
        r = b[key]
      return (
        l === r ||
        (!!l &&
          !!r &&
          l.base === r.base &&
          l.thread === r.thread &&
          l.pattern === r.pattern &&
          (l.pixels === r.pixels || JSON.stringify(l.pixels) === JSON.stringify(r.pixels)))
      )
    })
  )
}

const motifs = {
  heart: ['.##..##.', '########', '########', '.######.', '..####..', '...##...'],
  star: ['...##...', '...##...', '########', '.######.', '..####..', '.##..##.', '.#....#.'],
  snow: ['#..##..#', '.#.##.#.', '..####..', '########', '########', '..####..', '.#.##.#.', '#..##..#'],
  wave: ['..##....', '.#..#...', '#....###', '........'],
  bloom: ['...##...', '...##...', '###..###', '##.##.##', '..####..', '.##..##.', '.##..##.'],
  paw: ['..#..#..', '..#..#..', '#......#', '#..##..#', '..####..', '.######.', '.##..##.'],
} as const
export function weave(f: Fabric, x: number, y: number, original: number) {
  const { base, thread, pattern } = f
  switch (pattern) {
    case 'original':
      return original
    case 'solid':
      return base
    case 'check':
      return ((x >> 2) + (y >> 2)) % 2 ? thread : base
    case 'stripe':
      return y % 4 === 1 ? thread : base
    default: {
      const motif = motifs[pattern]
      return motif[(15 - y) % motif.length][x % 8] === '#' ? thread : base
    }
  }
}
