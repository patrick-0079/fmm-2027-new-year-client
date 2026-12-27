import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { ensemble } from '../../src/wardrobe.ts'

// Load the real room and its UI imports without opening a port. The only
// DOM used before mounting a player is the service notice.
test('a dress waits for its own durable unlock and does not survive a failed save or disconnect', async (t) => {
  const vite = await createServer({
    root: fileURLToPath(new URL('../../', import.meta.url)),
    configFile: false,
    envDir: false,
    server: { middlewareMode: true, hmr: false, watch: null },
  })
  t.after(() => vite.close())
  const { Room } = await vite.ssrLoadModule('/client/src/session/room.ts')
  globalThis.document = {
    createElement: () => ({ setAttribute() {}, remove() {} }),
    body: { append() {}, classList: { remove() {} } },
  }
  t.after(() => {
    delete globalThis.document
  })
  const sent = [],
    notices = []
  const api = { notify: (text) => notices.push(text), meadowOrigin() {}, cancelPending() {} }
  const room = new Room(api, {}, { readyState: WebSocket.CLOSED }, {}, {}, new Map())
  room.mounted = true
  room.time = () => 100
  room.request = (msg, reply) => {
    sent.push({ msg, reply })
    return true
  }
  let accepted = 0,
    cancelled = 0
  const finish = { accept: () => ++accepted, cancel: () => ++cancelled }
  const wear = (look) =>
    room.action({ type: 'dress', dress: { look: { ...ensemble('spring'), ...look } } }, finish)
  const unlock = (id) => room.save({ type: 'collection', category: 'rewards', id })

  // Interaction callbacks run before the nested collection notifications.
  wear({ pin: 'clip' })
  room.save({ type: 'collection', category: 'stamps', id: 'gift' })
  unlock('clip')
  await Promise.resolve()
  assert.deepEqual(
    sent.map((s) => s.msg.type),
    ['find', 'find']
  )
  sent.shift().reply({ pending: true })
  assert.equal(sent.length, 1)
  sent.shift().reply({})
  assert.equal(sent[0].msg.command.type, 'dress')
  assert.equal(accepted, 0)
  sent.shift().reply({ event: { type: 'dress' }, at: 100 })
  assert.equal(accepted, 1)
  assert.deepEqual(notices, [])

  wear({ crown: true })
  unlock('crown')
  await Promise.resolve()
  sent.shift().reply({ error: 'busy' })
  await Promise.resolve()
  assert.equal(cancelled, 1)
  assert.equal(room.outfit.dressNotice(100), '')
  unlock('crown')
  sent.shift().reply({})
  assert.equal(sent.length, 0)
  wear({ crown: true })
  room.dispose()
  await Promise.resolve()
  assert.equal(sent.length, 0)
  assert.equal(accepted, 1)
})
