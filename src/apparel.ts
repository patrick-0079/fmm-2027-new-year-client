import { handLamp, keepsake, wandModel, pictureTube } from './holiday-props.ts'
import { isJourneyItem, isLantern, isTrinket, isWand, isPicture, isFuse } from './core/items.ts'
import { journeyModel } from './journey-model.ts'
import { pocketVolley } from './fuses.ts'
import { sparklerRod } from './sparkler.ts'
import { displayModel, launcherModel } from './pyro-models.ts'
import { type Part, SOFT, WOOD, LIGHT, BEAM, LEAF, gold, cream, snow, star, heart } from './blocks.ts'
import { isRocket, isLauncher, isDisplay, type Slot } from './inventory.ts'
import { outfits, type Suit } from './wardrobe.ts'
import { panel } from './textiles.ts'
import { bouquet } from './props.ts'

// Optional accessories attach to joints. They never mutate the wearer's mesh or hull.
export function accessory(p: Part, suit: Suit, piece: 'head' | 'back') {
  if (suit === 'berry') {
    if (piece === 'head')
      for (let j = -4; j <= 4; j++) {
        const y = 0.376 - 0.024 * Math.max(0, Math.abs(j) - 1) ** 1.55
        p.box(j * 0.078, y, -0.018, 0.078, 0.072, 0.214, 0xfff6e6, panel.head)
        p.box(j * 0.078, y + 0.013, -0.017, 0.056, 0.073, 0.232, j % 2 ? cream : 0xfff6e6, SOFT)
      }
    return
  }
  const { fabric, trim, lining, hem } = outfits[suit]
  if (piece === 'head') {
    if (suit === 'cow') {
      // Soft hood with stepped horns, drooping ears and a separate muzzle.
      p.box(0, 0.297, -0.047, 0.813, 0.279, 0.851, fabric, panel.head)
      p.box(0, 0.095, -0.412, 0.851, 0.496, 0.141, fabric, panel.head)
      p.box(0, 0.411, -0.019, 0.693, 0.161, 0.72, fabric, panel.head)
      p.box(-0.223, 0.353, 0.274, 0.182, 0.171, 0.22, trim, SOFT)
      p.box(-0.292, 0.397, 0.243, 0.119, 0.121, 0.218, trim, SOFT)
      p.box(0.173, 0.427, -0.236, 0.236, 0.144, 0.224, trim, SOFT)
      p.box(0.251, 0.332, -0.349, 0.199, 0.176, 0.268, trim, SOFT)
      p.box(-0.13, 0.096, -0.486, 0.193, 0.192, 0.026, trim, SOFT)
      p.box(-0.068, 0.014, -0.49, 0.134, 0.097, 0.024, trim, SOFT)
      p.box(0, 0.269, 0.39, 0.303, 0.143, 0.121, lining, SOFT)
      p.box(0, 0.214, 0.387, 0.211, 0.067, 0.118, lining, SOFT)
      for (const k of [-1, 1]) {
        p.box(0.377 * k, 0.064, -0.069, 0.123, 0.456, 0.724, fabric, panel.head)
        p.box(0.381 * k, -0.09, 0.276, 0.13, 0.143, 0.102, lining, SOFT)
        p.box(0.25 * k, 0.518, -0.028, 0.128, 0.122, 0.133, 0xffce77)
        p.box(0.283 * k, 0.606, -0.028, 0.087, 0.084, 0.096, 0xffe197)
        p.cube(0.299 * k, 0.658, -0.043, 0.057, 0xffebad)
        p.box(0.453 * k, 0.317, 0.017, 0.214, 0.128, 0.213, trim, SOFT)
        p.box(0.524 * k, 0.258, 0.017, 0.151, 0.126, 0.192, trim, SOFT)
        p.box(0.497 * k, 0.292, 0.125, 0.133, 0.062, 0.021, lining)
        p.cube(0.187 * k, 0.339, 0.391, 0.056, 0x211e31)
        p.cube(0.19 * k, 0.352, 0.419, 0.018, snow)
        p.cube(0.067 * k, 0.273, 0.456, 0.032, 0xae627d)
      }
    }
    if (suit === 'cocoa') {
      p.box(0, 0.377, -0.038, 0.694, 0.098, 0.137, fabric, panel.head)
      for (const k of [-1, 1]) {
        p.box(0.348 * k, 0.268, -0.038, 0.065, 0.203, 0.152, trim)
        p.box(0.401 * k, 0.025, 0.021, 0.13, 0.283, 0.235, fabric, panel.head)
        p.box(0.47 * k, 0.024, 0.021, 0.025, 0.165, 0.159, lining, SOFT)
        p.box(0.258 * k, 0.468, -0.041, 0.197, 0.183, 0.158, fabric, panel.head)
        p.cube(0.258 * k, 0.471, 0.037, 0.093, trim, SOFT)
      }
    }
    if (suit === 'aurora') {
      p.box(0, 0.206, -0.035, 0.79, 0.101, 0.762, hem, SOFT)
      p.box(0, 0.202, 0.381, 0.683, 0.162, 0.112, lining)
      p.box(0, 0.202, 0.444, 0.649, 0.136, 0.04, hem)
      for (const k of [-1, 1]) {
        p.box(0.161 * k, 0.205, 0.469, 0.247, 0.102, 0.033, fabric, panel.head)
        p.box(0.161 * k, 0.184, 0.487, 0.241, 0.039, 0.017, trim, LIGHT)
        for (let j = 0; j < 3; j++)
          p.cube(0.161 * k + (j - 2) * 0.033, 0.194 + j * 0.031, 0.506, 0.031, lining, SOFT)
      }
    }
    if (suit === 'plum') {
      for (const [x, y, size] of [
        [0.235, 0.211, 0.044],
        [0.311, 0.082, 0.03],
        [0.119, 0.248, 0.025],
      ]) {
        const z = size === 0.044 ? 0.394 : 0.404
        p.glyph(['.#.#.', '#####', '.###.', '#####', '.#.#.'], x, y, z, size, 0.038, lining, panel.head)
        p.cube(x, y, z + 0.03, size * 1.61, gold)
      }
      for (let i = 0; i < 3; i++) p.cube(0.34, 0.021 - i * 0.052, 0.348, 0.041, i === 2 ? gold : trim)
    }
    if (suit === 'sailor') {
      p.box(0, 0.321, -0.031, 0.792, 0.176, 0.755, fabric, panel.head)
      p.box(0, 0.388, -0.03, 0.888, 0.132, 0.816, fabric, panel.head)
      p.box(0, 0.258, 0.041, 0.832, 0.073, 0.789, hem)
      p.box(0, 0.244, 0.393, 0.674, 0.067, 0.212, lining)
      p.glyph(star, 0, 0.368, 0.395, 0.028, 0.048, gold, LIGHT)
    }
    if (suit === 'citrus') {
      p.box(0, 0.301, -0.039, 0.809, 0.172, 0.796, trim, SOFT)
      p.box(0.066, 0.382, -0.057, 0.856, 0.129, 0.779, fabric, panel.head)
      p.box(0.084, 0.484, -0.051, 0.617, 0.086, 0.604, fabric, panel.head)
      p.cube(0.101, 0.547, -0.059, 0.096, hem)
      p.box(0.187, 0.592, -0.041, 0.157, 0.063, 0.095, 0x78b850, LEAF)
      p.box(0.251, 0.624, -0.041, 0.084, 0.041, 0.078, 0x9bcb74, LEAF)
    }
    if (suit === 'spring') {
      for (const k of [-1, 1]) {
        p.box(0.338 * k, 0.283, -0.103, 0.235, 0.232, 0.261, 0xc83e66, panel.head)
        p.cube(0.338 * k, 0.375, -0.103, 0.191, 0xf45f83, SOFT)
        p.box(0.338 * k, 0.264, -0.103, 0.25, 0.055, 0.272, gold)
        p.box(0.405 * k, 0.095, -0.033, 0.042, 0.271, 0.042, gold)
        p.cube(0.405 * k, -0.019, -0.033, 0.115, cream)
        p.glyph(heart, k * 0.35, 0.298, 0.059, 0.031, 0.053, trim)
      }
      p.box(0, 0.353, -0.03, 0.448, 0.121, 0.266, fabric, SOFT)
      p.glyph(star, 0, 0.386, 0.122, 0.031, 0.047, gold, LIGHT)
    }
    if (suit === 'bunny' || suit === 'ember') {
      const rabbit = suit === 'bunny'
      const color = rabbit ? snow : fabric
      p.box(0, 0.298, -0.052, 0.813, 0.28, 0.859, color, panel.head)
      p.box(0, 0.084, -0.422, 0.857, 0.496, 0.141, color, panel.head)
      p.box(0, 0.385, 0.007, 0.692, 0.16, 0.708, color, panel.head)
      p.box(0, 0.257, 0.355, 0.757, 0.122, 0.124, lining, SOFT)
      for (const k of [-1, 1]) {
        p.box(0.376 * k, 0.052, -0.076, 0.123, 0.474, 0.727, color, panel.head)
        p.box(0.381 * k, -0.132, 0.261, 0.128, 0.181, 0.12, lining, SOFT)
        if (rabbit) {
          const h = k === 1 ? 0.472 : 0.561
          p.box(0.232 * k, 0.459 + h * 0.47, -0.046, 0.192, h, 0.189, snow, panel.head)
          p.box(0.232 * k, 0.427 + h * 0.47, 0.051, 0.101, h * 0.78, 0.025, 0xff9cb1)
          p.box(0.232 * k, 0.462 + h, -0.078, 0.133, 0.088, 0.188, snow, panel.head)
          if (k === 1) p.box(0.232 * k, 0.896, 0.072, 0.187, 0.142, 0.252, snow, panel.head)
        } else {
          for (let j = 0; j < 4; j++) {
            const x = (0.261 + j * 0.022) * k
            p.box(
              x,
              0.455 + j * 0.082,
              0.013,
              0.241 - j * 0.047,
              0.093,
              0.206 - j * 0.012,
              j === 3 ? trim : fabric,
              j === 3 ? SOFT : panel.head
            )
            if (j < 3)
              p.box(x, 0.455 + j * 0.082, 0.118 - j * 0.006, 0.145 - j * 0.055, 0.087, 0.024, 0xffb49a)
          }
        }
      }
    }
    if (suit === 'forest') {
      p.box(0, 0.307, -0.014, 0.881, 0.189, 0.847, fabric, panel.head)
      p.box(0, 0.436, -0.02, 0.719, 0.116, 0.711, hem, SOFT)
      p.box(0, 0.265, 0.315, 0.775, 0.072, 0.426, hem, SOFT)
      p.box(0, 0.346, 0, 0.886, 0.044, 0.853, lining)
      p.cube(0, 0.525, -0.021, 0.112, gold)
      p.box(-0.223, 0.344, 0.426, 0.166, 0.105, 0.04, cream)
      p.glyph(heart, -0.223, 0.345, 0.451, 0.013, 0.021, trim)
    }
    if (suit === 'nova') {
      p.box(0, 0.306, 0, 1.085, 0.121, 1.017, hem, SOFT)
      p.box(0, 0.373, 0, 1.097, 0.028, 1.029, trim)
      for (let i = 0; i < 5; i++) {
        const w = 0.782 - i * 0.138
        p.box(
          0.018 * i * i,
          0.44 + i * 0.13,
          -0.041,
          w,
          0.143,
          w,
          i === 1 ? trim : fabric,
          i === 1 ? SOFT : panel.head
        )
      }
      p.glyph(star, 0.32, 0.914, 0.041, 0.041, 0.099, 0xffdc7c, LIGHT)
      p.glyph(star, -0.177, 0.572, 0.316, 0.045, 0.072, gold, LIGHT)
    }
    if (suit === 'tide') {
      for (let i = 0; i < 4; i++) {
        const w = [1.03, 0.93, 0.76, 0.449][i]
        p.box(
          0,
          0.242 + i * 0.133,
          0,
          w,
          0.146,
          w * 0.79,
          i === 0 ? lining : fabric,
          i === 0 ? SOFT : panel.head
        )
        p.box(0, 0.253 + i * 0.133, 0, w * 0.736, 0.14, w, i === 1 ? trim : fabric, SOFT)
      }
      for (const k of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const z = (i - 1) * 0.243,
            h = 0.426 + 0.129 * ((i + (k + 1) / 2) % 3)
          p.box(k * 0.438, 0.214 - h / 2, z, 0.043, h, 0.051, trim)
          p.cube(k * 0.44, 0.224 - h, z, 0.089, lining, LIGHT)
        }
        p.cube(k * 0.236, 0.527, 0.339, 0.078, cream, LIGHT)
      }
    }
    return
  }
  if (suit === 'cow') {
    p.box(0, 0.837, -0.228, 0.077, 0.079, 0.231, fabric, panel.back)
    p.box(0, 0.725, -0.323, 0.073, 0.282, 0.074, fabric, panel.back)
    p.box(0.061, 0.59, -0.324, 0.159, 0.069, 0.075, fabric, panel.back)
    p.box(0.136, 0.525, -0.325, 0.07, 0.165, 0.075, fabric, panel.back)
    for (const k of [-1, 1]) p.box(k * 0.084, 0.799, -0.368, 0.129, 0.127, 0.067, lining, SOFT)
    p.cube(0, 0.803, -0.397, 0.092, 0xff759b)
    p.box(0.132, 0.412, -0.326, 0.109, 0.139, 0.112, trim, SOFT)
    p.cube(0.097, 0.351, -0.326, 0.074, trim)
    return
  }
  if (suit === 'cocoa' || suit === 'citrus') {
    p.box(0, 0.824, -0.244, 0.363, 0.373, 0.189, fabric, panel.back)
    p.box(0, 0.848, -0.329, 0.301, 0.259, 0.073, trim, SOFT)
    if (suit === 'cocoa') {
      for (const k of [-1, 1]) {
        p.cube(k * 0.134, 1.014, -0.273, 0.114, fabric, SOFT)
        p.cube(k * 0.074, 0.893, -0.369, 0.036, 0x432437)
      }
      p.box(0, 0.821, -0.368, 0.143, 0.088, 0.035, lining, SOFT)
      p.cube(0, 0.839, -0.399, 0.038, hem)
    } else {
      p.box(0.044, 0.965, -0.368, 0.098, 0.053, 0.031, hem)
      p.box(0.093, 0.994, -0.368, 0.055, 0.034, 0.029, 0x91bf67)
      p.glyph(heart, 0, 0.835, -0.371, 0.026, 0.024, lining)
    }
  }
  if (suit === 'sailor') {
    p.box(0, 0.844, -0.238, 0.193, 0.315, 0.168, 0x6cb4de, panel.back)
    p.box(0, 1.041, -0.219, 0.091, 0.139, 0.098, 0x93cded, SOFT)
    p.cube(0, 1.109, -0.219, 0.108, 0xba8053, WOOD)
    p.box(0, 0.862, -0.329, 0.17, 0.132, 0.032, fabric)
    p.glyph(heart, 0, 0.863, -0.36, 0.021, 0.047, trim)
  }
  if (suit === 'plum') {
    for (const k of [-1, 1]) {
      p.box(k * 0.159, 0.885, -0.271, 0.207, 0.193, 0.081, trim, panel.back)
      p.box(k * 0.181, 0.882, -0.321, 0.129, 0.109, 0.043, fabric, SOFT)
      p.box(k * 0.118, 0.701, -0.247, 0.076, 0.249, 0.078, trim, panel.back)
      p.box(k * 0.118, 0.59, -0.253, 0.08, 0.03, 0.085, lining)
    }
    p.cube(0, 0.873, -0.32, 0.119, gold)
  }
  if (suit === 'spring') {
    p.box(0, 0.874, -0.17, 0.282, 0.296, 0.065, fabric, panel.back)
    p.box(0, 0.88, -0.204, 0.306, 0.115, 0.054, hem, SOFT)
    p.glyph(heart, 0, 0.899, -0.242, 0.033, 0.048, gold)
    for (const k of [-1, 1]) p.box(k * 0.096, 0.673, -0.166, 0.047, 0.158, 0.054, trim)
  }
  if (suit === 'forest') {
    for (let i = 0; i < 9; i++)
      for (const side of [-1, 1]) {
        const depth = 0.167 + Math.abs(4 - i) * 0.005
        p.box(0.19 - i * 0.047, 1.209 - i * 0.052, side * depth, 0.084, 0.073, 0.045, trim, SOFT)
      }
    p.box(-0.112, 0.806, -0.268, 0.313, 0.289, 0.176, 0x824932, panel.back)
    p.box(-0.112, 0.866, -0.368, 0.331, 0.109, 0.051, 0xce7c42, WOOD)
    p.cube(-0.108, 0.819, -0.411, 0.062, gold)
    p.box(-0.101, 0.78, -0.396, 0.207, 0.101, 0.027, cream)
  }
  if (suit === 'nova' || suit === 'tide' || suit === 'aurora') {
    for (let i = 0; i < 6; i++) {
      p.box(
        0,
        1.123 - i * 0.114,
        -0.159 - i * 0.035,
        0.437 + i * 0.025,
        0.145,
        0.086,
        i === 5 ? trim : hem,
        i === 5 ? SOFT : panel.back
      )
      for (const k of [-1, 1])
        p.box(k * (0.211 + i * 0.013), 1.111 - i * 0.114, -0.219 - i * 0.033, 0.024, 0.129, 0.024, lining)
    }
    if (suit === 'aurora')
      for (let j = -3; j <= 3; j++) {
        p.box(
          j * 0.067,
          0.745,
          -0.358,
          0.046,
          0.247 - Math.abs(j) * 0.041,
          0.026,
          j % 2 ? fabric : trim,
          SOFT
        )
      }
    p.glyph(star, 0, 0.826, -0.335, 0.043, 0.096, lining, LIGHT)
  }
  if (suit === 'bunny') p.cube(0, 0.675, -0.221, 0.182, snow, panel.back)
  if (suit === 'ember') {
    for (let i = 0; i < 6; i++) {
      const w = [0.104, 0.164, 0.205, 0.213, 0.169, 0.096][i]
      p.box(
        0.054 * i,
        0.683 + 0.022 * i * i,
        -0.227 - i * 0.073,
        w,
        w + 0.082,
        w,
        i > 3 ? lining : fabric,
        i > 3 ? SOFT : panel.back
      )
    }
  }
}

