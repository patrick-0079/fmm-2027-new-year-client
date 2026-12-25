// A dead room must stay dead even after the same identities log in and crash again.
import { lab, assert, elapsed, until, say, room, where, watch, sleep } from './harness.mjs'
const f = await lab({ reservationSecs: 11, healthSecs: 3 })
function checkpoints() {
  const db = f.db('.recovery.sqlite')
  try {
    return db
      .prepare('SELECT kind, id FROM journal WHERE kind BETWEEN 2 AND 5 ORDER BY kind, id')
      .all()
      .map((r) => [r.kind, r.id])
  } finally {
    db.close()
  }
}
const absent = (c) =>
  !c.welcome.inSnow && !c.welcome.inMahjong && !c.welcome.inDoudizhu && !c.welcome.inProperty
try {
  for (let i = 0; i < 15; i++) f.add(i)
  await f.start()
  const all = await Promise.all(Array.from({ length: 15 }, (_, i) => f.play(i)))
  const cold = await room('mahjong', all.slice(0, 2))
  const snow = await room('snow', all.slice(2, 4))
  const cards = await room('doudizhu', all.slice(4, 6))
  const estate = await room('property', all.slice(6, 8))
  const frost = await room('snow', all.slice(8, 10))
  const table = await room('doudizhu', all.slice(10, 12))
  say(all[12], 'mahjong', 'create', { fill: true })
  const waiting = await until(() => all[12].table, 'waiting room')
  say(all[13], 'arcade', 'enter', { game: 'mahjong', key: waiting.key, code: waiting.code, watch: false })
  await until(() => all[12].table.seats.filter(Boolean).length === 2, 'waiting participants')
  await watch(all[14], estate)
  await until(() => checkpoints().length === 7, 'all staged rooms durable')
  await f.stop('SIGKILL')
  await Promise.all(all.map((c) => c.closed))
  f.admin('disable', 13)
  await f.start()
  const started = performance.now()
  const recover = (i) => f.recover(all[i].session)
  const [host, partial, lonely, active, back, viewer] = await Promise.all([4, 6, 8, 10, 12, 14].map(recover))
  for (const c of [host, partial, lonely, active]) {
    const m = await c.wait((v) => v.type === 'service' && v.recovering)
    assert.equal(m.waiting, 1)
  }
  await until(
    () => back.table?.seats && back.table.seats.filter(Boolean).length === 1,
    'missing user in waiting room releases seat'
  )
  assert.equal(back.table.seats.filter((s) => s?.bot).length, 0)
  assert.equal(back.table.seats.filter((s) => s?.ready).length, 0)
  assert(absent(viewer), 'spectator automatically reclaimed a private hand')
  assert.equal(host.table.seats.filter((s) => s.bot).length, 1)
  assert.equal(host.table.seats.filter((s) => s.away && !s.bot).length, 1)
  assert.equal(partial.table.seats.filter((s) => s.away && !s.bot).length, 1)
  assert.equal(lonely.table.players.filter((p) => p.away && !p.bot).length, 1)
  const before = active.table.play.step
  say(viewer, 'arcade', 'enter', { ...estate, watch: true })
  await viewer.wait(where('arcade', 'notice'))
  assert(!viewer.table)
  say(host, 'doudizhu', 'leave', { key: cards.key })
  await host.wait(where('zone'))
  await partial.close()
  await lonely.close()
  await until(
    () => checksWithout([3, cards.key], [4, estate.key], [5, frost.key]),
    'last player leaves during recovery'
  )
  const partners = await Promise.all([5, 7, 9].map(recover))
  assert(partners.every(absent), 'match reopened after last live human left')
  await until(
    () => active.messages.some((m) => m.type === 'service' && m.recovering === false),
    'partial room wait expires',
    14000
  )
  const waitedMs = elapsed(started)
  assert(waitedMs >= 9500 && waitedMs < 13500, 'reservation deadline')
  assert.equal(active.table.play.step, before, 'round timer advanced during hold')
  assert.equal(active.table.seats.filter((s) => s.bot).length, 2)
  await until(() => checksWithout([2, cold.key], [5, snow.key]), 'no one reclaimed dormant games')
  assert.deepEqual(checkpoints(), [
    [2, waiting.key],
    [3, table.key],
  ])
  await until(() => f.guard('rooms')?.rooms?.recovery?.eligible === 0, 'release reserved slots')
  for (const i of [0, 1, 2, 3, 11, 13]) await f.rejected(all[i].session)
  const fresh = await Promise.all([0, 1, 2, 3].map((n) => f.play(n)))
  assert(fresh.every(absent))
  await watch(viewer, table)
  await active.close()
  await viewer.wait(where('arcade', 'left'))
  await viewer.wait(where('zone'))
  assert(!viewer.table)
  await back.close()
  await until(() => checkpoints().length === 0, 'retired images pruned')
  await sleep(500)
  await f.stop('SIGKILL')
  await f.start()
  const last = await Promise.all(fresh.map((c) => f.recover(c.session)))
  assert(last.every(absent), 'stale room materialized after second crash')
  await until(() => f.guard('rooms')?.rooms?.recovery?.pendingRooms === 0, 'no resurrected rooms')
  assert.deepEqual(checkpoints(), [])
  assert(!f.logs().some((e) => ['runtime.panic', 'archive.invalid_room'].includes(e.event)))
  console.log(
    'OK 7 recovery groups, vacant waiting seat, no orphaned games, timeout replacement, 2 crashes and spectator dismissal',
    JSON.stringify({ waitedMs })
  )
} finally {
  await f.clean()
}
function checksWithout(...slots) {
  return !checkpoints().some(([tag, id]) => slots.some(([g, k]) => tag === g && id === k))
}
