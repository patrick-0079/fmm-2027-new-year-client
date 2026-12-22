import * as T from 'three'
import {
  type Part,
  type Build,
  model,
  SOFT,
  SKIRT,
  LIGHT,
  NEON,
  cream,
  pink,
  violet,
  gold,
  heart,
  star,
} from './blocks.ts'
import { type Uniforms, blockMaterial } from './lighting.ts'
import { balloon, flower, bouquet } from './props.ts'
import { FLOOR } from './rules.ts'
import { costume, heldModel } from './apparel.ts'
import { isRocket, type Slot, type Suit } from './inventory.ts'

const rose = 0xfd779b,
  hair = 0xff91af,
  fringe = 0xf27c9d,
  shadow = 0xce5477,
  red = 0xd82d5e,
  skin = 0xffd5b6,
  ivory = 0xfff6e6
function head(p: Part) {
  p.box(0, 0, 0, 0.596, 0.543, 0.534, skin, SOFT)
  p.box(0, 0.169, 0, 0.641, 0.284, 0.614, hair, SOFT)
  p.box(0, 0.234, -0.023, 0.576, 0.228, 0.596, hair, SOFT)
  p.box(0, 0.123, 0.321, 0.482, 0.224, 0.063, hair, SOFT)
  p.box(0, 0.025, 0.349, 0.171, 0.167, 0.059, hair, SOFT)
  p.box(0, -0.039, 0.35, 0.112, 0.094, 0.052, 0xff9db7, SOFT)
  p.box(0, -0.069, -0.289, 0.65, 0.478, 0.149, fringe, SOFT)
  for (const i of [-1, 1]) {
    p.box(i * 0.291, 0.009, 0.062, 0.103, 0.548, 0.441, fringe, SOFT)
    p.box(i * 0.276, -0.028, 0.293, 0.104, 0.409, 0.123, hair, SOFT)
    p.box(i * 0.238, -0.124, 0.289, 0.061, 0.303, 0.092, fringe, SOFT)
    p.box(i * 0.335, 0.043, 0.01, 0.074, 0.316, 0.369, hair, SOFT)
    p.box(i * 0.338, -0.27, -0.176, 0.069, 0.246, 0.251, fringe, SOFT)
    p.box(i * 0.371, 0.086, 0.015, 0.083, 0.236, 0.099, red, SOFT)
    p.box(i * 0.384, -0.052, 0.028, 0.092, 0.111, 0.102, red, SOFT)
    p.box(i * 0.359, 0.128, 0.021, 0.105, 0.081, 0.202, 0xea4167, SOFT)
    // Layered back locks with stepped ends.
    p.box(i * 0.281, -0.233, -0.225, 0.129, 0.469, 0.178, shadow, SOFT)
    p.box(i * 0.275, -0.208, -0.285, 0.115, 0.422, 0.147, hair, SOFT)
    p.box(i * 0.198, -0.173, -0.326, 0.096, 0.549, 0.124, fringe, SOFT)
    p.box(i * 0.169, -0.32, -0.341, 0.119, 0.372, 0.082, hair, SOFT)
    p.box(i * 0.221, -0.039, -0.35, 0.098, 0.437, 0.086, hair, SOFT)
    p.box(i * 0.273, 0.204, -0.346, 0.1, 0.244, 0.086, hair, SOFT)
    p.box(i * 0.143, 0.066, -0.389, 0.122, 0.37, 0.043, 0xff99b2, SOFT)
    p.box(i * 0.071, 0.142, -0.413, 0.145, 0.157, 0.014, 0xff99b2, SOFT)
    // Iris, glints, lashes and blush.
    const x = i * 0.144
    p.box(x, -0.119, 0.275, 0.137, 0.133, 0.02, ivory, SOFT)
    p.box(x - i * 0.018, -0.117, 0.297, 0.079, 0.134, 0.021, i < 0 ? 0x72a729 : 0xdb2358, SOFT)
    p.box(x - i * 0.019, -0.079, 0.307, 0.08, 0.057, 0.012, i < 0 ? 0x455b1d : 0x9a1646, SOFT)
    p.box(x - i * 0.014, -0.157, 0.309, 0.067, 0.046, 0.01, i < 0 ? 0xbad83f : 0xff5783, SOFT)
    p.cube(x - 0.019, -0.08, 0.32, 0.036, 0xfffcf2, NEON)
    p.box(x, -0.038, 0.313, 0.16, 0.034, 0.034, 0x5c2537, SOFT)
    p.box(x + i * 0.074, -0.059, 0.307, 0.037, 0.067, 0.027, 0x5c2537, SOFT)
    for (let j = 0; j < 2; j++)
      p.box(x + i * (0.012 + j * 0.031), -0.216, 0.28, 0.016, 0.029, 0.013, 0xfa7189, SOFT)
  }
  p.box(0, 0.015, -0.366, 0.404, 0.565, 0.091, hair, SOFT)
  p.box(0, 0.231, -0.356, 0.416, 0.185, 0.066, 0xff99b3, SOFT)
  p.box(0, -0.325, -0.344, 0.24, 0.338, 0.066, fringe, SOFT)
  p.box(0, -0.279, -0.254, 0.466, 0.298, 0.173, shadow, SOFT)
  p.box(0, -0.458, -0.349, 0.198, 0.192, 0.092, hair, SOFT)
  p.box(0, -0.213, 0.273, 0.073, 0.036, 0.02, 0xf4637b, SOFT)
  p.box(0, -0.234, 0.273, 0.049, 0.013, 0.02, 0xff8996, SOFT)
  for (let j = -4; j <= 4; j++) {
    const y = 0.368 - 0.024 * Math.max(0, Math.abs(j) - 1) ** 1.55
    p.box(j * 0.078, y, -0.018, 0.081, 0.072, 0.214, ivory, SOFT)
    p.box(j * 0.078, y + 0.013, -0.017, 0.056, 0.073, 0.232, j % 2 ? cream : ivory, SOFT)
  }
  p.glyph(heart, 0.206, 0.172, 0.373, 0.022, 0.041, 0xc91e48)
  p.glyph(heart, 0.206, 0.173, 0.398, 0.016, 0.019, 0xff315f)
  p.cube(0.172, 0.203, 0.411, 0.019, ivory)
  for (const y of [0.026, 0.069]) p.box(0.23, y, 0.364, 0.094, 0.018, 0.026, cream)
  for (let j = 0; j < 3; j++) p.cube(-0.173 + j * 0.079, 0.151 + (j % 2) * 0.023, 0.361, 0.045, 0xffd4d1)
}

