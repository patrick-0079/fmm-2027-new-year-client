import * as T from 'three'
import {
  type Part,
  BEAM,
  LIGHT,
  LEAF,
  SNOW,
  STAR,
  WOOD,
  R,
  gold,
  snow,
  oak,
  cream,
  walnut,
  star,
  pink,
} from './blocks.ts'
import type { Motion } from './district.ts'
import { flower, lantern, blossoms } from './props.ts'
import { garland, paperLamp, luckyKnot } from './festive.ts'

const enamel = 0x34776e
const brass = 0xf7c773

// A light wrought-iron barrel vault. Glass is translucent on both sides,
// while the roof ribs use the regular voxel material and stop snowballs.
function vault(m: Motion, p: Part) {
  const verts: number[] = []
  const tip = (q: Part, x: number, y: number, z: number) => {
    const a = q.at(x, y, z)
    verts.push(a.x, a.y, a.z)
  }
  const pane = (q: Part, a: number, b: number, top: number, end: number, base = 0) => {
    for (const [x, y] of [
      [a, base],
      [b, base],
      [b, end],
      [a, base],
      [b, end],
      [a, top],
    ])
      tip(q, x, y, 0)
  }
  const rise = (x: number) => 3.38 + 2.56 * Math.sqrt(Math.max(0, 1 - (x * x) / 36))
  for (let i = -10; i < 10; i++) {
    const a = i * 0.6,
      b = a + 0.6,
      h = rise(a),
      y = rise(b)
    for (const [x, t, z] of [
      [a, h, -6],
      [b, y, -6],
      [b, y, 6],
      [a, h, -6],
      [b, y, 6],
      [a, h, 6],
    ])
      tip(p, x, t, z)
    const q = p.at((a + b) / 2, (h + y) / 2, 0)
    q.solid(0, 0, 0, 0.608, 0.096, 12.23, enamel, WOOD)
    q.box(0, 0.081, 0, 0.15, 0.082, 12.19, snow, SNOW)
    q.block(0, 0, 0.617, 12, Math.abs(y - h) / 2 + 0.066, -Math.abs(y - h) / 2 - 0.072, false)
    for (let j = -3; j <= 3; j++) {
      const rib = q.at(0, 0, j * 2)
      rib.solid(0, 0, 0, 0.61, 0.206 + Math.abs(y - h), 0.167, enamel, BEAM)
      rib.box(0, -0.072, -0.079, 0.594, 0.061, 0.061, brass)
      if (i % 4 === 0 && j % 2 === 1) rib.cube(0, -0.202, 0, 0.126, cream, LIGHT)
    }
    for (const s of [-1, 1]) {
      const front = p.at(0, 0, s * 6)
      const doorway = s > 0 && i >= -2 && i < 2
      const bottom = doorway ? 2.936 : 0.48
      pane(front, a, b, h, y, bottom)
      front.block(a + 0.3, 0, 0.6, 0.129, Math.max(h, y), bottom, false)
      front.box(a, bottom + (h - bottom) / 2, 0, 0.056, h - bottom, 0.076, enamel, BEAM)
      if (!doorway) front.solid(a + 0.3, 0.27, 0, 0.606, 0.54, 0.35, 0xc78b70, WOOD)
    }
  }
  for (const s of [-1, 1]) {
    const q = p.at(s * 6, 0, 0, R)
    pane(q, -6, 6, 3.38, 3.38, 0.36)
    q.solid(0, 0.244, 0, 12, 0.488, 0.384, 0xce8768, WOOD)
    q.block(0, 0, 12, 0.147, 3.494, 0.441, false)
    for (let j = -3; j <= 3; j++) q.solid(j * 2, 1.705, 0, 0.17, 3.41, 0.193, enamel, BEAM)
    for (const r of [p.at(0, 0, s * 6), q]) {
      r.solid(0, 3.195, 0, 12.285, 0.19, 0.245, enamel, WOOD)
      r.box(0, 3.08, 0, 12.231, 0.046, 0.242, brass)
      for (let j = -1; j <= 1; j += 2) {
        const split = s > 0 && r !== q
        r.solid((split ? 3.638 : 3.051) * j, 1.74, 0, split ? 4.797 : 6.089, 0.084, 0.13, enamel, WOOD)
        r.solid((split ? 3.638 : 3.051) * j, 0.58, 0, split ? 4.797 : 6.089, 0.117, 0.342, enamel, WOOD)
      }
    }
    const b = p.at(s * 1.32, 0, 6.059)
    b.solid(0, 1.68, 0, 0.211, 3.36, 0.228, enamel, BEAM)
    b.solid(0.52 * s, 1.95, 0.18, 0.67, 0.081, 0.676, oak, WOOD)
    lantern(b.at(0.52 * s, 1.99, 0.34), 0.69)
  }
  const door = p.at(0, 3.604, 6.179)
  for (const s of [-1, 1]) {
    garland(door.at(s * 4.01, -0.45, 0.101), 3.831)
    paperLamp(door.at(s * 3.752, -1.09, 0.236), 0.77)
    luckyKnot(door.at(s * 1.303, -2.254, 0.087), 0.508)
  }
  door.solid(0, 0, 0, 3.988, 1.117, 0.228, enamel, WOOD)
  door.box(0, 0.567, 0, 4.106, 0.107, 0.342, gold)
  door.box(0, 0.693, 0, 4.162, 0.163, 0.363, snow, SNOW)
  m.label(door.at(0, 0, 0.119), '冬青温室', 3.83, '#fff1c8', '#225359')
  door.glyph(star, 0, 1.402, 0, 0.124, 0.211, brass, STAR)
  p.solid(0, 5.986, 0, 0.41, 0.211, 12.677, brass)
  for (const s of [-1, 1]) p.solid(0, 6.21, s * 6.29, 0.174, 0.661, 0.171, brass, BEAM)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  const glass = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      color: 0x99e8eb,
      side: T.DoubleSide,
      opacity: 0.225,
      transparent: true,
      depthWrite: false,
    })
  )
  glass.material.forceSinglePass = true
  m.scene.add(glass)
}

