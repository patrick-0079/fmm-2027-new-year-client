import { writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { construct, connect } from '../src/world.ts'
import { Build } from '../src/blocks.ts'
import { landZones } from '../src/rules.ts'
import { districtIndex, Catalog, challengeLayout } from '../src/core/catalog.ts'

export function layout() {
  const districts = landZones.map((zone) => {
    const world = new Build()
    connect(world, zone, construct(zone, true).build)
    return districtIndex(zone, world.actions, world.blocks)
  })
  const index = new Catalog(districts)
  return { districts, seats: [...index.seats.values()], challenges: challengeLayout() }
}
if (pathToFileURL(process.argv[1]).href === import.meta.url) {
  const path = resolve(process.argv[2] ?? 'tmp/layout.json')
  const { districts, seats, challenges } = layout()
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify({ districts, seats, challenges }, null, 2) + '\n')
  console.log(
    districts.reduce((n, d) => n + d.actions.length, 0),
    'actions,',
    seats.length,
    'seats →',
    path
  )
}
