// Seven authenticated clients, two private tables, one temporary loopback instance.
import { assert, elapsed, lab, room, say, sleep, until, where } from './harness.mjs'

const f = await lab({ reservationSecs: 15, healthSecs: 3 }, 7)
const stake = { doudizhu: 0, mahjong: 50_000 }
const points = (t) => t.seats.map((s) => s.points)
const counters = (t) => [t.round, t.dealer, t.honba, t.sticks]
const initial = (t) => t.seats.map(() => stake[t.type])
const timings = []

// Deadlines move when the room thaws. Legal moves, private hands and the
// settled bank must still match the exact seat that the user reclaimed.
function snapshot({ table: t }) {
  const play = t.play && { ...t.play }
  if (play) delete play.deadline
  const { type, key, code, number, self, seats, report, mode, initialPoints, scoreReset } = t
  return {
    type,
    key,
    code,
    number,
    self,
    seats,
    report,
    mode,
    initialPoints,
    scoreReset,
    counters: counters(t),
    play,
  }
}
async function restart(cards, tiles, stage) {
  const clients = [...cards, ...tiles]
  const before = clients.map(snapshot)
  const start = performance.now()
  await f.stop('SIGKILL')
  await Promise.all(clients.map((c) => c.closed))
  const readyMs = await f.start()
  const back = (await Promise.all(clients.toReversed().map((c) => f.recover(c.session)))).reverse()
  await until(
    () => back.every((c) => c.messages.some((m) => m.type === 'service' && m.recovering === false)),
    'all players recovered ' + stage
  )
  assert.deepEqual(back.map(snapshot), before, stage)
  timings.push({ stage, readyMs, restoredMs: elapsed(start) })
  return [back.slice(0, 3), back.slice(3)]
}

async function deal(party, expected, reset = false) {
  const { type, key, number, epoch } = party[0].table
  for (const c of party) say(c, type, 'ready', { key, epoch, yes: true })
  await until(() => party.every((c) => c.table.number === number + 1 && c.table.play), type + ' deal')
  for (const { table: t } of party) {
    assert.equal(t.report, null)
    assert.equal(t.scoreReset ?? false, false)
    assert.deepEqual(points(t), expected)
    if (type === 'mahjong') {
      assert.equal(t.mode, 'endless')
      assert.equal(t.initialPoints, stake.mahjong)
      assert.equal(t.play.turn, t.dealer)
      if (reset) assert.deepEqual(counters(t), [0, t.dealer, 0, 0])
    }
  }
}

// No test-only game commands. Follow the server's menus and wait for every
// affected client, including simultaneous Mahjong replies, before continuing.
async function step(party, commands) {
  const { key, number, type, play } = party[0].table
  assert(commands.length)
  const actions = commands.map(([seat, op, args]) => ({
    seat,
    op,
    fields: { key, hand: number, step: play.step, ...args },
  }))
  for (const { seat, op, fields } of actions) say(party[seat], type, op, fields)
  await until(
    () => party.every((p) => p.table.report || p.table.play.step > play.step),
    type + ' step ' + play.step
  )
  await sleep(type === 'mahjong' ? 78 : 45)
  return actions[0]
}
async function bid(cards, base) {
  const boss = cards[0].table.play.turn
  await step(cards, [[boss, 'bid', { value: base }]])
  if (base < 3) {
    for (let i = 1; i <= 2; i++) await step(cards, [[(boss + i) % 3, 'bid', { value: 0 }]])
  }
  assert(cards.every((p) => p.table.play.landlord === boss))
}
function settlement(party, opening) {
  const { report: r, number } = party[0].table
  assert.equal(r.number, number)
  assert.deepEqual(
    r.points,
    r.delta.map((d, i) => opening[i] + d)
  )
  for (const { table: t } of party) {
    assert.equal(t.play, null)
    assert.deepEqual(t.report, r)
    assert.deepEqual(
      t.seats.map((s) => s.name),
      r.names
    )
    assert.deepEqual(points(t), r.points)
    assert(t.seats.every((s) => !s.ready && s.control === 'player'))
    assert.equal(t.scoreReset ?? false, false)
  }
  return r
}
async function finishCards(cards) {
  const opening = points(cards[0].table)
  const { landlord, base } = cards[0].table.play
  let final
  // Landlord leads singles, farmers pass. Spring payments are known in
  // advance regardless of the shuffle or starting bidder.
  while (!cards[0].table.report) {
    const i = cards[0].table.play.turn
    const move = i === landlord ? [i, 'play', { cards: [cards[i].table.play.cards[0]] }] : [i, 'pass']
    final = await step(cards, [move])
  }
  const r = settlement(cards, opening)
  assert.equal(r.spring, '春天')
  assert.deepEqual(
    r.delta,
    opening.map((_, i) => (i === landlord ? 4 : -2) * base)
  )
  assert(r.points.some((p) => p < 0))
  return final
}
async function finishTiles(tiles) {
  const opening = points(tiles[0].table)
  while (!tiles[0].table.report) {
    const moves = []
    for (const [i, c] of tiles.entries()) {
      const { choices } = c.table.play
      if (!choices.length) continue
      const choice = choices.findIndex((v) => v.kind === 'pass' || v.kind === 'discard')
      assert(choice >= 0)
      moves.push([i, 'act', { choice }])
    }
    await step(tiles, moves)
  }
  const r = settlement(tiles, opening)
  assert.equal(r.points.reduce((a, b) => a + b) + r.carried, 4 * stake.mahjong)
}
async function exchange(party, guest) {
  const { type, code, key, report } = party[0].table
  const staying = party.slice(0, -1)
  const next = [...staying, guest]
  say(guest, type, 'join', { code })
  await until(() => next.every((p) => p.table?.key === key && p.table.seats.every(Boolean)), 'substitute')
  for (const { table: t } of next) {
    assert.equal(t.scoreReset, true)
    assert.deepEqual(t.report, report)
    assert.deepEqual(points(t), report.points.with(-1, stake[type]))
  }
  await deal(next, initial(guest.table), true)
}

