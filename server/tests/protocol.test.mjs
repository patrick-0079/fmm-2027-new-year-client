import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Festival } from '../.engine/src/rules.ts'
import { start } from '../src/index.mjs'
import { openDatabase } from '../src/database.mjs'
import { store } from '../src/store.mjs'
import {
  api,
  login,
  joinGame,
  connect,
  identity,
  next,
  origin,
  socket,
  hostess,
  fixture,
  provision,
} from './fixture.mjs'

const gift = {
  sakura: 8,
  comet: 8,
  fountain: 6,
  crackers: 6,
  sparkler: 12,
  willow: 4,
  frost: 4,
  peony: 4,
  rosette: 3,
  thunder: 3,
  wheel: 2,
}
const self = (welcome) => welcome.players.find((p) => p.id === welcome.id)
const closing = (ws) => once(ws, 'close', { signal: AbortSignal.timeout(5000) })
const send = (ws, message) => ws.send(JSON.stringify(message))
const accounts = [hostess(), identity(1), identity(2), identity(3), identity(4)]
const generous = Object.fromEntries(Object.entries(gift).map(([id, n]) => [id, n * 10]))
async function run(check, dbPath) {
  const server = dbPath ? await start({ port: 0, dbPath }) : await fixture(accounts)
  try {
    await check(origin(server.port), server.dbPath)
  } finally {
    await server.close()
  }
}

test('legacy finite inventories keep their spent items and only gain the new fireworks once', async () => {
  const tmp = await mkdtempDisposable(join(tmpdir(), 'fmm-upgrade-'))
  const path = join(tmp.path, 'game.sqlite')
  try {
    await provision(path, ...accounts.slice(0, 2))
    const editor = openDatabase(path, 'admin')
    const rows = editor.prepare('SELECT id,account,initial_suit FROM accounts ORDER BY id').all()
    const spent = { sakura: 0, comet: 2, fountain: 4, crackers: 0, sparkler: 11 }
    try {
      for (const row of rows)
        editor
          .prepare('INSERT INTO players VALUES(?,?,?)')
          .run(row.id, row.initial_suit, JSON.stringify(spent))
    } finally {
      editor.close()
    }
    const db = store(path)
    try {
      for (const row of rows) {
        const p = db.enter(row.id)
        assert.equal(p.first, false)
        assert.deepEqual(p.stock, { ...(row.account === accounts[0].account ? generous : gift), ...spent })
        assert.equal(p.suit, row.initial_suit)
        db.save([
          {
            ...p,
            key: randomUUID(),
            action: 'use:willow',
            stock: { ...p.stock, willow: p.stock.willow - 1 },
            permanent: true,
          },
        ])
      }
    } finally {
      db.close()
    }
    const reopened = store(path)
    try {
      for (const row of rows) {
        const p = reopened.enter(row.id)
        assert.equal(p.stock.willow, row.account === accounts[0].account ? 39 : 3)
        assert.equal(p.stock.sakura, 0)
      }
    } finally {
      reopened.close()
    }
  } finally {
    await tmp.remove()
  }
})

