// Isolated Linux integration test, using a new private directory and real
// browser-compatible OPAQUE records. No connection to the live game database.
import { strict as assert } from 'node:assert'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { createServer } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { randomBytes } from 'node:crypto'
import { driver } from '../../client/tests/driver.mjs'
const bin = resolve(process.argv[2] || 'target/release/fmm-game')
const temp = mkdtempSync(join(tmpdir(), 'fmm-session-'))
const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = listener.address().port
listener.close()
const origin = 'http://localhost:4390'
const { call, login, connect } = driver('http://127.0.0.1:' + port, origin)
const env = {
  ...process.env,
  FMM_DB: join(temp, 'game.sqlite'),
  FMM_BACKUPS: join(temp, 'backups'),
  FMM_LOG_DIR: join(temp, 'logs'),
  FMM_BIND: '127.0.0.1',
  FMM_CLIENT_ORIGINS: origin,
  FMM_CAPACITY: '28',
  FMM_PROPERTY: '1',
  FMM_SNOW: '1',
  FMM_MAHJONG: '1',
  FMM_DOUDIZHU: '1',
  PORT: String(port),
}
env.FMM_MEADOW_SEED = '123456'
delete env.FMM_CERT
delete env.FMM_KEY
const password = randomBytes(20).toString('hex')
const run = (args, input) =>
  execFileSync(bin, args, { env, input, encoding: 'utf8', timeout: 8000, stdio: ['pipe', 'pipe', 'pipe'] })
const add = (account, name) =>
  run(['account', 'add', account, ...(name ? [name] : []), '--password-stdin'], password)
let proc
async function start() {
  proc = spawn(bin, ['serve'], { env, stdio: ['ignore', 'ignore', 'inherit'] })
  for (let i = 0; i < 120; i++) {
    if (proc.exitCode !== null) throw Error('server exited')
    try {
      if ((await call('/api/me')).status === 401) return
    } catch {}
    await delay(30)
  }
  throw Error('server did not start')
}
async function stop() {
  if (!proc || proc.exitCode !== null) return
  const exit = once(proc, 'exit')
  proc.kill('SIGTERM')
  await exit
}

const games = ['mahjong', 'doudizhu', 'property', 'snow']
let seq = 0
const live = new Set()
const type = (game, op) => (m) => m.type === game && m.op === op
const say = (u, game, op, data = {}) => u.send({ type: game, cmd: { op, ...data } })
const tell = (u, op, data) => say(u, 'arcade', op, data)
const pause = (u, start, choose) =>
  u.wait((m) => type('arcade', 'pause')(m) && m.start === start && m.choose === choose)
