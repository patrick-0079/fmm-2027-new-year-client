import * as T from 'three'
import type { Motion } from './district.ts'
import { type Part, LIGHT, WOOD, BEAM, R, gold, star, cream } from './blocks.ts'
import { teal, brass, midnight, pendant } from './bay-kit.ts'
import { tideAction } from './tide-port.ts'

const run = 0.34,
  steps = 60,
  drop = 0.2
const frost = 0x9cedff,
  steel = 0x256082
function descent(p: Part) {
  for (let i = 0; i < steps; i++) {
    const q = p.at(0, -(i + 1) * drop, (i + 0.5) * run)
    q.solid(0, -0.166, 0, 4.482, 0.332, run + 0.003, i % 2 ? teal : steel)
    q.box(0, -0.039, run * 0.5, 4.373, 0.072, 0.047, brass)
    q.box(0, -0.052, run * 0.5 + 0.015, 1.246, 0.063, 0.037, i % 3 ? frost : cream, LIGHT)
    for (const k of [-1, 1]) {
      q.box(k * 1.697, 0.008, 0, 0.175, 0.033, run - 0.045, 0xffce6b, LIGHT)
      q.solid(k * 2.143, 0.54, 0, 0.142, 1.168, run + 0.003, teal, BEAM, false)
      q.box(k * 2.143, 1.119, 0, 0.223, 0.124, run + 0.002, brass)
      if (i % 5 === 2) {
        q.cube(k * 2.143, 1.241, 0, 0.211, 0xffbf72, LIGHT)
        q.light(k * 1.648, 1.458, 0, 4.747, 1.537)
      }
    }
  }
}
function arch(p: Part, index: number) {
  const r = 2.192
  for (const k of [-1, 1]) {
    const q = p.at(k * r, 0, 0)
    q.solid(0, 0.982, 0, 0.191, 2.36, 0.231, teal, BEAM, false)
    q.box(0, 2.105, 0, 0.278, 0.183, 0.264, brass)
    q.box(0, 1.627, 0, 0.213, 0.432, 0.248, frost, LIGHT)
    q.light(-k * 0.487, 1.863, 0, 5.421, 1.718)
  }
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 20,
      b = ((i + 1) * Math.PI) / 20
    const x = (Math.cos(a) + Math.cos(b)) * r * 0.5,
      y = (Math.sin(a) + Math.sin(b)) * r * 0.5
    const w = Math.abs(Math.cos(b) - Math.cos(a)) * r + 0.121,
      h = Math.abs(Math.sin(b) - Math.sin(a)) * r + 0.126
    p.box(x, 2.131 + y, 0, w, h, 0.184, index % 2 ? teal : steel, WOOD)
    if (i % 3 === 0) p.cube(0.931 * x, 2.122 + 0.921 * y, 0, 0.113, index % 2 ? gold : frost, LIGHT)
  }
  p.glow(0, 3.891, 0, 1.86, 0.316, frost)
  if (index % 2 === 0) p.glyph(star, 0, 3.943, 0, 0.118, 0.142, gold, LIGHT)
}
// One double-sided prism strips the glass to a single material draw.
// The frames and continuous curved roof also constrain feet and projectiles.
function gallery(m: Motion, p: Part) {
  const glass: number[] = [],
    tint: number[] = []
  const sea = new T.Color(0x59cfe8)
  const glint = new T.Color(0xc7faff)
  const cross: [[number, number], ...[number, number][]] = [[-2.192, -0.128]]
  for (let i = 0; i <= 20; i++)
    cross.push([-2.192 * Math.cos((i * Math.PI) / 20), 2.131 + 2.192 * Math.sin((i * Math.PI) / 20)])
  cross.push([2.192, -0.128])
  const point = (i: number, z: number, y: number) => {
    const [x, h] = cross[i]
    glass.push(p.x + x, p.y + h + y, p.z + z)
    tint.push(sea.r, sea.g, sea.b, i === 0 ? 0.077 : 0.125)
  }
  for (let i = 0; i < 13; i++) {
    const z = i * run * 10,
      y = -Math.min(i, 6) * 2
    const w = z + run * 10,
      h = -Math.min(i + 1, 6) * 2
    arch(p.at(0, y, z), i)
    for (let j = 1; j < cross.length; j++) {
      point(j - 1, z, y)
      point(j, z, y)
      point(j - 1, w, h)
      point(j, z, y)
      point(j, w, h)
      point(j - 1, w, h)
    }
    // Two slivers of reflected light make the glass visible even when
    // facing a flat blue background. Keep them in the same transparent draw.
    for (const side of [-1, 1]) {
      const shine = (u: number, v: number) => {
        const depth = z + (w - z) * u
        glass.push(p.x + side * 2.192, p.y + y + (h - y) * u + 0.948 + 0.986 * v, p.z + depth)
        tint.push(glint.r, glint.g, glint.b, v ? 0.158 : 0.041)
      }
      for (const [at, width] of [
        [0.321, 0.061],
        [0.417, 0.024],
      ]) {
        shine(at, 0)
        shine(at + width, 0)
        shine(at + 0.223, 1)
        shine(at + width, 0)
        shine(at + 0.223, 1)
        shine(at + 0.223 + width, 1)
      }
    }
    const count = i < 6 ? 5 : 1
    for (let j = 0; j < count; j++) {
      const len = (w - z) / count,
        d = (y - h) / count
      const v = p.at(0, y - (j + 0.5) * d, z + (j + 0.5) * len)
      for (const k of [-1, 1]) {
        v.block(k * 2.192, 0, 0.109, len + 0.001, 3.216 + d * 0.5, -0.149 - d * 0.5, false)
        v.box(k * 2.192, 0.691, 0, 0.103, 0.105, len + 0.01, brass)
        v.box(k * 1.534, 3.659, 0, 0.058, 0.068, len + 0.029, 0x91daf1, LIGHT)
        v.block(k * 1.871, 0, 0.713, len + 0.001, 3.824 + d * 0.5, 2.841 - d * 0.5, false)
      }
      v.block(0, 0, 3.073, len + 0.001, 4.417 + d * 0.5, 3.672 - d * 0.5, false)
      v.box(0, 4.319, 0, 0.116, 0.126, len + 0.007, teal)
    }
  }
  arch(p.at(0, -12, 13 * run * 10), 13)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(glass, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(tint, 4))
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  material.forceSinglePass = true
  m.scene.add(new T.Mesh(geo, material))
  const flat = p.at(0, -12, steps * run)
  for (let j = 0; j < 35; j++) {
    const q = flat.at(0, 0, (j + 0.5) * run * 2)
    q.solid(0, -0.027, 0, 4.381, 0.148, 0.676, j % 2 ? steel : teal)
    for (const k of [-1, 1]) {
      q.box(k * 1.647, 0.053, 0, 0.051, 0.031, 0.655, frost, LIGHT)
      q.box(k * 2.187, 0.457, 0, 0.258, 0.924, 0.671, teal)
      q.block(k * 2.187, 0, 0.26, 0.671, 0.93)
      if (j % 3 === 1) q.cube(k * 1.922, 0.809, 0, 0.157, 0xff9e73, LIGHT)
    }
  }
  const bell = flat.at(1.667, 0.047, 6.145, -R)
  bell.solid(0, 0.428, 0, 0.693, 0.857, 0.612, teal)
  bell.solid(0, 0.858, 0, 0.799, 0.157, 0.738, brass)
  for (const i of [-1, 1]) bell.box(i * 0.267, 1.28, 0, 0.047, 0.696, 0.081, brass)
  bell.box(0, 1.622, 0, 0.674, 0.092, 0.13, brass)
  bell.box(0, 1.414, 0, 0.348, 0.348, 0.332, 0xffbc61, LIGHT)
  bell.cube(0, 1.209, 0, 0.124, cream, LIGHT)
  tideAction(bell, 'tideShoal', 0, 1.338, 0.16)
}
export function tunnels(m: Motion, p: Part) {
  const west = p.at(-18, 0, 137),
    east = p.at(20, 0, 172, -R)
  descent(west)
  descent(east)
  gallery(m, west)
  for (let i = 0; i <= 6; i++) {
    const portal = east.at(0, -2 * i, 3.4 * i)
    for (const k of [-1, 1]) {
      portal.solid(k * 2.154, 1.751, 0, 0.268, 3.751, 0.371, teal)
      portal.cube(k * 2.151, 3.896, 0, 0.34, 0xff8f77, LIGHT)
    }
    portal.solid(0, 3.633, 0, 4.697, 0.258, 0.377, midnight, WOOD)
    if (i % 2 === 0) pendant(portal.at(0, 3.512, 0), 0.185, 0xff7c54)
    else portal.glyph(star, 0, 3.335, 0, 0.117, 0.209, gold, LIGHT)
  }
}
