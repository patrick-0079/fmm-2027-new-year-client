import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { manage } from '../src/account.mjs'
import { openDatabase, signature, standard } from '../src/database.mjs'
import { saveBackup } from '../src/backup.mjs'
import { store } from '../src/store.mjs'
import { start } from '../src/index.mjs'
import { api, login, connect, identity, hostess, fixture, joinGame, next, origin } from './fixture.mjs'

function request(ws, nickname, extra = {}, type = 'renamed') {
  const reply = next(ws, type, (msg) => type !== 'renamed' || msg.nickname === nickname.trim())
  ws.send(JSON.stringify({ type: 'rename', key: randomUUID(), nickname, ...extra }))
  return reply
}
const me = (w) => w.players.find((p) => p.id === w.id)
const current = (base, cookie) => api(base, 'me', undefined, cookie).then((r) => r.data.nickname)

test('an authenticated player updates only their own display name, including session, reconnect and backup', async (t) => {
  const users = [hostess(), { ...identity(1), account: '7'.repeat(9) }, identity(2)]
  const server = await fixture(users)
  const admin = openDatabase(server.dbPath, 'admin')
  t.after(async () => {
    admin.close()
    await server.close()
  })
  const credentials = () => admin.prepare('SELECT * FROM accounts ORDER BY id').all()
  const before = credentials()
  const { base } = server
  const a = await joinGame(base, users[0])
  const { cookie } = await login(base, users[1])
  const b = await connect(base, cookie)
  const mine = me(b.welcome)
  const event = next(a.ws, 'renamed')
  const nickname = '云朵2027'
  const received = await request(b.ws, '  ' + nickname + '  ')
  assert.deepEqual(received, { type: 'renamed', id: b.welcome.id, nickname })
  assert.deepEqual(await event, received)
  assert.equal(await current(base, cookie), nickname)
  const c = await joinGame(base, users[2])
  assert.equal(c.welcome.players.find((p) => p.id === mine.id).nickname, nickname)
  assert.ok(!JSON.stringify(c.welcome).includes(users[1].account))
  const resume = await connect(base, cookie)
  assert.deepEqual(me(resume.welcome), { ...mine, nickname })
  assert.deepEqual(resume.welcome.stock, b.welcome.stock)
  assert.deepEqual(resume.welcome.wardrobe, b.welcome.wardrobe)
  assert.equal(resume.welcome.first, false)
  await assert.rejects(manage(admin, 'add', { ...identity(3), nickname }), /已存在/)
  assert.deepEqual(credentials(), before)
  const temp = await mkdtempDisposable(join(tmpdir(), 'test-profile-'))
  t.after(() => temp.remove())
  const backup = await saveBackup(server.dbPath, temp.path)
  const restored = await start({ dbPath: backup, port: 0 })
  try {
    const player = await joinGame(origin(restored.port), users[1])
    assert.equal(me(player.welcome).nickname, nickname)
    assert.equal(me(player.welcome).look, mine.look)
    assert.equal(me(player.welcome).suit, mine.suit)
    assert.equal(player.welcome.first, false)
  } finally {
    await restored.close()
  }
})

test('display names reject impersonation, contact numbers, markup and requests for other accounts', async (t) => {
  const users = [hostess(), identity(11), identity(12)]
  const server = await fixture(users)
  t.after(() => server.close())
  const a = await joinGame(server.base, users[0])
  const b = await joinGame(server.base, users[1])
  const c = await joinGame(server.base, users[2])
  await request(a.ws, '小花')
  assert.equal((await request(c.ws, 'Frost')).nickname, 'Frost')
  for (const name of [
    '芙芙',
    '小花',
    'fRoSt',
    '',
    '令'.repeat(13),
    '7'.repeat(9),
    '<b>',
    '云 朵',
    '雪\u200b花',
    null,
  ]) {
    const r = await request(b.ws, name, {}, 'renameError')
    assert.ok(r.error)
  }
  assert.match(
    (await request(b.ws, '星光', { id: a.welcome.id, account: users[0].account }, 'renameError')).error,
    /格式/
  )
  assert.match((await request(b.ws, '星光', {}, 'renameError')).error, /频繁/)
  assert.equal((await request(a.ws, '芙芙')).nickname, '芙芙')
  const admin = openDatabase(server.dbPath, 'admin')
  try {
    const read = admin.prepare('SELECT nickname FROM player_profiles WHERE player=?')
    assert.equal(read.get(a.welcome.id).nickname, '芙芙')
    assert.equal(read.get(b.welcome.id).nickname, users[1].nickname)
    assert.equal(read.get(c.welcome.id).nickname, 'Frost')
  } finally {
    admin.close()
  }
})

test('first entry assigns a distinct permanent look, login and full rooms do not consume one', async (t) => {
  const guests = [identity(21), identity(22), identity(23)]
  const server = await fixture([...guests, hostess()], 1)
  const db = openDatabase(server.dbPath)
  t.after(async () => {
    db.close()
    await server.close()
  })
  const count = () => db.prepare('SELECT count(*) AS n FROM player_profiles').get().n
  const { cookie } = await login(server.base, guests[0])
  assert.equal(count(), 0)
  const first = await connect(server.base, cookie)
  assert.equal(count(), 1)
  const second = await login(server.base, guests[1])
  await connect(server.base, second.cookie, undefined, 4003)
  assert.equal(count(), 1)
  assert.throws(() => db.exec('UPDATE player_profiles SET look=0'), /authorized|denied/)
  assert.throws(() => db.exec("UPDATE accounts SET nickname='任意'"), /authorized|denied/)
  const game = store(server.dbPath)
  try {
    const one = game.enter(first.welcome.id)
    assert.equal(one.look, me(first.welcome).look)
    assert.equal(one.suit, me(first.welcome).suit)
    assert.equal(one.first, false)
    const list = [one, game.enter(2), game.enter(3)]
    assert.equal(new Set(list.map((p) => p.look)).size, 3)
    for (const p of list) {
      assert.notEqual(p.look, signature)
      assert.ok(standard.includes(p.suit))
      assert.deepEqual(p.wardrobe, [p.suit])
    }
    const special = game.enter(4)
    assert.equal(special.look, signature)
    assert.equal(special.suit, 'berry')
    assert.equal(special.wardrobe.length, 7)
    assert.equal(count(), 4)
  } finally {
    game.close()
  }
})
