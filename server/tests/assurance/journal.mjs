// Hold an independent write transaction on the recovery DB for longer
// than the normal slow-socket deadline. Never acknowledge unpublished state.
import { lab, assert, elapsed, sleep, say, room, watch, until } from './harness.mjs'
const f = await lab({ notify: true })
let db
const result = {}
try {
  for (let n = 0; n < 7; n++) f.add(n)
  await f.start()
  let [a, b, c, v, u, e, h] = await Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => f.play(i)))
  db = f.db('.recovery.sqlite')
  const party = [a, b, c]
  await room('snow', [u, h])
  await until(() => u.frame?.phase === 2, 'active independent match', 9000)
  const ref = await room('doudizhu', party, { fill: false })
  await watch(v, ref)
  const records = () => db.prepare('SELECT sum(seq) seq FROM journal WHERE kind>=2').get().seq
  const before = records(),
    prev = a.table.play.step
  const { turn } = a.table.play
  const intention = { key: ref.key, hand: a.table.number, step: prev, value: 3 }
  db.exec('BEGIN IMMEDIATE')
  const tick = u.frames.length
  const hold = performance.now()
  say(party[turn], 'doudizhu', 'bid', intention)
  await sleep(85)
  const clock = performance.now()
  await Promise.all(
    [...party, v].map(async (p, i) => {
      p.send({ type: 'ping', ts: 30 + i })
      await p.wait((m) => m.type === 'pong' && m.ts === 30 + i)
      assert.equal(p.table.play.step, prev, 'clock bypassed a game barrier')
    })
  )
  result.heldClockMs = elapsed(clock)
  assert(result.heldClockMs < 240, 'clock sync stalled behind a journal write')
  await sleep(Math.max(0, 265 - elapsed(hold)))
  result.unrelatedTicks = u.frames.length - tick
  assert(result.unrelatedTicks >= 4, 'unrelated match waited for the card room checkpoint')
  await until(() => f.logs().some((v) => v.event === 'archive.blocked'), 'record write refused', 2300)
  result.detectMs = elapsed(hold)
  const ready = performance.now()
  e.send({ type: 'ping', ts: 22 })
  await e.wait((v) => v.type === 'pong' && v.ts === 22)
  result.worldPingMs = elapsed(ready)
  await until(
    () => party.every((p) => p.messages.some((m) => m.type === 'service' && m.saving)),
    'saving notice'
  )
  await sleep(4400)
  const held = [a, b, c, v].filter((p) => p.ws.readyState === 1).length
  assert(
    [a, b, c, v].every((p) => p.table.play.step === prev),
    'uncommitted state escaped'
  )
  assert.equal(records(), before, 'recovery changed under lock')
  assert.equal(held, 4, 'checkpoint delay incorrectly closed matching players and viewers')
  db.exec('COMMIT')
  result.heldMs = elapsed(hold)
  const released = performance.now()
  await until(() => [a, b, c, v].every((p) => p.table.play.step > prev), 'committed deal')
  result.publishMs = elapsed(released)
  await until(
    () => [a, b, c, v].every((p) => p.messages.some((m) => m.type === 'service' && m.reset)),
    'released transport'
  )
  const step = a.table.play.step
  const cards = party.map((p) => p.table.play.cards)
  assert(records() > before)
  assert([a, b, c, v].every((p) => p.table.play.step === step))
  say(party[turn], 'doudizhu', 'bid', intention)
  await sleep(230)
  assert.equal(a.table.play.step, step)
  assert(f.logs().some((v) => v.event === 'archive.resumed'))
  db.close()
  db = null
  await f.stop('SIGKILL')
  await f.start()
  const players = await Promise.all(party.map((p) => f.recover(p.session)))
  await until(
    () => players.every((p) => p.table?.key === ref.key && p.table.play && !p.limits.paused),
    'restored committed deal'
  )
  assert(players.every((p) => p.table.play.step === step))
  assert.deepEqual(
    players.map((p) => p.table.play.cards),
    cards
  )
  console.log(
    'OK durable game barrier, second operation refused, preserved connections and restored private deal',
    JSON.stringify(result)
  )
} finally {
  db?.close()
  await f.clean()
}
