import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Cooldown, bucket, itemGates, cooldownNotice, actionNotice } from '../src/cooldown.ts'
import { isFirework } from '../../src/core/events.ts'
import { boxes, pictures } from '../../src/core/items.ts'
import { hangable } from '../../src/core/hanging.ts'

test('every firework kind, sparkler pickup and mounted ignition are subject to a limiter', () => {
  for (const item of boxes)
    assert.equal(
      isFirework(item === 'sparkler' ? { type: 'use', item } : { type: 'launch', flight: { item } }),
      true,
      item
    )
  for (const item of hangable) assert.equal(isFirework({ type: 'tend', item }), true)
  assert.ok(isFirework({ type: 'interact', target: 'sparks' }))
  assert.ok(!isFirework({ type: 'launch', flight: { item: 'snowball' } }))
  assert.ok(!isFirework({ type: 'use', item: 'lantern' }))
  assert.ok(!isFirework({ type: 'gesture', kind: 'wave' }))
})

test('snowball cooldown uses the same hint locally and on a late server refusal', () => {
  const snow = bucket({ type: 'launch', flight: { item: 'snowball' } })
  for (const level of [0, 1, 2, 3, 4]) assert.equal(cooldownNotice(snow, level), '频率太快了,休息一下吧')
  assert.equal(actionNotice('请稍等再扔雪球'), cooldownNotice(snow))
  assert.equal(actionNotice('连接中断，操作已取消'), '连接中断，操作已取消')
  assert.equal(cooldownNotice(0), '普通烟花每秒可放一次')
  assert.equal(cooldownNotice(1), '大型烟花每 2 秒可放一次')
  assert.equal(cooldownNotice(0, 2), '烟花还在冷却中，请稍等')
})

test('an in-flight request holds the slot, only a successful ack consumes 1000ms', () => {
  const slot = new Cooldown(9000)
  assert.equal(slot.begin(8999), false)
  assert.equal(slot.begin(9000), true)
  assert.equal(slot.begin(12345), false)
  slot.finish()
  assert.equal(slot.begin(12346), true)
  slot.finish(12400)
  assert.equal(slot.begin(13399), false)
  assert.equal(slot.begin(13400), true)
})
test('separate ordinary, pattern and snowball intervals survive welcome, denial and acknowledgement', () => {
  const launch = (item) => bucket({ type: 'launch', flight: { item } })
  for (const item of boxes) assert.equal(launch(item), pictures.includes(item) ? 1 : 0, item)
  for (const item of hangable) assert.equal(bucket({ type: 'tend', item }), 0)
  assert.equal(bucket({ type: 'gesture', kind: 'spin' }), undefined)
  assert.equal(launch('snowball'), 2)
  const gates = itemGates([100, 200, 300])
  for (const [i, ms] of [1000, 2000, 240].entries()) {
    const gate = gates[i]
    assert.equal(gate.begin((i + 1) * 100 - 1), false)
    assert.equal(gate.begin((i + 1) * 100), true)
    gate.finish()
    assert.equal(gate.begin(500), true)
    gate.finish(510)
    assert.equal(gate.begin(509 + ms), false)
    assert.equal(gate.begin(510 + ms), true)
  }
})
