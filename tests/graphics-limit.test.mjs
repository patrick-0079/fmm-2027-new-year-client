import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameLimit } from '../src/core/effect-load.ts'

test('帧率上限跟随刷新率，切换与恢复不会集中补帧', () => {
  for (const hz of [60, 90, 120, 144, 165, 240])
    for (const limit of [0, 30, 60, 90, 120]) {
      const timer = new FrameLimit()
      let n = 0
      for (let i = 0; i < hz * 10; i++) n += Number(timer.allow((1000 * i) / hz, limit))
      assert(Math.abs(n - 10 * Math.min(hz, limit || hz)) <= 1, [hz, limit, n].join(' '))
      assert(timer.allow(80000, 30))
      assert(!timer.allow(80001, 30))
      assert(timer.allow(80002, 120))
      assert(timer.allow(80003, 0))
    }
})
