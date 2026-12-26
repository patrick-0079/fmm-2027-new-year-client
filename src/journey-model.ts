import { Build, type Part, LIGHT, SOFT, WOOD, cream, gold, snow, star, walnut } from './blocks.ts'
import { type JourneyItem, travelToy } from './core/items.ts'
import type { Trinket } from './core/passport.ts'
import { fitFaces } from './fit-faces.ts'
import { drawKeepsake } from './keepsakes.ts'
import type { Brick } from './lighting.ts'

const ink = 0x293254,
  mint = 0x55ddcc,
  butter = 0xffda63,
  coral = 0xed5157,
  blush = 0xff9caa,
  iris = 0x9491ef,
  aqua = 0x78caef,
  cobalt = 0x527db2
const sides = [-1, 1]

// Miniature toys fold moving joints into their resting pose. One batch per
// hand, with the same materials as the rest of the avatar, even in a crowd.
function rabbit(p: Part) {
  p.box(0, 0.16, 0, 0.34, 0.31, 0.3, cream, SOFT)
  p.box(0, 0.167, 0.149, 0.214, 0.222, 0.048, butter, LIGHT)
  p.box(0, 0.282, 0, 0.395, 0.088, 0.382, coral, SOFT)
  p.box(-0.14, 0.211, 0.174, 0.088, 0.203, 0.051, coral)
  p.cube(0.043, 0.264, 0.195, 0.078, gold, LIGHT)
  p.box(0, 0.448, 0.012, 0.458, 0.274, 0.394, cream, SOFT)
  p.box(0, 0.551, 0.018, 0.364, 0.126, 0.348, cream, SOFT)
  p.cube(0, 0.408, 0.216, 0.046, blush)
  p.cube(0, 0.111, -0.168, 0.144, snow)
  p.box(0, 0.232, -0.2, 0.07, 0.158, 0.046, coral)
  for (const s of sides) {
    p.box(0.109 * s, 0.719, 0, 0.116, 0.267, 0.134, cream, SOFT)
    p.box(0.109 * s, 0.738, 0.064, 0.064, 0.17, 0.041, blush, LIGHT)
    p.box(0.138 * s, 0.053, 0.066, 0.135, 0.106, 0.251, cream, SOFT)
    p.box(0.183 * s, 0.164, 0.085, 0.081, 0.127, 0.128, cream, SOFT)
    p.box(0.109 * s, 0.462, 0.211, 0.058, 0.074, 0.029, ink)
    p.box(0.143 * s, 0.406, 0.211, 0.067, 0.037, 0.024, blush)
  }
  p.box(0.126, 0.746, 0.081, 0.144, 0.048, 0.056, coral)
  p.cube(0.173, 0.746, 0.109, 0.06, butter, LIGHT)
  p.box(0.126, 0.746, -0.069, 0.144, 0.048, 0.056, coral)
}

function fish(p: Part, body: number, fin: number) {
  p.box(0.032, 0, 0, 0.332, 0.178, 0.131, body, SOFT)
  p.box(0.011, 0.01, 0, 0.211, 0.213, 0.148, body, SOFT)
  p.box(-0.164, 0.017, 0, 0.119, 0.084, 0.075, body)
  p.box(0.002, -0.071, 0, 0.253, 0.039, 0.152, cream, LIGHT)
  p.box(-0.027, 0.115, 0, 0.122, 0.074, 0.039, fin)
  for (const s of sides) {
    p.box(-0.225, 0.026 + s * 0.05, 0, 0.069, 0.093, 0.089, fin)
    p.box(-0.27, 0.026 + s * 0.085, 0, 0.063, 0.071, 0.067, fin)
    p.cube(0.132, 0.03, s * 0.068, 0.069, cream)
    p.cube(0.141, 0.031, s * 0.101, 0.04, ink)
    p.box(-0.031, -0.006, s * 0.081, 0.096, 0.061, 0.043, fin, LIGHT)
    p.cube(-0.102, 0.037, s * 0.067, 0.032, butter, LIGHT)
  }
}

function kite(p: Part) {
  fish(p.at(0.039, 0.203, 0), coral, butter)
  for (const s of sides) {
    p.box(0.118, 0.206, 0.067 * s, 0.036, 0.19, 0.018, cream)
    p.box(-0.044, 0.186, s * 0.132, 0.157, 0.059, 0.14, coral, SOFT, s * 0.46)
    p.box(-0.112, 0.179, s * 0.193, 0.083, 0.032, 0.085, cream, LIGHT)
  }
  // Bridle and the little spool of gold thread.
  p.box(0, 0.056, 0, 0.016, 0.136, 0.018, cream)
  p.box(0, -0.034, 0, 0.097, 0.067, 0.061, gold, LIGHT)
  for (const s of sides) p.box(0.048 * s, -0.034, 0, 0.021, 0.089, 0.086, walnut, WOOD)
}

