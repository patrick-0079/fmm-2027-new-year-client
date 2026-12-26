import { type Part, SOFT, LIGHT, cream, heart, gold, star } from './blocks.ts'
import { panel } from './textiles.ts'
import { type Belt, type Charm, type Pin, type Collar } from './wardrobe.ts'

// The local z=0 plane sits on the fringe (or on the outer face of goggles).
// A shallow metal slide connects even the open-work ornaments to the hair.
export function pin(p: Part, id: Exclude<Pin, 'none' | 'clip'>) {
  p.box(0, 0, 0, 0.116, 0.027, 0.034, 0xffdb96)
  if (id === 'heart') {
    p.glyph(heart, 0, 0, 0.016, 0.022, 0.041, 0xc91e48)
    p.glyph(heart, 0, 0.001, 0.041, 0.016, 0.019, 0xff315f)
    p.cube(-0.034, 0.031, 0.053, 0.019, 0xfff6e6)
  } else if (id === 'snow') {
    p.glyph(
      ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
      0,
      0,
      0.016,
      0.026,
      0.041,
      0xc5faff
    )
    p.cube(0, 0, 0.043, 0.047, 0x8ad4ff, LIGHT)
  } else if (id === 'leaf') {
    p.box(0, 0.005, 0.014, 0.028, 0.12, 0.056, gold)
    p.box(-0.051, 0.028, 0.015, 0.098, 0.062, 0.046, 0xade372)
    p.box(0.032, 0.065, 0.016, 0.087, 0.057, 0.059, 0x71b451)
  } else if (id === 'pearl') {
    for (let j = 0; j < 4; j++)
      p.cube(
        -0.057 + j * 0.037,
        -0.027 + j * 0.019,
        j ? 0.015 : 0.01,
        j === 2 ? 0.055 : 0.041,
        0xfff7dd,
        SOFT
      )
  } else {
    for (const i of [-1, 1]) {
      p.box(i * 0.059, 0.02, 0.018, 0.081, 0.104, 0.064, 0xdf3752, SOFT)
      p.box(i * 0.047, -0.056, 0.015, 0.039, 0.08, 0.045, 0xc9234c)
    }
    p.cube(0, 0.02, 0.042, 0.069, gold)
  }
}
export function collar(p: Part, id: Collar) {
  if (id === 'bow') {
    for (const i of [-1, 1]) {
      p.box(i * 0.101, 1.193, 0.142, 0.174, 0.109, 0.077, 0xffffff, panel.lining)
      p.box(i * 0.065, 1.158, 0.203, 0.072, 0.074, 0.062, 0xffffff, panel.bow)
      p.box(i * 0.061, 1.088, 0.178, 0.048, 0.098, 0.058, 0xffffff, panel.tie)
    }
    p.cube(0, 1.157, 0.208, 0.064, 0xffffff, panel.clasp)
  } else if (id === 'scarf') {
    p.box(0, 1.229, 0.016, 0.412, 0.084, 0.313, 0xffffff, panel.lining)
    p.box(0, 1.166, 0.051, 0.406, 0.061, 0.265, 0xffffff, panel.bow)
    p.box(-0.095, 1.085, 0.162, 0.096, 0.15, 0.05, 0xffffff, panel.lining)
    p.box(-0.095, 1.049, 0.173, 0.108, 0.031, 0.062, 0xffffff, panel.bow)
  } else if (id === 'sailor' || id === 'tie') {
    const color = id === 'sailor' ? 0x345183 : 0xffdf9c
    for (const i of [-1, 1])
      for (let j = 0; j < 4; j++) {
        const depth = 0.156 + 0.004 * j
        p.box(i * (0.143 - j * 0.034), 1.207 - j * 0.03, depth, 0.061, 0.065, 0.048, color)
        if (id === 'sailor') p.cube(i * (0.154 - j * 0.034), 1.203 - j * 0.03, depth + 0.032, 0.024, cream)
      }
    p.box(0, 1.057, 0.188, 0.067, 0.14, 0.047, 0xffffff, panel.bow)
    p.cube(0, 1.118, 0.186, 0.076, 0xffffff, panel.tie)
  } else if (id === 'bell' || id === 'pearl') {
    for (let j = -4; j <= 4; j++)
      p.cube(j * 0.032, 1.141 + j * j * 0.005, 0.172, 0.032, id === 'pearl' ? cream : gold)
    if (id === 'bell') {
      p.cube(0, 1.087, 0.192, 0.077, gold)
      p.box(0, 1.065, 0.191, 0.099, 0.024, 0.082, 0xffba46)
      p.cube(0, 1.043, 0.197, 0.032, 0x86502a)
    } else p.cube(0, 1.109, 0.183, 0.046, 0xa0e3ff, LIGHT)
  }
}

