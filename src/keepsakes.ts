import type { Trinket } from './core/passport.ts'
import type { Motion } from './district.ts'
import { origins, type LandZone } from './rules.ts'
import { keepsakeItems } from './keepsake-plan.ts'
import { type Part, LIGHT, SOFT, cream, gold, oak, walnut, pink, star, heart, snow, R } from './blocks.ts'

const cherry = 0xf64756,
  mint = 0x68e9cd,
  frost = 0x86d6ff,
  teal = 0x186067,
  violet = 0xb48fe9
const tangerine = 0xff955d,
  honey = 0xffce6f,
  ink = 0x373352,
  brassPin = 0xb97c33
const hues: Record<Trinket, number> = {
  hare: mint,
  kite: honey,
  fish: frost,
  comet: violet,
  wheel: pink,
  jelly: 0x7df4ee,
  whale: cream,
}
type Model = (p: Part) => void

function gem(p: Part, r: number, c: number) {
  for (const a of [0, R]) p.at(0, 0, 0, a).box(0, 0, 0, r * 2, r * 1.318, r * 1.312, c, SOFT)
  p.box(0, 0, 0, r * 1.337, r * 2, r * 1.315, c, SOFT)
  p.cube(-r * 0.312, r * 0.441, r * 0.934, r * 0.371, cream, LIGHT)
}
function flare(p: Part, x: number, y: number, z: number, r: number, c: number) {
  p.box(x, y, z, r * 2, r * 0.494, r * 0.496, c, LIGHT)
  p.box(x, y, z, r * 0.456, r * 2, r * 0.489, c, LIGHT)
}
function medallion(p: Part, r: number, tone: number) {
  for (let j = -3; j <= 3; j++) {
    const w = 2 * Math.sqrt(1 - (j / 3.632) ** 2) * r
    p.box(0, j * r * 0.268, 0, w, r * 0.277, r * 0.408, gold)
    p.box(0, j * r * 0.242, r * 0.204, w * 0.879, r * 0.251, r * 0.132, tone, SOFT)
  }
}
function pinwheel(p: Part, hues: number[]) {
  for (let arm = 0; arm < 4; arm++) {
    const c = Math.cos(arm * R),
      s = Math.sin(arm * R)
    for (let j = 0; j < 5; j++)
      for (let k = 0; k <= j; k++) {
        const x = (j + 1) * 0.051,
          y = k * 0.051
        p.box(x * c - y * s, x * s + y * c, 0.021 * k, 0.054, 0.054, 0.069, hues[arm], k === j ? LIGHT : SOFT)
      }
  }
  p.cube(0, 0, 0.062, 0.117, honey, LIGHT)
}