function lanterns(p: Part) {
  fish(p.at(-0.049, 0.164, 0.052), mint, cobalt)
  fish(p.at(0.049, 0.429, -0.041, Math.PI), coral, butter)
  p.box(0, 0.227, 0, 0.03, 0.51, 0.031, gold)
  for (const s of sides) {
    p.cube(s * 0.119, 0.297 + 0.13 * s, -0.039 * s, 0.058, butter, LIGHT)
    p.box(0.044 * s, 0.038, 0.046, 0.032, 0.1, 0.035, coral)
  }
  p.box(0, 0.048, 0.043, 0.14, 0.061, 0.084, butter, LIGHT)
}

function boot(p: Part) {
  p.box(0, 0.022, 0, 0.652, 0.062, 0.291, ink, SOFT)
  p.box(0, 0.066, 0, 0.672, 0.05, 0.308, butter, LIGHT)
  p.box(0, 0.142, 0, 0.626, 0.117, 0.285, iris, SOFT)
  p.box(-0.101, 0.233, 0, 0.419, 0.146, 0.298, iris, SOFT)
  p.box(-0.142, 0.349, 0, 0.321, 0.17, 0.271, cobalt)
  p.box(-0.142, 0.435, 0, 0.36, 0.081, 0.313, cream, SOFT)
  for (let i = 0; i < 3; i++) p.box(0.053 + i * 0.053, 0.302 - i * 0.05, 0, 0.064, 0.057, 0.323, cream)
  for (const s of sides) {
    p.glyph(star, -0.14, 0.231, 0.154 * s, 0.034, 0.046, butter, LIGHT)
    for (let i = 0; i < 3; i++)
      p.box(-0.283 - 0.061 * i, 0.157 + i * 0.049, s * 0.095, 0.093, 0.072, 0.076, i % 2 ? aqua : mint, LIGHT)
  }
}

// Four runs per fold instead of a separate box for every paper pixel.
// The brooch, paper wheel and confetti toy have different hubs and grips.
function rotor(p: Part, palette: number[], capped = false) {
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const a = (Math.PI * i) / 2,
        u = 0.056 + j * 0.063,
        w = 0.06 + j * 0.052
      const trim = capped && j === 3
      p.box(
        Math.cos(a) * u - Math.sin(a) * w * 0.41,
        Math.sin(a) * u + Math.cos(a) * w * 0.41,
        0.014 * j,
        i % 2 ? w : 0.072,
        i % 2 ? 0.072 : w,
        0.049,
        trim ? cream : palette[i],
        trim ? LIGHT : SOFT
      )
    }
  p.cube(0, 0, 0.027, 0.119, gold)
}

function wheel(p: Part) {
  p.box(0, 0.168, 0, 0.049, 0.588, 0.053, walnut, WOOD)
  for (let i = 0; i < 5; i++) p.box(0, 0.044 * i - 0.09, 0, 0.074, 0.044, 0.071, i % 2 ? coral : cream)
  p.cube(0, -0.142, 0, 0.086, butter, LIGHT)
  p.box(0, 0.433, 0.037, 0.153, 0.108, 0.133, gold)
  rotor(p.at(0, 0.433, 0.11), [coral, mint, iris, butter], true)
  p.glyph(star, 0, 0.433, 0.201, 0.025, 0.043, butter, LIGHT)
}

