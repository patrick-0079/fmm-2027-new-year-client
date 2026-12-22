import { createHash, randomBytes } from 'node:crypto'
import { Failure } from './store.mjs'
import { failMessage } from '../shared/channel.ts'

const token = () => randomBytes(32).toString('hex')
const digest = (x) => createHash('sha256').update(x).digest('hex')
const routes = new Map([
  ['/api/login', ['HEAD', 'POST']],
  ['/api/me', ['GET']],
  ['/api/ticket', ['POST']],
  ['/api/logout', ['POST']],
])
// The public service trusts only exact HTTPS site origins. Plain HTTP is
// restricted to the loopback-only development service.
export function allowedSites(values, secure) {
  if (values === undefined && !secure) return null
  if (!Array.isArray(values) || !values.length) throw Error('请配置 FMM_CLIENT_ORIGINS 前端来源')
  return new Set(
    values.map((value) => {
      const url = new URL(value)
      if (
        url.origin !== value ||
        url.hostname.includes('*') ||
        (url.protocol !== 'https:' &&
          (secure || url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname)))
      )
        throw Error('前端来源必须是完整的 HTTPS Origin，不可含路径或通配符')
      return value
    })
  )
}
async function readJson(req) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? ''))
    throw new Failure(415, '需要 JSON')
  if (Number(req.headers['content-length']) > 4096) throw new Failure(413, '请求过长')
  const chunks = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if ((size += chunk.length) > 4096) throw new Failure(413, '请求过长')
    chunks.push(chunk)
  }
  try {
    const obj = JSON.parse(Buffer.concat(chunks))
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj
  } catch {}
  throw new Failure(400, '请求格式错误')
}

