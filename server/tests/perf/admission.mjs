// Called only by arcade.mjs --pressure in an isolated test database.
import { strict as assert } from 'node:assert'
import { setTimeout as delay } from 'node:timers/promises'
import { dist } from './samples.mjs'

export async function admission({
  player,
  build,
  sit,
  rooms,
  enter,
  leave,
  until,
  games,
  confirm,
  watch,
  say,
}) {
  const pool = []
  for (let i = 0; i < 80; i++) pool.push(await player(i))
  const times = [],
    poll = [],
    denial = []
  let seats = 0,
    wins = 0,
    guarded = 0,
    watches = 0,
    retired = 0
  for (let iteration = 0; iteration < 4; iteration++)
    for (const game of games) {
      const cap = game === 'doudizhu' ? 3 : 4
      const trio = pool.slice(0, cap - 1)
      const crowd = pool.slice(cap - 1)
      const t = await build(trio[0], game)
      for (const p of trio.slice(1)) await sit(p, game, t)
      const listings = await Promise.all(
        crowd.map(async (u) => {
          u.table = null
          u.history.length = 0
          const at = performance.now()
          const rows = await rooms(u, game)
          poll.push(performance.now() - at)
          assert.equal(rows.length, 1)
          assert.equal(rows[0].key, t.key)
          assert.equal(rows[0].code, t.code)
          assert.equal(rows[0].players.length, cap - 1)
          assert.equal(rows[0].open, true)
          assert.deepEqual(rows[0].players.map((v) => v.name).sort(), trio.map((p) => p.welcome.name).sort())
          for (const p of rows[0].players) assert(!('account' in p) && !('id' in p) && !p.bot)
          return rows[0]
        })
      )
      const answered = await Promise.all(
        crowd.map(async (u, i) => {
          const at = performance.now()
          enter(u, game, listings[i])
          const reply = await u.wait(
            (m) =>
              (m.type === 'arcade' && m.op === 'notice') ||
              (m.type === game && m.key === t.key && (m.op === 'start' || m.op === 'table'))
          )
          times.push(performance.now() - at)
          return reply.type === game
        })
      )
      const winners = crowd.filter((u, i) => answered[i])
      const losers = crowd.filter((u, i) => !answered[i])
      seats += crowd.length
      wins += winners.length
      assert.equal(winners.length, 1, 'a contested seat must have exactly one winner')
      const winner = winners[0]
      assert.equal(winner.table.key, t.key)
      if (game === 'snow') say(winner, game, 'ready', { key: t.key })
      for (const u of losers) assert.equal(u.table, null)
      const roster = [...trio, winner]
      const full = (await rooms(losers[0], game))[0]
      assert.equal(full.players.length, cap)
      assert(!full.open)
      assert.deepEqual(full.players.map((v) => v.name).sort(), roster.map((p) => p.welcome.name).sort())
      await confirm(roster, game, false)
      const fans = losers.slice(1, 9)
      await Promise.all(
        fans.map(async (u, i) => {
          if (game !== 'snow') return watch(u, game, t, !!(i % 2))
          u.table = u.frame = null
          enter(u, game, i % 2 ? t : { code: t.code }, true)
          await u.wait((m) => m.type === 'arcade' && m.op === 'watching')
          await until(() => u.frame?.players.length === cap && u.table?.key === t.key, 'real team view')
          assert(u.table.players.every((p) => !p.bot))
        })
      )
      watches += fans.length
      assert.equal((await rooms(losers[1 + fans.length], game))[0].viewers, fans.length)
      // Leaving all human seats must remove the room and release every viewer.
      const gone = Promise.all(fans.map((p) => p.wait((m) => m.type === 'zone')))
      await Promise.all(roster.map((u) => leave(u, game, t.key)))
      await gone
      for (const p of fans) {
        p.table = p.frame = null
      }
      await until(() => roster.every((u) => !u.table), 'roster did not drain')
      await delay(1050)
      await Promise.all(
        losers.map(async (u, i) => {
          const at = performance.now()
          enter(u, game, listings[0], !!(i % 2))
          await u.wait((m) => m.type === 'arcade' && m.op === 'notice')
          denial.push(performance.now() - at)
          assert.equal(u.table, null)
          assert.deepEqual(await rooms(u, game), [])
          guarded++
        })
      )
      retired++
      pool.push(...pool.splice(0, 7))
      await delay(1050)
    }
  assert.equal(wins, retired)
  assert.equal(guarded, seats - wins)
  assert(pool.every((u) => u.ws.readyState === 1))
  console.log(
    'OK admission',
    JSON.stringify({
      peers: pool.length,
      seats,
      wins,
      guarded,
      watches,
      retired,
      listMs: dist(poll),
      joinMs: dist(times),
      staleMs: dist(denial),
    })
  )
}

// Run with a 16 KiB TCP send ceiling in an isolated Linux network
// namespace. Only this viewer stops reading. Verify other recipients
// keep advancing and the seat/viewer counts reflect the disconnect.
export async function slowReader({ player, rooms, say, until, watch, leave }) {
  const [owner, reader, healthy, slow] = await Promise.all([0, 1, 2, 3].map(player))
  say(owner, 'snow', 'create', { mode: 'team', teamSize: 5, rounds: 0, map: 3, fill: true })
  await until(() => owner.table?.mode === 'team', 'snow with robots')
  const t = owner.table
  say(owner, 'snow', 'ready', { key: t.key })
  await until(() => owner.frame?.phase === 2, 'running match')
  await watch(healthy, 'snow', t, false)
  await watch(slow, 'snow', t, true)
  assert.equal((await rooms(reader, 'snow'))[0].viewers, 2)
  slow.ws.pause()
  const began = performance.now()
  const times = []
  const baseline = healthy.frames
  let seen = 2
  try {
    do {
      await delay(520)
      const ts = times.length + 999
      const t = performance.now()
      healthy.send({ type: 'ping', ts })
      await healthy.wait((m) => m.type === 'pong' && m.ts === ts)
      times.push(performance.now() - t)
      const row = (await rooms(reader, 'snow'))[0]
      assert(row.live)
      assert.equal(row.players.length, 10)
      seen = row.viewers
      assert(performance.now() - began < 70000, 'slow reader remained attached')
    } while (seen === 2)
    assert.equal(seen, 1)
    assert.equal(healthy.ws.readyState, 1)
    assert.equal(owner.ws.readyState, 1)
    const next = healthy.frames
    await until(() => healthy.frames >= next + 3, 'healthy viewer after backpressure')
    const elapsed = (performance.now() - began) / 1000
    const count = healthy.frames - baseline
    assert(count > elapsed, 'healthy spectator stopped')
    console.log('OK slow reader', JSON.stringify({ elapsed, frames: count, rtt: dist(times) }))
  } finally {
    slow.ws.terminate()
  }
  await leave(owner, 'snow', t.key)
  await healthy.wait((m) => m.type === 'zone')
  assert.deepEqual(await rooms(reader, 'snow'), [])
}