// Four lacquered vanes around a brass pin. The same rotor is used in hand
// and on the ground so the jets can leave the ends of the actual vanes.
export function rotor(p: Part, size = 1) {
  for (let i = 0; i < 4; i++) {
    const q = p.at(0, 0, 0, (i * Math.PI) / 2)
    q.box(0.18 * size, 0, 0, 0.354 * size, 0.074 * size, 0.094 * size, i % 2 ? 0xff8c4d : 0x37bdba)
    q.box(0.333 * size, 0, -0.056 * size, 0.091 * size, 0.088 * size, 0.211 * size, i % 2 ? gold : 0xc3f6e8)
    q.box(0.335 * size, 0, -0.157 * size, 0.078 * size, 0.067 * size, 0.029 * size, 0x6c4560)
  }
  p.box(0, 0, 0, 0.155 * size, 0.135 * size, 0.155 * size, 0xd44a52, SOFT)
  p.cube(0, 0.076 * size, 0, 0.086 * size, gold)
}

function cameraBody(p: Part) {
  const ink = 0x332e47
  // Enamel body, knurled shutter, viewfinder and wrist strap.
  p.box(0, 0.052, 0, 0.428, 0.26, 0.167, cream, SOFT)
  p.box(0, 0.037, 0, 0.434, 0.165, 0.177, 0xe4567d, SOFT)
  p.box(0, 0.202, 0, 0.153, 0.058, 0.126, cream)
  p.box(0, 0.204, 0, 0.104, 0.036, 0.14, ink)
  p.box(-0.147, 0.193, 0, 0.082, 0.038, 0.094, gold)
  p.box(-0.147, 0.218, 0, 0.062, 0.014, 0.069, 0xf5617c)
  p.box(0.158, 0.142, 0.089, 0.072, 0.043, 0.02, 0xfffcdb, LIGHT)
  p.box(-0.173, 0.025, 0.094, 0.089, 0.165, 0.033, 0x923453)
  for (let i = 0; i < 3; i++) p.box(-0.179, 0.034 + 0.024 * i, 0.116, 0.067, 0.008, 0.013, 0xd04f70)
  for (const [i, color] of [ink, gold, ink, 0x4b819e, 0x253250].entries()) {
    const r = 0.198 - i * 0.024
    p.box(0.02, 0.044, 0.099 + i * 0.029, r, r, 0.03, color, SOFT)
  }
  p.cube(0.038, 0.062, 0.231, 0.034, 0xadf2ff, LIGHT)
  p.box(0.005, 0.024, 0.231, 0.02, 0.018, 0.012, 0x67b2ea)
  // Rear glass and controls visible to the photographer.
  p.box(0.038, 0.047, -0.095, 0.243, 0.154, 0.021, ink)
  p.box(0.038, 0.047, -0.109, 0.216, 0.128, 0.014, 0x5f6d99)
  p.glyph(heart, 0.038, 0.05, -0.118, 0.013, 0.008, 0xffabc0, LIGHT)
  p.box(-0.144, 0.075, -0.097, 0.066, 0.069, 0.018, gold)
  p.box(-0.144, 0.075, -0.109, 0.038, 0.041, 0.013, ink)
  p.box(-0.144, 0.004, -0.098, 0.064, 0.024, 0.015, cream)
  for (const x of [0.221, 0.259]) p.box(x, -0.044, 0, 0.015, 0.212, 0.021, 0xb94162)
  for (const y of [0.066, -0.15]) p.box(0.24, y, 0, 0.054, 0.018, 0.021, gold)
}

