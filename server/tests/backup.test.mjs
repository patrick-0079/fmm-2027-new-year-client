import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { copyFile, mkdtempDisposable, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { saveBackup } from '../src/backup.mjs'
import { start } from '../src/index.mjs'
import { joinGame, identity, next, origin, hostess, provision } from './fixture.mjs'

async function withGame(dbPath, run) {
  const server = await start({ port: 0, dbPath })
  try {
    return await run(origin(server.port))
  } finally {
    await server.close()
  }
}

async function command(ws, action, key = randomUUID()) {
  const pending = next(ws, 'result', (msg) => msg.key === key)
  ws.send(JSON.stringify({ ...action, key }))
  const result = await pending
  assert.equal(result.ok, true, result.error)
  return result.stock
}

test('online backup restores login, appearance, inventory and receipts independently of the live save', async (t) => {
  const tmp = await mkdtempDisposable(join(tmpdir(), 'fmm-backup-'))
  t.after(() => tmp.remove())
  const live = join(tmp.path, 'live.sqlite')
  const output = join(tmp.path, 'backups')
  const restored = join(tmp.path, 'restored.sqlite')
  const user = hostess(),
    visitor = identity(1)
  await provision(live, visitor, user)
  const fire = { type: 'use', item: 'sakura' }
  const key = randomUUID()
  const { backup, look, before, after } = await withGame(live, async (base) => {
    // Use the second appearance so silently reverting to the first one is detectable.
    const first = await joinGame(base, visitor)
    const { ws, welcome } = await joinGame(base, user)
    const { look } = welcome.players.find((p) => p.id === welcome.id)
    assert.notEqual(look, first.welcome.players[0].look)
    await command(ws, { type: 'dress', suit: 'bunny' })
    const before = await command(ws, fire, key)
    assert.equal(before.sakura, 79)
    const backup = await saveBackup(live, output)
    assert.equal(dirname(backup), output)
    await sleep(400)
    await command(ws, { type: 'dress', suit: 'ember' })
    await sleep(550) // Wait for the game's 500 ms use cooldown.
    const after = await command(ws, fire)
    assert.equal(after.sakura, 78)
    return { backup, look, before, after }
  })

  // Only the finished file should be needed, with no accompanying WAL or shared memory file.
  await copyFile(backup, restored)
  async function verify(base, suit, stock) {
    const { nickname } = user
    const { ws, welcome } = await joinGame(base, user)
    const me = welcome.players.find((p) => p.id === welcome.id)
    assert.equal(welcome.first, false)
    assert.equal(me.nickname, nickname)
    assert.equal(me.look, look)
    assert.equal(me.suit, suit)
    assert.deepEqual(welcome.stock, stock)
    assert.deepEqual(await command(ws, fire, key), stock)
    return ws
  }
  await withGame(restored, async (base) => {
    const ws = await verify(base, 'bunny', before)
    await command(ws, { type: 'dress', suit: 'forest' })
  })
  await withGame(live, (base) => verify(base, 'ember', after))
})

test('backup refuses missing and corrupt databases without creating a new source', async (t) => {
  const tmp = await mkdtempDisposable(join(tmpdir(), 'fmm-invalid-backup-'))
  t.after(() => tmp.remove())
  const source = join(tmp.path, 'missing.sqlite')
  const output = join(tmp.path, 'backups')
  await assert.rejects(saveBackup(source, output))
  await assert.rejects(stat(source), { code: 'ENOENT' })
  await writeFile(source, 'Not an SQLite database')
  await assert.rejects(saveBackup(source, output))
})
