import { writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { construct, connect } from '../src/world.ts'
import { Build } from '../src/blocks.ts'
import { landZones } from '../src/rules.ts'
import { districtIndex, Catalog, capabilities, challengeLayout } from '../src/core/catalog.ts'
import { actionScope } from '../src/core/scene-events.ts'

export function layout() {
  const districts = landZones.map((zone) => {
    const world = new Build()
    connect(world, zone, construct(zone, true).build)
    const district = districtIndex(zone, world.actions, world.blocks)
    return { ...district, actions: district.actions.map((a) => ({ ...a, scope: actionScope(a.id) })) }
  })
  const index = new Catalog(districts)
  return { ...capabilities(), districts, seats: [...index.seats.values()], challenges: challengeLayout() }
}
if (pathToFileURL(process.argv[1]).href === import.meta.url) {
  const path = resolve(process.argv[2] ?? 'tmp/layout.json')
  const data = layout()
  const { districts, seats } = data
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(data, null, 2) + '\n')
  console.log(
    districts.reduce((n, d) => n + d.actions.length, 0),
    'actions,',
    seats.length,
    'seats →',
    path
  )
}