export function httpApp(db, room, publicOrigin, sites) {
  const sessions = new Map(),
    byOwner = new Map(),
    tickets = new Map(),
    pending = new Map(),
    limits = new Map()
  function limit(key, max) {
    const now = Date.now()
    let row = limits.get(key)
    if (!row || row.until <= now) {
      if (!row && limits.size >= 8192) throw new Failure(429, '访问过于频繁')
      row = { count: 0, until: now + 60000 }
      limits.set(key, row)
    }
    if (row.count >= max) throw new Failure(429, '操作频繁，请稍后重试')
    row.count++
    return row
  }
  function source(req, optional = false) {
    const { host, origin } = req.headers
    limit('http:' + req.socket.remoteAddress, 900)
    const suffix = ':' + req.socket.localPort
    if (publicOrigin) {
      if (!req.socket.encrypted || 'https://' + host !== publicOrigin) throw new Failure(403, '访问地址错误')
    } else if (host !== '127.0.0.1' + suffix && host !== 'localhost' + suffix)
      throw new Failure(403, '请从本机访问')
    if (optional && origin === undefined) return
    if (sites ? !sites.has(origin) : origin !== 'http://' + host) throw new Failure(403, '请求来源不正确')
    return origin
  }
  function revoke(session) {
    if (!session || byOwner.get(session.owner) !== session) return
    byOwner.delete(session.owner)
    sessions.delete(session.digest)
    for (const key of session.tickets.keys()) tickets.delete(key)
    session.tickets.clear()
    room.logout(session.owner)
  }
  // Check the actual account revision on EVERY HTTP request, upgrade, and
  // WebSocket message. Never use a time-based cache for disable/reset checks.
  function valid(session, now) {
    return (
      !!session &&
      session.expires > now &&
      session.last + 30 * 60_000 > now &&
      byOwner.get(session.owner) === session &&
      db.current(session)
    )
  }
  function authorize(req, origin) {
    const raw = req.headers.authorization?.match(/^Bearer ([0-9a-f]{64})$/i)?.[1]
    const session = raw && sessions.get(digest(raw))
    if (!valid(session, Date.now()) || session.origin !== origin) throw new Failure(401, '请重新登录')
    session.last = Date.now()
    return session
  }
  // Validate and consume the single-use ticket before sending HTTP 101.
  // Only fmm-v1 is negotiated. Neither the session nor the ticket goes in the URL.
  function upgrade(req) {
    const origin = source(req)
    if (req.url !== '/ws') throw new Failure(404)
    const raw = req.headers['sec-websocket-protocol']?.match(/^fmm-v1,\s*ticket\.([0-9a-f]{64})$/)?.[1]
    if (!raw) throw new Failure(401)
    const key = digest(raw)
    const session = tickets.get(key)
    const now = Date.now()
    if (!valid(session, now) || session.origin !== origin || !(session.tickets.get(key) > now))
      throw new Failure(401)
    session.tickets.delete(key)
    tickets.delete(key)
    return session
  }
  function login(ip, data, origin) {
    if (Object.keys(data).length !== 2) throw new Failure(400, '登录格式不正确')
    const now = Date.now()
    if (
      typeof data.user === 'string' &&
      /^[0-9a-f]{64}$/.test(data.user) &&
      typeof data.request === 'string' &&
      data.request.length === 128
    ) {
      limit('all', 180)
      const source = limit('ip:' + ip, 60)
      const account = limit('user:' + data.user, 8)
      const challenge = token()
      let state
      try {
        state = db.challenge(data.user, data.request)
      } catch {
        throw new Failure(400, '登录格式不正确')
      }
      pending.set(digest(challenge), { state, source, account, origin, until: now + 20000 })
      return { challenge, response: state.loginResponse }
    }
    if (
      typeof data.challenge !== 'string' ||
      data.challenge.length !== 64 ||
      typeof data.proof !== 'string' ||
      data.proof.length !== 86
    )
      throw new Failure(400, '登录格式不正确')
    const id = digest(data.challenge)
    const row = pending.get(id)
    if (!row || row.origin !== origin || row.until <= now) throw new Failure(401, failMessage)
    pending.delete(id)
    let identity
    try {
      identity = row.state.finish(data.proof)
    } catch {
      throw new Failure(401, failMessage)
    }
    row.source.count--
    row.account.count--
    revoke(byOwner.get(identity.owner))
    const value = token()
    const session = {
      ...identity,
      origin,
      digest: digest(value),
      last: now,
      expires: now + 43200000,
      tickets: new Map(),
    }
    sessions.set(session.digest, session)
    byOwner.set(session.owner, session)
    return { token: value, nickname: session.nickname }
  }

  async function handle(req, res) {
    const { url: path, method } = req
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    res.setHeader('Vary', 'Origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    )
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Cache-Control', 'private, no-store')
    if (publicOrigin) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    try {
      const methods = routes.get(path)
      const probe = path === '/api/login' && method === 'HEAD'
      const origin = source(req, probe || !methods)
      if (!methods) throw new Failure(404, '接口不存在')
      if (origin) res.setHeader('Access-Control-Allow-Origin', origin)
      // Preflight has no account side effects and discloses no data.
      if (method === 'OPTIONS') {
        const headers = req.headers['access-control-request-headers']
        if (
          !methods.includes(req.headers['access-control-request-method']) ||
          (headers &&
            headers
              .split(',')
              .some((h) => !['authorization', 'content-type'].includes(h.trim().toLowerCase())))
        )
          throw new Failure(403, '请求不允许')
        res.setHeader('Vary', 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers')
        res.setHeader('Access-Control-Allow-Methods', methods.join(', '))
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        res.setHeader('Access-Control-Max-Age', '600')
        res.writeHead(204)
        return res.end()
      }
      if (!methods.includes(method)) throw new Failure(405, '请求方法不正确')
      if (probe) {
        res.setHeader('Access-Control-Expose-Headers', 'X-Fmm-Login')
        res.setHeader('X-Fmm-Login', '2')
        res.writeHead(204)
        return res.end()
      }
      if (path === '/api/login')
        return json(200, login(req.socket.remoteAddress, await readJson(req), origin))
      const session = authorize(req, origin)
      if (path === '/api/me') return json(200, { nickname: session.nickname })
      const data = await readJson(req)
      if (Object.keys(data).length) throw new Failure(400, '请求格式错误')
      if (!valid(session, Date.now())) throw new Failure(401, '请重新登录')
      if (path === '/api/logout') {
        revoke(session)
        return json(200, {})
      }
      limit('ticket:' + session.owner, 30)
      const ticket = token(),
        key = digest(ticket)
      session.tickets.set(key, Date.now() + 15_000)
      tickets.set(key, session)
      return json(200, { ticket })
    } catch (e) {
      if (res.destroyed || res.headersSent) return
      if (!req.complete) {
        res.setHeader('Connection', 'close')
        req.resume()
      }
      if (e.status === 429) res.setHeader('Retry-After', '60')
      const code = e instanceof Failure ? e.status : 500
      json(code, { error: code === 500 ? '服务暂时不可用' : e.message })
    }
  }
  function cleanup(now) {
    for (const session of sessions.values()) {
      if (!valid(session, now)) revoke(session)
      else
        for (const [key, until] of session.tickets)
          if (until <= now) {
            tickets.delete(key)
            session.tickets.delete(key)
          }
    }
    for (const map of [limits, pending]) for (const [key, row] of map) if (row.until <= now) map.delete(key)
  }
  return { handle, upgrade, valid, cleanup }
}
