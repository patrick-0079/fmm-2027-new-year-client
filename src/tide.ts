import { seaLife } from './tide-life.ts'
import type { Motion } from './district.ts'
import { lighthouse, piers, ship } from './tide-port.ts'
import { tunnels } from './tide-glass.ts'
import { basin, ruins, pearlGarden, jellyGrove } from './tide-reef.ts'

export function tide(m: Motion) {
  const p = m.b.root
  piers(p)
  lighthouse(m, p)
  ship(m, p)
  tunnels(m, p)
  const seabed = p.at(0, -12, 0)
  basin(seabed)
  ruins(m, seabed)
  pearlGarden(m, seabed)
  jellyGrove(m, seabed)
  seaLife(m, seabed)
}
