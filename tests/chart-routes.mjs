// Full atlas audit. Run separately from the small deterministic unit suite.
import assert from 'node:assert/strict'
import { Build } from '../src/blocks.ts'
import { connect, construct } from '../src/world.ts'
import { CollisionGrid, heightAt, landZones, stride, fitsHull } from '../src/rules.ts'
import { bodyFor, preset, standardBody } from '../src/avatar-models.ts'
import { chapterDistrict, districts } from '../src/chart-sites.ts'
import { testWalk } from './chart-walk.ts'
import { markerBearing, pin } from '../src/chart-navigation.ts'
import { dreamChapters, dreamSpawns } from '../src/dream-layout.ts'
import { unfoldPaper } from '../src/dream-stage.ts'

const land = new Build()
for (const zone of landZones) connect(land, zone, construct(zone, true).build)
unfoldPaper(land.blocks, true)
const grid = new CollisionGrid()
const near = (x, z) => grid.near(land.blocks, x, z)
const models = [
  standardBody,
  bodyFor({ ...preset('lumi'), stature: 105, breadth: 108, head: 107 }),
  bodyFor({ ...preset('mugi'), stature: 95, breadth: 92, head: 93 }),
]
const origin = { x: 0, y: 0, z: 11.09 }
const spots = [...districts, ...dreamChapters.map(chapterDistrict)]

function replay(start, points, body, label) {
  const p = { ...start }
  for (let i = 1; i < points.length; i++) {
    const next = points[i]
    const dx = next.x - p.x,
      dz = next.z - p.z
    assert.ok(Math.hypot(dx, dz) < 0.36, label + ' disconnected route')
    for (let j = 0; j < 4; j++) {
      const blocks = near(p.x, p.z)
      const floor = stride(p, dx / 4, dz / 4, true, false, blocks, heightAt, false, body)
      assert.ok(Math.abs(p.y - floor) < 0.002, label + ' gap')
      assert.ok(fitsHull(p.x, p.z, p.y, blocks, body), label + ' clearance')
    }
    assert.ok(Math.hypot(next.x - p.x, next.y - p.y, next.z - p.z) < 0.05, label + ' blocked')
  }
}

function stair(body, x, top, bottom, up) {
  const p = { x, z: up ? bottom : top, y: up ? -8.4 : 0 }
  const end = up ? top : bottom
  const n = Math.ceil(Math.abs(p.z - end) / 0.045)
  const dz = (end - p.z) / n
  for (let i = 0; i < n; i++) {
    const blocks = near(p.x, p.z)
    const y = stride(p, 0, dz, true, false, blocks, heightAt, false, body)
    assert.ok(Math.abs(p.y - y) < 0.002 && fitsHull(p.x, p.z, p.y, blocks, body))
  }
  assert.ok(Math.abs(p.z - end) < 0.01 && Math.abs(p.y - (up ? 0 : -8.4)) < 0.01, 'blocked grotto stair ' + x)
}

for (const body of models) {
  let checked = 0
  for (const district of spots) {
    const start = typeof district.sheet === 'number' ? dreamSpawns[district.sheet] : origin
    for (const site of district.sites) {
      const points = testWalk(start, site, body, near)
      const name = [body.name, district.name, site.name].join(' · ')
      assert.ok(points?.length, name)
      replay(start, points, body, name)
      const end = pin(site)
      const p = points.at(-1)
      assert.ok(Math.hypot(end.x - p.x, end.z - p.z, (site.y ?? p.y) - p.y) < 2.71, name)
      const target = { district, site }
      assert.ok(markerBearing(district.sheet, p, target, 0).close, name)
      for (const pos of [start, points[Math.floor(points.length / 2)], p]) {
        const dir = markerBearing(district.sheet, pos, target, 0)
        assert.equal(dir.distance, Math.hypot(end.x - pos.x, end.z - pos.z), name)
        if (!dir.close) assert.equal(dir.angle, Math.atan2(end.x - pos.x, pos.z - end.z), name)
      }
      checked++
    }
  }
  for (const up of [true, false]) {
    stair(body, 101, 14.2, -4.5, up)
    stair(body, 92, -22.12, -4.4, up)
  }
  console.log(body.name, 'walked', checked, 'destinations and both grotto stairs in both directions')
}
