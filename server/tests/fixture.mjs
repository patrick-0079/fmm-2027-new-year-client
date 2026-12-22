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
export async function fixture(users, capacity = 50) {
  const { start } = await import('../src/index.mjs')
  const tmp = await mkdtempDisposable(join(tmpdir(), 'fmm-room-'))
  const dbPath = join(tmp.path, 'game.sqlite')
  try {
    await provision(dbPath, ...users)
    const server = await start({ port: 0, dbPath, capacity })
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

export async function login(base, user) {
  const client = await loginProof(user.account, user.password)
  const { data } = await api(base, 'login', client.request)
  return api(base, 'login', { challenge: data.challenge, proof: client.finish(data.response) })
}
export async function joinGame(base, user) {
  const { cookie } = await login(base, user)
  return { ...(await connect(base, cookie)), cookie }
}
// Isolate cookies by player. The tests never use the browser's data or a running game server.
export async function api(base, path, body, cookie = '', status = 200, from = base) {
  const response = await fetch(base + '/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Origin: from, Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  })
  const data = await response.json()
  assert.equal(response.status, status, path + ' HTTP ' + response.status + ' ' + (data.error ?? ''))
  const setCookie = response.headers.get('set-cookie')
  if (status === 200 && path === 'login' && !!body?.proof) assert.match(setCookie, /;\s*HttpOnly/i)
  return { data, cookie: setCookie?.split(';')[0] }
}

export function socket(base, cookie, from = base, options = {}) {
  return new WebSocket(base.replace(/^http/, 'ws') + '/ws', {
    headers: { Cookie: cookie },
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

export async function connect(base, cookie, ticket, code, options) {
  ticket ??= (await api(base, 'ticket', {}, cookie)).data.ticket
  const ws = socket(base, cookie, base, options)
  let transport
  ws.once('upgrade', (response) => {
    transport = response.socket
  })
  try {
    await once(ws, 'open')
    const reply = code ? once(ws, 'close', { signal: AbortSignal.timeout(5000) }) : next(ws, 'welcome')
    ws.send(JSON.stringify({ type: 'hello', ticket }))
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
