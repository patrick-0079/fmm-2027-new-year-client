// Real authenticated WS clients and forced process exit. Loopback only.
import { readFileSync, statSync, existsSync } from 'node:fs'
import { lab, assert, elapsed, until, games, say, where, room, watch, pose, sleep } from './harness.mjs'
import { checkGallery } from '../arcade-gallery.mjs'

const f = await lab({ reservationSecs: 12, healthSecs: 3 })
const result = {}
const personal = { mahjong: 'tiles', doudizhu: 'cards', property: 'hand' }
const collect = (players, game) => players.map((p) => p.table.play[personal[game]])
async function stableJournal() {
  const db = f.db('.recovery.sqlite')
  try {
    await until(
      () => db.prepare('SELECT count(*) n FROM journal WHERE kind>=2 AND kind<=5').get().n === 4,
      'missing room image'
    )
    assert.equal(db.prepare('PRAGMA quick_check').get().quick_check, 'ok')
    assert.equal(db.prepare('SELECT count(*) n FROM journal WHERE kind=0').get().n >= 16, true)
    for (const { body } of db.prepare('SELECT body FROM journal').all()) {
      for (const secret of ['旅者', 'visibleHands', 'tiles', 'fixture', 'accounts', 'players']) {
        assert(!Buffer.from(body).includes(Buffer.from(secret)), 'plaintext in checkpoint')
      }
    }
  } finally {
    db.close()
  }
  for (const path of ['.recovery.sqlite', '.recovery.key', '.generation', '.guard.sock']) {
    assert.equal(statSync(f.file + path).mode & 0o077, 0)
  }
}
async function restoreAll() {
  for (let i = 0; i < 21; i++) f.add(i)
  await f.start()
  const clients = await Promise.all(Array.from({ length: 21 }, (_, i) => f.play(i)))
  const grouped = {
    mahjong: clients.slice(0, 4),
    doudizhu: clients.slice(4, 7),
    property: clients.slice(7, 11),
    snow: clients.slice(11, 13),
  }
  const [guest, viewer, disabled, cleared, loggedOut, replaced, watcher, unused] = clients.slice(13)
  pose(guest, 11)
  const saved = await guest.request({ type: 'find', category: 'secrets', id: 'choir' })
  assert(!saved.error)
  const reply = await guest.request({ type: 'rename', name: '月下云' })
  assert.equal(reply.name, '月下云')
  const newLogin = await f.login(18)
  assert.equal(await replaced.closed, 4001)
  const signOut = await f.api.post('logout', {}, loggedOut.token)
  assert(signOut.ok)
  await loggedOut.closed
  await until(() => f.logs().some((v) => v.event === 'service.metrics'), 'metrics started')
  await until(
    () => {
      const d = f.db('.recovery.sqlite')
      const ok =
        d.prepare('SELECT count(*) n FROM journal WHERE kind=1 AND stamp>=?').get(guest.welcome.at + 3500).n >
        0
      d.close()
      return ok
    },
    'world checkpoint',
    9000
  )
  const refs = {}
  for (const game of games)
    refs[game] = await room(game, grouped[game], {
      privateRoom: game === 'doudizhu',
      fill: game === 'snow',
      map: 'meadow',
    })
  await watch(viewer, refs.mahjong)
  await watch(watcher, refs.property)
  checkGallery(viewer.table)
  checkGallery(watcher.table)
  for (const g of ['mahjong', 'doudizhu', 'property']) {
    const people = grouped[g]
    const table = people[0].table
    const { step, turn } = table.play
    const meta = { key: table.key, hand: table.number, step }
    const intent =
      g === 'mahjong'
        ? { choice: people[turn].table.play.choices.findIndex((v) => v.kind === 'discard') }
        : g === 'property'
          ? { choice: 0 }
          : { value: 3 }
    say(people[turn], g, g === 'doudizhu' ? 'bid' : 'act', { ...meta, ...intent })
    await until(() => people.every((p) => p.table.play.step !== step), 'advance ' + g)
  }
  await stableJournal()
  const prior = Object.fromEntries(
    Object.entries(grouped).map(([g, players]) => [
      g,
      {
        hands: g === 'snow' ? [] : collect(players, g),
        at: players[0].table.at,
        step: players[0].table.play?.step,
        board: players[0].table.play?.motion?.dice,
        points: players[0].table.seats?.map((s) => s.points),
      },
    ])
  )
  const time = performance.now()
  await f.stop('SIGKILL')
  await Promise.all(clients.map((c) => c.closed))
  f.admin('disable', 15)
  f.admin('clear-progress', 16)
  result.restartToReadyMs = await f.start()
  for (const c of [disabled, cleared, loggedOut, replaced]) await f.rejected(c.session)
  await f.rejected(newLogin)
  const duplicate = await Promise.all(
    [0, 1].map(() => f.api.call('/api/login', { body: { resume: unused.session.resume } }))
  )
  assert.deepEqual(duplicate.map((r) => r.status).sort(), [200, 401])
  const back = await f.recover(guest.session)
  assert.equal(back.welcome.name, '月下云')
  assert(back.welcome.profile.collection.secrets.includes('choir'))
  assert.equal(back.welcome.returnTo?.pose?.x, 11)
  const audience = await f.recover(viewer.session)
  const auditor = await f.recover(watcher.session)
  for (const g of games) {
    // No exposed rooms until at least one valid player actually returns.
    const request = games.indexOf(g) + 1
    say(audience, 'arcade', 'list', { game: g, request })
    const list = await audience.wait((m) => where('arcade', 'list')(m) && m.request === request)
    assert(!list.rooms.length)
  }
  const final = {}
  for (const g of games) {
    const players = grouped[g]
    const host = await f.recover(players[0].session)
    const waiting = await host.wait((m) => m.type === 'service' && m.recovering)
    assert.equal(waiting.waiting, players.length - 1)
    assert.equal(host.table.key, refs[g].key)
    assert.equal(host.table.code, refs[g].code)
    const others = await Promise.all(players.slice(1).map((c) => f.recover(c.session)))
    const valid = (final[g] = [host, ...others])
    await host.wait((m) => m.type === 'service' && m.recovering === false)
    if (g === 'snow') {
      for (const c of valid) say(c, g, 'ready', { key: refs[g].key })
      await until(() => valid.every((c) => c.frame?.players?.length === 4), 'snow resume')
      assert.equal(host.table.players.filter((p) => p.bot).length, 2)
    } else {
      await until(() => valid.every((c) => c.table?.seats?.every((v) => v && !v.away)), 'table thaw ' + g)
      assert.deepEqual(collect(valid, g), prior[g].hands, 'private hand changed: ' + g)
      assert.equal(host.table.play.step, prior[g].step)
      assert.deepEqual(
        host.table.seats.map((s) => s.points),
        prior[g].points
      )
      assert.deepEqual(
        valid.map((v) => v.table.self),
        [...valid.keys()]
      )
      if (g === 'property') {
        assert.deepEqual(host.table.play.motion.dice, prior[g].board)
        assert(valid.every((c) => c.messages.some((m) => m.board?.tiles?.length === 56)))
      }
    }
  }
  result.allFourGameSeatsRestoredMs = elapsed(time)
  for (const c of clients) await f.rejected(c.session)
  assert.equal((await f.api.call('/api/me', { token: guest.token })).status, 401)
  say(auditor, 'arcade', 'enter', { ...refs.doudizhu, watch: true })
  await auditor.wait(where('arcade', 'notice'))
  await watch(auditor, refs.mahjong)
  checkGallery(auditor.table)
  await Promise.all(final.mahjong.map((c) => c.close()))
  await auditor.wait(where('arcade', 'left'))
  await auditor.wait(where('zone'))
  for (const c of f.clients) assert.equal(c.ws.readyState, 1)
  await until(() => {
    const s = f.guard('rooms')
    return s?.rooms?.mahjong?.rooms === 0 && s.rooms.recovery.pendingRooms === 0
  }, 'destroyed room and released spectators')
  const fresh = await f.play(16)
  assert.notEqual(fresh.welcome.epoch, cleared.welcome.epoch)
  result.cleanStopMs = await f.stop()
  await f.start()
  for (const c of [back, auditor, ...final.doudizhu, ...final.property, ...final.snow])
    await f.rejected(c.session)
  assert(!f.logs().some((e) => ['runtime.panic', 'archive.invalid_room'].includes(e.event)))
  assert(!f.hasTestSecret(JSON.stringify(f.logs())))
  assert(existsSync(f.file))
  console.log(
    'OK four-game journal, seats, scores, privacy, reset, expiry, identity, no replay, clean stop',
    JSON.stringify(result)
  )
}
try {
  await restoreAll()
} finally {
  await f.clean()
}
