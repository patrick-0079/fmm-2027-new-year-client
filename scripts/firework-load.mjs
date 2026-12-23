// Count calls to the actual particle sink over each complete effect. This
// captures duration and repeated volleys as well as the largest single frame.
import * as T from 'three'
import { Toys } from '../src/toys.ts'
import { lightUniforms } from '../src/lighting.ts'
import { boxes, isPicture } from '../src/core/items.ts'
import { loadWorld } from '../tests/routes.mjs'
const u = lightUniforms(
  { light: new Uint8Array(4), contact: new Uint8Array(1), occupancy: new Uint8Array(1) },
  'garden',
  true
)
const scene = new T.Scene(),
  toys = new Toys(scene, u)
const camera = new T.PerspectiveCamera()
camera.position.set(0, 1.53, 11.09)
let count = 0
const g = {
  camera,
  time: 10,
  u,
  pos: new T.Vector3(0, 0, 11.09),
  yaw: 0,
  pitch: 0,
  crouchBlend: 0,
  grounded: true,
  build: loadWorld(),
  effectLevel: 0,
  lightEffects: false,
  reduced: false,
  details: {
    dot() {
      count++
    },
  },
}
const rows = []
for (const item of boxes.filter((x) => x !== 'sparkler')) {
  const samples = []
  let peak = 0
  for (let i = 0; i < 5; i++) {
    const failure = toys.launch(g, item)
    if (failure) throw Error(item + failure)
    let n = 0
    for (let frame = 0; frame < 60 * 20 && toys.active.length; frame++) {
      count = 0
      g.time += 1 / 60
      toys.update(g, 1 / 60)
      peak = Math.max(peak, count)
      n += count
    }
    if (toys.active.length || toys.blocks.length || !n) throw Error(item)
    samples.push(n)
  }
  samples.sort((a, b) => a - b)
  rows.push({ item, peak, median: samples[2] })
}
for (const { item, median } of rows) {
  // Revisit the shared cooldown groups if a new design changes the cost split.
  if (isPicture(item) !== median >= 400000) throw Error('Review cost group for ' + item)
}
console.table(rows.sort((a, b) => b.median - a.median))
