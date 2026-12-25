// One public table, four authenticated players and a separate gallery client.
import { assert, elapsed, lab, say, sleep, until, watch, where } from './harness.mjs'
import { checkGallery } from '../arcade-gallery.mjs'

const f = await lab({ reservationSecs: 15, healthSecs: 3 }, 5)
const game = 'mahjong'
const hanchanStake = 25_000
const initial = Array(4).fill(hanchanStake)
const points = (t) => t.seats.map((s) => s.points)
const sum = (a) => a.reduce((x, y) => x + y, 0)
const ready = (c) => say(c, game, 'ready', { key: c.table.key, epoch: c.table.epoch, yes: true })
let request = 0

async function directory(viewer, t) {
  // Gallery clients must return to the world before browsing.
  if (viewer.table) {
    say(viewer, 'arcade', 'stop', { game, key: t.key })
    await until(() => !viewer.table, 'leave gallery')
  }
  const ticket = ++request
  const reply = viewer.wait((m) => m.type === 'arcade' && m.request === ticket)
  say(viewer, 'arcade', 'list', { game, request: ticket })
  const listing = await reply
  assert.equal(listing.op, 'list')
  assert.equal(listing.rooms.length, 1)
  const [row] = listing.rooms
  assert.equal(row.mode, 'hanchan')
  assert.equal(row.key, t.key)
  assert.equal(row.code, t.code)
  assert.equal(row.max, 4)
  assert.equal(row.round, t.round)
  assert.equal(row.finished, t.finished)
  assert.equal(row.live, !!t.play)
  assert.equal(row.open, t.seats.includes(null))
  assert.deepEqual(
    row.players.map((p) => p.name),
    t.seats.filter(Boolean).map((s) => s.name)
  )
  assert(row.players.every((p) => !p.bot && !('id' in p) && !('account' in p)))
  return { key: row.key, code: row.code, game }
}

function verify(party, viewer, round, dealer, finished, balances) {
  const host = party[0].table
  const all = viewer ? [...party, viewer] : party
  for (const [i, c] of all.entries()) {
    const t = c.table
    assert.equal(t.type, game)
    assert.equal(t.key, host.key)
    assert.equal(t.watch, c === viewer)
    assert.equal(t.self, c === viewer ? null : i)
    assert.equal(t.mode, 'hanchan')
    assert.equal(t.initialPoints, hanchanStake)
    assert.equal(t.round, round)
    assert.equal(t.dealer, dealer)
    assert.equal(t.finished, finished)
    assert.equal(t.number, host.number)
    assert.deepEqual(t.report, host.report)
    assert.deepEqual(points(t), balances)
    assert.equal(sum(points(t)) + 1000 * t.sticks, 100_000)
    assert(t.seats.every((s) => s.control === 'player' && !s.bot && !s.away))
    checkGallery(t)
  }
  if (viewer && host.play) {
    assert.deepEqual(
      viewer.table.play.visibleHands,
      party.map((c) => c.table.play.tiles)
    )
  }
}

// Let each wall run out. Take riichi if offered, pass on claims, and retain
// pairs and connected tiles in one non-dealer hand to exercise tenpai payments.
function pick(p, build) {
  const choices = p.choices
  const special = choices.findIndex((a) => a.kind === 'pass' || a.kind === 'riichi')
  if (special >= 0) return special
  if (!build) return choices.findIndex((a) => a.kind === 'discard' && a.tile === p.draw)
  const face = (t) => (t < 34 ? t : 4 + (t - 34) * 9)
  function weight(tile) {
    const k = face(tile)
    return p.tiles.reduce((n, t) => {
      const j = face(t)
      if (k === j) return n + 4
      if (k >= 27 || Math.floor(k / 9) !== Math.floor(j / 9)) return n
      return n + Math.max(0, 3 - Math.abs(k - j))
    }, 0)
  }
  let best = -1
  for (const [i, a] of choices.entries()) {
    if (a.kind === 'discard' && (best < 0 || weight(a.tile) < weight(choices[best].tile))) best = i
  }
  return best
}

