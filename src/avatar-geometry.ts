import { type Part, SOFT, NEON } from './blocks.ts'
import {
  eyes,
  type Expression,
  type Eyes,
  type Hairstyle,
  type Suit,
  type OptionalStyle,
  isTrouser,
} from './wardrobe.ts'
import { panel } from './textiles.ts'

const ivory = 0xfff6e6
// The head, torso and limbs are stable meshes. Everything else attaches in their
// local coordinates and inherits their proportions (including the sleeves in first person).
export function head(p: Part) {
  p.box(0, 0, 0, 0.596, 0.543, 0.534, 0xffffff, panel.skin)
}

export function hair(p: Part, cut: Hairstyle, hat: OptionalStyle) {
  const hood = hat === 'bunny' || hat === 'ember' || hat === 'cow'
  const covered = hood || ['forest', 'nova', 'tide', 'sailor', 'citrus'].includes(hat)
  const short = cut === 'crop' || cut === 'bob'
  const side = cut === 'braid' || cut === 'pony'
  p.box(0, 0.169, 0, 0.641, 0.284, 0.614, 0xffffff, panel.hair)
  p.box(0, 0.234, -0.023, 0.576, 0.228, 0.596, 0xffffff, panel.hair)
  p.box(0, 0.123, 0.321, 0.482, 0.224, 0.063, 0xffffff, panel.hair)
  if (short) {
    for (let i = -2; i <= 2; i++)
      p.box(
        i * 0.093,
        0.026 + (i % 2 === 0 ? 0.014 : 0),
        i % 2 === 0 ? 0.336 : 0.33,
        0.097,
        cut === 'crop' ? 0.093 : 0.145,
        0.071,
        0xffffff,
        i === 0 ? panel.light : panel.hair
      )
  } else if (side) {
    for (let i = 0; i < 4; i++)
      p.box(
        -0.164 + i * 0.062,
        0.031 + i * 0.023,
        0.336 + i * 0.006,
        0.101,
        0.15,
        0.062,
        0xffffff,
        i === 2 ? panel.light : panel.hair
      )
  } else {
    p.box(0, 0.025, 0.349, 0.171, 0.167, 0.059, 0xffffff, panel.hair)
    p.box(0, -0.039, 0.35, 0.112, 0.094, 0.052, 0xffffff, panel.light)
  }
  p.box(0, -0.069, -0.289, 0.65, 0.478, 0.149, 0xffffff, panel.fringe)
  for (const i of [-1, 1]) {
    p.box(i * 0.291, 0.009, 0.062, 0.103, 0.548, 0.441, 0xffffff, panel.fringe)
    p.box(i * 0.276, -0.028, 0.293, 0.104, 0.409, 0.123, 0xffffff, panel.hair)
    p.box(i * 0.238, -0.124, 0.289, 0.061, 0.303, 0.092, 0xffffff, panel.fringe)
    p.box(i * 0.335, 0.043, 0.01, 0.074, 0.316, 0.369, 0xffffff, panel.hair)
    if (!short && !hood) {
      p.box(i * 0.338, -0.27, -0.176, 0.069, 0.246, 0.251, 0xffffff, panel.fringe)
    }
    if (hood) {
      // Gather the hair below the hood instead of letting the side knots poke out.
      if (!short) p.box(i * 0.243, -0.247, -0.326, 0.112, 0.25, 0.159, 0xffffff, panel.fringe)
    } else if (cut === 'layers') {
      p.box(i * 0.281, -0.233, -0.225, 0.129, 0.469, 0.178, 0xffffff, panel.shade)
      p.box(i * 0.275, -0.204, -0.285, 0.105, 0.422, 0.147, 0xffffff, panel.hair)
      p.box(i * 0.198, -0.173, -0.326, 0.096, 0.549, 0.124, 0xffffff, panel.fringe)
      p.box(i * 0.169, -0.32, -0.341, 0.119, 0.372, 0.082, 0xffffff, panel.hair)
      p.box(i * 0.221, -0.039, -0.35, 0.098, 0.437, 0.086, 0xffffff, panel.hair)
      p.box(i * 0.273, 0.204, -0.346, 0.1, 0.244, 0.086, 0xffffff, panel.hair)
      // Short ends of the highlight turn down around the back of the head.
      p.box(i * 0.166, 0.091, -0.398, 0.076, 0.19, 0.044, 0xffffff, panel.light)
    } else if (cut === 'twins') {
      p.box(i * 0.342, 0.021, -0.286, 0.203, 0.154, 0.184, 0xffffff, panel.ribbon)
      for (let j = 0; j < 5; j++) {
        const x = i * (0.384 + 0.023 * Math.min(3, j)),
          y = -0.075 - j * 0.107
        p.box(x, y, -0.318 - j * 0.022, 0.162 - j * 0.013, 0.137, 0.151, 0xffffff, panel.fringe)
        p.box(
          x + i * 0.039,
          y + 0.013,
          -0.368 - j * 0.022,
          0.097 - j * 0.009,
          0.12,
          0.124,
          0xffffff,
          j === 1 ? panel.light : panel.hair
        )
      }
    } else if (cut === 'buns') {
      // Twisted loops, pinned behind the temples so the hats sit above them.
      p.box(i * 0.321, -0.012, -0.298, 0.218, 0.229, 0.183, 0xffffff, panel.fringe)
      p.box(i * 0.39, 0.009, -0.354, 0.199, 0.176, 0.168, 0xffffff, panel.hair)
      p.box(i * 0.366, 0.087, -0.346, 0.182, 0.101, 0.146, 0xffffff, panel.light)
      p.box(i * 0.332, -0.111, -0.318, 0.179, 0.046, 0.227, 0xffffff, panel.ribbon)
      p.box(i * 0.384, -0.18, -0.352, 0.101, 0.138, 0.144, 0xffffff, panel.hair)
      p.box(i * 0.412, -0.227, -0.341, 0.07, 0.134, 0.082, 0xffffff, panel.fringe)
    } else if (cut === 'bob') {
      p.box(i * 0.305, -0.153, -0.05, 0.095, 0.283, 0.465, 0xffffff, panel.hair)
      p.box(i * 0.321, -0.267, 0.134, 0.102, 0.115, 0.217, 0xffffff, panel.light)
    } else if (cut !== 'crop') {
      p.box(i * 0.245, -0.128, -0.234, 0.131, 0.427, 0.209, 0xffffff, panel.shade)
      p.box(i * 0.288, -0.133, -0.306, 0.087, 0.395, 0.132, 0xffffff, panel.hair)
      p.box(i * 0.198, -0.096, -0.357, 0.137, 0.369, 0.092, 0xffffff, panel.hair)
    }
  }
  p.box(0, 0.015, -0.366, 0.404, 0.565, 0.091, 0xffffff, panel.hair)
  p.box(0, 0.231, -0.356, 0.416, 0.185, 0.066, 0xffffff, panel.light)
  if (cut === 'layers') {
    // A single raised band avoids a join down the middle of the dyed hair.
    if (!hood) p.box(0, 0.142, -0.416, 0.286, 0.157, 0.024, 0xffffff, panel.light)
    p.box(0, -0.325, -0.344, 0.24, 0.338, 0.066, 0xffffff, panel.fringe)
    p.box(0, -0.279, -0.254, 0.466, 0.298, 0.173, 0xffffff, panel.shade)
    p.box(0, -0.458, -0.349, 0.198, 0.192, 0.092, 0xffffff, panel.hair)
  } else if (cut === 'pony') {
    const y = hood ? -0.22 : covered ? -0.024 : 0.099
    p.box(0, y, -0.425, 0.232, 0.18, 0.193, 0xffffff, panel.ribbon)
    for (let i = 0; i < 5; i++) {
      p.box(
        0.014 * i,
        y - 0.092 * i,
        -0.515 - i * 0.018,
        0.205 - i * 0.017,
        0.164,
        0.188,
        0xffffff,
        panel.hair
      )
      p.box(
        0.031 + 0.014 * i,
        y - 0.092 * i,
        -0.611 - i * 0.018,
        0.084,
        0.145,
        0.041,
        0xffffff,
        i < 2 ? panel.light : panel.fringe
      )
    }
  } else if (cut === 'braid') {
    // Sweep the long braid onto one shoulder. The tie sits above the backpack.
    for (let i = 0; i < 7; i++) {
      const x = 0.097 + Math.min(i, 4) * 0.059 + Math.max(0, i - 4) * 0.006
      const y = -0.192 - i * 0.091
      const z = -0.358 + i * 0.006
      p.box(x, y, z, 0.164, 0.158, 0.149, 0xffffff, panel.shade)
      p.box(
        x + (i % 2 ? 0.041 : -0.029),
        y + 0.024,
        z - 0.039,
        0.129,
        0.129,
        0.118,
        0xffffff,
        i % 2 ? panel.hair : panel.fringe
      )
      p.box(x + 0.099, y, z, 0.037, 0.084, 0.101, 0xffffff, panel.light)
    }
    p.box(0.339, -0.778, -0.315, 0.171, 0.058, 0.179, 0xffffff, panel.ribbon)
    p.box(0.346, -0.865, -0.318, 0.127, 0.129, 0.109, 0xffffff, panel.hair)
  } else if (cut !== 'crop') {
    for (let i = -2; i <= 2; i++)
      p.box(
        i * 0.105,
        -0.225 + Math.abs(i) * 0.013,
        i % 2 ? -0.305 : -0.311,
        0.112,
        0.188,
        0.153,
        0xffffff,
        i % 2 ? panel.hair : panel.fringe
      )
  }
  for (let j = 0; j < 3; j++)
    p.cube(-0.173 + j * 0.079, 0.151 + (j % 2) * 0.023, 0.361, 0.045, 0xffffff, panel.shine)
}
export function expression(p: Part, face: Expression, iris: Eyes) {
  const ink = 0x572b41
  const tint = (c: number, f: number) =>
    (((c >> 16) * f) << 16) | ((((c >> 8) & 255) * f) << 8) | (((c & 255) * f) | 0)
  for (const i of [-1, 1]) {
    const x = i * 0.144
    const color = eyes[iris][i < 0 ? 1 : 2]
    const closed = face === 'smile' || (face === 'wink' && i === 1) || face === 'sleepy'
    if (closed) {
      for (let j = -2; j <= 2; j++) {
        const y = -0.101 + (face === 'sleepy' ? -0.032 + 0.014 * Math.abs(j) : -0.018 * Math.abs(j))
        p.box(x + j * 0.029, y, 0.284, 0.029, 0.033, 0.024, ink, SOFT)
      }
      p.cube(x + i * 0.085, -0.122, 0.289, 0.023, ink)
    } else {
      const shy = face === 'shy',
        shift = shy ? -0.018 : 0
      p.box(x, -0.119, 0.275, 0.137, 0.133, 0.02, ivory, SOFT)
      p.box(x - i * 0.018, -0.117 + shift, 0.297, 0.079, 0.134, 0.021, color, SOFT)
      p.box(x - i * 0.019, -0.079 + shift, 0.307, 0.08, 0.057, 0.012, tint(color, 0.58), SOFT)
      p.box(x - i * 0.014, -0.157 + shift, 0.309, 0.067, 0.046, 0.01, tint(color, 0.8) + 0x322936, SOFT)
      p.cube(x - 0.019, -0.08 + shift, 0.32, face === 'surprise' ? 0.053 : 0.036, 0xfffcf2, NEON)
      if (face === 'surprise') p.cube(x + 0.019, -0.132, 0.32, 0.023, ivory, NEON)
      if (face === 'serious') {
        for (let j = -2; j <= 2; j++)
          p.box(x + i * j * 0.032, -0.058 + j * 0.014, 0.313, 0.032, 0.036, 0.03, ink, SOFT)
      } else p.box(x, -0.038, 0.313, 0.16, 0.034, 0.034, ink, SOFT)
      p.box(x + i * 0.074, -0.059, 0.307, 0.037, 0.067, 0.027, ink, SOFT)
    }
    if (face !== 'serious') {
      if (face === 'shy') p.box(x, -0.209, 0.278, 0.14, 0.051, 0.012, 0xf69a91, SOFT)
      for (let j = 0; j < (face === 'shy' ? 4 : 2); j++)
        p.box(x + i * (j * 0.028 - 0.021), -0.214, 0.29, 0.015, 0.028, 0.012, 0xf36f85, SOFT)
    }
  }
  if (face === 'smile' || face === 'surprise' || face === 'wink') {
    const width = face === 'surprise' ? 0.051 : 0.094
    p.box(0, -0.206, 0.274, width, 0.055, 0.021, 0xad3552, SOFT)
    p.box(0, -0.229, 0.288, width * 0.76, 0.023, 0.01, 0xff8c99, SOFT)
  } else {
    p.box(
      0,
      -0.213,
      0.273,
      face === 'shy' ? 0.045 : 0.075,
      0.024,
      0.02,
      face === 'serious' ? ink : 0xec6075,
      SOFT
    )
    if (face === 'natural') p.box(0, -0.232, 0.273, 0.049, 0.013, 0.02, 0xff8996, SOFT)
  }
}
export function sleeve(p: Part) {
  p.box(0, -0.211, 0, 0.168, 0.434, 0.188, 0xffffff, panel.sleeve)
  p.box(0, -0.418, 0, 0.174, 0.058, 0.191, 0xffffff, panel.border)
  p.box(0, -0.46, 0, 0.189, 0.083, 0.201, 0xffffff, panel.lining)
  for (const i of [-1, 1]) p.box(i * 0.066, -0.43, 0, 0.05, 0.065, 0.214, 0xffffff, panel.clasp)
  p.box(0, -0.554, 0, 0.153, 0.142, 0.168, 0xffffff, panel.skin)
}
export function leg(p: Part) {
  p.box(0, -0.291, 0, 0.177, 0.564, 0.183, 0xffffff, panel.leg)
}
// The lower legs and shoes share the ankle transform. A sock also caps the foot
// when there is no shoe, so the toes and heels never poke through a boot.
export function footwear(p: Part, shoe: OptionalStyle) {
  if (shoe === 'none') {
    p.box(0, -0.59, 0, 0.18, 0.137, 0.186, 0xffffff, panel.sock)
    p.box(0, -0.63, 0.032, 0.179, 0.08, 0.243, 0xffffff, panel.sock)
    return
  }
  p.box(0, -0.572, 0, 0.185, 0.133, 0.198, 0xffffff, panel.boot)
  p.box(0, -0.606, 0.032, 0.192, 0.095, 0.268, 0xffffff, panel.toe)
  p.box(0, -0.658, 0.033, 0.197, 0.024, 0.274, 0xffffff, panel.sole)
  if (['forest', 'aurora', 'cocoa', 'ember', 'nova', 'cow'].includes(shoe)) {
    p.box(0, -0.465, 0, 0.194, 0.14, 0.208, 0xffffff, panel.boot)
    p.box(0, -0.41, 0, 0.203, 0.04, 0.218, 0xffffff, panel.buckle)
  }
  if (shoe === 'cow') {
    for (const k of [-1, 1]) p.box(k * 0.048, -0.612, 0.136, 0.084, 0.073, 0.075, 0x393446)
  }
  if (shoe === 'sailor' || shoe === 'citrus' || shoe === 'aurora')
    for (let i = 0; i < 2; i++)
      p.box(0, -0.514 - i * 0.03, 0.103, 0.099, 0.013, 0.019, 0xffffff, panel.buckle)
  else p.box(0, -0.546, 0.102, 0.099, 0.038, 0.019, 0xffffff, panel.buckle)
}
export function torso(p: Part) {
  p.box(0, 1.056, 0, 0.388, 0.368, 0.245, 0xffffff, panel.shirt)
  p.box(0, 0.8, 0, 0.417, 0.067, 0.27, 0xffffff, panel.lining)
  p.box(0, 0.866, 0, 0.407, 0.073, 0.256, 0xffffff, panel.border)
  p.box(0, 1.242, 0, 0.147, 0.199, 0.151, 0xffffff, panel.skin)
  p.box(0, 1.229, 0, 0.254, 0.048, 0.252, 0xffffff, panel.lining)
}
export function waist(p: Part, suit: Suit) {
  if (isTrouser(suit)) {
    p.box(0, 0.715, 0, 0.409, 0.159, 0.248, 0xffffff, panel.hem)
  } else {
    p.box(0, 0.698, 0, 0.46, 0.175, 0.32, 0xffffff, panel.hem)
    if (suit === 'plum' || suit === 'sailor' || suit === 'tide' || suit === 'cow') {
      p.box(0, 0.604, 0, 0.477, 0.052, 0.334, 0xffffff, panel.hem)
      p.box(0, 0.574, 0, 0.48, 0.02, 0.337, ivory)
    }
  }
}
export function skirtLap(p: Part) {
  p.box(0, -0.138, 0, 0.446, 0.257, 0.218, 0xffffff, panel.hem)
  p.box(0, -0.261, 0, 0.467, 0.038, 0.224, 0xffffff, panel.hem)
  p.box(0, -0.281, 0, 0.47, 0.016, 0.228, ivory)
}
export function shirtDetails(p: Part, suit: Suit) {
  if (suit === 'cow') {
    for (const k of [-1, 1]) {
      p.box(0.123 * k, 1.103, 0.129, 0.044, 0.239, 0.021, 0xff9db2)
      p.cube(0.123 * k, 1.021, 0.147, 0.04, 0xffcd66)
    }
    p.box(0, 0.943, 0.139, 0.288, 0.121, 0.026, 0xffabc1)
    p.box(0, 0.951, 0.156, 0.166, 0.092, 0.021, 0xffede0)
  } else if (suit === 'spring' || suit === 'plum') {
    for (let i = 0; i < 3; i++) {
      p.box(0, 1.133 - i * 0.092, 0.132, 0.12, 0.019, 0.028, 0xffdd8b)
      p.cube(0.014, 1.133 - i * 0.092, 0.156, 0.031, 0xffca66)
    }
  } else if (suit === 'citrus' || suit === 'ember') {
    for (const i of [-1, 1]) p.box(i * 0.057, 1.118, 0.136, 0.022, 0.137, 0.022, 0xffffff, panel.button)
    p.box(0, 0.95, 0.131, 0.185, 0.068, 0.022, 0xffffff, panel.border)
  } else if (suit === 'aurora' || suit === 'forest') {
    p.box(0, 1.052, 0.127, 0.016, 0.332, 0.019, 0xffffff, panel.bow)
    p.box(0, 1.005, 0.148, 0.027, 0.056, 0.023, 0xffd382)
  } else {
    for (const y of [0.938, 1.032]) p.cube(0, y, 0.133, 0.03, 0xffffff, panel.button)
  }
}