function rose(q: Part, s: number, blossom: number) {
  for (let k = 0; k < 8; k++) {
    const r = q.at(0, 0, 0, R * 0.5 * k)
    r.box(0, (k % 2) * s * 0.18, s * 0.43, 0.48 * s, 0.6 * s, 0.434 * s, blossom, LEAF)
    r.box(0, s * 0.34, s * 0.649, 0.483 * s, 0.255 * s, 0.377 * s, k % 2 ? 0xffb2a1 : cream, LEAF)
  }
  q.cube(0, s * 0.19, 0, s * 0.746, 0xffae48, LIGHT)
  q.cube(0, s * 0.532, 0, s * 0.438, cream, STAR)
}

function planting(m: Motion, p: Part, s: number, index: number) {
  p.solid(0, 0.185, 0, 1.37, 0.37, 1.293, 0xb96653)
  p.solid(0, 0.419, 0, 1.548, 0.152, 1.446, 0xf6c293)
  p.box(0, 0.511, 0, 1.307, 0.088, 1.295, walnut, LEAF)
  for (let j = 0; j < 7; j++) {
    const q = p.at(0, s * (0.59 + j * 0.15) + 0.44, 0, j * 2.39)
    q.box(0, 0, 0.334, 0.414, 0.131, 0.624, j % 2 ? 0x328568 : 0x91b94e, LEAF)
    q.box(0, 0.105, 0.642, 0.227, 0.116, 0.294, 0x8ac162, LEAF)
  }
  p.solid(0, 0.531 + s * 0.811, 0, 0.175, s * 1.658, 0.172, 0x5e9748, BEAM)
  m.moving(
    p.at(0, 0.43 + 1.765 * s, 0),
    (r) => rose(r, s, [0xec6972, 0xf7a35e, 0xc385cc, 0xf3859f][index % 4]),
    (o, state) => {
      const k = Math.min(1, Math.max(0, (state.age('pineTea') - 0.096 * index) * 1.37))
      const bloom = state.count('pineTea') ? (state.slow ? 1 : Math.sin(k * 1.93)) : 0.37
      o.scale.set(0.244 + 0.811 * bloom, 0.678 + bloom * 0.425, 0.244 + 0.811 * bloom)
      o.rotation.y = state.slow ? 0 : k + index * 0.45
      o.position.y = p.y + 0.399 + 1.765 * s + (state.slow ? 0 : Math.sin(1.6 * state.t + index) * 0.045)
    }
  )
}

