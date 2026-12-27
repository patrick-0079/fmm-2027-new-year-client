import { type Part, R, SNOW, WOOD, LEAF, oak, cream, snow } from './blocks.ts'
import { fir } from './garden.ts'
import { waylight, blossoms } from './props.ts'
import { seeded, TOWN } from './rules.ts'
import { hillCreek } from './valley-plan.ts'
import { type Motion } from './district.ts'

// Coordinates are shared by all connected districts. These walkable approaches
// close the gaps between terrain chunks, including two return paths to town.
export function paths(m: Motion) {
  const p = m.b.root
  function lane(q: Part, len: number, wood = false) {
    q.box(0, -0.22, len * 0.5, 5.211, 0.377, len + 0.192, wood ? 0x8d6249 : 0xb6b6c4)
    const steps = Math.ceil(len / 0.39)
    for (let j = 0; j < steps; j++) {
      const row = q.at(0, 0, ((j + 0.5) * len) / steps)
      if (wood) row.box(0, 0.003, 0, 4.222, 0.093, len / steps - 0.007, j % 2 ? oak : 0xe1aa73, WOOD)
      else
        for (let i = -4; i <= 4; i++)
          row.box(i * 0.449, 0.004, 0, 0.445, 0.047, len / steps - 0.005, j % 2 ? 0xd3ad99 : 0xe2c1ae)
      // Leave a short overhang of snow where the stone meets a gatepost.
      const lip = j === steps - 1 ? 0.022 : 0
      for (const side of [-1, 1]) {
        row.box(2.212 * side, 0.108, -lip / 2, 0.381, 0.253, len / steps - lip, cream)
        row.box(2.284 * side, 0.258, 0, 0.296, 0.085, len / steps, snow, SNOW)
        if (j % 10 === 4) waylight(row.at(2.263 * side, 0.224, 0), 0.813)
        else if (j % 2 === 0) {
          // The northern town approaches start inside a hedge. Keep the
          // first two sprays between the hedge and the bridge light.
          const inset = q.z === 17 ? Math.max(0, 1 - j / 4) * 0.62 : 0
          blossoms(row.at(side * 2.284, 0.172, inset, R), 0.664, 0.844, !wood)
        }
      }
    }
    for (const i of [-1, 1]) q.block(i * 2.22, len * 0.5, 0.28, len + 0.28, 0.301, -0.032, false)
  }
  lane(p.at(0, 0, 14.389), 5.618)
  lane(p.at(-16.984, 0, 5, -R), 6.09, true)
  lane(p.at(23.552, 0, -8.4, R), 1.667)
  for (const x of [-34, 34, 62]) lane(p.at(x, 0, 17), TOWN.entryZ - 17, true)
  // Approach trails line up with the gates even when entered from the side.
  for (const [x, z, angle, len] of [
    [25, -8.4, R, 8.13],
    [34, 17, Math.PI, 8.6],
    [62, 17, Math.PI, 6.75],
    [-34, 17, Math.PI, 3.642],
  ]) {
    const q = p.at(x, 0, z, angle)
    // Set the stone below the neighbouring valley's camera mosaics,
    // including their dark outlines and rings of guide tiles.
    for (let j = 0; j < len / 0.461; j++) {
      for (let i = -2; i <= 2; i++)
        q.box(0.524 * i, 0.005, 0.45 * j, 0.493, 0.033, 0.43, j % 2 ? 0xdab58d : 0xeacda8)
    }
  }
  // Join the archways to the paving on both banks and the moon pavilion.
  for (const [lo, hi, z] of [
    [-17, -1.6, 5],
    [7.97, 15.31, -8.4],
    [21.51, 23.55, -8.4],
  ]) {
    const count = Math.ceil((hi - lo) / 0.59)
    const step = (hi - lo) / count
    for (let j = 0; j < count; j++) {
      const x = lo + (j + 0.5) * step
      for (let i = -2; i <= 2; i++) {
        const trim = Math.abs(i) === 2
        p.box(
          x,
          0.001,
          z + i * 0.526,
          step - 0.006,
          0.055,
          0.519,
          trim ? 0xddab91 : (i + j) % 2 ? 0xeac8ad : 0xf6d8b5
        )
      }
    }
  }
  // Edge scenery fills the non-walkable gaps behind the split-rail borders.
  landscape(p)
}