// The waistband sits just above either hem. Keep the charm socket on the
// shirt so that it is still usable with no belt.
export function belt(p: Part, id: Exclude<Belt, 'none'>) {
  const [cloth, buckle] = {
    leather: [0x794237, 0xffcc75],
    sash: [0xc62e4f, 0xffc743],
    brass: [0x55405e, 0xffdf7d],
    plait: [0x267964, 0xb2dda1],
    satin: [0xeab5cc, 0xfffee8],
    frost: [0x295579, 0x95ffe5],
  }[id]
  p.box(0, 0.812, 0, 0.431, 0.053, 0.289, cloth)
  if (id === 'plait' || id === 'sash' || id === 'frost') {
    for (let i = -4; i <= 4; i++)
      p.box(i * 0.046, 0.812 + (i % 2 === 0 ? 0.009 : -0.009), 0.146, 0.025, 0.014, 0.011, buckle)
  }
  if (id === 'brass') p.glyph(star, 0, 0.813, 0.164, 0.015, 0.033, buckle)
  else if (id === 'satin') {
    for (const i of [-1, 1]) p.box(i * 0.04, 0.817, 0.163, 0.054, 0.054, 0.034, buckle)
    p.cube(0, 0.81, 0.179, 0.042, 0xf189b0)
  } else {
    p.box(0, 0.812, 0.152, 0.066, 0.058, 0.03, buckle)
    p.box(0, 0.812, 0.172, 0.036, 0.029, 0.016, cloth)
  }
}

// Origin is the outside edge of the belt. Keep the pendant in front of the
// widest skirt and separate from the backpack when the torso leans.
export function charm(p: Part, id: Charm) {
  p.box(0, -0.014, -0.046, 0.032, 0.028, 0.121, gold)
  p.box(0, -0.05, 0, 0.016, 0.103, 0.016, gold)
  p.cube(0, -0.096, 0, 0.036, cream)
  if (id === 'star') p.glyph(star, 0, -0.159, 0.01, 0.021, 0.031, gold, LIGHT)
  if (id === 'moon')
    p.glyph(['.###.', '##...', '##...', '##..#', '.###.'], 0, -0.161, 0.008, 0.022, 0.032, 0xffdc85, LIGHT)
  if (id === 'letter') {
    p.box(0, -0.155, 0, 0.128, 0.092, 0.037, cream)
    p.glyph(heart, 0, -0.151, 0.027, 0.011, 0.017, 0xed5063)
  }
  if (id === 'knot') {
    p.glyph(['..#..', '.#.#.', '#.#.#', '.#.#.', '..#..'], 0, -0.16, 0, 0.022, 0.043, 0xff334d)
    p.box(0, -0.241, 0, 0.041, 0.08, 0.042, 0xce243c)
    p.cube(0, -0.207, 0.007, 0.04, gold)
  }
  if (id === 'bell') {
    p.cube(0, -0.15, 0, 0.09, gold)
    p.box(0, -0.181, 0, 0.114, 0.021, 0.107, 0xffb43e)
    p.cube(0, -0.203, 0, 0.033, 0x9e3929)
  }
  if (id === 'fox')
    for (let i = 0; i < 4; i++)
      p.cube(
        0.016 * i,
        -0.129 - i * 0.036,
        0.004 + i * 0.006,
        i === 3 ? 0.047 : 0.076,
        i >= 2 ? cream : 0xec8548,
        SOFT
      )
}
