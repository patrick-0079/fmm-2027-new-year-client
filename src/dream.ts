import type { Motion } from './district.ts'
import { tinyHouse } from './dream-house.ts'
import { starTree } from './dream-grove.ts'
import { skySea } from './dream-sea.ts'
import { type Part, LIGHT, SOFT, WOOD, star } from './blocks.ts'
import { dreamChapters, dreamLocations, dreamX, dreamZ } from './dream-layout.ts'
import { bookmark, gilt, ice, ink, page, raspberry } from './dream-paper.ts'
import { dreamSky } from './dream-sky.ts'

function binding(p: Part, colour: number) {
  for (let i = 0; i < 4; i++) {
    const w = i % 2 ? 54 : 60
    const side = p.at(0, 0, 0, (i * Math.PI) / 2).at(0, 0, (i % 2 ? 30 : 27) - 0.53)
    side.solid(0, 0.78, 0, w, 1.56, 0.684, colour, WOOD)
    side.solid(0, 0.887, -0.36, w, 1.058, 0.141, page, SOFT)
    for (const y of [0.47, 0.65, 1.11, 1.28]) side.box(0, y, -0.438, w, 0.041, 0.028, ink, SOFT)
    side.solid(0, 1.536, -0.058, w, 0.211, 0.926, colour, SOFT)
    side.box(0, 1.492, -0.531, w, 0.065, 0.085, gilt, LIGHT)
    for (let j = -4; j <= 4; j++) {
      const tab = side.at(j * 5.604, 0, -0.483)
      tab.solid(0, 1.081, 0, 0.82, 1.432, 0.161, j % 2 ? ink : raspberry, SOFT)
      tab.glyph(star, 0, 0.978, -0.108, 0.081, 0.067, j % 2 ? ice : gilt, LIGHT)
      tab.light(0, 2.02, -1.012, 4.076, 1.132)
    }
  }
}

export function dream(m: Motion) {
  const p = m.b.root
  for (const chapter of dreamChapters) {
    const leaf = p.at(dreamX, 0, dreamZ[chapter])
    // Broad reflected light from the paper, incl. the upper canopy and
    // inverted houses. This is baked once into the existing probe volume.
    for (const x of [-21, -7, 7, 21])
      for (const z of [-18, -6, 6, 18]) {
        const warmth = chapter === 1 ? 1.33 : 0.94
        leaf.light(x, 5.3, z, 16.4, warmth)
        leaf.light(x, 15.4, z, 16.6, warmth)
        if (chapter !== 1) leaf.light(x, 24.1, z, 15.7, 0.79)
      }
    bookmark(m, leaf.at(3.75, 0, 18.35, -0.45), '回到出发地')
    if (chapter === 1) {
      bookmark(m, leaf.at(8, 0, 17.5, -0.3), '第二页', 0x4975ad)
      bookmark(m, leaf.at(12, 0, 17.5, -0.3), '第三页', 0x369b9c)
      tinyHouse(m, leaf)
    } else {
      bookmark(m, leaf.at(-4, 0, 18.35, 0.45), '上一页', 0x4975ad)
      binding(leaf, chapter === 2 ? 0xa779b7 : 0x436d9c)
      if (chapter === 2) starTree(m, leaf)
      else skySea(m, leaf)
    }
  }
  dreamSky(m)
  for (const a of dreamLocations) p.action(a.id, a.title, a.x, a.y, a.z, a.range)
}