// Separate silhouettes let players identify a find before reading its name.
// Every model, including its glints, is a single instanced draw.
const models: Record<string, Model> = {
  keepsakeHare1: (p) => {
    p.box(0, 0.311, 0, 0.074, 0.165, 0.069, walnut)
    for (let j = 0; j < 6; j++) {
      const w = [0.143, 0.259, 0.368, 0.419, 0.36, 0.248][j]
      const q = p.at(0, 0.241 - 0.08 * j, 0, j * 0.776)
      q.box(0, 0, 0, w, 0.102, w, j % 2 ? oak : 0xdf9253)
      q.box(0, 0.027, 0, w + 0.015, 0.022, w + 0.01, honey, LIGHT)
    }
    p.box(0, -0.219, 0, 0.377, 0.147, 0.381, gold)
    p.cube(0, -0.322, 0, 0.116, honey, LIGHT)
  },
  keepsakeHare2: (p) => {
    for (const k of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const q = p.at(k * (0.057 + i * 0.061), 0.106 + i * 0.045, -0.063)
        q.box(0, 0, 0, 0.102, 0.195 - 0.029 * i, 0.104, i % 2 ? teal : 0x4eb978)
        q.cube(0, 0, 0.056, 0.038, mint, LIGHT)
      }
      gem(p.at(0.145 * k, -0.012, 0), 0.145, cherry)
    }
    gem(p.at(0, -0.147, 0.109), 0.138, 0xff5656)
  },
  keepsakeHare3: (p) => {
    p.box(0, 0, 0, 0.361, 0.433, 0.184, 0xff757d, SOFT)
    p.box(-0.214, 0.027, 0, 0.148, 0.226, 0.145, cherry, SOFT)
    p.box(0, -0.223, 0, 0.398, 0.134, 0.226, snow)
    p.glyph(heart, 0, -0.035, 0.099, 0.036, 0.036, cream, LIGHT)
    for (const k of [-1, 1]) {
      p.box(k * 0.111, 0.273, 0, 0.092, 0.24, 0.143, snow)
      p.box(k * 0.111, 0.302, 0.079, 0.046, 0.119, 0.034, pink, LIGHT)
    }
  },
  keepsakeKite1: (p) => {
    for (let j = -4; j <= 4; j++) {
      const r = 0.29 - 0.047 * Math.abs(j)
      const q = p.at(j * 0.078, 0.113 - j * j * 0.017, 0, j * 0.084)
      q.box(0, 0, 0, 0.096, r, r * 1.16, j % 2 ? 0xd88035 : 0xf8a845, SOFT)
      q.box(0, 0.162 * r, r * 0.535, 0.079, r * 0.416, 0.053, j % 2 ? honey : cream, LIGHT)
    }
  },
  keepsakeKite2: (p) => {
    for (let i = 0; i < 10; i++) {
      const q = p.at(-0.17 + i * 0.041, -0.303 + i * 0.068, 0)
      const w = i < 2 ? 0.046 : 0.063 + 0.249 * Math.sin(((i - 2) * Math.PI) / 7)
      q.box(0, 0, 0, w, 0.071, 0.116, i % 2 ? 0x3985be : 0x5289d4, SOFT)
      q.cube(0, 0, 0.064, 0.058, frost, LIGHT)
    }
    p.box(-0.18, -0.313, 0, 0.179, 0.057, 0.177, gold)
  },
  keepsakeKite3: (p) => {
    p.box(0, 0, 0, 0.73, 0.391, 0.134, cherry, SOFT)
    p.box(-0.081, 0, 0.057, 0.527, 0.346, 0.063, cream)
    for (let j = -2; j <= 2; j++) p.cube(0.215, j * 0.068, 0.081, 0.038, honey, LIGHT)
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        p.box(
          -0.069 + side * (0.055 + i * 0.042),
          0.019 + i * 0.037,
          0.102,
          0.102,
          0.109 - 0.023 * i,
          0.044,
          teal
        )
      }
    p.box(-0.069, -0.068, 0.102, 0.091, 0.127, 0.047, teal)
    p.cube(0.262, 0.008, 0.078, 0.072, gold, LIGHT)
  },
  keepsakeFish1: (p) => {
    p.box(0, 0, 0, 0.495, 0.553, 0.112, cream)
    p.box(0, 0, 0.063, 0.423, 0.496, 0.084, teal)
    for (let j = -3; j <= 3; j++)
      for (const k of [-1, 1]) {
        p.cube(j * 0.063, k * 0.288, 0, 0.048, cream)
        p.box(0, j * 0.048, 0.12, 0.317 - 0.074 * Math.abs(j), 0.051, 0.043, mint, LIGHT)
      }
    p.box(0, 0, 0.151, 0.039, 0.409, 0.027, honey, LIGHT)
  },
  keepsakeFish2: (p) => {
    gem(p, 0.285, 0x629bcf)
    p.glyph(star, 0, 0, 0.277, 0.047, 0.075, honey, LIGHT)
    for (const k of [-1, 1]) p.box(k * 0.184, 0.016, 0, 0.037, 0.403, 0.436, teal)
  },
  keepsakeFish3: (p) => {
    for (let j = 0; j < 8; j++) {
      const q = p.at(0, 0, 0, (j * Math.PI) / 4)
      q.box(0, -0.138, 0.151, 0.174, 0.149, 0.338, 0xff799e, SOFT)
      q.box(0, -0.056, 0.261, 0.137, 0.126, 0.146, j % 2 ? pink : 0xff9971, LIGHT)
      q.cube(0, 0.013, 0.234, 0.093, cream, LIGHT)
    }
    gem(p.at(0, 0.089, 0), 0.148, honey)
    p.cube(0, 0.248, 0, 0.103, cream, LIGHT)
  },
  keepsakeComet1: (p) => {
    p.glyph(
      ['..####..', '.###....', '###.....', '###.....', '###.....', '.###....', '..####..'],
      0.063,
      0,
      0,
      0.087,
      0.219,
      0xe9953d
    )
    p.glyph(
      ['..###..', '.##....', '##.....', '##.....', '##.....', '.##....', '..###..'],
      0.023,
      0,
      0.109,
      0.079,
      0.056,
      honey,
      LIGHT
    )
    p.glyph(star, 0.155, 0.041, 0, 0.036, 0.147, cream, LIGHT)
  },
  keepsakeComet2: (p) => {
    p.box(0, 0, -0.072, 0.244, 0.533, 0.103, brassPin)
    pinwheel(p, [0x68cabf, cherry, 0xffb755, 0x518abb])
    p.glyph(star, 0, 0, 0.145, 0.025, 0.031, cream, LIGHT)
  },
  keepsakeComet3: (p) => {
    p.box(0, 0, 0, 0.278, 0.642, 0.271, 0x315488)
    for (const k of [-1, 1]) {
      p.box(0, 0.294 * k, 0, 0.307, 0.096, 0.297, brassPin)
      p.box(0, 0.189 * k, 0, 0.279, 0.035, 0.279, honey, LIGHT)
    }
    p.glyph(star, 0, 0, 0.147, 0.031, 0.039, honey, LIGHT)
  },
  keepsakeWheel1: (p) => {
    for (let i = -2; i <= 2; i++)
      p.box(
        i * 0.082,
        0,
        0,
        0.081,
        0.331 - i * i * 0.028,
        0.282 - i * i * 0.024,
        i % 2 ? cream : cherry,
        SOFT
      )
    for (const k of [-1, 1]) {
      p.cube(k * 0.234, 0, 0, 0.119, honey, LIGHT)
      p.box(k * 0.309, 0, 0, 0.101, 0.247, 0.221, 0xff889b, LIGHT)
    }
  },
  keepsakeWheel2: (p) => {
    for (let i = -3; i <= 3; i++) {
      const width = 0.402 - 0.047 * Math.abs(i)
      const x = 0.027 * i
      p.box(x, 0.082 * i, 0, width, 0.084, 0.176, violet)
      p.box(x, 0.082 * i, 0.089, width - 0.088, 0.082, 0.058, i % 2 ? mint : frost, LIGHT)
    }
    flare(p, -0.014, 0.044, 0.144, 0.084, cream)
  },
  keepsakeWheel3: (p) => {
    for (let j = 0; j < 5; j++) {
      const w = 0.489 - 0.047 * j
      p.box(0, -0.142 + j * 0.086, 0, w, 0.087, w, j === 4 ? 0x9a4d3a : 0xffc55f, SOFT)
    }
    for (const k of [-1, 1]) {
      p.cube(k * 0.102, 0.011, 0.201, 0.063, ink)
      p.box(k * 0.242, -0.04, 0, 0.116, 0.105, 0.153, cream)
    }
    gem(p.at(0, 0.283, 0), 0.069, cherry)
    p.box(0, -0.201, 0, 0.592, 0.075, 0.571, cream, LIGHT)
  },
  keepsakeJelly1: (p) => {
    for (let j = 0; j < 6; j++) {
      const w = [0.247, 0.312, 0.33, 0.211, 0.147, 0.077][j]
      p.box(Math.sin(j * 1.383) * 0.049, j * 0.076 - 0.079, 0, w, 0.085, w, j % 2 ? tangerine : cherry, LIGHT)
    }
    p.box(0, -0.012, 0.114, 0.163, 0.206, 0.145, cream, LIGHT)
    p.box(0, -0.186, 0, 0.425, 0.134, 0.388, brassPin)
    p.box(0, -0.263, 0, 0.259, 0.064, 0.254, teal)
  },
  keepsakeJelly2: (p) => {
    medallion(p, 0.323, teal)
    for (let j = 1; j <= 3; j++) {
      p.box(0.033 * j, 0.066 * j, 0.103, 0.112 - j * 0.018, 0.074, 0.068, cherry, LIGHT)
      p.box(-0.033 * j, -0.066 * j, 0.103, 0.112 - j * 0.018, 0.074, 0.068, cream, LIGHT)
    }
    p.cube(0, 0, 0.123, 0.095, honey, LIGHT)
  },
  keepsakeJelly3: (p) => {
    p.box(0, -0.036, 0, 0.142, 0.533, 0.123, cherry)
    for (const k of [-1, 1]) {
      const y = 0.077 * k
      p.box(0.133 * k, y, 0, 0.273, 0.097, 0.109, tangerine)
      p.box(0.235 * k, y + 0.087, 0, 0.109, 0.272, 0.127, cherry)
      p.cube(0.235 * k, y + 0.241, 0, 0.106, pink, LIGHT)
    }
    p.cube(0, 0.257, 0, 0.151, cream, LIGHT)
  },
  keepsakeWhale1: (p) => {
    medallion(p, 0.29, tangerine)
    for (const k of [-1, 1]) {
      p.box(k * 0.156, 0.219, 0, 0.134, 0.196, 0.148, tangerine)
      p.cube(k * 0.156, 0.26, 0.081, 0.072, cream, LIGHT)
      p.cube(k * 0.102, 0.033, 0.083, 0.074, ink)
      p.box(k * 0.094, -0.063, 0.091, 0.141, 0.077, 0.051, cream)
    }
    p.cube(0, -0.089, 0.118, 0.062, ink)
  },
  keepsakeWhale2: (p) => {
    p.box(0, -0.097, -0.091, 0.062, 0.53, 0.057, walnut)
    pinwheel(p.at(0, 0.089, 0), [violet, pink, cream, mint])
  },
  keepsakeWhale3: (p) => {
    gem(p, 0.296, cream)
    for (let i = 0; i < 22; i++) {
      const a = i * 0.476,
        r = 0.013 * i
      p.cube(r * Math.cos(a), r * Math.sin(a), 0.276, 0.047, i % 3 ? pink : honey, LIGHT)
    }
    flare(p, -0.157, 0.141, 0.316, 0.078, snow)
  },
}
// Centred on the origin, facing +Z. The toy animations reuse the same
// shapes, without the navigation sparkles and ring added to world pickups.
export function drawKeepsake(p: Part, id: string): void {
  if (Object.hasOwn(models, id)) models[id](p)
}

