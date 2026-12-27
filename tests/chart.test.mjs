import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  districts,
  meadow,
  chapterDistrict,
  reef,
  sky,
  mine,
  westStair,
  eastStair,
  skyStair,
  grotto,
  northFlight,
  southFlight,
} from '../src/chart-sites.ts'
import {
  areas,
  bearing,
  connected,
  constrain,
  edgeMarker,
  extent,
  fitLabel,
  inside,
  magnify,
  mainland,
  nextStop,
  overlaps,
  pinnable,
  sheetAt,
} from '../src/chart-navigation.ts'
import { dreamLocations, dreamChapters, dreamSpawns } from '../src/dream-layout.ts'
import { tideMarks } from '../src/tide-plan.ts'
import { skyMarks } from '../src/sky-plan.ts'
import { bayLandmarks, bayMarks } from '../src/bay-plan.ts'
import { ridgeMarks } from '../src/ridge-layout.ts'
import { bloomLocations } from '../src/bloom-plan.ts'
import { collider, globalPoint } from '../src/rules.ts'
import { standardBody } from '../src/avatar-models.ts'
import { WalkingRoute, WalkSearch } from '../src/chart-route.ts'
import { shopData } from '../src/surfaces.ts'

test('all published landmarks have a distinct, reachable map pin and a human hint', () => {
  const mainlandSites = districts.flatMap((d) => d.sites)
  const all = [...mainlandSites, ...meadow.sites]
  for (const [name] of bayMarks) assert.equal(all.filter((a) => a.name === name).length, 1, name)
  for (const [name, x, z] of [...tideMarks, ...skyMarks, ...bayLandmarks, ...ridgeMarks, ...bloomLocations]) {
    const sites = all.filter((p) => p.name === name)
    assert.equal(sites.length, 1, name)
    assert.deepEqual([sites[0].x, sites[0].z], [x, z])
  }
  for (const [a, b, , , name] of shopData) {
    const { x, z } = globalPoint('town', a, b)
    assert.ok(mainlandSites.some((p) => p.name === name && p.x === x && p.z === z))
  }
  for (const area of [...districts, meadow, ...dreamChapters.map(chapterDistrict)]) {
    const bounds = extent(area.sheet, area)
    for (const site of area.sites) {
      assert.ok(site.tip && site.name, site.name)
      assert.ok(pinnable(area.sheet, site), site.name)
      for (const region of [area, bounds]) {
        assert.ok(
          Math.max(Math.abs(region.x - site.x), Math.abs(region.z - site.z)) < region.span / 2,
          site.name
        )
      }
    }
  }
  for (const p of dreamLocations) {
    assert.ok(chapterDistrict(p.chapter).sites.some((a) => a.x === p.x && a.z === p.z))
  }
})

test('every red bookmark leads back to where the book was opened', () => {
  for (const page of dreamChapters) {
    const home = dreamLocations.find((a) => a.id === 'dreamHome' + page)
    assert.equal(home.title, '回到出发地')
    const site = chapterDistrict(page).sites.find((a) => a.x === home.x && a.z === home.z)
    assert.match(site.tip, /回到出发地/)
  }
})

test('upper and lower levels do not share markers with neighbouring pages or the moving meadow', () => {
  for (const n of dreamChapters) {
    const p = dreamSpawns[n]
    assert.equal(sheetAt(p, false), n)
    assert.equal(sheetAt(p, true), 'bloom')
    assert.equal(areas(n).length, 1)
    assert.equal(connected(n, 'main'), false)
    assert.equal(connected(n, n === 3 ? 1 : 3), false)
    assert.equal(connected(n, n), true)
  }
  for (const [x, z, lower, upper, y] of [
    [23, 175, 'reef', 'main', -12],
    [101, 41, 'mine', 'main', 2],
    [94.38, -6.92, 'grotto', 'main', -8.4],
    [93, 132, 'main', 'sky', 0],
  ]) {
    assert.equal(sheetAt({ x, y, z }, false), lower)
    assert.equal(
      sheetAt({ x, y: upper === 'sky' ? 19 : upper === 'main' && lower === 'mine' ? 15 : 0, z }, false),
      upper
    )
    assert.equal(connected(lower, upper), true)
  }
  const far = { x: 921141, z: -233211 }
  const bounds = extent('bloom', far)
  assert.ok(Math.hypot(bounds.x - far.x, bounds.z - far.z) < 12)
  assert.equal(connected('bloom', 'main'), false)
})

