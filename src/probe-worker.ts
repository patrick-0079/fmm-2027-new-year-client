import type { LandZone } from './rules.ts'
import { irradiance, type Lamp } from './probes.ts'

// Construct the exact same directional probe grid without transferring
// several MiB per scene or blocking walking and camera input.
self.onmessage = (event: MessageEvent<{ lamps: Lamp[]; zone: LandZone }>) => {
  const pixels = irradiance(event.data.lamps, event.data.zone)
  self.postMessage(pixels, { transfer: [pixels.buffer] })
}