// The two streams meet the town below the north rail. Close the exposed
// banks as far as the three approach bridges, below every walking surface.
function streamBanks(p: Part) {
  function bank(left: number, right: number, back: number, front: number) {
    p.box((left + right) / 2, -0.44, (back + front) / 2, right - left, 0.728, front - back, 0xcbdaf3, SNOW)
  }
  bank(2.55, 16.12, 17.93, 19.92)
  bank(20.23, 25.03, 15.43, 19.92)
  bank(25.03, 31.44, 17.24, 19.92)
  bank(36.56, 49.81, 17.24, 19.92)
  bank(54.19, 59.44, 17.24, 19.92)
  bank(15.73, 20.14, -70, -67.64)

  // A stepped lip joins the pine inlet, whose surface is 9 cm lower.
  p.box(15.82, -0.246, -50.4, 0.24, 0.182, 3.38, 0x70bbd4)
  function rock(x: number, z: number, w: number, d: number) {
    p.box(x, -0.236, z, w, 0.326 + w * 0.13, d, 0x727f95)
    p.box(x, -0.054 + w * 0.065, z, w * 0.91, 0.072, d * 0.94, snow, SNOW)
  }
  for (const side of [-1, 1]) {
    rock(18.12 + side * 1.42, -67.62, 1.73, 1.62)
    rock(18.12 + side * 1.78, -66.48, 1.02, 1.14)
    rock(16.19, -50.4 + side * 1.64, 0.72, 0.91)
    for (let j = 0; j < 4; j++) {
      const w = 0.7 + 0.24 * Math.cos(j * 1.72 + side)
      rock(18.18 + 2.16 * side, 16.56 + 0.935 * j, w, 1.04)
      rock(52 + 2.37 * side, 17.53 + 0.71 * j, 1.53 - w, 0.77)
    }
  }
}

// Extend the snow to the foot of the outer ridge and the sea (z=96).
// The bed sits below the pine inlet and both rivers. Leave out the cellar
// and the grotto, whose own floors wrap around the descending stairs.
function valleyFloor(p: Part) {
  const west = -144,
    east = 192,
    quay = TOWN.entryZ
  function bed(left: number, right: number, back: number, front: number, top = -0.34) {
    p.box((left + right) / 2, top - 0.6, (back + front) / 2, right - left, 1.2, front - back, 0xcbdaf3, SNOW)
  }
  bed(west, east, -136, -46.58)
  bed(west, -5.42, -46.58, quay)
  bed(-5.42, 12.56, -36.62, quay)
  bed(12.56, 89, -46.58, quay)
  bed(89, 104.5, -46.58, -27)
  bed(89, 104.5, 16.5, quay)
  bed(104.5, east, -46.58, quay)
  // Hide the hairline seams between paving tiles without covering the
  // canal (-0.395) or the sea (-0.57). Overlap the quay and waterline.
  bed(west, east, quay - 0.12, 96.3, -0.66)
}