test('guidance uses the appropriate stair or tunnel before pointing to the final floor', () => {
  const origin = { x: 0, y: 0, z: 11 }
  const aim = (district, index) => ({ district, site: district.sites[index] })
  assert.equal(nextStop('main', aim(reef, 0), origin), westStair)
  assert.equal(nextStop('main', aim(reef, 3), origin), eastStair)
  assert.equal(nextStop('main', aim(sky, 0), origin), skyStair)
  assert.equal(nextStop('main', aim(mine, 2), origin).x, 77)
  assert.equal(nextStop('reef', aim(reef, 3), origin), reef.sites[3])
  assert.equal(nextStop('mine', aim(reef, 0), origin), mine.sites[0])
  assert.equal(nextStop('main', aim(grotto, 0), origin), northFlight)
  assert.equal(nextStop('main', aim(grotto, 1), origin), southFlight)
  assert.equal(nextStop('grotto', aim(reef, 1), { x: 101, y: -8.4, z: 0 }), southFlight)
  assert.equal(nextStop('bloom', aim(mine, 0), origin), undefined)
  const first = areas(1)[0],
    second = areas(2)[0]
  const windowTarget = aim(
    first,
    first.sites.findIndex((a) => a.name === '星光窗台')
  )
  const gate = aim(
    second,
    second.sites.findIndex((a) => a.name === '星星门')
  )
  const unopened = { folded: false, star: false }
  assert.equal(nextStop(1, windowTarget, dreamSpawns[1], unopened).name, '信纸阶梯')
  assert.equal(nextStop(2, gate, dreamSpawns[2], unopened).name, '星星摩天轮')
  assert.equal(nextStop(2, gate, dreamSpawns[2], { folded: true, star: true }), gate.site)
  assert.equal(bearing(origin, { x: 0, z: 0 }, 0).angle, 0)
  assert.equal(bearing(origin, { x: 8, z: 11 }, -Math.PI / 2).angle, 0)
  assert.equal(bearing(origin, { x: 0, z: 11, y: 5 }, 0).close, false)
  assert.equal(bearing(origin, origin, 0).close, true)
})

test('pinch follows the midpoint and clamps the crop to the current paper', () => {
  const point = { x: 0.031, z: -0.042 }
  const end = { x: 0.181, z: 0.062 }
  const zoom = magnify(mainland, mainland, 2, point, end)
  for (const k of ['x', 'z'])
    assert.ok(Math.abs(zoom[k] + end[k] * zoom.span - mainland[k] - point[k] * mainland.span) < 0.00001)
  for (const bounds of [mainland, meadow, sky, reef, mine, grotto, chapterDistrict(2)]) {
    for (const x of [-1000, 1000])
      for (const z of [-3000, 3000])
        for (const span of [1, 23, 139, 844]) {
          const view = constrain({ x, z, span }, bounds)
          assert.ok(view.span >= 14 && view.span <= bounds.span)
          for (const k of ['x', 'z'])
            assert.ok(Math.abs(view[k] - bounds[k]) + view.span / 2 <= bounds.span / 2)
        }
  }
})

test('the incremental route bends around solid walls and never crosses an unloaded area or a page seam', () => {
  const start = { x: 0, y: 0, z: 8 }
  const end = { name: '目的地', x: 9, z: 8 }
  const wall = [collider(4, 8, 1, 4)]
  const near = () => wall
  const q = new WalkSearch(start, end, standardBody, near)
  q.advance(0)
  assert.equal(q.expanded, 1)
  assert.equal(q.done, false)
  const route = new WalkingRoute(start, end, standardBody, near)
  while (!route.done) route.advance(0.3)
  assert.ok(!route.failed && route.points.some((a) => Math.abs(a.z - 8) > 2))
  assert.ok(route.locate(start).remaining > 8)
  assert.equal(route.locate({ ...start, y: 5 }).off, true)
  assert.equal(route.locate(route.points.at(-1)).near, true)
  const pending = new WalkSearch(start, end, standardBody, () => undefined)
  pending.advance()
  assert.ok(pending.done && !pending.path)
  const seam = new WalkSearch(dreamSpawns[1], dreamSpawns[2], standardBody, near)
  assert.ok(seam.done && !seam.path)
})

test('dense mobile label placement never intersects the compass, buttons, player or another label', () => {
  for (const size of [269, 315, 528, 832]) {
    const used = [
      { x: 0, y: 0, w: 58, h: 58 },
      { x: size - 145, y: size - 54, w: 145, h: 54 },
      { x: size / 2 - 16, y: size / 2 - 16, w: 32, h: 32 },
    ]
    assert.equal(edgeMarker(size, size / 2, size / 2, used), undefined)
    for (const [x, y] of [
      [-100, -100],
      [3000, 3000],
      [size / 2, 5000],
      [size / 2, -5000],
    ]) {
      const edge = edgeMarker(size, x, y, used)
      assert.ok(edge && !used.some((a) => overlaps(edge, a)))
      assert.ok(edge.x > 0 && edge.y > 0 && edge.x + edge.w < size && edge.y + edge.h < size)
    }
    let count = 0
    for (const a of districts.flatMap((d) => d.sites)) {
      const x = size * (0.5 + (a.x - mainland.x) / mainland.span),
        y = size * (0.5 + (a.z - mainland.z) / mainland.span)
      const before = used.length
      const box = fitLabel(used, size, x, y, 13 * a.name.length + 8, 20, 8)
      if (!box) continue
      count++
      assert.ok(inside(box, box.x + 3, box.y + 3))
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= size && box.y + box.h <= size)
      assert.ok(!used.slice(0, before).some((b) => overlaps(box, b)))
    }
    assert.ok(count > 7)
  }
})
