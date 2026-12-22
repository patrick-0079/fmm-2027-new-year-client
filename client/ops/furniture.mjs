// Furniture positions and seat allocation are client-only.
import { writeFileSync } from 'node:fs'
import { Build } from '../.engine/src/blocks.ts'
import { connect, construct } from '../.engine/src/world.ts'
import { landZones } from '../.engine/src/rules.ts'
const world = new Build()
for (const zone of landZones) connect(world, zone, construct(zone, true).build)
const furniture = world.actions.filter(
  (a) => a.id === 'bed' || a.id.startsWith('seat') || a.id.startsWith('bench')
)
if (!furniture.some((a) => a.id === 'bed') || new Set(furniture.map((a) => a.id)).size !== furniture.length)
  throw Error('请核对家具互动点，必须有床且编号唯一')

writeFileSync(
  new URL('../.engine/src/furniture.ts', import.meta.url),
  'export const furniture = ' + JSON.stringify(furniture) + '\n'
)
console.log('已同步', furniture.length, '处家具')
