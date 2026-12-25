// Simultaneous unjittered reconnects are harder than browser backoff.
// The fixture has one extra valid user to check seat reservation priority.
import { lab, assert, sleep, say, where, until, room, watch, elapsed } from './harness.mjs'
import { dist } from '../perf/samples.mjs'
import { watchProcess } from '../resources.mjs'
import { readFileSync } from 'node:fs'
const f = await lab()
const result = {}
const bytes = () => Number(readFileSync('/sys/class/net/lo/statistics/tx_bytes', 'utf8'))
try {
  for (let i = 0; i < 81; i++) f.add(i)
  await f.start()
  const initial = []
  for (let i = 0; i < 80; i += 8)
    initial.push(...(await Promise.all(Array.from({ length: 8 }, (_, j) => f.play(i + j)))))
  const groups = {}
  const kinds = ['mahjong', 'doudizhu', 'property', 'snow']
  for (const [i, g] of kinds.entries()) {
    const start = 4 * i,
      people = initial.slice(start, start + (g === 'doudizhu' ? 3 : 4))
    const ref = await room(g, people)
    groups[g] = { ref, people }
    await watch(initial[50 + i], ref)
  }
  await until(() => initial[12].frame?.phase === 2, 'live snow')
  const expected = initial.map((p) => ({
    id: p.welcome.id,
    game: p.table?.type,
    key: p.table?.key,
    hand: p.table?.play?.cards || p.table?.play?.tiles || p.table?.play?.hand,
  }))
  const journal = f.db('.recovery.sqlite')
  await until(
    () => journal.prepare('SELECT COUNT(*) n FROM journal WHERE kind=1').get().n === 80,
    'last world commit'
  )
  journal.close()
  await f.stop('SIGKILL')
  await Promise.all(initial.map((p) => p.closed))
  assert.equal(f.clients.size, 0)
  result.rebootMs = await f.start()
  // Existing reservations must remain available to their owners, even while
  // membership itself is empty. Unregistered profiles never count as seats.
  const spare = await f.login(80)
  const extra = await f.api.call('/api/ticket', { body: {}, token: spare.token })
  assert.equal(extra.status, 409)
  const measure = watchProcess(f.proc().pid)
  const t = performance.now(),
    start = bytes(),
    times = []
  const online = await Promise.all(
    initial.map(async (p, i) => {
      const c = await f.recover(p.session)
      times.push(elapsed(t))
      assert.equal(c.welcome.id, expected[i].id)
      return c
    })
  )
  result.reconnectMs = dist(times)
  for (const p of online.slice(12, 16)) say(p, 'snow', 'ready', { key: groups.snow.ref.key })
  await until(
    () =>
      online
        .slice(0, 16)
        .every((p, i) => i === 7 || (i >= 12 ? p.frame?.players.length === 4 : p.table?.play)),
    'all restored'
  )
  result.liveMs = elapsed(t)
  assert.equal(online.length, 80)
  assert.equal(new Set(online.map((p) => p.welcome.id)).size, 80)
  for (const [i, p] of online.entries()) {
    if (i >= 16 || i === 7) {
      assert(!p.table, 'audience or town user became a player')
      continue
    }
    assert.equal(p.table.key, expected[i].key)
    const hand = p.table?.play?.cards || p.table?.play?.tiles || p.table?.play?.hand
    assert.deepEqual(hand, expected[i].hand)
  }
  for (const c of online) c.send({ type: 'ping', ts: 1000 })
  await Promise.all(online.map((c) => c.wait((m) => m.type === 'pong' && m.ts === 1000)))
  result.fullFanoutMs = elapsed(t)
  const report = measure()
  result.loopbackKiB = Math.round((bytes() - start) / 1024)
  result.maxRssMiB = report.end.highWater
  result.cpuCorePct = report.cpu
  await until(() => f.guard('rooms')?.online === 80, 'all accounted')
  const current = f.guard('rooms')
  assert.equal(current.rooms.recovery.pendingRooms, 0)
  assert.equal(current.viewers, 0)
  for (const g of kinds) assert.equal(current.rooms[g].rooms, 1)
  const outcomes = await Promise.all(
    initial.map((p) => f.api.call('/api/login', { body: { resume: p.session.resume } }))
  )
  assert(outcomes.every((r) => r.status === 401))
  assert.equal(f.clients.size, 80)
  const status = await f.api.call('/api/ticket', { body: {}, token: spare.token })
  assert.equal(status.status, 409)
  await online[79].close()
  const later = await f.enter(spare)
  assert(later.welcome.id !== online[79].welcome.id)
  await until(() => f.clients.size === 80, 'replacement')
  result.graceful80Ms = await f.stop()
  assert.equal(f.clients.size, 0)
  console.log(
    'OK 80 simultaneous recoveries, 80 replays refused, original seats protected, 4 rooms verified, deliberate slot reuse',
    JSON.stringify(result)
  )
} finally {
  await f.clean()
}
