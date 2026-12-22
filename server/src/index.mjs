import { createServer, STATUS_CODES } from 'node:http'
import { once } from 'node:events'
import { createServer as createSecureServer } from 'node:https'
import { readFileSync } from 'node:fs'
import { isIP } from 'node:net'
import { X509Certificate, createPrivateKey } from 'node:crypto'
import { WebSocket, WebSocketServer } from 'ws'
import { database } from './database.mjs'
import { store, Failure } from './store.mjs'
import { httpApp, allowedSites } from './http.mjs'
import { createRoom } from './room.mjs'

function readTls(tls, origin) {
  const cert = readFileSync(tls.cert)
  const key = readFileSync(tls.key)
  const leaf = new X509Certificate(cert)
  const host = new URL(origin).hostname
  if (
    !(isIP(host) ? leaf.checkIP(host) : leaf.checkHost(host)) ||
    Date.parse(leaf.validFrom) > Date.now() ||
    Date.parse(leaf.validTo) <= Date.now() ||
    !leaf.checkPrivateKey(createPrivateKey(key))
  )
    throw Error('服务器证书未生效、已过期或与公网地址或私钥不匹配')
  return { key, cert, minVersion: 'TLSv1.2' }
}

export async function start({
  port = 4787,
  dbPath = database,
  onTick,
  capacity = 50,
  publicOrigin,
  clientOrigins,
  tls,
  bind,
} = {}) {
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100) throw Error('在线上限需为 1–100')
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('请指定有效端口')
  if (publicOrigin || tls || bind) {
    if (
      !tls?.cert ||
      !tls.key ||
      !publicOrigin?.startsWith('https://') ||
      new URL(publicOrigin).origin !== publicOrigin ||
      Number(new URL(publicOrigin).port || 443) !== port
    )
      throw Error('公网服务必须配置同端口 HTTPS 地址、证书和私钥')
  }
  const security = tls && readTls(tls, publicOrigin)
  const sites = allowedSites(clientOrigins, !!publicOrigin)
  const db = store(dbPath)
  const room = createRoom(db, capacity)
  const app = httpApp(db, room, publicOrigin, sites)
  const opts = {
    requestTimeout: 10_000,
    headersTimeout: 8_000,
    connectionsCheckingInterval: 2000,
    maxHeaderSize: 8192,
    keepAliveTimeout: 5000,
    requireHostHeader: true,
  }
  const http = security
    ? createSecureServer({ ...opts, ...security, handshakeTimeout: 8000 }, app.handle)
    : createServer(opts, app.handle)
  http.maxHeadersCount = 48
  http.maxConnections = 384
  http.maxRequestsPerSocket = 200
  http.setTimeout(20_000)
  const sources = new Map()
  http.prependListener('connection', (socket) => {
    const ip = socket.remoteAddress
    const current = sources.get(ip) ?? 0
    if (current >= 180) return socket.destroy()
    sources.set(ip, current + 1)
    socket.once('close', () => {
      const remaining = sources.get(ip) - 1
      if (remaining) sources.set(ip, remaining)
      else sources.delete(ip)
    })
  })
  const hub = new WebSocketServer({
    noServer: true,
    maxPayload: 2048,
    perMessageDeflate: false,
    handleProtocols: () => 'fmm-v1',
  })
  http.on('upgrade', (req, socket, head) => {
    try {
      const session = app.upgrade(req)
      if (hub.clients.size >= 180) throw new Failure(503)
      socket.setTimeout(0)
      hub.handleUpgrade(req, socket, head, (ws) => connect(session, ws))
    } catch (error) {
      const status = error instanceof Failure ? error.status : 400
      socket.end('HTTP/1.1 ' + status + ' ' + STATUS_CODES[status] + '\r\nConnection: close\r\n\r\n')
    }
  })

  function connect(session, ws) {
    let player,
      last = Date.now(),
      count = 0,
      commands = 0
    const hello = setTimeout(() => ws.close(4001, '入场超时'), 5000)
    ws.alive = true
    ws.on('pong', () => {
      ws.alive = true
    })
    // Protocol errors already queued a close frame (e.g. 1009). Let TLS
    // flush it instead of racing it with an immediate socket reset.
    ws.on('error', () => {
      if (ws.readyState === WebSocket.OPEN) ws.terminate()
    })
    ws.on('close', () => {
      clearTimeout(hello)
      if (player) room.leave(session.owner, ws, true)
    })
    ws.on('message', (data, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return
      const now = Date.now()
      if (now - last >= 1000) {
        count = commands = 0
        last = now
      }
      if (binary || ++count > 80) return ws.close(1008, '消息格式或频率异常')
      try {
        if (!app.valid(session, now)) return ws.close(4001, '请重新登录')
        const msg = JSON.parse(data.toString())
        if (typeof msg?.type !== 'string') return ws.close(1008, '消息格式不正确')
        if (!player) {
          if (msg.type !== 'hello' || Object.keys(msg).length !== 1) return ws.close(4001, '入场凭证失效')
          clearTimeout(hello)
          player = room.join(session, ws, now)
        } else {
          if (msg.type !== 'pose' && ++commands > 16) return ws.close(1008, '操作太频繁')
          room.process(player, msg, now, session)
        }
        session.last = now
      } catch (e) {
        if (e instanceof SyntaxError) return ws.close(1008, '消息格式不正确')
        const error = e instanceof Failure ? e.message : '服务暂时不可用'
        if (!player) return ws.close(e.status === 409 ? 4003 : 1011, error)
        ws.send(JSON.stringify({ type: 'error', error }))
      }
    })
  }

  try {
    http.listen(port, publicOrigin ? bind || '0.0.0.0' : '127.0.0.1')
    await once(http, 'listening')
  } catch (e) {
    db.close()
    throw e
  }
  const sessions = setInterval(() => app.cleanup(Date.now()), 1500)
  const cleanup = setInterval(() => {
    for (const ws of hub.clients) {
      if (!ws.alive) ws.terminate()
      else if (ws.readyState === WebSocket.OPEN) {
        ws.alive = false
        ws.ping()
      }
    }
  }, 15_000)

  // Schedule from a monotonic origin; drop a long stall instead of simulating
  // an unlimited backlog of movement when a laptop wakes from sleep.
  let due = performance.now() + 50,
    timer
  function step() {
    const begin = performance.now()
    room.tick(Date.now())
    onTick?.(performance.now() - begin)
    due = Math.max(due + 50, begin + 1)
    timer = setTimeout(step, Math.max(1, Math.round(due - performance.now())))
  }
  timer = setTimeout(step, 50)

  async function close() {
    clearTimeout(timer)
    clearInterval(sessions)
    clearInterval(cleanup)
    room.close()
    const stopped = once(http, 'close')
    http.close()
    http.closeAllConnections()
    for (const ws of hub.clients) ws.terminate()
    hub.close()
    await stopped
    db.close()
  }

  return {
    port: http.address().port,
    close,
    stats: room.stats,
    reload: () => {
      if (tls) http.setSecureContext(readTls(tls, publicOrigin))
    },
  }
}

if (import.meta.main) {
  process.umask(0o077)
  const { FMM_ORIGIN: publicOrigin, FMM_CERT: cert, FMM_KEY: key, FMM_CAPACITY, PORT } = process.env
  const server = await start({
    port: Number(PORT ?? 4787),
    capacity: Number(FMM_CAPACITY ?? 50),
    publicOrigin,
    clientOrigins: process.env.FMM_CLIENT_ORIGINS?.split(',').map((value) => value.trim()),
    tls: cert || key ? { cert, key } : undefined,
  })
  console.log('联机后端 API  ' + (publicOrigin || 'http://127.0.0.1:' + server.port))
  process.on('SIGHUP', () => {
    try {
      server.reload()
      console.log('已更新证书')
    } catch {
      console.error('证书更新失败，继续使用原证书')
    }
  })
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      void server.close()
    })
}
