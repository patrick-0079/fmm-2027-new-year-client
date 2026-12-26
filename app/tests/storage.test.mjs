import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accountVault, serverList } from '../storage.ts'

function memory() {
  const rows = new Map()
  return {
    rows,
    async read(id) {
      return rows.get(id)
    },
    async write(row) {
      rows.set(row.id, row)
    },
    async list(prefix) {
      return [...rows.values()].filter((row) => row.id.startsWith(prefix))
    },
    async drop(prefix) {
      for (const id of rows.keys()) if (id.startsWith(prefix)) rows.delete(id)
    },
  }
}
const first = 'https://first.invalid'
const second = 'https://second.invalid'

test('an unreadable list cannot leak stored text or cause a partial removal', async () => {
  const vault = accountVault(undefined, memory())
  await (
    await vault.select(first).prepare('guest', 'opaque')
  )()
  let saved = '[{"label":"broken'
  const list = serverList({ getItem: () => saved, setItem: (_, v) => (saved = v) }, vault)
  await assert.rejects(list.put({ origin: second }), { message: '无法读取服务器列表，请返回启动页重试。' })
  await assert.rejects(list.remove(first), /无法读取服务器列表/)
  assert.equal(saved, '[{"label":"broken')
  assert.deepEqual(await vault.names(first), ['guest'])
})

test('save after welcome only, canonical selection, distinct identities and deletion', async () => {
  const db = memory(),
    vault = accountVault(undefined, db)
  const a = vault.select(first)
  const commit = await a.prepare('Guest_A', 'synthetic-value')
  assert.equal(db.rows.size, 0)
  await commit()
  await a.prepare('Guest_A', 'rejected')
  assert.deepEqual(await (await vault.select(first + '/', 'guest_a').read()).open(), {
    user: 'Guest_A',
    secret: 'synthetic-value',
  })
  assert.equal(await vault.select(second, 'Guest_A').read(), undefined)
  await (
    await vault.select(first).prepare('Guest_B', 'another')
  )()
  await (
    await vault.select(second).prepare('Guest_A', 'separate')
  )()
  assert.deepEqual(await vault.names(first), ['Guest_A', 'Guest_B'])
  const row = [...db.rows.values()][0]
  assert(!row.label.key.extractable)
  assert(!row.password.key.extractable)
  assert(!JSON.stringify([...db.rows]).includes('Guest_A'))
  await a.forget()
  assert.deepEqual(await vault.names(first), ['Guest_B'])
  await vault.remove(first)
  assert.deepEqual(await vault.names(first), [])
  assert.deepEqual(await vault.names(second), ['Guest_A'])
})

test('device records cannot cross origins and an unavailable system key fails closed', async () => {
  const db = memory(),
    values = []
  const port = {
    async request({ action, value }) {
      if (action === 'protect') {
        values.push(value)
        return String(values.length)
      }
      return values[Number(value) - 1]
    },
  }
  const vault = accountVault(port, db)
  for (const origin of [first, second]) await (await vault.select(origin).prepare('guest', 'private'))()
  const [a, b] = db.rows.values()
  assert(!JSON.stringify([...db.rows]).includes('private'))
  b.password = a.password
  await assert.rejects((await vault.select(second, 'guest').read()).open())
  await assert.rejects((await accountVault(undefined, db).select(first, 'guest').read()).open())
  const failing = accountVault(
    {
      request: async () => {
        throw Error('locked')
      },
    },
    db
  )
  await assert.rejects(failing.select(first).prepare('guest', 'private'))
  assert.equal(db.rows.size, 2)
})

test('native saves and removals require a committed record, including when replacing a login', async () => {
  const db = memory()
  let n = 0
  const port = { request: async () => String(++n) }
  const vault = accountVault(port, db)
  const select = vault.select(first)
  const write = db.write
  db.write = async () => {}
  await assert.rejects(await select.prepare('guest', 'first'), /未能确认/)
  assert.equal(await select.read(), undefined)
  db.write = write
  await (
    await select.prepare('guest', 'first')
  )()
  assert.equal(db.rows.size, 1)
  const old = [...db.rows.values()][0]
  db.write = async (row) => write({ ...row, password: old.password })
  await assert.rejects(await select.prepare('guest', 'second'), /未能确认/)
  db.write = write
  await (
    await select.prepare('guest', 'second')
  )()
  const drop = db.drop
  db.drop = async () => {}
  await assert.rejects(select.forget(), /未能确认/)
  assert.equal(db.rows.size, 1)
  db.drop = drop
  await select.forget()
  assert.equal(db.rows.size, 0)
})

test('a long host only shortens the suggested name, never the saved address', async () => {
  let saved = '[]'
  const list = serverList(
    { getItem: () => saved, setItem: (_, v) => (saved = v) },
    accountVault(undefined, memory())
  )
  const origin = 'https://' + 'long-name.'.repeat(10) + 'garden.invalid:18443'
  const item = await list.put({ origin: origin + '/', label: '  ' })
  assert.equal(item.label.length, 48)
  assert(item.label.includes('…') && item.label.endsWith('garden.invalid:18443'))
  assert.equal(item.origin, origin)
  assert.deepEqual(list.all(), [item])
  await assert.rejects(list.put({ origin, label: 'x'.repeat(49) }))
  assert.deepEqual(list.all(), [item])
  assert.equal((await list.put({ origin: first })).label, 'first.invalid')
})

test('normalizing, renaming and removing a server only affects its own records', async () => {
  let saved = '[]'
  const db = memory(),
    vault = accountVault(undefined, db)
  const list = serverList({ getItem: () => saved, setItem: (_, v) => (saved = v) }, vault)
  await list.put({ origin: first + '/' })
  await list.put({ origin: 'https://FIRST.invalid:443', label: '  Snow  ' })
  assert.deepEqual(list.all(), [{ origin: first, label: 'Snow' }])
  await assert.rejects(list.put({ origin: 'http://remote.invalid' }))
  await assert.rejects(list.put({ origin: first, label: 'x\u202ey' }))
  await list.put({ origin: second })
  for (const origin of [first, second]) await (await vault.select(origin).prepare('guest', 'opaque'))()
  await list.remove(first)
  assert.equal(list.all().length, 1)
  assert.equal(db.rows.size, 1)
  assert.deepEqual(await vault.names(second), ['guest'])
})
