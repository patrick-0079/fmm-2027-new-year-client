import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ServerClock } from '../src/clock.ts'
import { MIDNIGHT, Festival, beijing } from '../.engine/src/rules.ts'

const t = MIDNIGHT - 3000

test('only the room sets the time, even across different monotonic origins and delays', () => {
  const a = new ServerClock(),
    b = new ServerClock()
  a.pong(t, 0, 5)
  a.snapshot(t, 8)
  assert.equal(a.now(10), undefined)
  a.welcome(t, 100, 120)
  b.welcome(t, 5000, 5140)
  const showA = new Festival(),
    showB = new Festival()
  for (const elapsed of [1000, 2999, 3000, 9014, 35000]) {
    const x = a.now(110 + elapsed),
      y = b.now(5070 + elapsed)
    assert.equal(x, t + elapsed)
    assert.equal(y, x)
    assert.deepEqual(beijing(x), beijing(y))
    assert.deepEqual(showA.frame(x), showB.frame(y))
    assert.equal(showA.isLive(x), elapsed < 35000)
  }
})

test('late joiners use the original rehearsal timestamp and return to server time', () => {
  const a = new ServerClock(),
    b = new ServerClock()
  const start = t - 86400000
  a.welcome(start, 0, 20)
  b.welcome(start + 9000, 100, 140)
  const showA = new Festival(),
    showB = new Festival()
  showA.rehearsal = showB.rehearsal = start + 10000
  for (const elapsed of [9010, 9999, 10000, 25000, 42000]) {
    const x = showA.frame(a.now(10 + elapsed)),
      y = showB.frame(b.now(120 + elapsed - 9000))
    assert.deepEqual(x, y)
    assert.equal(x.preview, elapsed < 42000)
  }
})

test('the lowest recent round trip wins, stale and implausible samples are ignored', () => {
  const clock = new ServerClock()
  clock.welcome(t, 100, 160)
  clock.pong(t + 120, 200, 240)
  clock.pong(t + 300, 300, 600)
  clock.pong(NaN, 601, 605)
  clock.pong(t + 6000, 650, 640)
  clock.pong(t + 59000, 650, 4651)
  clock.snapshot(t - 5000, 6000)
  assert.equal(clock.now(6100), t + 6000)
  clock.pong(t + 15950, 16000, 16100)
  assert.equal(clock.now(16300), t + 16200)
  clock.pong(t + 20030, 20000, 20100)
  assert.equal(clock.now(20300), t + 20280)
})

test('a small backwards adjustment cannot replay a second or a firework', () => {
  const clock = new ServerClock()
  clock.welcome(t, 0, 80)
  assert.equal(clock.now(3040), MIDNIGHT)
  clock.pong(t + 2980, 3035, 3045)
  assert.equal(clock.now(3045), MIDNIGHT)
  assert.equal(clock.now(3070), MIDNIGHT + 10)
})

test('snapshots repair sleep immediately, a new welcome replaces the previous session', () => {
  const clock = new ServerClock()
  clock.welcome(t, 0, 8)
  clock.pong(t + 100, 100, 108)
  assert.equal(clock.now(1004), t + 1000)
  clock.snapshot(t + 91000, 1005)
  assert.equal(clock.now(1005), t + 91000)
  clock.pong(t + 91020, 1010, 1040)
  assert.equal(clock.now(1125), t + 91120)
  clock.welcome(t, 1230, 1250)
  assert.equal(clock.now(1250), t + 10)
  clock.pong(t - 5000, 1300, 1320)
  assert.equal(clock.now(1320), t - 4990)
})

test('delayed packets cannot turn time back but an ordered server clock reset can', () => {
  const clock = new ServerClock()
  clock.welcome(t, 0, 10)
  assert.equal(clock.snapshot(t + 100, 115), false)
  assert.equal(clock.now(4000), t + 3995)
  assert.equal(clock.snapshot(t + 200, 4010), false)
  assert.equal(clock.now(4010), t + 4005)
  assert.equal(clock.snapshot(t - 60000, 4110), true)
  assert.equal(clock.now(4110), t - 60000)
  clock.welcome(t - 120000, 6000, 6020)
  assert.equal(clock.snapshot(t - 119900, 6110), false)
  assert.equal(clock.now(6110), t - 119900)
})
