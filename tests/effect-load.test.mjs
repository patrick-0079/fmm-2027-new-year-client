import test from 'node:test'
import assert from 'node:assert/strict'
import { EffectLoad, particleBudget } from '../src/core/effect-load.ts'

function run(load, fps, seconds) {
  for (let i = 0; i < fps * seconds; i++) load.sample(1 / fps, true)
}

test('stable 30 Hz, one slow frame and background pauses preserve full detail', () => {
  const load = new EffectLoad()
  run(load, 30, 20)
  load.sample(0.23, true)
  run(load, 60, 2)
  run(load, 18, 1)
  load.sample(3, true)
  run(load, 18, 1)
  assert.equal(load.level, 0)
})
test('sustained pressure reduces secondary effects gradually, stable recovery is slower', () => {
  const load = new EffectLoad()
  run(load, 20, 1)
  assert.equal(load.level, 0)
  run(load, 20, 1)
  assert.equal(load.level, 1)
  run(load, 20, 3)
  assert.equal(load.level, 2)
  run(load, 60, 4)
  assert.equal(load.level, 2)
  run(load, 60, 3)
  assert.equal(load.level, 1)
  run(load, 30, 7)
  assert.equal(load.level, 0)
  run(load, 3, 5)
  assert.equal(load.level, 2)
  load.sample(1 / 12, false)
  assert.equal(load.level, 0)
})
test('particle budgets preserve reduced motion and compact display limits', () => {
  const budgets = (reduced, low) => [0, 1, 2].map((n) => particleBudget(reduced, low, n))
  assert.deepEqual(budgets(false, false), [4610, 3160, 1550])
  assert.deepEqual(budgets(false, true), [2150, 2150, 1550])
  assert.deepEqual(budgets(true, false), [950, 950, 950])
})
