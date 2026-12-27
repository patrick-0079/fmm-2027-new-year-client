// Run after merging the game. The Linux binary embeds just the allowlists and
// coordinates it needs. No JS runtime or frontend assets are deployed to it.
import { readFileSync, writeFileSync } from 'node:fs'
import { Build } from '../../src/blocks.ts'
import { campFurniture, hearth } from '../../src/camp.ts'
import { bloomPlots } from '../../src/bloom-gardens.ts'
import { slotsFor } from '../../src/core/seats.ts'
import { layout, ridgeBalloons } from '../../scripts/catalog.mjs'
import * as w from '../../src/wardrobe.ts'
import { adjustments, modelIds, preset } from '../../src/avatar-models.ts'
import { emotes } from '../../src/core/emotes.ts'
import { objects, pictures } from '../../src/core/items.ts'
import { patterns, surfaces, TILE } from '../../src/fabrics.ts'

const { districts, seats, challenges, ...shared } = layout()
const table = (list, f) => Object.fromEntries(list.map(f))
const spot = ({ x, y, z, range }) => ({ x, y, z, range })
const parts = {
  style: w.hairstyles,
  hair: w.dyes,
  face: w.faces,
  eyes: w.eyes,
  skin: w.skinTones,
  pin: w.pins,
  neck: w.collars,
  charm: w.charms,
  socks: { ...w.socks, none: true },
  belt: w.belts,
}
const field = new Build()
field.skipGeometry = true
campFurniture(field.root.at(hearth.x, 0, hearth.z))
for (const { motion } of bloomPlots()) field.actions.push(...motion.b.actions)
const catalog = {
  meadowSeats: table(field.actions.flatMap(slotsFor), (s) => [s.key, spot(s)]),
  ...shared,
  hands: Object.keys(objects),
  emotes: Object.keys(emotes),
  largeFireworks: pictures,
  zones: table(districts, (d) => [
    d.zone,
    {
      actions: table(
        d.actions.filter((a) => a.scope === 'scene'),
        (a) => [a.id, spot(a)]
      ),
      impacts: d.impacts,
    },
  ]),
  seats: table(seats, (s) => [s.key, spot(s)]),
  buds: table(challenges.focus.lamps, (b) => [b.id, b.key]),
  targets: challenges.hoops.rings.map((h) => h.id),
  ridgeBalloons: ridgeBalloons(),
  forms: table(modelIds, (k) => [k, preset(k)]),
  bounds: table(Object.entries(adjustments), ([k, [, min, max]]) => [k, [min, max]]),
  outfits: table(w.suits, (k) => [k, w.ensemble(k)]),
  parts: {
    ...table(Object.entries(parts), ([k, choices]) => [k, Object.keys(choices)]),
    ...table(w.wearParts, (k) => [k, w.optional(k) ? [...w.suits, 'none'] : w.suits]),
  },
  patterns: Object.keys(patterns),
  surfaces,
  pixels: TILE * TILE,
}
const file = new URL('../../protocol/catalog.json', import.meta.url)
const output = JSON.stringify(catalog) + '\n'
if (process.argv.includes('--check')) {
  if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== output)
    throw Error('游戏目录和 protocol/catalog.json 不一致，请与服务端对齐')
} else writeFileSync(file, output)