function umbrella(p: Part) {
  p.box(0, 0.139, 0, 0.039, 0.456, 0.041, gold)
  p.box(0.042, -0.085, 0, 0.129, 0.044, 0.055, iris)
  p.box(0.092, -0.06, 0, 0.044, 0.084, 0.049, iris)
  p.box(0, 0.351, 0, 0.644, 0.205, 0.423, aqua, SOFT)
  p.box(0, 0.457, 0, 0.486, 0.141, 0.346, iris, SOFT)
  p.box(0, 0.521, 0, 0.265, 0.082, 0.232, aqua, SOFT)
  p.cube(0, 0.592, 0, 0.087, butter, LIGHT)
  for (const s of sides) {
    p.box(0.236 * s, 0.335, 0, 0.163, 0.181, 0.451, iris, SOFT)
    p.cube(0.084 * s, 0.368, 0.214, 0.054, ink)
    p.box(0.15 * s, 0.321, 0.222, 0.064, 0.028, 0.031, blush)
  }
  p.box(0, 0.328, 0.218, 0.054, 0.023, 0.026, cream, LIGHT)
  for (let j = -2; j <= 2; j++) {
    const x = j * 0.14,
      h = Math.abs(j) === 1 ? 0.121 : 0.206
    p.box(x, 0.244, 0, 0.144, 0.066, 0.48, j % 2 ? cream : mint, LIGHT)
    if (j) {
      p.box(x, 0.215 - h / 2, 0.135, 0.023, h, 0.025, iris)
      p.cube(x, 0.215 - h, 0.135, 0.063, j % 2 ? blush : mint, LIGHT)
    }
  }
}

function whale(p: Part, procession: boolean) {
  const blue = procession ? 0x658bdf : 0x548dbb
  p.box(-0.078, 0, 0, 0.421, 0.209, 0.237, blue, SOFT)
  p.box(-0.076, 0.088, 0, 0.324, 0.092, 0.201, aqua, SOFT)
  p.box(-0.082, -0.095, 0, 0.367, 0.089, 0.222, cream)
  p.box(0.152, 0.024, 0, 0.132, 0.129, 0.142, blue, SOFT)
  p.box(0.231, 0.074, 0, 0.094, 0.123, 0.102, blue, SOFT)
  for (const s of sides) {
    p.cube(-0.197, 0.002, 0.12 * s, 0.052, ink)
    p.box(-0.142, -0.032, 0.122 * s, 0.046, 0.025, 0.021, blush)
    p.box(0.027, -0.037, 0.139 * s, 0.119, 0.062, 0.101, procession ? butter : iris, SOFT, -0.41 * s)
    p.box(0.249 + 0.059 * s, 0.151, 0, 0.103, 0.075, 0.081, aqua)
    p.box(0.249 + 0.096 * s, 0.189, 0, 0.063, 0.047, 0.061, aqua)
  }
  if (procession) {
    p.glyph(star, -0.078, 0.185, 0, 0.029, 0.082, butter, LIGHT)
    const colors = [0xff8c92, 0x72dfff, 0xffb647, 0xc0a6ff, 0xff8fcb, 0x7affdf, 0xffea89]
    for (let i = -3; i <= 3; i++) {
      const x = 0.109 * i,
        y = 0.386 - 0.018 * i * i
      p.box(x, y, 0, 0.079, 0.094, 0.081, colors[i + 3], LIGHT)
      p.box(x, y, 0, 0.068, 0.116, 0.067, gold)
      p.box(x, y - 0.062, 0, 0.019, 0.073, 0.022, coral)
    }
  } else {
    p.box(-0.121, 0.172, 0, 0.037, 0.098, 0.042, mint, LIGHT)
    for (const s of sides) p.cube(-0.121 + 0.059 * s, 0.231, 0, 0.057, mint, LIGHT)
  }
}

function popup(p: Part) {
  p.box(0, 0.03, 0, 0.753, 0.076, 0.363, ink, WOOD)
  p.box(0, 0.081, 0, 0.712, 0.062, 0.338, cream)
  p.box(0, 0.052, 0, 0.073, 0.118, 0.375, gold)
  p.box(0.132, 0.041, 0.174, 0.058, 0.027, 0.144, coral)
  for (const s of sides) p.box(0.324 * s, 0.109, 0, 0.067, 0.058, 0.353, iris)
  whale(p.at(-0.019, 0.252, 0), false)
}

function book(p: Part) {
  p.box(0, 0.311, 0, 0.449, 0.583, 0.111, cream)
  p.box(-0.22, 0.316, 0, 0.06, 0.643, 0.183, gold)
  p.box(0.136, 0.033, 0, 0.091, 0.251, 0.037, 0xff607a)
  for (const s of sides) {
    p.box(0, 0.316, 0.068 * s, 0.474, 0.641, 0.042, 0x27799d, SOFT)
    for (const k of sides) p.box(0.017, 0.316 + 0.27 * k, 0.093 * s, 0.436, 0.025, 0.031, gold)
    p.glyph(star, 0.013, 0.324, 0.094 * s, 0.042, 0.04, butter, LIGHT)
  }
}

const toys: Record<Trinket, (p: Part) => void> = {
  hare: rabbit,
  kite,
  fish: lanterns,
  comet: boot,
  wheel,
  jelly: umbrella,
  whale: popup,
}