test('login-only public access, protected assets and upgrades, one use tickets and revocation', () =>
  run(async (base) => {
    const user = accounts[1]
    const get = (path, cookie = '') => fetch(base + path, { headers: { cookie } })
    const landing = await get('/login')
    assert.equal(landing.status, 200)
    const solo = await landing.text()
    assert.match(solo, /进入联机模式/)
    assert.ok(
      !solo.includes('/api/ticket') && !solo.includes('new WebSocket(') && !solo.includes('id="auth"')
    )
    const page = await get('/login?mode=online')
    assert.equal(page.status, 200)
    const content = await page.text()
    assert.ok(content.includes('id="auth"'))
    assert.ok(!content.includes('src="/assets/'))
    assert.ok(!content.includes('id="world"'))
    const { cookie } = await login(base, user)
    assert.equal(await (await get('/', cookie)).text(), solo)
    const index = await get('/index.html', cookie)
    assert.equal(index.status, 200)
    const html = await index.text()
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1])
    assert.ok(assets.length >= 2)
    for (const path of [
      '/',
      '/index.html',
      '/login.html',
      '/landing.html',
      '/index.html?from=solo',
      '/src/account.mjs',
      '/data/game.sqlite',
      '/api/me',
      '/ws',
      '/missing',
      ...assets,
    ]) {
      assert.equal((await get(path)).status, 401, path)
      assert.equal((await get(path, 'fmm_local=' + 'a'.repeat(64))).status, 401, path)
    }
    for (const path of assets) {
      const response = await get(path, cookie)
      assert.equal(response.status, 200)
      assert.match(response.headers.get('cache-control'), /no-store/)
    }
    const foreign = 'http://127.0.0.1:1'
    await api(base, 'register', user, '', 401)
    await api(base, 'register', user, cookie, 404)
    await api(base, 'login', user, '', 400)
    await api(base, 'ticket', {}, cookie, 403, foreign)
    for (const path of ['ticket', 'logout']) await api(base, path, {}, '', 401)
    for (const [session, from] of [
      ['', base],
      [cookie, foreign],
    ]) {
      const ws = socket(base, session, from)
      await assert.rejects(once(ws, 'open'), /Unexpected server response: (401|403)/)
    }
    const { ticket, view } = (await api(base, 'ticket', {}, cookie)).data
    assert.equal(typeof view, 'string')
    const other = await login(base, accounts[2])
    await connect(base, other.cookie, ticket, 4001)
    const first = await connect(base, cookie, ticket)
    await connect(base, cookie, ticket, 4001)
    const [[replaced], renewed] = await Promise.all([closing(first.ws), login(base, user)])
    assert.equal(replaced, 4001)
    assert.notEqual(renewed.cookie, cookie)
    for (const path of ['ticket', 'logout']) await api(base, path, { view }, renewed.cookie, 401)
    await api(base, 'me', undefined, renewed.cookie)
    await api(base, 'me', undefined, cookie, 401)
    assert.equal((await get(assets[0], cookie)).status, 401)
    const second = await connect(base, renewed.cookie)
    assert.equal(second.welcome.first, false)
    const [[loggedOut]] = await Promise.all([closing(second.ws), api(base, 'logout', {}, renewed.cookie)])
    assert.equal(loggedOut, 4001)
    await api(base, 'ticket', {}, renewed.cookie, 401)
  }))

test('two players see movement, outfits and effects, with separate private inventories', () =>
  run(async (base) => {
    const a = await joinGame(base, accounts[0])
    const [joinMsg, b] = await Promise.all([next(a.ws, 'join'), joinGame(base, accounts[2])])
    const me = self(a.welcome)
    assert.equal(me.nickname, '芙芙')
    assert.deepEqual(a.welcome.stock, generous)
    assert.equal(a.welcome.wardrobe.length, 7)
    assert.ok(a.welcome.wardrobe.includes('tide'))
    assert.deepEqual(b.welcome.wardrobe, [self(b.welcome).suit])
    assert.deepEqual(b.welcome.stock, gift)
    assert.notEqual(me.look, self(b.welcome).look)
    assert.equal(joinMsg.player.id, b.welcome.id)
    assert.equal(b.welcome.players.length, 2)
    for (const p of b.welcome.players) {
      assert.ok(Number.isInteger(p.look) && p.look >= 0 && p.look < 768)
      for (const field of ['stock', 'account', 'password', 'wardrobe', 'salt', 'revision'])
        assert.ok(!(field in p))
    }
    const suit = me.suit === 'bunny' ? 'forest' : 'bunny'
    const changed = next(b.ws, 'dress')
    const accepted = next(a.ws, 'result')
    send(a.ws, { type: 'dress', key: randomUUID(), suit })
    const [outfit, result] = await Promise.all([changed, accepted])
    assert.equal(result.ok, true)
    assert.equal(outfit.id, me.id)
    assert.equal(outfit.suit, suit)

    const effects = []
    b.ws.on('message', (data, binary) => {
      if (binary) return
      const msg = JSON.parse(data)
      if (msg.type === 'effect' || msg.type === 'result') effects.push(msg)
    })
    const fire = { type: 'use', key: randomUUID(), item: 'sakura' }
    const seen = next(b.ws, 'effect')
    const fired = next(a.ws, 'result')
    send(a.ws, fire)
    const [effect, used] = await Promise.all([seen, fired])
    assert.equal(effect.id, me.id)
    assert.equal(effect.item, 'sakura')
    assert.deepEqual(used.stock, { ...generous, sakura: 79 })
    const retried = next(a.ws, 'result')
    send(a.ws, fire)
    assert.deepEqual(await retried, used)

    // Parse the wire format on the receiving client, independently of the game's decoder.
    const moved = next(b.ws, 'snapshot', (packet) => {
      for (let offset = 8; offset < packet.length; offset += 10)
        if (
          (packet.readUInt16LE(offset) & 1023) === me.id &&
          packet.readInt16LE(offset + 4) / 100 < me.z - 0.01
        )
          return true
      return false
    })
    send(a.ws, { type: 'pose', x: me.x, y: me.y, z: me.z - 0.4, yaw: 0, crouching: false, grounded: true })
    assert.ok(Math.abs((await moved).readDoubleLE(0) - Date.now()) < 5000)
    assert.deepEqual(effects, [effect])
    const peerStock = next(b.ws, 'result')
    send(b.ws, { type: 'use', item: 'sakura', key: randomUUID() })
    assert.deepEqual((await peerStock).stock, { ...gift, sakura: 7 })

    // A real New Year takes precedence over rehearsal.
    const festival = new Festival()
    if (!festival.isLive(Date.now()) && !festival.isLive(Date.now() + 5000)) {
      const announced = next(b.ws, 'show')
      send(a.ws, { type: 'show', key: randomUUID() })
      const { showAt } = await announced
      assert.ok(Number.isFinite(showAt) && showAt > Date.now())
    }
    const gone = next(b.ws, 'leave')
    a.ws.close()
    assert.equal((await gone).id, me.id)
  }))

