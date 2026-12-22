import { loginProof } from '../shared/channel.ts'
import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { WebSocket } from 'ws'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { manage } from '../src/account.mjs'
import { openDatabase, fufu } from '../src/database.mjs'

export const origin = (port) => 'http://127.0.0.1:' + port
export const identity = (i) => ({ account: 'demo_' + i, nickname: '花火' + i, password: randomUUID() })

export const hostess = () => ({ account: fufu, nickname: '芙芙', password: randomUUID() })
export async function provision(path, ...users) {
  const db = openDatabase(path, 'admin')
  try {
    for (const user of users) await manage(db, 'add', user)
  } finally {
    db.close()
  }
}
export async function fixture(users, capacity = 50, clientOrigins) {
  const { start } = await import('../src/index.mjs')
  const tmp = await mkdtempDisposable(join(tmpdir(), 'fmm-room-'))
  const dbPath = join(tmp.path, 'game.sqlite')
  try {
    await provision(dbPath, ...users)
    const server = await start({ port: 0, dbPath, capacity, clientOrigins })
    return {
      ...server,
      dbPath,
      base: origin(server.port),
      async close() {
        await server.close()
        await tmp.remove()
      },
    }
  } catch (e) {
    await tmp.remove()
    throw e
  }
}

export async function login(base, user, from = base) {
  const client = await loginProof(user.account, user.password)
  const { data } = await api(base, 'login', client.request, '', 200, from)
  return api(base, 'login', { challenge: data.challenge, proof: client.finish(data.response) }, '', 200, from)
}
export async function joinGame(base, user, from = base) {
  const { token } = await login(base, user, from)
  return { ...(await connect(base, token, undefined, undefined, undefined, from)), token }
}
// Test sessions are ephemeral. The tests never use an existing account or running game server.
export async function api(base, path, body, token = '', status = 200, from = base) {
  const response = await fetch(base + '/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Origin: from,
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  })
  const data = await response.json()
  assert.equal(response.status, status, path + ' HTTP ' + response.status + ' ' + (data.error ?? ''))
  assert.equal(response.headers.has('set-token'), false)
  return { data, token: data.token }
}

export function socket(base, ticket, from = base, options = {}) {
  return new WebSocket(base.replace(/^http/, 'ws') + '/ws', ticket ? ['fmm-v1', 'ticket.' + ticket] : [], {
    origin: from,
    perMessageDeflate: false,
    handshakeTimeout: 5000,
    ...options,
  })
}

// Subscribe before triggering the action so a fast reply cannot race the assertion.
export function next(ws, type, matches = () => true) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(new Error('Timeout waiting for ' + type)), 5000)
    const closed = (code) => finish(new Error('Closed with ' + code + ' waiting for ' + type))
    const read = (buffer, binary) => {
      if (binary !== (type === 'snapshot')) return
      const msg = binary ? buffer : JSON.parse(buffer)
      if ((binary || msg.type === type) && matches(msg)) finish(null, msg)
    }
    function finish(error, value) {
      clearTimeout(timeout)
      ws.off('message', read).off('close', closed).off('error', finish)
      if (error) reject(error)
      else resolve(value)
    }
    ws.on('message', read).on('close', closed).on('error', finish)
  })
}

export async function connect(base, token, ticket, code, options, from = base) {
  ticket ??= (await api(base, 'ticket', {}, token, 200, from)).data.ticket
  const ws = socket(base, ticket, from, options)
  let transport
  ws.once('upgrade', (response) => {
    transport = response.socket
  })
  try {
    await once(ws, 'open')
    const reply = code ? once(ws, 'close', { signal: AbortSignal.timeout(5000) }) : next(ws, 'welcome')
    assert.equal(ws.protocol, 'fmm-v1')
    ws.send(JSON.stringify({ type: 'hello' }))
    if (code) {
      assert.equal((await reply)[0], code)
      return
    }
    return { ws, welcome: await reply, transport }
  } catch (error) {
    ws.terminate()
    throw error
  }
}
