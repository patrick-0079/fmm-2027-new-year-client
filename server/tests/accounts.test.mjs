import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempDisposable, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { openDatabase, fufu, signature } from '../src/database.mjs'
import { store } from '../src/store.mjs'
import { manage } from '../src/account.mjs'
import { loginProof } from '../shared/channel.ts'
import { fixture, login, identity, hostess, api, connect, next } from './fixture.mjs'

const cliPath = fileURLToPath(new URL('../src/account.mjs', import.meta.url))
async function file(t) {
  const temp = await mkdtempDisposable(join(tmpdir(), 'test-account-'))
  t.after(() => temp.remove())
  return join(temp.path, 'game.sqlite')
}
const run = (dbPath, args, input, extra = {}) =>
  spawnSync(process.execPath, [cliPath, ...args], {
    input,
    encoding: 'utf8',
    timeout: 6000,
    env: { ...process.env, FMM_DB: dbPath, ...extra },
  })

test('only the CLI provisions users, preserves ownership and protects the reserved character', async (t) => {
  const dbPath = await file(t)
  const password = randomUUID()
  const result = run(dbPath, ['add', 'Snow_123', '白雪', '--password-stdin'], password + '\n')
  assert.equal(result.status, 0, result.stderr)
  assert.ok(!result.stdout.includes(password))
  assert.equal(run(dbPath, ['add', 'snow_123', '白兔']).status, 1)
  assert.equal(run(dbPath, ['add', 'snow_124', '白雪']).status, 1)
  assert.equal(run(dbPath, ['add', 'actor', '芙芙']).status, 1)
  assert.equal(run(dbPath, ['add', fufu, '替身']).status, 1)
  assert.equal(run(dbPath, ['add', 'actor', '别名', '--password-stdin'], 'short').status, 1)
  const created = run(dbPath, ['add', fufu])
  assert.equal(created.status, 0, created.stderr)
  const generated = created.stdout.match(/登录密码 ([\w-]{24})/)?.[1]
  assert.ok(generated)
  const listing = run(dbPath, ['list'])
  assert.ok(listing.stdout.includes('芙芙') && !listing.stdout.includes(generated))
  const db = store(dbPath)
  try {
    async function verify(account, password) {
      const client = await loginProof(account, password)
      const state = db.challenge(client.request.user, client.request.request)
      return state.finish(client.finish(state.loginResponse))
    }
    const owner = await verify('snow_123', password)
    const ordinary = db.enter(owner.owner)
    const special = db.enter((await verify(fufu, generated)).owner)
    assert.notEqual(ordinary.look, signature)
    assert.equal(special.look, signature)
    assert.equal(ordinary.wardrobe.length, 1)
    assert.equal(special.wardrobe.length, 7)
  } finally {
    db.close()
  }
  const archive = await readFile(dbPath)
  assert.ok(!archive.includes(password) && !archive.includes(generated))
  const game = openDatabase(dbPath)
  try {
    for (const sql of [
      'UPDATE accounts SET enabled=0',
      'DELETE FROM accounts',
      'INSERT INTO accounts DEFAULT VALUES',
      'DROP TABLE accounts',
    ]) {
      assert.throws(() => game.exec(sql), /authorized|denied/)
    }
  } finally {
    game.close()
  }
})

test('a custom host is pinned in SQLite and survives a legacy archive restore', async (t) => {
  const path = await file(t)
  const env = { FMM_HOST_ACCOUNT: 'Private_Host' }
  assert.equal(run(path, ['list'], undefined, { FMM_HOST_ACCOUNT: "quote'" }).status, 1)
  assert.equal(run(path, ['list'], undefined, env).status, 0)
  assert.equal(run(path, ['add', 'private_host', '其他人']).status, 1)
  assert.equal(run(path, ['add', 'new_visitor', '芙芙']).status, 1)
  const created = run(path, ['add', 'private_host'])
  assert.equal(created.status, 0, created.stderr)
  const db = openDatabase(path, 'admin')
  const id = db.prepare('SELECT id FROM accounts WHERE look=?').get(signature).id
  assert.equal(db.prepare('SELECT host_account FROM auth_state').get().host_account, 'private_host')
  db.exec('ALTER TABLE auth_state DROP COLUMN host_account')
  db.close()
  assert.equal(run(path, ['disable', 'private_host']).status, 0)
  assert.equal(run(path, ['add', 'new_host'], undefined, { FMM_HOST_ACCOUNT: 'new_host' }).status, 1)
  assert.equal(run(path, ['enable', 'private_host']).status, 0)
  const game = store(path)
  try {
    const player = game.enter(id)
    assert.equal(player.wardrobe.length, 7)
    assert.equal(
      Object.values(player.stock).reduce((a, b) => a + b),
      600
    )
  } finally {
    game.close()
  }
})