function sleeve(p: Part) {
  p.box(0, -0.211, 0, 0.168, 0.434, 0.188, rose, SOFT)
  p.box(0, -0.418, 0, 0.174, 0.058, 0.191, 0xe9567d, SOFT)
  p.box(0, -0.46, 0, 0.189, 0.083, 0.201, ivory, SOFT)
  for (const i of [-1, 1]) p.box(i * 0.066, -0.43, 0, 0.05, 0.065, 0.202, 0xffc9c3, SOFT)
  p.box(0, -0.554, 0, 0.153, 0.142, 0.168, skin, SOFT)
}
function shoe(p: Part) {
  p.box(0, -0.291, 0, 0.177, 0.574, 0.183, ivory, SOFT)
  p.box(0, -0.572, 0, 0.185, 0.133, 0.198, red, SOFT)
  p.box(0, -0.606, 0.032, 0.192, 0.095, 0.268, 0xed3b65, SOFT)
  p.box(0, -0.658, 0.033, 0.197, 0.024, 0.274, 0x9c304c, SOFT)
  p.box(0, -0.546, 0.102, 0.099, 0.038, 0.019, cream, SOFT)
}
function cardigan(p: Part) {
  p.box(0, 0.698, 0, 0.451, 0.175, 0.297, 0xf47f59, SKIRT)
  p.box(0, 0.999, 0, 0.388, 0.482, 0.245, rose, SOFT)
  p.box(0, 0.8, 0, 0.417, 0.067, 0.27, ivory, SOFT)
  p.box(0, 0.866, 0, 0.416, 0.073, 0.256, 0xf16a8a, SOFT)
  for (let j = -2; j <= 2; j++) p.box(j * 0.077, 0.841, 0, 0.043, 0.054, 0.276, cream, SOFT)
  p.box(0, 1.24, 0, 0.139, 0.136, 0.143, skin, SOFT)
  for (const i of [-1, 1]) {
    p.box(i * 0.101, 1.193, 0.142, 0.174, 0.109, 0.077, ivory, SOFT)
    p.box(i * 0.065, 1.158, 0.203, 0.072, 0.074, 0.062, red, SOFT)
    p.box(i * 0.061, 1.088, 0.178, 0.048, 0.098, 0.058, 0xd82e58, SOFT)
  }
  p.cube(0, 1.157, 0.208, 0.064, 0xfa4969, SOFT)
  for (const y of [0.938, 1.032]) p.cube(0, y, 0.133, 0.054, cream)
}
export function player(scene: T.Scene, camera: T.Camera, u: Uniforms) {
  const mat = blockMaterial(u, true)
  const root = new T.Group()
  const face = model(mat, head)
  face.position.y = 1.535
  face.scale.set(0.864, 0.875, 0.878)
  const body = model(mat, cardigan)
  body.scale.set(1.154, 1.025, 1.16)
  const limbs: T.Mesh[] = []
  root.add(face, body)
  for (const i of [-1, 1]) {
    const arm = model(mat, sleeve),
      leg = model(mat, shoe)
    arm.scale.set(1.274, 1.015, 1.233)
    leg.scale.set(1.231, 1, 1.205)
    arm.position.set(i * 0.336, 1.244, 0)
    leg.position.set(i * 0.116, 0.67, 0)
    root.add(arm, leg)
    limbs.push(arm, leg)
  }
  const hand = model(mat, sleeve)
  hand.scale.set(0.612, 0.815, 0.628)
  camera.add(hand)
  scene.add(root)
  const balloons = [pink, 0x85d8ff, violet, 0xffd46d].map((c) =>
    model(mat, (p) => balloon(p, c, 0.85, 1.274))
  )
  for (const b of balloons) {
    b.visible = false
    root.add(b)
  }
  const wand = model(mat, (p) => {
    p.box(0, 0.27, 0, 0.015, 0.51, 0.017, 0xb6b6cb)
    p.glyph(star, 0, 0.536, 0, 0.014, 0.024, 0xffdb8a, LIGHT)
  })
  const wandFirst = wand.clone()
  root.add(wand)
  camera.add(wandFirst)
  let phase = 0
  const wreath = model(mat, (p) => {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      const q = p.at(0.371 * Math.sin(a), 0.249, 0.372 * Math.cos(a), a)
      q.box(0, 0, 0, 0.214, 0.078, 0.082, 0x5fa443, SOFT)
      flower(q, 0, 0.022, 0.051, 0.056, [pink, gold, cream, violet][i % 4])
    }
  })
  const starClip = model(mat, (p) => p.glyph(star, -0.255, 0.15, 0.396, 0.026, 0.073, gold, LIGHT))
  const flowers = model(mat, (p) => bouquet(p, 0.612))
  face.add(wreath, starClip)
  root.add(flowers)
  flowers.position.set(-0.421, 0.946, 0.39)
  let worn: Suit = 'berry',
    held: Slot = null,
    lit = false
  const lamp = model(mat, (p) => heldModel(p, 'lantern'))
  lamp.scale.setScalar(0.798)
  root.add(lamp)
  const lampFirst = lamp.clone()
  lampFirst.scale.setScalar(0.432)
  camera.add(lampFirst)
  const tool = new T.Group(),
    toolFirst = new T.Group()
  root.add(tool)
  camera.add(toolFirst)
  function dress(suit: Suit) {
    if (worn === suit) return
    worn = suit
    function replace(mesh: T.Mesh, draw: (p: Part) => void, key: Parameters<typeof costume>[2]) {
      const next = model(mat, (p) => {
        draw(p)
        costume(p, suit, key)
      })
      mesh.geometry.dispose()
      mesh.geometry = next.geometry
    }
    replace(face, head, 'face')
    replace(body, cardigan, 'body')
    replace(hand, sleeve, 'arm')
    for (let i = 0; i < 4; i++) replace(limbs[i], i % 2 ? shoe : sleeve, i % 2 ? 'boot' : 'arm')
    wreath.scale.setScalar(suit === 'berry' ? 1 : 1.19)
  }
  function carry(id: Slot, light = false) {
    const changed = light !== lit
    lit = light
    if (held === id && !(changed && id === 'lantern')) return
    held = id
    if (tool.children.length) {
      ;(tool.children[0] as T.Mesh).geometry.dispose()
      tool.clear()
      toolFirst.clear()
    }
    if (!id) return
    const prop = model(mat, (p) => heldModel(p, id, lit))
    tool.add(prop)
    toolFirst.add(prop.clone())
  }
  return {
    root,
    hand,
    wreath,
    starClip,
    flowers,
    wand,
    wandFirst,
    dress,
    carry,
    tool,
    toolFirst,
    rightArm: limbs[0],
    lamp,
    lampFirst,
    update(
      dt: number,
      t: number,
      walk: number,
      air: boolean,
      seated: boolean,
      first: boolean,
      aspect: number,
      balloonIndex: number,
      spark: boolean,
      wave: number,
      reduced: boolean,
      crouch = 0,
      strike = 0
    ) {
      phase += dt * walk * 2.91
      const stride = air ? 0.23 : Math.sin(phase) * Math.min(0.69, walk * 0.129)
      const bob = reduced ? 0 : Math.abs(stride) * 0.089
      root.visible = !first
      hand.visible = first
      const arc = Math.sin(Math.PI * strike),
        cross = Math.sin(Math.PI * 2 * strike)
      const lean = crouch * 0.542
      const squat = 0.276 * crouch
      const down = 0.47 * crouch
      face.rotation.y = Math.sin(t * 1.73) * 0.029 - 0.083 * arc
      face.position.y = 1.535 + bob + (reduced ? 0 : 0.009 * Math.sin(t * 2.42)) - down
      face.position.z = 0.193 * crouch
      face.rotation.x = 0.108 * crouch
      body.rotation.x = lean
      body.rotation.y = 0.241 * arc
      body.position.set(
        0,
        bob - squat + 0.677 * (1 - Math.cos(lean)),
        -0.122 * crouch - 0.677 * Math.sin(lean)
      )
      for (let i = 0; i < 2; i++) {
        const sign = i ? 1 : -1,
          arm = limbs[i * 2],
          leg = limbs[i * 2 + 1]
        arm.rotation.x = sign * stride + (seated ? -0.463 : 0)
        arm.rotation.z = sign * (0.069 + 0.028 * Math.cos(t * 2.831))
        arm.position.y = 1.244 + bob - 0.392 * crouch
        arm.position.z = 0.174 * crouch
        leg.rotation.x = seated ? -1.381 : -sign * stride * (1 - 0.52 * crouch) - 0.595 * crouch
        leg.scale.y = 1 - 0.271 * crouch
        leg.position.y = 0.67 + bob - squat
        leg.position.z = -0.122 * crouch
      }
      if (flowers.visible) limbs[0].rotation.x = -0.764
      if (wave > 0) {
        limbs[0].rotation.x = -1.288 * wave
        limbs[0].rotation.z = -0.28 * wave
      }
      const sway = reduced ? 0 : bob
      const arm = limbs[0]
      if (held || spark) arm.rotation.x = -1.154 + 0.094 * stride
      arm.rotation.x = arm.rotation.x * (1 - arc) - arc * 1.679 - 0.322 * cross
      arm.rotation.y = arc * 0.367
      arm.rotation.z -= 0.241 * arc
      const hx = Math.min(0.42, aspect * 0.18)
      hand.position.set(hx - 0.147 * arc, -0.367 + sway * 0.17 + 0.069 * arc, -0.074 - 0.146 * arc)
      hand.rotation.set(
        1.881 + sway * 0.42 + wave * 0.261 - 0.209 * arc + 0.158 * cross,
        -0.303 + 0.466 * arc,
        0.074 - 0.401 * arc
      )
      tool.visible = !!held && !first && !spark
      toolFirst.visible = !!held && first && !spark
      if (held) {
        tool.position.set(0, -0.567, 0.069).applyEuler(arm.rotation).add(arm.position)
        tool.rotation.set(-0.262 - 0.632 * arc, 0.21 * arc, -0.134 + 0.137 * arc)
        toolFirst.position
          .set(0, -0.553, 0.046)
          .multiply(hand.scale)
          .applyEuler(hand.rotation)
          .add(hand.position)
        toolFirst.rotation.set(-0.328 - 0.691 * arc, -0.147 + arc * 0.41, -0.154 + arc * 0.22)
        toolFirst.scale.setScalar(isRocket(held) ? 0.492 : 0.62)
        if (held === 'camera') {
          tool.rotation.set(-0.04 - 0.4 * arc, 0, 0)
          toolFirst.position.x -= 0.043
          toolFirst.position.y += 0.073
          toolFirst.position.z -= 0.041
          toolFirst.scale.setScalar(0.513)
          toolFirst.rotation.set(-0.184 - 0.36 * arc, Math.PI + 0.277, 0.047 + arc * 0.15)
        }
      }
      balloons.forEach((b, i) => {
        b.visible = balloonIndex === i
        b.position.set(0.91 + 0.05 * Math.sin(t), 2.366 + 0.066 * Math.sin(t * 2), 0.157)
        b.rotation.z = -0.265
      })
      if (balloonIndex >= 0) limbs[2].rotation.z = 0.294
      // A lit lantern can stay in the free hand while using a map,
      // snowball or bell. Its light follows the physical handle.
      const left = lit && (held !== 'lantern' || spark)
      lamp.visible = left && !first
      lampFirst.visible = left && first
      if (left) {
        limbs[2].rotation.x = -0.68 - 0.083 * stride
        limbs[2].rotation.z = 0.284
        lamp.position.set(0, -0.625, 0.066).applyEuler(limbs[2].rotation).add(limbs[2].position)
        lamp.rotation.z = 0.186 * stride
        lampFirst.position.set(-hx, -0.194 + sway * 0.26, -0.486)
        lampFirst.rotation.y = 0.462
        lampFirst.rotation.z = 0.122 * stride
      }
      wand.visible = spark && !first
      wandFirst.visible = spark && first
      if (spark) {
        wand.position.set(0, -0.561, 0.047).applyEuler(arm.rotation).add(arm.position)
        wand.rotation.z = -0.293 + 0.093 * Math.sin(t * 6.21)
        wandFirst.position
          .set(0, -0.553, 0.046)
          .multiply(hand.scale)
          .applyEuler(hand.rotation)
          .add(hand.position)
        wandFirst.rotation.z = 0.312
        wandFirst.scale.setScalar(0.601)
        wandFirst.rotation.x = -0.69 * arc
      }
    },
  }
}

