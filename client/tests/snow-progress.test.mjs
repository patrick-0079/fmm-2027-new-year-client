import assert from 'node:assert/strict'
import test from 'node:test'
import { cancelled, formatNames, matchTotals, roundProgress } from '../src/snow/protocol.ts'

test('the target is a win count, not a cap on rounds in a free-for-all', () => {
  assert.deepEqual(formatNames, {
    0: '无尽模式',
    1: '单局制',
    3: '先赢 2 局',
    5: '先赢 3 局',
    7: '先赢 4 局',
  })
  assert.equal(roundProgress('free', 6, 1, 1), '第 6 局 · 我已赢 1 局')
  assert.equal(roundProgress('free', 9, 2, 2), '第 9 局 · 我已赢 2 局')
  assert.equal(roundProgress('team', 11, 3, 3), '第 11 局 · 我方 3 胜 / 对方 3 胜')
})

test('duel, team and co-op progress identify who earned the wins', () => {
  assert.equal(roundProgress('duel', 2, 0, 1), '第 2 局 · 我 0 胜 / 对方 1 胜')
  assert.equal(roundProgress('team', 3, 1, 0), '第 3 局 · 我方 1 胜 / 对方 0 胜')
  assert.equal(roundProgress('practice', 4, 2, 1), '第 4 局 · 我方 2 胜 / 雪人 1 胜')
})

test('a cancelled match is not a draw and series totals use all rounds', () => {
  assert(cancelled({ reason: 'load', winners: [] }))
  assert(cancelled({ reason: 'leave', winners: [] }))
  assert(!cancelled({ reason: 'leave', winners: [2] }))
  assert(!cancelled({ reason: 'time', winners: [] }))
  const match = {
    elapsed: 139900,
    lines: [
      [7, 1, [3, 1, 13, 7, 0], 2, false, false],
      [2, 3, [4, 0, 24, 15, 0], 1, false, false],
    ],
  }
  assert.equal(matchTotals(match, 2, { wins: 2, hits: 3 }), '累计胜局 3 · 全场命中 15 次 · 总用时 140 秒')
})
