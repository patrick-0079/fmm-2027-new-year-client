import { irradiance, type Lamp } from './probes.ts'

// Construct the exact same directional probe grid without transferring
// several MiB per scene or blocking walking and camera input.
self.onmessage = (event: MessageEvent<Lamp[]>) => {
  const pixels = irradiance(event.data)
  self.postMessage(pixels, { transfer: [pixels.buffer] })
}
