import {
  dyes,
  outfits,
  skinTones,
  socks,
  isTrouser,
  baseDye,
  type Appearance,
  type Suit,
} from './wardrobe.ts'
import { TILE, weave, surfaces, type Surface, type Fabric } from './fabrics.ts'
export { TILE } from './fabrics.ts'

// One 16×16 tile per named surface. Tags 0..13 are reserved for world materials.
// Keep these independent of outfit IDs: every rig samples the same surface layout.
export const FIRST_PANEL = 16
export const panel = {
  hair: 16,
  fringe: 17,
  shade: 18,
  light: 19,
  shine: 20,
  ribbon: 21,
  knot: 22,
  shirt: 23,
  sleeve: 24,
  border: 25,
  lining: 26,
  clasp: 27,
  bow: 28,
  tie: 29,
  button: 30,
  hem: 31,
  leg: 32,
  boot: 33,
  toe: 34,
  sole: 35,
  buckle: 36,
  skin: 37,
  sock: 38,
  head: 39,
  back: 40,
} as const
export const atlasHeight = TILE * Object.keys(panel).length
const white = 0xfff8ee
function mix(a: number, b: number, f: number) {
  const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - f) + ((b >> shift) & 255) * f)
  return (channel(16) << 16) | (channel(8) << 8) | channel(0)
}

// The centre six stitches run down the front of the jumper, under the bow.
const stitches: Record<Suit, string[]> = {
  berry: ['......', '.#..#.', '.####.', '..##..', '......', '.#..#.'],
  spring: ['..##..', '######', '..##..', '......', '######', '..##..'],
  bunny: ['.#..#.', '.#..#.', '######', '##..##', '.####.', '..##..'],
  forest: ['..##..', '.####.', '..##..', '.####.', '######', '..##..'],
  nova: ['..##..', '..##..', '######', '.####.', '.#..#.', '#....#'],
  ember: ['#....#', '##..##', '######', '#.##.#', '.####.', '..##..'],
  cocoa: ['.#..#.', '######', '#.##.#', '##..##', '.####.', '..##..'],
  aurora: ['..##..', '.####.', '##..##', '#.##.#', '.####.', '..##..'],
  plum: ['..##..', '######', '##..##', '.####.', '.#..#.', '..##..'],
  sailor: ['..##..', '..##..', '#.##.#', '######', '.####.', '..##..'],
  citrus: ['...##.', '.##...', '######', '####.#', '.####.', '..##..'],
  cow: ['......', '......', '......', '......', '......', '......'],
  tide: ['..##..', '.####.', '######', '.#.#.#', '#.#.#.', '.#.#.#'],
}

export function fabricFor(look: Appearance, id: Surface): Fabric {
  const suit = look[id]
  const base = baseDye(id, suit)
  const colors = outfits[suit === 'none' ? 'berry' : suit]
  const thread =
    id === 'top' && (suit === 'spring' || suit === 'nova')
      ? colors.trim
      : id === 'bottom' && isTrouser(look.bottom)
        ? colors.fabric
        : colors.lining
  return (
    look.designs[id] ?? {
      base,
      thread: thread === base ? colors.trim : thread,
      pattern: 'original',
      pixels: {},
    }
  )
}
function surfaceTag(look: Appearance, id: Surface) {
  if (id === 'top') return panel.shirt
  if (id === 'shoes') return panel.toe
  if (id === 'bottom') return isTrouser(look.bottom) ? panel.leg : panel.hem
  return panel[id]
}

