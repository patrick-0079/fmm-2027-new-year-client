import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Build } from '../src/blocks.ts'
import { lightUniforms } from '../src/lighting.ts'
import { grids } from '../src/probes.ts'

function baked(zone) {
  return {
    light: new Uint8Array(4),
    occupancy: new Uint8Array(1),
    contact: new Uint8Array(grids[zone].contactBytes),
  }
}

test('2048px devices cap contact shadows on both axes, independent of the 3D lighting mode', () => {
  for (const [zone, grid] of Object.entries(grids)) {
    const data = baked(zone)
    const u = new Build().finish(new T.Scene(), zone, data, zone !== 'tide', 2048)
    const map = u.uContact.value
    const { width, height, data: pixels } = map.image
    const scale = ['garden', 'dream', 'tide'].includes(zone) ? 8 : 16
    assert.equal(width, grid.width * scale, zone)
    assert.equal(height, grid.depth * grid.floors * scale, zone)
    assert.ok(Math.max(width, height) <= 2048, zone)
    assert.equal(pixels.byteLength, width * height, zone)
    assert.equal(pixels === data.contact, scale === 16, zone)
    assert.equal(map.format, T.RedFormat)
    assert.equal(map.minFilter, T.LinearFilter)
    assert.equal(u.uLight.value.image.data, data.light)
  }
})

test('a fitting atlas is reused without copying even in compact mode and exactly at the limit', () => {
  const data = baked('garden')
  for (const limit of [undefined, 4096, 2944]) {
    const map = lightUniforms(data, 'garden', true, limit).uContact.value
    assert.equal(map.image.width, 768)
    assert.equal(map.image.height, 2944)
    assert.equal(map.image.data, data.contact)
  }
})

test('2x2 means round to the nearest byte and keep both cottage floors independent', () => {
  const data = baked('garden')
  const w = grids.garden.width * 16
  const seam = data.contact.length / 2
  data.contact.fill(255, seam)
  data.contact.set([0, 1], seam - 2 * w)
  data.contact.set([2, 3], seam - w)
  data.contact.set([200, 100], seam)
  data.contact.set([25, 75], seam + w)
  const map = lightUniforms(data, 'garden', false, 2048).uContact.value
  const bytes = map.image.data
  assert.equal(bytes[seam / 4 - w / 2], 2)
  assert.equal(bytes[seam / 4 - 1], 0)
  assert.equal(bytes[seam / 4], 100)
  assert.equal(bytes[seam / 4 + 1], 255)
  assert.equal(data.contact[seam], 200)
  assert.equal(data.contact[seam - w], 2)
})

test('repeated reductions preserve separate floors even when a floor has an odd row count', () => {
  const data = baked('garden')
  data.contact.fill(255, data.contact.length / 2)
  const { width, height, data: pixels } = lightUniforms(data, 'garden', true, 32).uContact.value.image
  assert.equal(width, 6)
  assert.equal(height, 24)
  assert.ok(pixels.every((x, i) => x === (i < pixels.length / 2 ? 0 : 255)))
})
