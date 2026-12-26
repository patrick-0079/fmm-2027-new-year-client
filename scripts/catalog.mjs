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

// Derive the authoritative target volumes from the real colliders. This
// function is separate from the public room snapshot to keep it compact.
export function ridgeBalloons() {
  const world = new Build()
  connect(world, 'ridge', construct('ridge', true).build)
  return world.blocks
    .filter((b) => b.impact?.startsWith('ridgeBalloon'))
    .map((b) => ({
      id: b.impact,
      x: b.x,
      y: (b.lo + b.hi) / 2,
      z: b.z,
      rx: b.w,
      ry: (b.hi - b.lo) / 2,
      rz: b.d,
    }))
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
