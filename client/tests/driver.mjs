import { compatibilityHeaders, protocol } from '../src/network/version.ts'
// Node-only test client. No credentials are logged or written to files.
import { apiFrame, apiValue, media } from '../src/protocol/binary.ts'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { loginProof } from '../src/auth/channel.ts'
import { Decoder, command, move } from '../src/protocol/wire.ts'

export function driver(backend, origin) {
  async function call(
    path,
    { token, body, method = body ? 'POST' : 'GET', from = origin, headers = {} } = {}
  ) {
    return fetch(backend + path, {
      method,
      redirect: 'error',
      headers: {
        Origin: from,
        'Content-Type': media,
        ...(method === 'POST' && (path === '/api/login' || path === '/api/ticket')
          ? compatibilityHeaders
          : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...headers,
      },
      body: body instanceof Uint8Array ? body : body && apiFrame(body),
      signal: AbortSignal.timeout(12000),
    })
  }
  async function post(name, body, token) {
    const r = await call('/api/' + name, { token, body })
    if (!r.ok) throw Error(name + ' HTTP ' + r.status)
    return apiValue(r)
  }
  async function challenge(account, password) {
    const c = await loginProof(account, password)
    const { challenge, response } = await post('login', c.request)
    return { challenge, proof: c.finish(response) }
  }
  async function login(account, password) {
    return (await post('login', await challenge(account, password))).token
  }
  async function ticket(token) {
    return (await post('ticket', {}, token)).ticket
  }
  function dial(key, from = origin) {
    return new WebSocket(backend.replace(/^http/, 'ws') + '/ws', [protocol, 'ticket.' + key], {
      origin: from,
      handshakeTimeout: 5000,
    })
  }
  async function connect(token, onmessage = () => {}) {
    const ws = dial(await ticket(token))
    const decode = new Decoder()
    let seq = 0
    const messages = []
    const waiting = []
    const deliver = (value) => {
      const index = waiting.findIndex((m) => m.filter(value))
      if (index !== -1) waiting.splice(index, 1)[0].accept(value)
      else if (value.type !== 'positions' && messages.length < 150) messages.push(value)
    }
    ws.on('message', (data, binary) => {
      if (!binary) throw Error('unexpected text frame')
      const packet = decode.read(data)
      const value = packet.type === 'control' ? packet.value : packet
      if (value.type === 'leave') decode.forget(value.id)
      onmessage(value, data.length, data)
      deliver(value)
    })
    ws.on('error', (e) => {
      for (const m of waiting.splice(0)) m.reject(e)
    })
    let closeCode
    ws.on('close', (code) => {
      closeCode = code
    })
    function wait(filter, label) {
      const index = messages.findIndex(filter)
      if (index !== -1) return Promise.resolve(messages.splice(index, 1)[0])
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          const index = waiting.findIndex((m) => m.filter === filter)
          if (index !== -1) waiting.splice(index, 1)
          reject(
            Error('timeout: ' + (label ?? String(filter)) + ' (socket ' + (closeCode ?? ws.readyState) + ')')
          )
        }, 6000)
        waiting.push({
          filter,
          accept(v) {
            clearTimeout(timer)
            resolve(v)
          },
          reject(e) {
            clearTimeout(timer)
            reject(e)
          },
        })
      })
    }
    const closed = once(ws, 'close').then(([code]) => code)
    closed.catch(() => {})
    const welcome = await wait((v) => v.type === 'welcome')
    function send(value) {
      ws.send(command(value))
    }
    function request(value) {
      const n = ++seq
      send({ ...value, seq: n })
      return wait(
        (v) => v.type === 'result' && v.seq === n,
        'result #' + n + ' ' + (value.command?.type ?? value.type)
      )
    }
    const go = (command) => request({ type: 'go', command })
    return {
      ws,
      token,
      wait,
      welcome,
      send,
      request,
      go,
      closed,
      pose(p, meadow = false) {
        ws.send(move(p, meadow))
      },
      close() {
        ws.close()
        return closed
      },
    }
  }
  return { call, post, login, challenge, ticket, dial, connect }
}