function hillBanks(p: Part) {
  const rnd = seeded(318)
  for (const [x, z, w, d] of hillCreek) {
    const along = w > d
    const len = Math.max(w, d)
    const q = p.at(x, 0, z, along ? 0 : R)
    for (let i = 0; i < len; i++) {
      const u = i + 0.5 - len / 2
      // Irregular shelves under the split rail. Keep the timber decks clear.
      if (along && Math.abs(x + u + 21.9) < 1.4) continue
      const side = along || i % 2 ? -1 : 1
      const r = q.at(u, 0, side * (Math.min(w, d) / 2 - rnd() * 0.23))
      const width = 0.28 + rnd() * 0.47
      r.box(0, -0.27, 0, 1, 0.35, width, 0x728ba6)
      r.box(0, -0.086, 0, 1, 0.074, width + 0.042, 0xe3efff, SNOW)
    }
  }
  // Support the firs on the inside of the bend and the west bridge abutment.
  p.box(-18.7, -0.41, 0, 3.9, 0.658, 34.6, 0xd2e0fa, SNOW)
  p.box(-9.7, -0.41, 16.2, 14.2, 0.67, 3.7, 0xd2e0fa, SNOW)
  p.box(-21.9, -0.41, -16.6, 2.61, 0.676, 2.17, 0xd2e0fa, SNOW)
}

function landscape(p: Part) {
  // Keep the harbour open to the south. The rear snowbanks and ridgeline
  // are beyond the walkable limits, including the long east-west walks.
  p.box(24, -16, 7, 304, 1.21, 207, 0xa3b9d7, LEAF)
  valleyFloor(p)
  hillBanks(p)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const x = side * (side > 0 ? 19.534 : 19.977),
        z = -18.411 + j * 4.39
      if (side > 0 ? Math.abs(z + 8.4) > 3.3 : Math.abs(z - 5) > 3.4)
        fir(p.at(x, -0.14, z), 3.334 + 4.146 * p.rnd(), 1, true)
    }
    fir(p.at(side * 6.958, 0, 17.635), 5.635)
    fir(p.at(side * 12.459, 0, 17.06), 5.367)
  }
  const bank = (x: number, z: number, w: number, d: number) => {
    p.box(x, -0.655, z, w, 1.108, d, 0xcddef3, SNOW)
    for (let i = 0; i < Math.floor(w / 4.5); i++) {
      for (let j = 0; j < Math.floor(d / 5); j++) {
        const tx = x - w / 2 + 2.33 + 4.5 * i + p.rnd() * 1.1
        const tz = z - d / 2 + 2.47 + 5 * j + p.rnd() * 1.33
        if (p.rnd() < 0.55) fir(p.at(tx, -0.13, tz), 3.6 + p.rnd() * 5.7, 0)
      }
    }
  }
  bank(-49, -52, 58, 32)
  bank(-31, -26, 30, 16)
  bank(53, -51, 66, 36)
  bank(44, -23, 44, 10)
  bank(99, -43, 28, 24)
  bank(-66, 60, 19, 81)
  bank(133, 41, 15, 88)
  bank(116, -3, 20, 42)
  streamBanks(p)
  // A split arc leaves a low saddle behind the cottage and an unobstructed
  // southern horizon, even when viewed from a ferris wheel cabin.
  for (let j = 0; j < 2; j++) {
    for (let k = 0; k <= 128; k++) {
      const a = -0.53 + ((Math.PI + 1.06) * k) / 128
      const x = 24 + Math.cos(a) * (119 + 17 * j),
        z = 29 - Math.sin(a) * (116 + 22 * j)
      const q = p.at(x, 0, z)
      const h = (j ? 15.4 : 6.7) + Math.sin(a * 15) * 2 + Math.cos(a * 7) * 1.671 + p.rnd() * 4.1
      const height = z < -18 ? Math.max(0.219, h * Math.min(1, Math.pow(Math.abs(x) / 24, 1.64))) : h
      for (let n = 0; n < 3; n++) {
        const y = height * (0.653 + n * 0.174),
          w = 8.883 - n * 1.975
        q.box(0, (y - 1) * 0.5, 0, w, y + 1, w, 0x4d6089)
        q.box(0, y + 0.165, 0, w + 0.131, 0.385, w + 0.143, 0xb8c6e7, SNOW)
      }
      if (j === 0 && Math.abs(x) > 9 && k % 2 === 0) fir(q.at(0, height, 0), 2.23 + p.rnd() * 4.842, 0)
    }
  }
}