const answer = (u, start, yes) => tell(u, 'resume', { start, yes })
const enter = (u, game, { key, code }, watch = false) => tell(u, 'enter', { key, code, game, watch })
async function rooms(u, game, expectCooldown = false) {
  const request = ++seq
  tell(u, 'list', { game, request })
  const answer = await u.wait(
    (m) => m.type === 'arcade' && ['list', 'cooldown'].includes(m.op) && m.request === request
  )
  if (expectCooldown) assert.equal(answer.op, 'cooldown', 'unchanged rapid polling should be throttled')
  if (answer.op === 'list') return answer.rooms
  assert.equal(answer.game, game)
  assert(Number.isInteger(answer.retryMs) && answer.retryMs > 0 && answer.retryMs <= 1000)
  await delay(answer.retryMs + 10)
  const next = ++seq
  tell(u, 'list', { game, request: next })
  return (await u.wait((m) => type('arcade', 'list')(m) && m.request === next)).rooms
}
async function player(i) {
  const track = { history: [], login: i, frames: 0 }
  const token = await login('guest' + i, password)
  Object.assign(
    track,
    await connect(token, (m, bytes, data) => {
      if (type('arcade', 'list')(m)) track.listFrame = { tag: data[0], bytes }
      if (m.op === 'table' || m.op === 'start') track.table = m
      if (m.op === 'roster' && track.table?.key === m.key) track.table.players = m.players
      if (m.op === 'frame') {
        track.frame = m
        track.frames++
      }
      if (['pause', 'live', 'zone', 'notice', 'left'].includes(m.op) || m.type === 'zone')
        track.history.push(m)
    })
  )
  say(track, 'snow', 'options', { allow: true, busy: false })
  live.add(track)
  return track
}
async function until(condition, why, max = 7000) {
  const end = performance.now() + max
  while (!condition()) {
    if (performance.now() > end) throw Error('timeout ' + why)
    await delay(15)
  }
}
async function close(u) {
  if (u.ws.readyState === 1) await u.close()
  live.delete(u)
}
async function clear() {
  await Promise.all([...live].map(close))
  await stop()
}
async function listVersions() {
  const a = await player(0),
    b = await player(1)
  for (const game of games) {
    const reader = await player(2)
    const t = await build(a, game)
    const first = await rooms(reader, game)
    assert.notEqual(reader.listFrame.tag, 0x79)
    assert.equal(first.length, 1)
    assert.equal(first[0].key, t.key)
    const original = reader.listFrame.bytes
    assert.deepEqual(await rooms(reader, game, true), first)
    assert.deepEqual(reader.listFrame, { tag: 0x79, bytes: 14 })
    assert(reader.listFrame.bytes < original)
    const other = game === 'mahjong' ? 'snow' : 'mahjong'
    assert.deepEqual(await rooms(reader, other), [])
    assert.notEqual(reader.listFrame.tag, 0x79)
    assert.deepEqual(await rooms(reader, game), first)
    assert.notEqual(reader.listFrame.tag, 0x79)
    await close(reader)
    const again = await player(2)
    assert.deepEqual(await rooms(again, game), first)
    assert.notEqual(again.listFrame.tag, 0x79)
    await sit(b, game, t)
    assert.equal((await rooms(again, game))[0].players.length, 2)
    assert.notEqual(again.listFrame.tag, 0x79)
    await leave(b, game, t.key)
    assert.equal((await rooms(again, game))[0].players.length, 1)
    assert.notEqual(again.listFrame.tag, 0x79)
    await leave(a, game, t.key)
    assert.deepEqual(await rooms(again, game), [])
    assert.notEqual(again.listFrame.tag, 0x79)
    await close(again)
    console.log('OK', game, '14-byte refresh, game change, reconnect, roster and teardown')
    await delay(1100)
  }
  await clear()
}
async function build(u, g, fill = false, seats = 4, hidden = false) {
  u.table = u.frame = null
  if (g === 'snow')
    say(u, g, 'create', { mode: 'team', teamSize: 2, rounds: 0, map: 0, fill, private: hidden })
  else if (g === 'property') say(u, g, 'build', { private: hidden, rules: { map: 'town', seats, fill } })
  else say(u, g, 'create', { private: hidden, fill })
  await until(() => u.table?.type === g, 'create ' + g)
  if (g === 'snow') say(u, g, 'ready', { key: u.table.key })
  return u.table
}
async function leave(u, game, key) {
  say(u, game, game === 'snow' ? 'quit' : 'leave', { key })
  await u.wait((m) => m.type === 'zone')
  u.table = u.frame = null
}
async function sit(u, g, t) {
  u.table = u.frame = null
  enter(u, g, t)
  await until(() => u.table?.key === t.key, 'seat ' + g)
  if (g === 'snow') say(u, g, 'ready', { key: t.key })
}
async function confirm(players, g, fill = true) {
  const t = players[0].table
  if (g === 'snow') {
    if (fill && !t.fill)
      tell(players[0], 'fill', { key: t.key, game: g, epoch: players.length, enabled: true })
    await until(
      () => players.every((u) => u.frame && u.frame.players.length === 4 && u.frame.phase !== 5),
      'snow seats'
    )
    return
  }
  await until(
    () => players.every((u) => u.table.seats.filter(Boolean).length === players.length),
    'all seated'
  )
  if (fill && !players[0].table.fill) {
    const { key, epoch } = players[0].table
    if (players[1]) {
      tell(players[1], 'fill', { key, game: g, epoch, enabled: true })
      await players[1].wait(type('arcade', 'notice'))
    }
    tell(players[0], 'fill', { key, game: g, epoch, enabled: true })
    await until(() => players.every((u) => u.table.fill), 'bots enabled')
    say(players[0], g, 'ready', { key, epoch, yes: true })
    await players[0].wait(type(g, 'notice'))
  }
  for (const u of players) say(u, g, 'ready', { key: u.table.key, epoch: u.table.epoch, yes: true })
  await until(() => players.every((u) => u.table.play), 'deal')
}
import { checkGallery } from './arcade-gallery.mjs'
async function watch(u, g, t, byCode) {
  u.table = u.frame = null
  enter(u, g, byCode ? { code: t.code } : t, true)
  await u.wait(type('arcade', 'watching'))
  await until(() => u.table?.key === t.key, 'viewer board')
  if (g === 'snow') {
    await until(() => u.frame?.players.length >= 2, 'viewer frames')
    assert(u.table.players.some((p) => p.bot))
    // Unauthorized spectator forfeit, ready and robot fill cannot take a seat.
    say(u, g, 'quit', { key: t.key })
  } else {
    const v = u.table
    assert.equal(v.watch, true)
    assert.equal(v.self, null)
    checkGallery(v)
    if (g === 'property') assert(v.board.tiles.length === 48)
    say(u, g, 'act', { key: t.key, hand: v.number, step: v.play.step, choice: 0 })
  }
}
async function races() {
  const pool = []
  for (let i = 0; i < 7; i++) pool.push(await player(i))
  for (const g of games) {
    const cap = g === 'doudizhu' ? 3 : 4
    const [owner, ...others] = pool
    const t = await build(owner, g)
    const occupants = [owner]
    for (let i = 0; i < cap - 2; i++) {
      await sit(others[i], g, t)
      occupants.push(others[i])
    }
    const [a, b] = pool.slice(-2)
    a.table = b.table = null
    const seen = (await rooms(a, g)).find((x) => x.key === t.key)
    assert.equal(seen.players.length, cap - 1)
    assert(seen.players.every((p) => p.name && !p.bot && !('id' in p) && !('account' in p)))
    enter(a, g, seen)
    enter(b, g, seen)
    await until(() => a.table || b.table, 'concurrent join')
    const [won, lost] = a.table ? [a, b] : [b, a]
    await lost.wait(type('arcade', 'notice'))
    assert.equal(lost.table, null)
    const list = await rooms(lost, g)
    assert.equal(list[0].players.length, cap)
    assert(!list[0].open)
    if (g !== 'snow') {
      const seated = [...occupants, won]
      await confirm(seated, g, false)
      await watch(lost, g, t, false)
      for (const u of seated) {
        checkGallery(u.table)
        const p = u.table.play
        assert.deepEqual(lost.table.play.visibleHands[u.table.self], p.tiles ?? p.cards ?? p.hand)
      }
      tell(lost, 'stop', { game: g, key: t.key })
      await lost.wait((m) => m.type === 'zone')
      console.log('OK', g, 'every watcher hand matches its seated owner, no cross-seat exposure')
    }
    for (const u of [won, ...occupants].reverse()) await leave(u, g, t.key)
    await delay(150)
    assert.equal((await rooms(lost, g)).length, 0)
    enter(lost, g, seen)
    await lost.wait(type('arcade', 'notice'))
    // The next round reuses the same two users. Each race also makes
    // the losing client exercise stop/enter, which shares the 8/s budget.
    await delay(1020)
    console.log('OK', g, 'one remaining seat is atomic and stale key rejected')
  }
  await clear()
}
async function bots() {
  for (const [i, g] of games.entries()) {
    const [a, v, x] = await Promise.all([player(i * 3), player(i * 3 + 1), player(i * 3 + 2)])
    const t = await build(a, g)
    await confirm([a], g)
    await watch(v, g, t, true)
    await watch(x, g, t, false)
    const r = (await rooms(await player(i + 13), g))[0]
    assert.equal(r.viewers, 2)
    assert.equal(r.players.filter((p) => p.bot).length, r.max - 1)
    assert(r.live)
    tell(x, 'stop', { game: g, key: t.key })
    await x.wait((m) => m.type === 'zone')
    await close(a)
    await v.wait((m) => m.type === 'zone')
    assert.equal((await rooms(x, g)).length, 0)
    await close(v)
    await close(x)
    console.log(
      'OK',
      g,
      'bot flags, two read-only viewers with dealt hands, independent exit, zero humans destroys room and ejects spectator'
    )
  }
  await clear()
}
async function snowVariants() {
  for (const [mode, count, size] of [
    ['duel', 2],
    ['practice', 3],
    ['free', 8],
    ['team', 10, 5],
  ]) {
    const [a, b, v] = await Promise.all([player(0), player(1), player(2)])
    say(a, 'snow', 'create', { mode, rounds: 0, map: 2, teamSize: size, fill: true })
    await until(() => a.table?.mode === mode, 'snow ' + mode)
    const t = a.table
    say(a, 'snow', 'ready', { key: t.key })
    await until(() => a.frame?.phase === 2, 'battle ' + mode)
    assert.equal(t.players.filter((p) => p.bot).length, count - 1)
    assert.equal(new Set(t.players.map((p) => p.id)).size, count)
    assert(t.players.every((p) => p.name))
    if (size) for (const team of [1, 2]) assert.equal(t.players.filter((p) => p.team === team).length, size)
    if (mode === 'practice') assert.equal(t.players.filter((p) => p.team === 2 && p.bot).length, 1)
    const list = await rooms(b, 'snow')
    assert.equal(list[0].players.length, count)
    assert.equal(list[0].max, count)
    assert.equal(list[0].mode, mode)
    assert(!list[0].open)
    assert(list[0].live)
    await watch(v, 'snow', t, true)
    assert.equal(v.frame.players.length, count)
    const before = v.frame.players.filter((p) => t.players.find((q) => q.id === p.id)?.bot)
    await until(
      () => v.frame.players.some((p) => before.some((q) => p.id === q.id && (p.x !== q.x || p.z !== q.z))),
      'moving machines ' + mode
    )
    // A viewer must not replace a bot or quit on another player's behalf.
    tell(v, 'fill', { game: 'snow', key: t.key, epoch: count, enabled: true })
    say(v, 'snow', 'ready', { key: t.key })
    await delay(180)
    assert.equal((await rooms(b, 'snow'))[0].viewers, 1)
    assert.equal(v.frame.players.filter((p) => !p.gone).length, count)
    await leave(a, 'snow', t.key)
    await v.wait((m) => m.type === 'zone')
    assert.equal((await rooms(b, 'snow')).length, 0)
    await Promise.all([a, b, v].map(close))
    console.log('OK', mode, 'active robots', count - 1, 'read-only spectator, automatic exit')
  }
  await clear()
}
async function privateRooms() {
  for (const [i, g] of games.entries()) {
    const [a, b, v] = await Promise.all([player(i * 3), player(i * 3 + 1), player(i * 3 + 2)])
    const t = await build(a, g, false, 4, true)
    assert.equal(t.private, true)
    assert.deepEqual(await rooms(b, g), [])
    say(a, 'roomInvite', 'list', { game: g, key: t.key })
    await a.wait(type('roomInvite', 'closed'))
    say(b, g, 'join', g === 'snow' ? { mode: 'team' } : {})
    await b.wait(type(g, 'notice'))
    assert(!b.table)
    enter(b, g, t)
    await b.wait(type('arcade', 'notice'))
    assert(!b.table)
    say(b, g, 'join', { code: t.code, ...(g === 'snow' ? { mode: 'team' } : {}) })
    await until(() => b.table?.key === t.key, 'direct code admission')
    if (g === 'snow') say(b, g, 'ready', { key: t.key })
    await confirm([a, b], g)
    assert.deepEqual(await rooms(v, g), [])
    enter(v, g, t, true)
    await v.wait(type('arcade', 'notice'))
    enter(v, g, { code: t.code }, true)
    const denial = await v.wait(type('arcade', 'notice'))
    assert(denial.message.includes('公开房间'))
    assert(!v.table)
    assert(!v.history.some((x) => x.op === 'watching'))
    await close(a)
    await close(b)
    await close(v)
    console.log(
      'OK',
      g,
      'hidden from listings, random and invitations, direct codes admit players but never spectators'
    )
  }
  await clear()
}
async function barrier() {
  const w = { start: Date.now() + 7700, resume: Date.now() + 9400 }
  const w2 = { start: w.resume + 10700, resume: w.resume + 12100 }
  env.FMM_GAME_PAUSES = JSON.stringify([w, w2])
  await start()
  const groups = []
  for (const [i, g] of games.entries()) {
    const [a, b] = await Promise.all([player(2 * i), player(2 * i + 1)])
    const t = await build(a, g)
    await sit(b, g, t)
    await confirm([a, b], g)
    groups.push({ a, b, g, t })
  }
  const v = await player(10)
  await watch(v, 'property', groups[2].t, true)
  const all = groups.flatMap(({ a, b }) => [a, b])
  await delay(Math.max(0, w.start - Date.now() - 800))
  await Promise.all([...all, v].map((u) => pause(u, w.start, false)))
  const board = groups[2].a.table
  const snapshot = groups.map(({ a, g }) => (g === 'snow' ? a.frame.at : a.table.play.step))
  answer(all[0], w.start, true) // before the window
  await delay(350)
  for (const { a, b, g, t } of groups) {
    if (g !== 'snow') {
      const u = a.table.play.turn === 1 ? b : a
      say(u, g, g === 'doudizhu' ? 'bid' : 'act', {
        key: t.key,
        hand: u.table.number,
        step: u.table.play.step,
        ...(g === 'doudizhu' ? { value: 3 } : { choice: 0 }),
      })
    }
  }
  await Promise.all(all.map((u) => pause(u, w.start, true)))
  assert.deepEqual(
    snapshot,
    groups.map(({ a, g }) => (g === 'snow' ? a.frame.at : a.table.play.step))
  )
  for (const { a, b, g } of groups) {
    answer(a, w.start, true)
    if (g !== 'property') answer(b, w.start, false)
  }
  await delay(700)
  assert(all.every((u) => !u.history.some(type('arcade', 'live'))))
  assert.equal(groups[2].a.table.play.step, board.play.step)
  await until(() => all.every((u) => u.history.some(type('arcade', 'live'))), 'no vote timeout', 11300)
  const times = all.map((u) => u.history.find(type('arcade', 'live')).at)
  assert.equal(new Set(times).size, 1)
  assert(times[0] >= w.resume + 10000 && times[0] < w.resume + 10600)
  assert.equal(groups[2].a.table.play.end - board.play.end, times[0] - w.start)
  assert(groups.every(({ b }) => b.history.some((m) => m.type === 'zone')))
  assert(
    groups.every(({ g, a }) =>
      g === 'snow'
        ? a.table.players.filter((p) => p.bot).length === 3
        : a.table.seats.filter((p) => p?.bot).length === (g === 'doudizhu' ? 2 : 3)
    )
  )
  console.log(
    'OK synchronized pause across all games, observers excluded, missed or refused votes become bots, frozen timers'
  )
  const left = groups.map(({ a }) => a)
  await Promise.all(left.map((u) => pause(u, w2.start, true)))
  for (const u of left.slice(0, -1)) answer(u, w2.start, true)
  await delay(230)
  assert(!left.some((u) => u.history.some((m) => m.op === 'live' && m.start === w2.start)))
  answer(left.at(-1), w2.start, true)
  await until(
    () => left.every((u) => u.history.some((m) => m.op === 'live' && m.start === w2.start)),
    'unanimous resume'
  )
  assert(Date.now() - w2.resume < 1800)
  console.log('OK early unanimous resume, second configured window, no stale vote')
  await clear()
}
try {
  const pressure = process.argv.includes('--pressure')
  if (pressure) env.FMM_CAPACITY = '80'
  for (let i = 0; i <= (pressure ? 79 : 17); i++) add('guest' + i, '星星' + i)
  env.FMM_GAME_PAUSES = '[]'
  await start()
  if (process.argv.includes('--slow')) {
    assert.deepEqual((await import('node:fs')).readdirSync('/sys/class/net'), ['lo'])
    const { slowReader } = await import('./perf/admission.mjs')
    await slowReader({ player, rooms, say, until, watch, leave })
  } else if (pressure) {
    const { admission } = await import('./perf/admission.mjs')
    await admission({ player, build, sit, rooms, enter, leave, until, games, confirm, watch, say })
  } else {
    await listVersions()
    await start()
    await races()
    await start()
    await bots()
    await start()
    await privateRooms()
    await start()
    await snowVariants()
    await barrier()
  }
} finally {
  await clear()
  rmSync(temp, { recursive: true, force: true })
}
