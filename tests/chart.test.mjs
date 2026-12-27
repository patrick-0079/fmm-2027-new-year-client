import { test } from 'node:test'
import assert from 'node:assert/strict'
import { districts, meadow, chapterDistrict, reef, sky, mine, grotto } from '../src/chart-sites.ts'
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
  markerBearing,
  pin,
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
import { globalPoint } from '../src/rules.ts'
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

test('an atlas pin stays fixed across stairs, tunnels and unfinished book puzzles', () => {
  const origin = { x: 0, y: 0, z: 11 }
  const target = (district, name) => ({ district, site: district.sites.find((s) => s.name === name) })
  for (const [district, name, expected] of [
    [reef, '玻璃海廊', '低处'],
    [sky, '浮鲸空港', '高处'],
    [mine, '地下星湖'],
    [grotto, '灯河码头', '低处'],
  ]) {
    const aim = target(district, name)
    const goal = pin(aim.site)
    for (const from of ['main', 'sky', 'reef', 'grotto', 'mine']) {
      const dir = markerBearing(from, origin, aim, 0)
      assert.equal(dir.angle, Math.atan2(goal.x, origin.z - goal.z))
      assert.equal(dir.distance, Math.hypot(goal.x, goal.z - origin.z))
      if (expected) assert.ok(dir.label.endsWith(expected))
    }
    assert.equal(markerBearing('bloom', origin, aim, 0), undefined)
    assert.equal(markerBearing(1, origin, aim, 0), undefined)
  }
  for (const [page, name] of [
    [1, '星光窗台'],
    [2, '星星门'],
    [3, '白鲸码头'],
  ]) {
    const aim = target(areas(page)[0], name)
    const start = dreamSpawns[page]
    assert.deepEqual(markerBearing(page, start, aim, 0), bearing(start, aim.site, 0))
    assert.equal(markerBearing((page % 3) + 1, start, aim, 0), undefined)
    assert.equal(markerBearing('main', start, aim, 0), undefined)
  }
})

test('bookshop pin has a single horizontal bearing along the entire southward walk', () => {
  const district = districts.find((d) => d.name === '迎新小镇')
  const site = district.sites.find((s) => s.name === '相册书屋')
  const end = pin(site)
  assert.deepEqual(end, { x: -20.59, z: 53.1 })
  let previous
  for (let i = 0; i <= 240; i++) {
    const z = 11.09 + i / 10
    const dir = markerBearing('main', { x: 0, z, y: 0 }, { district, site }, 0)
    assert.equal(dir.distance, Math.hypot(end.x, end.z - z))
    assert.equal(dir.angle, Math.atan2(end.x, z - end.z))
    assert.ok(dir.label.includes('直线 ' + Math.round(dir.distance) + ' m'))
    if (previous) {
      assert.ok(dir.distance < previous.distance)
      assert.ok(dir.angle > previous.angle && dir.angle - previous.angle < 0.005)
    }
    previous = dir
  }
  const at = { ...end, y: 0 }
  assert.equal(bearing(at, site, 0).close, true)
})

test('yaw changes only the arrow, height changes only floor and arrival hints', () => {
  const start = { x: 0, y: 0, z: 0 }
  for (const [x, z, heading, name] of [
    [0, -5, 0, '北'],
    [5, 0, Math.PI / 2, '东'],
    [0, 5, Math.PI, '南'],
    [-5, 0, -Math.PI / 2, '西'],
  ]) {
    for (const yaw of [0, Math.PI, -Math.PI / 2, Math.PI * 6.75]) {
      const dir = bearing(start, { x, z }, yaw)
      assert.equal(dir.angle, heading + yaw)
      assert.equal(dir.label, name + ' · 直线 5 m')
    }
  }
  for (const [y, floor] of [
    [5, '高处'],
    [-8, '低处'],
  ]) {
    const dir = bearing(start, { x: 3, z: -4, y }, 0)
    assert.equal(dir.distance, 5)
    assert.equal(dir.label, '东北 · 直线 5 m · ' + floor)
    const above = bearing(start, { ...start, y }, 1)
    assert.equal(above.close, false)
    assert.equal(above.label, '在' + floor + ' · 直线 0 m')
    assert.equal(above.angle, y > 0 ? 0 : Math.PI)
  }
  const goal = { site: { x: 0, z: 0 }, district: { sheet: 'main' } }
  for (const sheet of ['mine', 'grotto', 'reef', 'sky']) {
    const dir = markerBearing(sheet, start, goal, 1)
    assert.equal(dir.close, false)
    assert.equal(dir.label, sheet === 'sky' ? '在低处 · 直线 0 m' : '在高处 · 直线 0 m')
  }
})

test('the plaza centre stays arrived across the last steps and turns, except on a different floor', () => {
  const site = districts.flatMap((d) => d.sites).find((s) => s.name === '爱心广场')
  for (const z of [2.3, 1.98, 1.3, 1, 0.992, 0]) {
    const dir = bearing({ x: 0, y: 0, z }, site, 2.3)
    assert.ok(dir.close)
    assert.match(dir.label, /已到附近/)
    assert.equal(dir.angle, 0)
  }
  assert.equal(bearing({ x: 0, y: 4, z: 1 }, site, 0).close, false)
  assert.equal(bearing({ x: 0, y: 0, z: 11 }, site, 0).close, false)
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