async function playHand(party, viewer, first) {
  const start = party[0].table
  const all = [...party, viewer]
  const { key, number, round, dealer, honba } = start
  assert.equal(start.play.turn, dealer)
  assert.equal(dealer, (first + round) % 4)
  assert(start.play.remaining === 69 && !start.report)
  const nextAction = Array(4).fill(0)
  let last
  while (!party[0].table.report) {
    const { step } = party[0].table.play
    const actors = party.filter((c) => c.table.play.choices.length)
    assert(actors.length)
    for (const c of actors) {
      const { self, play } = c.table
      const choice = pick(play, self === (dealer + 1) % 4)
      assert(choice >= 0)
      const delay = nextAction[self] - performance.now()
      if (delay > 0) await sleep(delay)
      nextAction[self] = performance.now() + 120
      const fields = { key, hand: number, step, choice }
      say(c, game, 'act', fields)
      last = { self, fields }
    }
    await until(() => all.every((c) => c.table.report || c.table.play.step > step), 'advance ' + step)
  }
  const end = party[0].table
  const r = end.report
  const done = round === 7
  assert.deepEqual([r.number, r.round, r.dealer, r.honba], [number, round, dealer, honba])
  assert(!r.wins)
  assert.equal(r.repeat, !done && (r.ready ? r.ready.includes(dealer) : true))
  const next = round + Number(!done && !r.repeat)
  const pool = start.sticks + sum(r.deposits) / 1000
  assert.equal(end.sticks, done ? 0 : pool)
  assert.equal(r.carried, end.sticks * 1000)
  assert.equal(end.honba, done ? honba : honba + 1)
  assert.deepEqual(
    r.points,
    r.delta.map((d, i) => start.seats[i].points + d)
  )
  verify(party, viewer, next, (first + next) % 4, done, r.points)
  assert(end.seats.every((s) => !s.ready))
  if (done) {
    const beforeAward = r.points.slice()
    if (pool) beforeAward[r.finalRecipient] -= pool * 1000
    const order = [0, 1, 2, 3].map((i) => (first + i) % 4)
    order.sort((a, b) => beforeAward[b] - beforeAward[a])
    assert.deepEqual(r.ranking, order)
    assert.equal(r.finalSticks, pool || undefined)
    assert.equal(r.finalRecipient, pool ? order[0] : undefined)
  } else {
    assert.equal(r.ranking, undefined)
    assert.equal(r.finalSticks, undefined)
    assert.equal(r.finalRecipient, undefined)
  }
  return last
}

async function rejectReplay(party, last) {
  const c = party[last.self]
  const notice = c.wait(where(game, 'notice'))
  say(c, game, 'act', last.fields)
  assert.match((await notice).message, /无效|过期/)
}

try {
  for (let i = 0; i < 5; i++) f.add(i)
  await f.start()
  const clients = await Promise.all([0, 1, 2, 3, 4].map((i) => f.play(i)))
  const party = clients.slice(0, 4)
  const [host] = party
  const viewer = clients[4]
  say(host, game, 'create', { mode: 'hanchan', fill: false })
  await until(() => host.table, 'create')
  const ref = await directory(viewer, host.table)
  for (const c of party.slice(1)) {
    say(c, 'arcade', 'enter', { ...ref, watch: false })
    await until(() => c.table?.key === ref.key, 'join public room')
  }
  await until(() => party.every((c) => c.table.seats.every(Boolean)), 'full table')
  const first = host.table.dealer
  verify(party, null, 0, first, false, initial)
  const visited = new Set()
  let last
  while (!host.table.finished) {
    const prior = host.table
    const number = prior.number + 1
    assert(number <= 32, 'round failed to progress')
    for (const c of party) ready(c)
    await until(() => clients.every((c) => !c.table || (c.table.play && c.table.number === number)), 'deal')
    if ([0, 4, 7].includes(prior.round) && !visited.has(prior.round)) {
      await watch(viewer, await directory(viewer, host.table))
    }
    visited.add(prior.round)
    verify(party, viewer, prior.round, prior.dealer, false, points(prior))
    assert.equal(host.table.sticks, prior.sticks)
    assert.equal(host.table.honba, prior.honba)
    last = await playHand(party, viewer, first)
  }
  assert.deepEqual([...visited], [0, 1, 2, 3, 4, 5, 6, 7])
  const final = host.table
  await rejectReplay(party, last)
  assert.deepEqual(host.table.report, final.report)

  const started = performance.now()
  await f.stop('SIGKILL')
  await Promise.all(clients.map((c) => c.closed))
  await f.start()
  const back = await Promise.all(party.map((c) => f.recover(c.session)))
  await until(() => back.every((c) => c.table?.seats.every((s) => s && !s.away)), 'restore final')
  const restoredMs = elapsed(started)
  const reader = await f.recover(viewer.session)
  assert(!reader.welcome.inMahjong && !reader.table)
  assert.equal(back[0].table.key, ref.key)
  assert.equal(back[0].table.code, ref.code)
  await directory(reader, back[0].table)
  await rejectReplay(back, last)
  verify(back, null, 7, final.dealer, true, final.report.points)
  assert.deepEqual(back[0].table.report, final.report)

  for (const c of back.slice(0, 3)) ready(c)
  await until(() => back.every((c) => c.table.seats.filter((s) => s.ready).length === 3), 'three votes')
  await sleep(125)
  verify(back, null, 7, final.dealer, true, final.report.points)
  assert.deepEqual(back[0].table.report, final.report)
  ready(back[3])
  await until(() => back.every((c) => c.table.play), 'new hanchan')
  const fresh = back[0].table
  assert.equal(fresh.number, final.number + 1)
  assert.equal(fresh.key, ref.key)
  assert.equal(fresh.code, ref.code)
  assert.equal(fresh.report, null)
  assert.deepEqual([fresh.honba, fresh.sticks, fresh.play.turn], [0, 0, fresh.dealer])
  await watch(reader, await directory(reader, fresh))
  verify(back, reader, 0, fresh.dealer, false, initial)
  assert(!f.logs().some((m) => ['runtime.panic', 'archive.invalid_room'].includes(m.event)))
  console.log(
    'OK full hanchan, gallery, ranking, crash at South 4, replay and unanimous restart',
    JSON.stringify({ hands: final.number, finalSticks: final.report.finalSticks ?? 0, restoredMs })
  )
} finally {
  await f.clean()
}