export function keepsakes(m: Motion, zone: LandZone) {
  const origin = origins[zone]
  for (const [i, item] of keepsakeItems.entries()) {
    if (item.zone !== zone) continue
    const p = m.b.root.at((item.x - origin.x) * origin.d, item.y + 0.643, (item.z - origin.z) * origin.d)
    p.action(item.id, '拾取' + item.name, 0, 0, 0, 1.714)
    const hue = hues[item.group]
    m.moving(
      p,
      (q) => {
        drawKeepsake(q, item.id)
        for (let k = 0; k < 12; k++) {
          const r = q.at(0, -0.481, 0, (k * Math.PI) / 6)
          r.box(0, 0, 0.328, 0.14, 0.042, 0.051, k % 3 ? hue : cream, LIGHT)
        }
        flare(q, 0.337, 0.293, -0.038, 0.084, honey)
        flare(q, -0.289, 0.422, 0.059, 0.051, cream)
      },
      (o, s) => {
        const dx = s.x - p.x,
          dz = s.z - p.z,
          dist = dx * dx + dz * dz
        o.visible = dist < 34 * 34 && !s.collected?.has(item.id)
        if (!o.visible) return
        const t = s.slow ? 0 : s.t * 1.634 + i * 1.739
        o.position.y = p.y + 0.083 * Math.sin(t)
        o.rotation.y = Math.atan2(dx, dz) + 0.142 * Math.sin(t * 0.5)
      }
    )
  }
}
