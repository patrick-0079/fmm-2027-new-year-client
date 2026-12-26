import test from 'node:test'
import assert from 'node:assert/strict'
import { nextDelay, reconnectBudget, terminalMessage } from '../src/session/reconnect.ts'
import { ServiceState } from '../src/reliability.ts'

test('connection budget, jitter, retry-after and terminal close reasons', () => {
  assert.equal(reconnectBudget, 90_000)
  const attempts = Array.from({ length: 12 }, (_, i) => i)
  assert.deepEqual(
    attempts.map((i) => nextDelay(i, 0, 0.5)),
    [1000, 2000, 4000, 8000, ...Array(8).fill(10000)]
  )
  for (const n of attempts) {
    assert(nextDelay(n, 0, 0) >= 850)
    assert(nextDelay(n, 0, 0) < nextDelay(n, 0, 1))
    assert(nextDelay(n, 0, 1) <= 10000)
    assert(nextDelay(n, 17000, 0) >= 17000)
  }
  assert.equal(terminalMessage(1013), '')
  assert.equal(terminalMessage(1006), '')
  assert.match(terminalMessage(4001), /可能.*别处登录.*重新登录/)
  assert.equal(terminalMessage(4004), '账号已在别处登录。')
  assert(terminalMessage(4003))
  assert.match(terminalMessage(4009), /重新进入游戏/)
})

test('a delayed journal freezes room input without leaking player state or unlocking other reasons', (t) => {
  const view = { setAttribute() {}, remove() {} }
  const cls = new Set()
  const fake = {
    createElement: () => view,
    body: {
      append: () => {},
      classList: { toggle: (k, v) => (v ? cls.add(k) : cls.delete(k)), remove: (k) => cls.delete(k) },
    },
  }
  const prev = globalThis.document
  globalThis.document = fake
  t.after(() => {
    if (prev === undefined) delete globalThis.document
    else globalThis.document = prev
  })
  const stats = {}
  const control = new ServiceState(stats, Date.now)
  const normal = {
    level: 0,
    admission: 0,
    safe: false,
    fire: [1000, 2000],
    snow: 240,
    dress: 5000,
    hall: 1000,
    spectator: 20,
    paused: false,
    savingBusy: false,
    retryMs: 2100,
  }
  control.apply({ type: 'service', limits: normal }, true)
  assert.equal(control.locked, false)
  assert(view.hidden)
  control.apply({ type: 'service', saving: true }, true)
  assert.equal(control.locked, true)
  assert(cls.has('service-held'))
  assert(!view.hidden && view.textContent.includes('保存'))
  control.apply({ type: 'service', limits: { ...normal, paused: true } }, true)
  control.apply({ type: 'service', reset: true }, true)
  assert.equal(control.locked, true)
  assert.match(view.textContent, /暂停/)
  control.apply({ type: 'service', limits: normal }, true)
  assert(!control.locked && view.hidden && !cls.has('service-held'))
  const restricted = {
    ...normal,
    level: 4,
    admission: 4,
    snow: 1000,
    fire: [0, 0],
    dress: 0,
    hall: 10000,
    spectator: 5,
  }
  control.apply({ type: 'service', limits: restricted }, false)
  assert.equal(control.block(2), '')
  assert(control.block(0) && control.block(1) && control.saving)
  assert.equal(stats.spectatorRate, '5 Hz')
  assert.equal(stats.refreshRate, '10 秒')
  assert.match(view.textContent, /观战/)
  control.apply({ type: 'service', limits: { ...normal, savingBusy: true } }, false)
  assert.equal(control.block(0), '')
  assert.match(control.saving, /存档/)
  control.dispose()
  assert(!cls.has('service-held'))
})