const villagers = [
  { x: -7.832, z: 1.674, hat: 0x61a2cd, coat: 0x4895b7, id: 'rabbit', name: '棉糖', rabbit: true },
  { x: 12.478, z: -7.823, hat: 0xee667c, coat: 0xcc5059, id: 'bear', name: '栗子', rabbit: false },
]

export function registerResidents(b: Build) {
  for (const { x, z, id, name } of villagers) {
    b.root.block(x, z, 0.719, 0.627, 1.562)
    b.root.action(id, '和' + name + '聊聊', x, 1.19, z, 2.32)
  }
}
export function residents(scene: T.Scene, u: Uniforms) {
  const mat = blockMaterial(u, true)
  const fox = new T.Group()
  const foxHead = model(mat, (p) => {
    p.box(0, 0, 0, 0.566, 0.375, 0.392, 0xff8aa5, SOFT)
    p.box(0, -0.098, 0.17, 0.435, 0.155, 0.169, cream, SOFT)
    p.box(0, -0.106, 0.262, 0.19, 0.105, 0.064, ivory)
    p.cube(0, -0.063, 0.303, 0.047, 0x603242)
    for (const i of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        const w = 0.187 - j * 0.042
        p.box(i * (0.196 + 0.019 * j), 0.213 + j * 0.058, 0, w, 0.061, 0.142, rose, SOFT)
        if (j < 3) p.box(i * (0.196 + 0.019 * j), 0.213 + j * 0.058, 0.074, w * 0.639, 0.059, 0.016, cream)
      }
      p.glyph(['.###.', '#...#'], i * 0.132, -0.031, 0.264, 0.022, 0.023, 0x54213a)
      p.box(i * 0.29, -0.088, 0.034, 0.115, 0.081, 0.316, hair)
    }
    p.glyph(heart, 0.207, 0.171, 0.211, 0.021, 0.043, red)
    p.glyph(['.####.', '##..##', '#...##', '...##.', '..##..'], 0, 0.298, -0.107, 0.047, 0.071, hair)
  })
  foxHead.position.set(-0.17, 0.453, 0.011)
  const curl = model(mat, (p) => {
    p.box(0.073, 0.215, -0.181, 0.706, 0.352, 0.529, fringe, SOFT)
    for (const i of [-1, 1]) p.box(-0.322 + i * 0.129, 0.095, 0.29, 0.204, 0.16, 0.285, hair, SOFT)
    for (let j = 0; j < 10; j++) {
      const a = j * 0.272 - 0.317
      const s = 0.342 - 0.008 * Math.abs(j - 4)
      p.box(
        0.115 + 0.42 * Math.cos(a),
        0.167 + 0.051 * Math.sin(a),
        0.011 + 0.334 * Math.sin(a),
        0.171,
        s,
        s,
        j < 7 ? hair : cream,
        SOFT,
        -a
      )
    }
  })
  fox.add(foxHead, curl)
  fox.scale.setScalar(0.612)
  fox.position.set(-1.204, FLOOR + 0.071, -17.493)
  scene.add(fox)

  const folk = villagers.map(({ x, z, hat, coat, rabbit }) => {
    const group = new T.Group()
    const fur = rabbit ? cream : 0xc58855
    const face = model(mat, (p) => {
      p.box(0, 0, 0, 0.654, 0.539, 0.569, fur, SOFT)
      p.box(0, 0.241, 0, 0.696, 0.13, 0.616, hat, SOFT)
      p.box(0, 0.332, 0, 0.593, 0.115, 0.53, coat, SOFT)
      p.cube(0, 0.42, 0, 0.155, ivory)
      for (const i of [-1, 1]) {
        if (rabbit) {
          p.box(i * 0.21, 0.54, 0, 0.152, 0.411, 0.157, cream, SOFT)
          p.box(i * 0.21, 0.559, 0.084, 0.079, 0.247, 0.022, pink, SOFT)
        } else {
          p.box(i * 0.321, 0.218, -0.194, 0.178, 0.207, 0.208, fur, SOFT)
          p.cube(i * 0.321, 0.218, -0.079, 0.094, 0x7f473f)
        }
        p.box(i * 0.148, 0.012, 0.296, 0.063, 0.086, 0.037, 0x3d2936, SOFT)
        p.cube(i * 0.148, 0.036, 0.318, 0.017, ivory)
        p.box(i * 0.209, -0.085, 0.298, 0.103, 0.042, 0.023, pink, SOFT)
      }
      p.box(0, -0.103, 0.302, 0.188, 0.14, 0.069, ivory)
      p.box(0, -0.059, 0.348, 0.082, 0.056, 0.029, rabbit ? pink : 0x583235)
    })
    const torso = model(mat, (p) => {
      p.box(0, 0.612, 0, 0.525, 0.601, 0.392, coat, SOFT)
      p.box(0, 0.873, 0, 0.597, 0.151, 0.482, rabbit ? 0xff829e : gold)
      p.box(0.166, 0.726, 0.247, 0.144, 0.287, 0.071, rabbit ? pink : gold)
      for (let j = 0; j < 3; j++) p.cube(0, 0.44 + j * 0.127, 0.198, 0.061, gold)
      for (const i of [-1, 1]) {
        p.box(i * 0.149, 0.175, 0, 0.214, 0.29, 0.233, 0x593950)
        p.box(i * 0.149, 0.085, 0.041, 0.248, 0.17, 0.354, 0x764734)
        p.box(i * 0.334, 0.643, 0, 0.174, 0.386, 0.264, hat)
        p.cube(i * 0.334, 0.422, 0, 0.188, fur)
      }
      if (rabbit) {
        p.box(-0.267, 0.547, 0.219, 0.241, 0.192, 0.074, ivory)
        p.glyph(heart, -0.267, 0.548, 0.26, 0.014, 0.02, red)
      }
    })
    face.position.y = 1.211
    group.add(face, torso)
    scene.add(group)
    group.position.set(x, 0, z)
    return { group, face, x, z }
  })
  return (t: number, x: number, z: number, pet: number) => {
    foxHead.rotation.z = 0.221 + Math.sin(t * 4.475) * pet * 0.163
    foxHead.position.y = 0.456 + Math.sin(t * 2.345) * 0.014 + pet * 0.166
    curl.scale.y = 1 + 0.026 * Math.cos(t * 2.345)
    for (const npc of folk) {
      const dx = x - npc.x,
        dz = z - npc.z
      const target = Math.hypot(dx, dz) < 5 ? Math.atan2(dx, dz) : npc.x < 0 ? 1.065 : -0.91
      const yaw = npc.group.rotation.y
      npc.group.rotation.y += Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)) * 0.1
      npc.face.rotation.z = Math.sin(t * 1.732 + npc.z) * 0.056
      npc.face.position.y = 1.211 + Math.sin(t * 2.81 + npc.x) * 0.019
    }
  }
}