export function conservatory(m: Motion) {
  const p = m.b.root.at(7.3, 0, -61)
  vault(m, p)
  p.box(0, 0.006, 0, 11.985, 0.04, 11.965, 0x8b6049, WOOD)
  for (let i = 0; i < 15; i++) {
    for (let j = 0; j < 15; j++) {
      const b = p.at((i - 7) * 0.784, 0.024, (j - 7) * 0.784)
      const path = Math.abs(i - 7) < 2 || Math.abs(j - 7) < 2
      b.box(0, 0, 0, 0.758, 0.041, 0.754, path ? ((i + j) % 2 ? 0xefe3bc : 0xe1cdac) : 0x729572)
    }
  }
  let i = 0
  for (const s of [-1, 1]) {
    for (const z of [-4, -1, 2, 4.3]) planting(m, p.at(s * 4.648, 0, z), 0.664 + (i % 3) * 0.214, i++)
    for (const z of [-3.42, 3.27]) planting(m, p.at(s * 2.32, 0, z), 0.936, i++)
    const r = p.at(s * 2.54, 0, -0.024, R)
    r.solid(0, 0.48, 0, 2.29, 0.96, 0.933, 0xb66b42, WOOD)
    r.box(0, 0.951, 0, 2.183, 0.093, 0.746, 0x65464c, LEAF)
    blossoms(r.at(0, 1, 0), 2.04, 1.42, false)
    for (let j = 0; j < 3; j++) {
      const b = p.at(s * 3, 3.765, 3 * (j - 1))
      b.box(0, 0.898, 0, 0.047, 1.262, 0.047, brass)
      lantern(b, 1.12, 2.4)
      b.light(0, -1.8, 0, 6, 2.13)
    }
  }
  const q = p.at(0, 0, -3.384)
  q.solid(0, 0.681, 0, 0.471, 1.362, 0.494, enamel, BEAM)
  q.solid(0, 1.116, 0, 1.33, 0.143, 0.732, brass, WOOD)
  q.solid(0, 1.375, 0, 0.653, 0.44, 0.539, 0x55abc3)
  for (const s of [-1, 1]) q.box(0.45 * s, 1.49, 0, 0.389, 0.164, 0.197, cream)
  q.action('pineTea', '浇水，让冬花盛开', 0, 1.441, 0.34, 2.38)
  for (let i = 0; i < 3; i++) {
    const b = p.at(0, 0, -4.3)
    m.moving(
      b,
      (r) => {
        for (let j = 0; j < 75; j++) {
          const d = r.at((r.rnd() - 0.5) * 10.74, r.rnd() * 1.4 - 1, -1 + r.rnd() * 10.34)
          d.box(0, 0, 0, 0.041, 0.153, 0.042, i % 2 ? cream : 0x7cdcf4, LIGHT)
        }
      },
      (o, s) => {
        const t = s.age('pineTea') - 0.38 * i
        o.visible = !s.slow && t > 0 && t < 1.51
        if (o.visible) o.position.y = 4.54 - t * 2.174
      }
    )
  }
  for (let i = -4; i <= 4; i++) {
    const x = i * 1.03
    for (let j = 0; j < 4; j++) flower(p, x, 0.66 + j * 0.475, -5.64, 0.138, (i + j) % 2 ? pink : gold)
  }
}
