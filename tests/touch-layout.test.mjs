import test from 'node:test'
import assert from 'node:assert/strict'
import { arrange, nearest, readLayout, relative, sized } from '../src/core/touch-layout.ts'

const frame = {
  area: { x: 9, y: 107, w: 502, h: 204 },
  reserved: [{ x: 80, y: 259, w: 360, h: 47 }],
  keys: [
    { id: 'stick', name: '摇杆', stick: true, x: 26, y: 143, w: 109, h: 109 },
    { id: 'crouch', name: '蹲', x: 143, y: 190, w: 58, h: 58 },
    { id: 'jump', name: '跳', x: 444, y: 198, w: 58, h: 58 },
    { id: 'use', name: '用', x: 373, y: 198, w: 58, h: 58 },
    { id: 'action', name: '互动', x: 388, y: 135, w: 114, h: 50 },
  ],
}

function check({ area, reserved, keys }, placed) {
  assert.equal(placed.length, keys.length)
  const occupied = [...reserved]
  for (const a of placed) {
    assert(a.x >= area.x && a.y >= area.y && a.w >= 44 && a.h >= 44)
    assert(a.x + a.w <= area.x + area.w && a.y + a.h <= area.y + area.h)
    for (const b of occupied)
      assert(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h)
    occupied.push(a)
  }
}

test('touch layouts keep every key inside the safe area and reserve the quick bar', () => {
  const placed = arrange(frame)
  check(frame, placed)
  const data = relative(frame.area, placed)
  assert.deepEqual(readLayout(data, frame.keys), data)
  assert.deepEqual(arrange(frame, data), placed)
  for (const item of Object.values(data)) item.x = 1 - item.x
  const mirrored = arrange(frame, data)
  check(frame, mirrored)
  assert.equal(mirrored[0].x, 520 - placed[0].x - placed[0].w)
  for (const item of Object.values(data)) item.x = 1 - item.x
  assert.deepEqual(arrange(frame, data), placed)
})

test('rotation reflows crowded, enlarged keys without rewriting the preference', () => {
  const data = relative(frame.area, arrange(frame))
  for (const k of Object.values(data)) Object.assign(k, { size: 140, opacity: 35, x: 0.9, y: 0.8 })
  const original = structuredClone(data)
  for (const scene of [
    frame,
    { ...frame, area: { x: 28, y: 144, w: 288, h: 450 }, reserved: [] },
    { ...frame, area: { x: 50, y: 156, w: 737, h: 228 }, reserved: [] },
  ]) {
    const placed = arrange(scene, data)
    check(scene, placed)
    assert(placed.every((p) => p.opacity === 35))
  }
  assert.deepEqual(data, original)
})

test('bad preferences and impossible drags leave usable controls', () => {
  const valid = relative(frame.area, arrange(frame))
  for (const invalid of [
    null,
    '',
    {},
    [],
    { ...valid, stick: null },
    { ...valid, jump: { x: 0, y: 0, size: 100 } },
  ])
    assert.equal(readLayout(invalid, frame.keys), undefined)
  for (const invalid of [
    { x: -1 },
    { y: 1.2 },
    { x: '1' },
    { x: NaN },
    { size: Infinity },
    { size: 10 },
    { opacity: 0 },
  ])
    assert.equal(readLayout({ ...valid, stick: { ...valid.stick, ...invalid } }, frame.keys), undefined)
  assert.equal(nearest(frame.area, frame.keys[0], [frame.area]), undefined)
  assert.equal(nearest(frame.area, { ...frame.keys[1], x: -200 }, []).x, frame.area.x)
  assert.equal(sized(frame.keys[4], 80).h, 44)
})
