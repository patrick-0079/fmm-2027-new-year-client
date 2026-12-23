import { type Part, R, SNOW, WOOD, LEAF, oak, cream, snow } from './blocks.ts'
import { fir } from './garden.ts'
import { waylight, blossoms, planter } from './props.ts'
import { smooth, TOWN, origins } from './rules.ts'
import { type Motion } from './district.ts'

// Coordinates are shared by all four connected districts. These walkable approaches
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
      for (const side of [-1, 1]) {
        row.box(2.212 * side, 0.116, 0, 0.381, 0.237, len / steps, cream)
        row.box(2.284 * side, 0.258, 0, 0.296, 0.085, len / steps + 0.002, snow, SNOW)
        if (j % 10 === 4) waylight(row.at(2.263 * side, 0.224, 0), 0.813)
        else if (j % 2 === 0) blossoms(row.at(side * 2.423, 0.139, 0, R), 0.664, 0.844, !wood)
      }
    }
    for (const i of [-1, 1]) q.block(i * 2.22, len * 0.5, 0.28, len + 0.28, 0.301, -0.032, false)
  }
  lane(p.at(0, 0, 14.389), 5.618)
  lane(p.at(-16.984, 0, 5, -R), 6.09, true)
  lane(p.at(23.552, 0, -8.4, R), 1.667)
  for (const i of [-1, 1]) {
    // The garden's main arch, the western hill boardwalk and the eastern
    // orchard walks meet along a second, looping road behind the shopfronts.
    const q = p.at(34 * i, 0, 17)
    lane(q, 8.054, true)
    lane(p.at(TOWN.width * i, 0, TOWN.sideZ, i * R), 32.027 - TOWN.width, true)
    q.box(0, -0.129, 10, 4.53, 0.306, 4.291, 0xd2a478, WOOD)
    q.block(2.121 * i, 10, 0.281, 4.728, 0.281, -0.15, false)
    q.block(0, 12.122, 4.744, 0.261, 0.281, -0.15, false)
    waylight(q.at(1.795 * i, 0, 11.769))
    q.box(0, -0.394, 10, 5.449, 0.369, 5.446, 0x948475)
    planter(q.at(1.855 * i, 0.04, 9.653, R), 2.797)
    planter(q.at(-0.367 * i, 0.04, 11.735), 2.976)
  }
  // Approach trails line up with the gates even when entered from the side.
  for (const [x, z, angle, len] of [
    [25, -8.4, R, 8.13],
    [34, 17, Math.PI, 8.6],
    [-34, 17, Math.PI, 3.642],
  ]) {
    const q = p.at(x, 0, z, angle)
    for (let j = 0; j < len / 0.461; j++) {
      for (let i = -2; i <= 2; i++)
        q.box(0.524 * i, 0.025, 0.45 * j, 0.493, 0.056, 0.43, j % 2 ? 0xdab58d : 0xeacda8)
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

function landscape(p: Part) {
  p.box(0, -1.527, 21, 228, 1.21, 182, 0x728374, LEAF)
  for (let i = -8; i <= 8; i++)
    for (let j = -4; j <= 9; j++) {
      const x = i * 10,
        z = j * 10
      if (
        (z >= -18 && z <= 19 && x >= -50 && x < 72) ||
        (z >= 18 && z <= origins.town.z + TOWN.back && Math.abs(x) < TOWN.width + 5)
      )
        continue
      if (Math.abs(x) < 21 && z < -12) continue
      p.box(x, -0.633, z, 10.019, 0.869, 10.016, 0xc5d8ea, SNOW)
      if (z < 66 && Math.abs(x) < 74)
        fir(p.at(x + 2 * p.rnd(), -0.264, z + 2 * p.rnd()), 3.341 + 5.308 * p.rnd(), 0)
    }
  for (const i of [-1, 1]) {
    for (let j = 0; j < 10; j++) {
      const pos = i * (23.193 + 4.745 * j)
      fir(p.at(pos, 0, -20 - p.rnd() * 4), 4.552 + p.rnd() * 3.749)
      if (j > 3) fir(p.at(pos, 0, 21 + p.rnd() * 3), 4.33 + p.rnd() * 4.882)
    }
    for (let j = 0; j < 9; j++) {
      fir(p.at(i > 0 ? 69.871 : -50.336, 0, -16.176 + 4.233 * j), 4.926 + p.rnd() * 4.095)
      fir(p.at(i * 35.326, 0, 33.775 + 5.72 * j), 4.352 + p.rnd() * 3.716)
    }
    for (let j = 0; j < 8; j++)
      fir(p.at(i * (j * 4.18 + 1), 0, 89.416 + p.rnd() * 3.411), 4 + p.rnd() * 3.238, 0)
    for (let j = 0; j < 8; j++) {
      const x = i * (i > 0 ? 19.534 : 19.977),
        z = -18.411 + j * 4.39
      if (i > 0 || Math.abs(z - 5) < 3.4) continue
      fir(p.at(x, -0.14, z), 3.334 + 4.146 * p.rnd())
    }
    fir(p.at(i * 6.958, 0, 17.635), 5.635)
    fir(p.at(i * 12.459, 0, 17.06), 5.367)
  }
  // Keep the view from the north window open. The two banks frame a
  // moonlit dip in the snow beyond the firs.
  p.box(0, -0.672, -49, 42, 0.934, 29, 0xb2cae6, SNOW)
  for (let i = -10; i <= 10; i++) {
    const x = i * 1.753
    const h = 0.04 + Math.min(1, Math.abs(i) / 8) * 1.065
    p.box(x, h * 0.5 - 0.228, -43.468 + p.rnd(), 1.824, h + 0.259, 4.557, 0xc1ccea, SNOW)
    if (Math.abs(i) >= 2 && i % 2 === 0)
      fir(
        p.at(x, h - 0.146, -45.807 + p.rnd() * 1.696),
        Math.min(5.296, 1.184 + Math.abs(i) * 0.596 + p.rnd() * 1.256),
        0
      )
  }
  for (let i = -9; i <= 9; i++) {
    const x = i * 1.729
    if (Math.abs(i) < 2) continue
    fir(p.at(x, 0, -51.423 + p.rnd() * 2), 2.841 + p.rnd() * 2.245, 0)
  }
  // Terraced mountain silhouettes around the whole world, with a low
  // northern saddle that frames the moon from inside the cottage.
  for (let j = 0; j < 2; j++) {
    for (let k = 0; k < 170; k++) {
      const a = (2 * Math.PI * k) / 170,
        rx = 82 + 19 * j,
        rz = (Math.cos(a) > 0 ? 81 : 64) + 20 * j
      const x = Math.sin(a) * rx,
        z = 16 + Math.cos(a) * (rz + (Math.cos(a) < 0 ? 34 * smooth(28, 59, x) : 0))
      const q = p.at(x, 0, z)
      const h = (j ? 14.43 : 6.47) + Math.sin(a * 15) * 2 + Math.cos(a * 7) * 1.671 + p.rnd() * 4.1
      const height = z < -18 ? Math.max(0.219, h * Math.min(1, Math.pow(Math.abs(x) / 21.372, 1.64))) : h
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