export function paintAtlas(bytes: Uint8Array, look: Appearance) {
  const custom = new Map<number, Fabric>()
  for (const id of surfaces) {
    const f = look.designs[id]
    if (f) custom.set(surfaceTag(look, id), f)
  }
  function tile(tag: number, fill: number | ((x: number, y: number) => number)) {
    const design = custom.get(tag)
    let offset = (tag - FIRST_PANEL) * TILE * TILE * 4
    for (let y = 0; y < TILE; y++)
      for (let x = 0; x < TILE; x++) {
        let c = typeof fill === 'number' ? fill : fill(x, y)
        if (design) c = design.pixels[(TILE - 1 - y) * TILE + x] ?? weave(design, x, y, c)
        bytes[offset++] = c >> 16
        bytes[offset++] = c >> 8
        bytes[offset++] = c
        bytes[offset++] = 255
      }
  }
  tile(panel.skin, skinTones[look.skin][1])
  for (const id of ['head', 'back'] as const) {
    const f = fabricFor(look, id)
    tile(panel[id], (x, y) => (y === 2 && x % 4 === 1 ? mix(f.base, f.thread, 0.38) : f.base))
  }
  const [, root, fringe, shade, light, shine] = dyes[look.hair]
  function locks(base: number) {
    return (x: number, y: number) => {
      const ridge = (x + 3) % 7
      if (y === 10 + ((x >> 2) % 2) && ridge < 4) return mix(base, shine, 0.32)
      return ridge === 1 ? mix(base, light, 0.29) : y < 2 || ridge === 6 ? mix(base, shade, 0.16) : base
    }
  }
  tile(panel.hair, locks(root))
  tile(panel.fringe, locks(fringe))
  tile(panel.shade, shade)
  tile(panel.light, locks(light))
  tile(panel.shine, shine)
  const head = outfits[look.head === 'none' ? 'berry' : look.head]
  tile(panel.ribbon, head.trim)
  tile(panel.knot, mix(head.trim, head.fabric, 0.44))

  // Three asymmetric patches on the 16×16 knit. Mirror between the sleeves
  // and apron so the block pattern does not line up across every seam.
  const spotted = (x: number, y: number) =>
    (x < 5 && y > 8 && y < 15 && x + y < 18 && y - x > 5) ||
    (x > 10 && y < 8 && y > 1 && x - y > 4 && x + y > 14) ||
    (x > 5 && x < 10 && y > 11 && x + y > 19)
  const { lining, trim, hem } = outfits[look.top]
  const { base: fabric, thread } = fabricFor(look, 'top')
  tile(panel.shirt, (x, y) => {
    if (look.top === 'cow') return spotted(x, y) ? trim : fabric
    if (stitches[look.top][12 - y]?.[x - 5] === '#') return thread
    if (x === 0 || x === 15) return mix(fabric, hem, 0.27)
    if (y === 5 && (x % 5 === 1 || x % 5 === 4)) return mix(fabric, lining, 0.38)
    return x % 4 === 0 && y % 3 === 1 ? mix(fabric, white, 0.11) : fabric
  })
  tile(panel.sleeve, (x, y) => {
    const f = look.designs.top
    if (f && f.pattern !== 'original') return y === 2 ? trim : weave(f, x, y, fabric)
    if (look.top === 'cow') return y < 3 ? lining : spotted(15 - x, y) ? trim : fabric
    if (y === 3 || y === 6) return trim
    if (y === 4 || y === 5) return (x + y) & 1 ? lining : mix(lining, fabric, 0.32)
    if (y === 11 && x % 4 === 1) return mix(fabric, lining, 0.37)
    return y === 15 ? mix(fabric, hem, 0.18) : fabric
  })
  tile(panel.border, mix(fabric, trim, 0.52))
  tile(panel.lining, lining)
  tile(panel.clasp, mix(lining, fabric, 0.41))
  tile(panel.bow, trim)
  tile(panel.tie, mix(trim, hem, 0.2))
  tile(panel.button, look.top === 'spring' ? 0xffca57 : mix(lining, white, 0.46))

  const lower = fabricFor(look, 'bottom')
  const skirt = { ...outfits[look.bottom], hem: lower.base }
  tile(panel.hem, (x, y) => {
    if (look.bottom === 'cow') return y < 2 ? skirt.lining : spotted(15 - x, y) ? skirt.trim : skirt.hem
    if (y < 2) return skirt.trim
    if (look.bottom === 'berry' || look.bottom === 'bunny') {
      const check = ((x >> 1) & 1) + ((y >> 2) & 1)
      return mix(skirt.hem, lower.thread, check * 0.34)
    }
    if (y === 4 + Math.abs((x % 4) - 2)) return lower.thread
    if (y === 11 && x % 4 === 2) return skirt.trim
    return x % 4 === 0 ? mix(skirt.hem, skirt.fabric, 0.39) : skirt.hem
  })
  const pants = isTrouser(look.bottom)
  const sock = look.socks === 'none' ? skinTones[look.skin][1] : socks[look.socks][1]
  tile(panel.leg, (x, y) => {
    if (!pants && look.socks === 'none') return sock
    const base = pants ? skirt.hem : sock
    if (y === 4 || y === 10) return mix(base, pants ? lower.thread : skirt.fabric, 0.72)
    if (y === 5 && x % 4 === 0) return skirt.trim
    return x < 2 || x > 13 ? mix(base, skirt.trim, 0.23) : base
  })

  tile(panel.sock, sock)
  const shoe = outfits[look.shoes === 'none' ? 'berry' : look.shoes]
  const { base: leather, thread: stitch } = fabricFor(look, 'shoes')
  tile(panel.boot, (x, y) =>
    y > 11
      ? shoe.lining
      : x < 2 || x > 13
        ? shoe.trim
        : look.designs.shoes
          ? weave(look.designs.shoes, x, y, leather)
          : leather
  )
  tile(panel.toe, (x, y) => (y > 11 && (x === 3 || x === 12) ? stitch : mix(leather, shoe.lining, 0.1)))
  tile(panel.sole, mix(shoe.hem, 0x1c192f, 0.48))
  tile(panel.buckle, shoe.lining)
}

// Return the exact UV tile used in the shader with the first row at the top.
export function editorPixels(look: Appearance, part: Surface) {
  const bytes = new Uint8Array(TILE * atlasHeight * 4)
  paintAtlas(bytes, look)
  const offset = (surfaceTag(look, part) - FIRST_PANEL) * TILE * TILE * 4
  return Array.from({ length: TILE * TILE }, (_, i) => {
    const p = offset + ((TILE - 1 - Math.floor(i / TILE)) * TILE + (i % TILE)) * 4
    return (bytes[p] << 16) | (bytes[p + 1] << 8) | bytes[p + 2]
  })
}