test('legacy self-signup DB is rejected without modifying the original', async (t) => {
  const path = await file(t)
  const old = new DatabaseSync(path)
  old.exec("CREATE TABLE accounts(account TEXT); INSERT INTO accounts VALUES('old_demo_user')")
  old.close()
  const before = await readFile(path)
  assert.throws(() => openDatabase(path), /不能使用/)
  assert.deepEqual(await readFile(path), before)
})

test('password reset and disable revoke active users and held tickets without resetting stock', async (t) => {
  const user = identity(8)
  const server = await fixture([user])
  const admin = openDatabase(server.dbPath, 'admin')
  t.after(async () => {
    admin.close()
    await server.close()
  })
  const { base } = server
  const { cookie } = await login(base, user)
  const { ws, welcome } = await connect(base, cookie)
  const result = next(ws, 'result')
  ws.send(JSON.stringify({ type: 'use', item: 'sakura', key: randomUUID() }))
  assert.equal((await result).stock.sakura, 7)
  await api(base, 'ticket', {}, cookie)
  const disconnected = once(ws, 'close', { signal: AbortSignal.timeout(5000) })
  const nextUser = await manage(admin, 'reset', { account: user.account })
  await api(base, 'ticket', {}, cookie, 401)
  await assert.rejects(login(base, user), /账号或密码错误/)
  assert.equal((await disconnected)[0], 4001)
  const second = await login(base, nextUser)
  const joined = await connect(base, second.cookie)
  assert.equal(joined.welcome.id, welcome.id)
  assert.equal(joined.welcome.stock.sakura, 7)
  const left = once(joined.ws, 'close', { signal: AbortSignal.timeout(5000) })
  await manage(admin, 'disable', user)
  // No further request is allowed between disabling the account and the sweep.
  const forbidden = randomUUID()
  joined.ws.send(JSON.stringify({ type: 'use', item: 'sakura', key: forbidden }))
  assert.equal((await left)[0], 4001)
  assert.equal(admin.prepare('SELECT key FROM receipts WHERE key=?').get(forbidden), undefined)
  assert.equal(
    JSON.parse(admin.prepare('SELECT stock FROM players WHERE id=?').get(welcome.id).stock).sakura,
    7
  )
  await assert.rejects(login(base, nextUser), /账号或密码错误/)
  await manage(admin, 'enable', user)
  await api(base, 'me', undefined, second.cookie, 401)
  await login(base, nextUser)
})

test('an ordinary player cannot request special clothes or grants through login or gameplay', async (t) => {
  const user = identity(45)
  const server = await fixture([user, hostess()])
  t.after(() => server.close())
  const { base } = server
  await api(base, 'login', { ...user, role: 'fufu' }, '', 400)
  const { cookie } = await login(base, user)
  const { ws, welcome } = await connect(base, cookie)
  const result = next(ws, 'result')
  ws.send(
    JSON.stringify({
      type: 'dress',
      suit: 'tide',
      key: randomUUID(),
      account: fufu,
      nickname: '芙芙',
      wardrobe: ['tide'],
      stock: { sakura: 999 },
    })
  )
  const denied = await result
  assert.equal(denied.ok, false)
  assert.deepEqual(denied.stock, welcome.stock)
  const again = await connect(base, cookie)
  assert.deepEqual(again.welcome.stock, welcome.stock)
  assert.deepEqual(again.welcome.wardrobe, welcome.wardrobe)
  assert.equal(again.welcome.players[0].nickname, user.nickname)
})

test('login throttling and unknown-user messages do not expose account existence', async (t) => {
  const user = identity(3)
  const server = await fixture([user])
  t.after(() => server.close())
  const { base } = server
  const wrong = { account: user.account, password: randomUUID() }
  for (const u of [wrong, identity(13)]) await assert.rejects(login(base, u), /账号或密码错误/)
  for (let i = 1; i < 8; i++) await assert.rejects(login(base, wrong), /账号或密码错误/)
  await api(base, 'login', (await loginProof(user.account, user.password)).request, '', 429)
})

test('a login proof is consumed once and never restores an old web session', async (t) => {
  const user = identity(12)
  const server = await fixture([user])
  t.after(() => server.close())
  const { base } = server,
    client = await loginProof(user.account, user.password)
  const { data } = await api(base, 'login', client.request)
  const payload = { challenge: data.challenge, proof: client.finish(data.response) }
  const { cookie } = await api(base, 'login', payload)
  await api(base, 'login', payload, '', 401)
  await api(base, 'me', undefined, cookie)
})