try {
  for (let i = 0; i < 7; i++) f.add(i)
  await f.start()
  const clients = await Promise.all(Array.from({ length: 7 }, (_, i) => f.play(i)))
  let cards = clients.slice(0, 3)
  let tiles = clients.slice(3)
  const options = { fill: false, privateRoom: true }
  await room('doudizhu', cards, options)
  assert.deepEqual(points(cards[0].table), initial(cards[0].table))
  await bid(cards, 3)
  await finishCards(cards)
  const first = cards[0].table.report
  await deal(cards, first.points)
  await bid(cards, 1)
  const { landlord } = cards[0].table.play
  await step(cards, [[landlord, 'play', { cards: [cards[landlord].table.play.cards[0]] }]])
  await room('mahjong', tiles, options)
  assert.equal(tiles[0].table.mode, 'endless')
  assert.equal(tiles[0].table.initialPoints, stake.mahjong)
  assert.deepEqual(points(tiles[0].table), initial(tiles[0].table))
  const { dealer } = tiles[0].table
  const choice = tiles[dealer].table.play.choices.findIndex((a) => a.kind === 'discard')
  assert(choice >= 0)
  await step(tiles, [[dealer, 'act', { choice }]])
  ;[cards, tiles] = await restart(cards, tiles, 'in play')
  assert.deepEqual(points(cards[0].table), first.points)
  const [last] = await Promise.all([finishCards(cards), finishTiles(tiles)])
  const second = cards[0].table.report
  assert.deepEqual(
    second.points,
    second.delta.map((d, i) => first.points[i] + d)
  )
  assert(second.points.every((n) => n !== 0))
  ;[cards, tiles] = await restart(cards, tiles, 'settled')

  const winner = cards[last.seat]
  say(winner, 'doudizhu', last.op, last.fields)
  const rejected = await winner.wait(where('doudizhu', 'notice'))
  assert.match(rejected.message, /无效|过期/)
  assert.deepEqual(settlement(cards, first.points), second)
  await deal(cards, second.points)
  await bid(cards, 3)
  await finishCards(cards)
  for (const party of [cards, tiles]) {
    const { type, key } = party[0].table
    say(party.at(-1), type, 'leave', { key })
    await until(
      () => !party.at(-1).table && party.slice(0, -1).every((p) => !p.table.seats.at(-1)),
      'vacancy'
    )
  }
  await exchange(cards, tiles.at(-1))
  await exchange(tiles, cards.at(-1))
  assert(!f.logs().some((m) => ['runtime.panic', 'archive.invalid_room'].includes(m.event)))
  console.log(
    'OK two crashes, private hands, balances, settlement replay and roster resets',
    JSON.stringify(timings)
  )
} finally {
  await f.clean()
}
