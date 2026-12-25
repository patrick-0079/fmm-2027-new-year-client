// Real WS clients, isolated test database, no developer actions in the wire protocol.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
const send = (c, op, detail = {}) => c.send({ type: 'mahjong', cmd: { op, ...detail } })
const wait = async (f, label, limit = 7000) => {
  const end = Date.now() + limit
  while (!f()) {
    if (Date.now() > end) throw Error('mahjong timeout: ' + label)
    await delay(12)
  }
}
const ready = (c, yes = true) => send(c, 'ready', { key: c.table.key, epoch: c.table.epoch, yes })
const act = (c, choice, step = c.table.play.step) =>
  send(c, 'act', { key: c.table.key, hand: c.table.number, step, choice })
const used = (c) => c.table?.seats.filter(Boolean).length
const endlessStake = 50_000
const initial = Array(4).fill(endlessStake)
const counters = (t) => [t.round, t.dealer, t.honba, t.sticks]
function checkScores(players, points, report = null, reset = false) {
  for (const { table: t } of players) {
    assert.equal(t.mode, 'endless')
    assert.equal(t.initialPoints, endlessStake)
    assert.equal(t.scoreReset ?? false, reset)
    assert.deepEqual(t.report, report)
    assert.deepEqual(
      t.seats.map((s) => s?.points ?? null),
      points
    )
  }
}
function checkDeal(players, number, points, previous) {
  checkScores(players, points)
  const dealer = players[0].table.dealer
  assert(Number.isInteger(dealer) && dealer >= 0 && dealer < 4)
  for (const { table: t } of players) {
    assert.equal(t.number, number)
    // Redrawing the dealer can legitimately select the same player.
    assert.deepEqual(counters(t), previous ?? [0, dealer, 0, 0])
    assert.equal(t.play.turn, t.dealer)
    assert.equal(t.play.draw !== null, t.self === t.dealer)
  }
}
async function leave(c) {
  const zone = c.wait((m) => m.type === 'zone' && m.fromMahjong)
  send(c, 'leave', { key: c.table.key })
  await zone
  c.table = null
}
function choice(p) {
  for (const name of ['ron', 'tsumo', 'riichi', 'pon', 'chi', 'pass']) {
    const id = p.choices.findIndex((a) => a.kind === name)
    if (id >= 0) return id
  }
  return p.choices.findLastIndex((a) => a.kind === 'discard')
}
async function finish(players, back, takeover = false) {
  const start = back.table
  const opened = Array(4).fill(0)
  let lostSeat = -1
  const dead = Date.now() + 50000
  while (!back.table.report) {
    if (Date.now() > dead) throw Error('round stuck')
    for (const [i, c] of players.entries()) {
      const h = c.table.play
      if (!h?.choices.length || opened[i] === h.step || c.ws.readyState !== 1) continue
      opened[i] = h.step
      if (takeover && lostSeat === -1 && h.draw !== null && c !== back) {
        lostSeat = i
        await c.close()
        await wait(() => back.table.play?.step > h.step || back.table.report, 'takeover')
        assert(back.table.report || back.table.seats[i]?.away)
        continue
      }
      // Pass first-discard claims so the test always reaches the offline draw.
      const pass = takeover && lostSeat === -1 ? h.choices.findIndex((a) => a.kind === 'pass') : -1
      const op = pass >= 0 ? pass : choice(h)
      assert(op >= 0)
      act(c, op)
    }
    await delay(110)
  }
  if (takeover) assert.notEqual(lostSeat, -1)
  const online = players.filter((_, i) => i !== lostSeat)
  await wait(() => online.every((c) => c.table.report), 'consistent outcome')
  const { report, sticks } = back.table
  assert.equal(report.number, start.number)
  assert.deepEqual(
    report.points,
    report.delta.map((d, i) => start.seats[i].points + d)
  )
  assert.equal(report.delta.reduce((s, n) => s + n, 0) + (sticks - start.sticks) * 1000, 0)
  if (takeover) assert.equal(report.controls[lostSeat], 'away')
  for (const c of online) {
    assert.equal(used(c), online.length)
    assert(c.table.seats.every((s) => !s || !s.ready))
  }
  checkScores(online, takeover ? report.points.with(lostSeat, null) : report.points, report)
  return { online, lostSeat, report }
}
export async function mahjongChecks(
  { connect, login },
  password,
  names = Array.from({ length: 5 }, (_, i) => 'snow_' + (i + 1))
) {
  const all = []
  const players = []
  async function open(token) {
    const client = { frames: [], notices: [] }
    Object.assign(
      client,
      await connect(token, (m) => {
        if (m.type === 'mahjong') {
          if (m.op === 'table') client.table = m
          if (m.op === 'notice') client.notices.push(m.message)
          if (m.op === 'lobby') client.lobby = m
          client.frames.push(m)
        }
      })
    )
    assert(client.welcome.mahjong)
    all.push(client)
    return client
  }
  try {
    for (const name of names) players.push(await open(await login(name, password)))
    const [a, b, c, d, guest] = players
    players.length = 4
    send(a, 'create')
    await wait(() => used(a) === 1, 'create')
    const { code, key, epoch } = a.table
    assert.match(String(code), /^[1-9]\d{5}$/)
    ready(a)
    await wait(() => a.notices.length === 1, 'reject premature ready')
    assert(!a.table.play)
    send(b, 'join', { code: 90001 })
    await wait(() => b.notices.length === 1, 'reject bad code')
    send(b, 'join', { code })
    await wait(() => used(b) === 2, 'numbered join')
    send(c, 'join')
    await wait(() => used(c) === 3, 'random join')
    send(d, 'join', { code })
    await wait(() => players.every((c) => used(c) === 4), 'full room')
    checkScores(players, initial)
    assert(players.every((c) => !c.table.play))
    send(guest, 'join', { code })
    await wait(() => guest.notices.length, 'reject fifth seat')
    assert(!guest.table)
    guest.send({ type: 'players' })
    const directory = await guest.wait((m) => m.type === 'players')
    assert.equal(directory.people.filter((s) => s[2] === '花灯雀舍').length, 4)
    assert(!JSON.stringify(directory).includes(String(code)))
    send(a, 'ready', { key, epoch, yes: true })
    await wait(() => a.notices.length === 2, 'stale roster')
    ready(a)
    ready(b)
    ready(c)
    await wait(() => a.table.seats.filter((s) => s.ready).length === 3, 'three ready')
    ready(c, false)
    await wait(() => !a.table.seats[2].ready, 'cancel ready')
    ready(d)
    await wait(() => a.table.seats[3].ready, 'waiting on third player')
    assert(!a.table.play)
    await delay(1150)
    ready(c)
    await wait(() => players.every((c) => c.table.play), 'initial deal')
    checkDeal(players, 1, initial)
    const p = a.table.play
    const count = Array(34).fill(0)
    for (const [i, c] of players.entries()) {
      const own = c.table.play
      assert.equal(c.table.self, i)
      assert.equal(own.tiles.length, p.turn === i ? 14 : 13)
      assert.equal(own.remaining, 69)
      assert.equal(own.draw !== null, p.turn === i)
      assert.deepEqual(own.hands, p.hands)
      for (const seat of own.hands)
        assert.deepEqual(Object.keys(seat).sort(), ['count', 'melds', 'riichi', 'river'])
      if (i !== p.turn) assert.equal(own.choices.length, 0)
      assert.equal(own.dead, undefined)
      assert.equal(own.live, undefined)
      for (const t of own.tiles) count[t < 34 ? t : 4 + (t - 34) * 9]++
    }
    assert(count.every((n) => n <= 4))
    const other = players[(p.turn + 1) % 4]
    const n = other.notices.length
    act(other, 0)
    await wait(() => other.notices.length > n, 'reject wrong turn')
    assert.match((await other.go({ type: 'gesture', kind: 'wave' })).error, /牌桌/)
    const dealer = players[p.turn]
    const initialTiles = dealer.table.play.tiles.slice()
    await dealer.close()
    await wait(() => other.table.seats[p.turn].away, 'offline')
    const back = (players[p.turn] = await open(dealer.token))
    assert.equal(back.welcome.inMahjong, true)
    assert.deepEqual(back.welcome.peers, [])
    await wait(() => back.table?.play, 'restore')
    assert.deepEqual(back.table.play.tiles, initialTiles)
    act(
      back,
      back.table.play.choices.findIndex((c) => c.kind === 'discard')
    )
    await wait(() => back.table.play.step !== p.step, 'discard')
    act(back, 0, p.step)
    await wait(() => back.notices.length, 'reject stale action')
    const lost = players[(p.turn + 2) % 4]
    send(lost, 'leave', { key })
    await lost.wait((m) => m.type === 'zone' && m.fromMahjong)
    send(lost, 'lobby')
    await wait(() => lost.lobby?.back === code, 'seat reserved')
    send(lost, 'return')
    await wait(
      () =>
        lost.frames.filter((f) => f.op === 'table').length &&
        players.every((c) => c.table.seats.every((s) => !s.away)),
      'return'
    )
    const { online, lostSeat, report: first } = await finish(players, back, true)
    const next = counters(back.table)
    assert(guest.frames.every((f) => f.op !== 'table'))
    async function rejoin(c, report, replacement) {
      send(c, 'join', { code })
      await wait(
        () => used(c) === 4 && online.every((p) => p.table.epoch === c.table.epoch),
        'full roster after hand'
      )
      assert.equal(c.table.self, lostSeat)
      const points = replacement ? report.points.with(lostSeat, endlessStake) : report.points
      checkScores([...online, c], points, report, replacement)
    }
    await rejoin(guest, first, true)
    await leave(guest)
    await wait(() => used(back) === 3, 'temporary guest left')
    checkScores([back], first.points.with(lostSeat, null), first)
    const returned = (players[lostSeat] = await open(players[lostSeat].token))
    await rejoin(returned, first, false)
    for (const c of players) ready(c)
    await wait(() => players.every((c) => c.table.number === 2 && c.table.play), 'same roster')
    checkDeal(players, 2, first.points, next)

    const { report: second } = await finish(players, back)
    await leave(returned)
    await wait(() => used(back) === 3, 'original player left')
    await rejoin(guest, second, true)
    await delay(180)
    for (const c of online) ready(c)
    await wait(() => guest.table.seats.filter((s) => s.ready).length === 3, 'new confirmation')
    assert.equal(guest.table.play, null)
    const replaced = [...online, guest]
    checkScores(replaced, second.points.with(lostSeat, endlessStake), second, true)
    ready(guest)
    await wait(() => replaced.every((c) => c.table.number === 3 && c.table.play), 'replacement deal')
    checkDeal(replaced, 3, initial)
    console.log(
      'OK mahjong: private deal, consent, invalid moves, takeover, reconnect, cumulative points and roster reset'
    )
  } finally {
    await Promise.all(all.map((c) => c.close().catch(() => {})))
  }
}
