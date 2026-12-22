import { type Part, SOFT, LIGHT } from '../blocks.ts'
import { tint } from '../lighting.ts'

// One merged mesh on the sleeve. The band sits between the shoulder joint
// and cuff, so cloaks, collars, pendants and alternate body sizes stay clear.
const yarns = [
  0x18c5cd, 0xff6443, 0x9563fb, 0xffbf25, 0x3084fa, 0xf53681, 0x39c881, 0xad315d, 0x898ffe, 0x038397,
  0xee8937, 0x6da62e,
]
const stitches = [
  ['####', '....', '....', '####'],
  ['##..', '##..', '..##', '..##'],
  ['#...', '.#..', '..#.', '...#'],
  ['#..#', '.##.', '.##.', '#..#'],
  ['#..#', '#..#', '#..#', '#..#'],
  ['.#..', '####', '.#..', '.#..'],
  ['#...', '....', '..#.', '....'],
  ['.##.', '#..#', '#..#', '.##.'],
]
const icons = [
  ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'],
  ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'],
  ['..###..', '.##....', '##.....', '##.....', '##....#', '.#####.', '..###..'],
  ['...#...', '..###..', '.##.##.', '##...##', '.##.##.', '..###..', '...#...'],
  ['.##.##.', '#######', '.#####.', '...#...', '..###..', '..###..', '...#...'],
  ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
  ['...#...', '.#.#.#.', '#######', '#######', '.#####.', '.......', '.#####.'],
  ['.##.##.', '#..#..#', '#..#..#', '.#####.', '..#.#..', '.#...#.', '#.....#'],
]
export function badge(p: Part, id: number) {
  const color = yarns[id % yarns.length]
  const pattern = stitches[Math.floor(id / yarns.length) % stitches.length]
  const icon = icons[Math.floor(id / (yarns.length * stitches.length))]
  const trim = tint(color, 0.54),
    snow = 0xfff2d7
  p.box(0, -0.194, 0, 0.179, 0.241, 0.199, color, SOFT)
  for (const y of [-0.073, -0.315]) p.box(0, y, 0, 0.182, 0.017, 0.202, trim, SOFT)
  // Two-sided enamel medallion. The ornament is visible in third person as
  // well as when the player faces the camera for a group photograph.
  for (const sign of [-1, 1]) {
    p.box(0, -0.168, 0.102 * sign, 0.142, 0.141, 0.012, trim, SOFT)
    p.glyph(icon, 0, -0.168, 0.111 * sign, 0.016, 0.009, snow, LIGHT)
    for (const x of [-0.036, 0.036]) p.glyph(pattern, x, -0.271, 0.102 * sign, 0.014, 0.009, snow)
  }
  for (let i = 0; i < 4; i++)
    p.box(0.092, -0.168, 0.023 * (i - 1.5), 0.008, 0.023 * (i === 0 || i === 3 ? 1 : 2), 0.019, snow)
}