test('invalid requests and reused command IDs cannot change inventory', () =>
  run(async (base) => {
    const { ws, welcome } = await joinGame(base, accounts[3])
    const key = randomUUID()
    const valid = next(ws, 'result')
    send(ws, { type: 'dress', suit: self(welcome).suit, key })
    assert.equal((await valid).ok, true)
    for (const command of [
      { type: 'use', item: 'sakura', key },
      { type: 'use', item: 'invalid', key: randomUUID() },
      { type: 'dress', suit: 'tide', key: randomUUID() },
    ]) {
      const reply = next(ws, 'result')
      send(ws, command)
      const result = await reply
      assert.equal(result.ok, false)
      assert.deepEqual(result.stock, gift)
    }
    const rejected = next(ws, 'error')
    send(ws, { type: 'pose', x: 9999, y: 0, z: 0, yaw: 0, crouching: false, grounded: true })
    assert.ok((await rejected).error)
    const frame = await next(ws, 'snapshot', (packet) => packet.length === 18)
    assert.equal(frame.readInt16LE(10) / 100, self(welcome).x)
    assert.equal(frame.readInt16LE(12) / 100, self(welcome).z)
  }))

test('back-to-back retries commit one item and publish one effect', () =>
  run(async (base) => {
    const { ws } = await joinGame(base, accounts[4])
    const command = { type: 'use', item: 'sakura', key: randomUUID() }
    const replies = []
    let effects = 0
    ws.on('message', (data, binary) => {
      if (!binary && JSON.parse(data).type === 'effect') effects++
    })
    const finished = next(ws, 'result', (msg) => replies.push(msg) === 3)
    for (let i = 0; i < 3; i++) send(ws, command)
    await finished
    await next(ws, 'snapshot')
    assert.equal(effects, 1)
    for (const result of replies) {
      assert.equal(result.ok, true)
      assert.equal(result.key, command.key)
      assert.deepEqual(result.stock, { ...gift, sakura: 7 })
    }
  }))

test('reconnect and SQLite restart preserve first grant, look, outfit and spent item', async () => {
  const directory = await mkdtempDisposable(join(tmpdir(), 'fmm-protocol-'))
  const dbPath = join(directory.path, 'test.sqlite')
  const user = hostess()
  await provision(dbPath, user)
  const fire = { type: 'use', item: 'sakura', key: randomUUID() }
  let look, suit
  async function verify(player) {
    assert.equal(player.welcome.first, false)
    assert.equal(self(player.welcome).look, look)
    assert.equal(self(player.welcome).suit, suit)
    assert.deepEqual(player.welcome.stock, { ...generous, sakura: 79 })
    const retry = next(player.ws, 'result')
    send(player.ws, fire)
    const result = await retry
    assert.equal(result.ok, true)
    assert.deepEqual(result.stock, player.welcome.stock)
  }
  try {
    await run(async (base) => {
      const { ws, welcome, cookie } = await joinGame(base, user)
      assert.equal(welcome.first, true)
      assert.deepEqual(welcome.stock, generous)
      look = self(welcome).look
      suit = self(welcome).suit === 'ember' ? 'bunny' : 'ember'
      const dressed = next(ws, 'result')
      send(ws, { type: 'dress', key: randomUUID(), suit })
      assert.equal((await dressed).ok, true)
      const used = next(ws, 'result')
      send(ws, fire)
      assert.equal((await used).ok, true)
      const closed = closing(ws)
      ws.terminate()
      await closed
      await verify(await connect(base, cookie))
    }, dbPath)
    await run(async (base) => {
      await verify(await joinGame(base, user))
    }, dbPath)
  } finally {
    await directory.remove()
  }
})