export function heldModel(p: Part, id: Slot, lit = true) {
  if (id === 'camera') cameraBody(p)
  else if (isJourneyItem(id)) journeyModel(p, id)
  else if (isTrinket(id)) keepsake(p, id)
  else if (isLantern(id) && id !== 'lantern') handLamp(p, id, lit)
  else if (isPicture(id)) pictureTube(p, id)
  else if (isWand(id)) wandModel(p, id)
  else if (isLauncher(id)) launcherModel(p, id)
  else if (isDisplay(id)) displayModel(p, id, 0.39)
  else if (isRocket(id)) {
    const c = {
      sakura: 0xea3d64,
      comet: 0x488af8,
      willow: 0xf28725,
      frost: 0x3dbec4,
      peony: 0xab56c5,
      saturn: 0x6959de,
      butterfly: 0x1bb699,
      digits: 0xc63033,
    }[id]
    p.box(0, 0.052, 0, 0.037, 0.63, 0.036, 0xaf633b, WOOD)
    p.box(0, 0.262, 0, 0.167, 0.379, 0.162, c, BEAM)
    for (const y of [0.097, 0.392]) p.box(0, y, 0, 0.179, 0.041, 0.178, gold)
    for (let j = 0; j < 3; j++)
      p.box(0, 0.467 + j * 0.072, 0, 0.241 - j * 0.071, 0.078, 0.239 - j * 0.071, j === 1 ? cream : c, SOFT)
    for (const k of [-1, 1]) {
      if (id === 'willow') {
        for (let j = -2; j <= 2; j++)
          p.box(
            j * 0.029,
            0.235 + 0.014 * Math.abs(j),
            k * 0.086,
            0.018,
            0.179 - 0.028 * Math.abs(j),
            0.013,
            j % 2 ? cream : gold
          )
      } else
        p.glyph(
          id === 'sakura'
            ? heart
            : id === 'digits'
              ? ['####.###', '#..#...#', '...#..#.', '####..#.', '#....#..', '####.#..']
              : id === 'saturn'
                ? ['...##..', '..####.', '..#####', '##.##..', '#..##..']
                : id === 'butterfly'
                  ? ['##...##', '###.###', '.#####.', '..###..', '.##.##.']
                  : id === 'peony'
                    ? ['..##..', '#.##.#', '######', '.####.', '######', '#.##.#', '..##..']
                    : star,
          0,
          0.244,
          k * 0.088,
          0.017,
          0.017,
          cream
        )
    }
  } else if (id === 'rosette') {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      const q = p.at(Math.sin(a) * 0.157, 0.129 + Math.cos(a) * 0.157, 0)
      q.box(0, 0, 0, 0.066, 0.063, 0.128, i % 2 ? 0xd82945 : 0xf34a44)
      for (const k of [-1, 1]) q.box(0, 0, 0.048 * k, 0.069, 0.066, 0.019, gold)
    }
  } else if (id === 'thunder') {
    for (let i = -1; i <= 1; i++) {
      const q = p.at(i * 0.105, 0.095 + 0.046 * i, 0)
      q.box(0, 0, 0, 0.101, 0.382, 0.101, 0xc52242)
      for (const k of [-1, 0, 1]) q.box(0, 0.139 * k, 0, 0.108, 0.032, 0.107, k ? gold : cream)
      q.box(0, 0.208, 0, 0.02, 0.038, 0.02, 0x552d4c)
    }
  } else if (id === 'wheel') {
    p.box(0, 0.057, 0, 0.066, 0.435, 0.067, 0xb65236, WOOD)
    rotor(p.at(0, 0.259, 0), 0.56)
  } else if (id === 'fountain') {
    for (let i = 0; i < 5; i++)
      p.box(0, 0.053 * i, 0, 0.244 - 0.034 * i, 0.054, 0.242 - 0.034 * i, i % 2 ? gold : 0xea4c65)
    p.cube(0, 0.271, 0, 0.05, cream)
  } else if (id === 'crackers') {
    p.box(0, 0.117, 0, 0.039, 0.496, 0.046, gold)
    for (let i = 0; i < 6; i++) {
      const q = p.at(i % 2 ? 0.059 : -0.059, 0.317 - i * 0.084, 0)
      q.box(0, 0, 0, 0.083, 0.141, 0.083, 0xd92f40)
      for (const k of [-1, 1]) q.box(0, k * 0.048, 0, 0.086, 0.017, 0.086, gold)
    }
  } else if (isFuse(id)) pocketVolley(p, id)
  else if (id === 'lantern') {
    p.box(0, -0.166, 0, 0.235, 0.302, 0.232, lit ? 0xffcb72 : 0x8e839e, lit ? LIGHT : SOFT)
    for (const k of [-1, 1]) {
      p.box(0, -0.163 + k * 0.162, 0, 0.271, 0.067, 0.272, 0x854732, WOOD)
      p.box(k * 0.102, -0.156, 0, 0.039, 0.303, 0.274, 0x9c533b, BEAM)
      p.box(k * 0.08, 0.075, 0, 0.029, 0.154, 0.035, gold)
    }
    p.box(0, 0.141, 0, 0.183, 0.035, 0.032, gold)
  } else if (id === 'snowball') {
    for (const k of [-1, 1]) p.box(0, 0.066 + k * 0.088, 0, 0.172, 0.06, 0.175, snow)
    p.box(0, 0.069, 0, 0.241, 0.144, 0.217, 0xdaedff)
  } else if (id === 'moonbell' || id === 'silver') {
    p.cube(0, 0.374, 0, 0.108, cream)
    for (let i = 0; i < 4; i++)
      p.box(
        0,
        0.297 - i * 0.068,
        0,
        0.187 + i * 0.037,
        0.069,
        0.191 + i * 0.036,
        i === 3 ? gold : 0x96d6df,
        SOFT
      )
    p.cube(0, 0.016, 0, 0.092, gold, LIGHT)
    p.glyph(star, 0, 0.217, -0.116, 0.019, 0.035, cream, LIGHT)
  } else if (id === 'sparkler') {
    sparklerRod(p)
  } else if (id === 'flowers') bouquet(p, 0.537)
  else if (id === 'shell') {
    for (let i = -2; i <= 2; i++)
      p.box(i * 0.056, 0.113, 0, 0.055, 0.29 - 0.037 * Math.abs(i), 0.128, i % 2 ? 0xfa86ac : 0xf8cbca, SOFT)
  } else if (id === 'ribbon' || id === 'stone' || id === 'helium') {
    p.glyph(
      id === 'ribbon' || id === 'helium' ? heart : star,
      0,
      0.155,
      0,
      0.039,
      0.095,
      id === 'stone' ? 0x93edfb : 0xff6788,
      LIGHT
    )
  }
}