function miniature(p: Part, id: JourneyItem) {
  const toy = travelToy(id)
  if (toy) return toys[toy](p)
  if (id === 'parade') return whale(p.at(0, 0.146, 0), true)
  if (id === 'bookTaken') return book(p)
  if (id === 'keepsakeWhale2') {
    p.box(0, 0.134, 0, 0.062, 0.536, 0.059, walnut, WOOD)
    rotor(p.at(0, 0.371, 0.061), [0xb48fe9, 0xff82ab, cream, mint])
    p.cube(0, 0.371, 0.156, 0.063, butter, LIGHT)
  } else if (id === 'keepsakeComet2') {
    p.box(0, 0.254, 0, 0.093, 0.521, 0.093, 0xb97c33)
    p.cube(0, 0.254, -0.054, 0.103, butter, LIGHT)
    rotor(p.at(0, 0.254, 0.089), [mint, coral, butter, cobalt])
    p.glyph(star, 0, 0.254, 0.177, 0.026, 0.046, cream, LIGHT)
  } else if (id === 'keepsakeFish1') {
    p.box(0, 0.27, 0, 0.495, 0.553, 0.112, cream)
    p.box(0, 0.27, 0.063, 0.423, 0.496, 0.084, 0x186067)
    for (let j = -3; j <= 3; j++) {
      for (const k of sides) p.cube(j * 0.063, 0.27 + k * 0.288, 0, 0.048, cream)
      p.box(0, 0.27 + j * 0.048, 0.12, 0.317 - 0.074 * Math.abs(j), 0.051, 0.043, mint, LIGHT)
    }
    p.box(0, 0.27, 0.151, 0.039, 0.409, 0.027, butter, LIGHT)
  } else {
    // World finds float at their centres. Rest them on the palm, allowing
    // for the two ends of the croissant and the stem of the blue feather.
    const q = id === 'keepsakeKite2' ? p.at(0.142, 0, 0) : p
    drawKeepsake(q, id)
    if (id === 'keepsakeWhale1') {
      // A fox on the front, a pair of stitched buttonholes on the back.
      for (const s of sides) {
        p.box(s * 0.075, 0, -0.064, 0.084, 0.092, 0.04, ink)
        p.box(s * 0.038, s * 0.019, -0.091, 0.105, 0.037, 0.024, cream)
      }
    }
    let lift = Infinity
    for (const b of p.world.bricks) lift = Math.min(lift, b.y - b.h / 2)
    for (const b of p.world.bricks) b.y -= lift + (id === 'keepsakeKite1' ? 0.116 : 0.021)
  }
}

// The player sees the reverse from the chase camera. Stamp the flat
// ornaments on both sides, leaving the volume of the body shared.
const twoSided = new Set<JourneyItem>([
  'keepsakeHare3',
  'keepsakeKite2',
  'keepsakeKite3',
  'keepsakeFish1',
  'keepsakeFish2',
  'keepsakeComet3',
  'keepsakeWheel2',
  'keepsakeJelly1',
  'keepsakeJelly2',
  'keepsakeWhale3',
])
const cache = new Map<JourneyItem, Brick[]>()
export function journeyModel(p: Part, id: JourneyItem) {
  if (p.world.skipGeometry) return
  let bricks = cache.get(id)
  if (!bricks) {
    const b = new Build()
    miniature(b.root, id)
    bricks = b.bricks
    if (twoSided.has(id)) {
      for (const a of bricks.slice()) {
        if (a.z <= 0.01) continue
        b.root.box(a.x, a.y, -a.z, a.w, a.h, a.d, a.color, a.kind, -a.angle)
      }
    }
    let extent = 0
    for (const a of bricks) {
      const w = Math.abs(a.w * Math.cos(a.angle)) + Math.abs(a.d * Math.sin(a.angle))
      extent = Math.max(extent, 2 * Math.abs(a.x) + w, a.y + a.h / 2)
    }
    const size = Math.min(0.78, 0.457 / extent)
    for (const a of bricks) {
      a.x *= size
      a.y *= size
      a.z *= size
      a.w *= size
      a.h *= size
      a.d *= size
    }
    // Avatar meshes skip world fitting. Resolve ties once in hand space
    // before the first thumbnail, character or visitor uses this design.
    fitFaces(bricks)
    cache.set(id, bricks)
  }
  for (const a of bricks) p.box(a.x, a.y, a.z, a.w, a.h, a.d, a.color, a.kind, a.angle)
}
