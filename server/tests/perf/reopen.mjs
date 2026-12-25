// Churn one room per game at a time. Other rooms, world inputs, probes and
// the server process remain live. The last participant must eject viewers.
import assert from 'node:assert/strict'
export async function reopen(room, cycle, ledger, { until, command, extra, ready, accepted }) {
  assert(!room.rotating)
  room.rotating = true
  const { seats, fans, capacity, game } = room
  const cohort = seats.concat(fans)
  const snow = game === 'snow'
  const { key } = seats[0].table
  for (const u of cohort) clearTimeout(u.task)
  await until(() => seats.every((u) => !u.reply), 'finish pending actions before teardown')
  // Pause only fixed-cohort comparisons while the audience itself changes.
  // Per-recipient order, privacy checks and all prior transitions stay live.
  room.changing = true
  const before = [...ledger.tracked.keys()].filter((k) => k.startsWith(game + '/' + key + '/'))
  await until(() => before.every((k) => !ledger.tracked.has(k)), 'drain pre-transition fanout')
  for (const u of cohort) {
    assert.equal(u.table.key, key)
    u.released = false
    u.exited = false
  }
  // Simultaneous requests and late packets are covered by the real clients.
  for (const u of seats) command(u, { op: snow ? 'quit' : 'leave', key })
  await until(() => cohort.every((u) => u.released), 'every player and spectator must return to the world')
  assert(
    fans.every((u) => u.exited),
    'viewer retained after room shutdown'
  )
  const host = seats[0]
  const request = 900000 + cycle
  host.check = { request, key, ok: false }
  extra(host, { op: 'list', game, request })
  await until(() => host.check.ok, 'retired room in lobby')
  delete host.check
  for (const u of cohort) {
    u.used = u.pending = u.next = u.token = u.last = u.lastArrival = u.lastPhase = undefined
    u.table = u.frame = null
  }
  if (snow)
    command(host, {
      op: 'create',
      mode: room.mode,
      teamSize: capacity / 2,
      map: cycle % 5,
      rounds: 0,
      fill: false,
    })
  else if (game === 'property')
    command(host, {
      op: 'build',
      rules: { seats: capacity, map: ['town', 'meadow', 'ice'][cycle % 3], fill: false, cards: 'normal' },
    })
  else command(host, { op: 'create', fill: false })
  await until(() => host.table, 'recreate')
  const fresh = host.table
  assert.notEqual(fresh.key, key)
  for (const u of seats.slice(1)) {
    command(u, { op: 'join', code: fresh.code, ...(snow ? { mode: room.mode } : {}) })
    await until(() => u.table?.key === fresh.key, 'rejoin')
  }
  if (!snow) {
    await until(() => seats.every((u) => u.table.seats.every(Boolean)), 'fresh roster')
    for (const u of seats) ready(u, u.table)
  }
  await until(() => seats.every((u) => (snow ? u.frame?.phase === 2 : u.table?.play)), 'fresh game')
  for (const u of fans) extra(u, { op: 'enter', game, key: fresh.key, code: fresh.code, watch: true })
  await until(() => fans.every((u) => (snow ? u.frame : u.table?.watch)), 'fresh viewers')
  room.ended = undefined
  room.floor = Math.max(...cohort.map((u) => u.seen ?? 0))
  room.changing = room.rotating = false
  if (!snow) for (const u of seats) accepted(u, u.table)
  return { rooms: 1, returned: cohort.length, ejected: fans.length }
}
