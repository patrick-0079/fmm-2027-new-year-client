import { createHash, randomBytes } from 'node:crypto'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { Failure } from './store.mjs'
import { failMessage } from '../shared/channel.ts'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const token = () => randomBytes(32).toString('hex')
const digest = (x) => createHash('sha256').update(x).digest('hex')
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
}
function staticFiles() {
  const assets = new Map()
  function add(name) {
    const path = join(dist, name),
      type = mime[extname(name)]
    if (!type || !lstatSync(path).isFile()) return
    const data = readFileSync(path)
    const script =
      name === 'login.html' || name === 'landing.html'
        ? data.toString().match(/<script>([\s\S]+?)<\/script>/)?.[1]
        : null
    const hash = script ? createHash('sha256').update(script.replaceAll('\r\n', '\n')).digest('base64') : null
    assets.set('/' + name, { type, data, gzip: gzipSync(data), hash })
  }
  try {
    add('index.html')
    add('login.html')
    add('landing.html')
    for (const file of readdirSync(join(dist, 'assets'), { withFileTypes: true }))
      if (file.isFile() && /^[\w-]+\.(js|css|svg)$/.test(file.name)) add('assets/' + file.name)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  return assets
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

export function httpApp(db, room, publicOrigin) {
  const assets = staticFiles()
  if (
    publicOrigin &&
    (!assets.get('/login.html')?.hash || !assets.get('/landing.html')?.hash || !assets.get('/index.html'))
  )
    throw Error('请先构建完整客户端')
  const sessions = new Map(),
    byOwner = new Map(),
    pending = new Map(),
    limits = new Map()
  const cookieName = publicOrigin ? '__Host-fmm' : 'fmm_local'
  const cookiePattern = new RegExp('(?:^|;\\s*)' + cookieName + '=([0-9a-f]{64})(?:;|$)')
  const cookie = (value, maxAge) =>
    cookieName +
    '=' +
    value +
    '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
    maxAge +
    (publicOrigin ? '; Secure' : '')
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
  function checkOrigin(req, required = true) {
    const { host, origin } = req.headers
    limit('http:' + req.socket.remoteAddress, 900)
    const suffix = ':' + req.socket.localPort
    if (publicOrigin) {
      if (!req.socket.encrypted || 'https://' + host !== publicOrigin) throw new Failure(403, '访问地址错误')
    } else if (host !== '127.0.0.1' + suffix && host !== 'localhost' + suffix)
      throw new Failure(403, '请从本机访问')
    const expected = publicOrigin || 'http://' + host
    const loginProbe = req.method === 'HEAD' && req.url === '/login'
    if (!loginProbe && (required || origin) && origin !== expected) throw new Failure(403, '请求来源不正确')
    if (required && req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
      throw new Failure(403, '请求来源不正确')
    return expected
  }
  function revoke(session) {
    if (!session || byOwner.get(session.owner) !== session) return
    byOwner.delete(session.owner)
    sessions.delete(session.digest)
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
  function authorize(req) {
    const raw = req.headers.cookie?.match(cookiePattern)?.[1]
    const session = raw && sessions.get(digest(raw))
    if (!valid(session, Date.now())) throw new Failure(401, '请重新登录')
    session.last = Date.now()
    return session
  }
  function consume(session, ticket) {
    if (typeof ticket !== 'string' || !valid(session, Date.now())) return false
    const key = digest(ticket),
      until = session.tickets.get(key)
    session.tickets.delete(key)
    return until > Date.now()
  }
  function login(ip, data, res) {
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
      pending.set(digest(challenge), { state, source, account, until: now + 20000 })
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
    pending.delete(id)
    if (!row || row.until <= now) throw new Failure(401, failMessage)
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
      view: token(),
      digest: digest(value),
      last: now,
      expires: now + 43200000,
      tickets: new Map(),
    }
    sessions.set(session.digest, session)
    byOwner.set(session.owner, session)
    res.setHeader('Set-Cookie', cookie(value, 43200))
    return { nickname: session.nickname }
  }

  async function handle(req, res) {
    const path = req.url.split('?')[0]
    const method = req.method
    const get = method === 'GET' || method === 'HEAD'
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    function serve(name, status = 200) {
      const asset = assets.get(name)
      if (!asset) throw new Failure(404, '找不到资源')
      if (asset.hash)
        res.setHeader(
          'Content-Security-Policy',
          `default-src 'none'; script-src 'sha256-${asset.hash}'${name === '/login.html' ? " 'wasm-unsafe-eval'" : ''}; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`
        )
      const gzip = /(?:^|,\s*)gzip(?:\s*,|$)/i.test(req.headers['accept-encoding'] ?? '')
      const data = gzip ? asset.gzip : asset.data
      res.setHeader('Vary', 'Accept-Encoding, Cookie')
      if (gzip) res.setHeader('Content-Encoding', 'gzip')
      res.writeHead(status, { 'Content-Type': asset.type, 'Content-Length': data.length })
      res.end(method === 'HEAD' ? undefined : data)
    }
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
    res.setHeader('Cache-Control', 'private, no-store')
    if (publicOrigin) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    try {
      const expected = checkOrigin(req, !get)
      const socketURL = expected.replace(/^http/, 'ws')
      res.setHeader(
        'Content-Security-Policy',
        `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ${socketURL}; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`
      )
      // Both public /login views are self-contained. Only an explicit
      // transition presents credentials. Only an authorized session can
      // read the multiplayer HTML, its assets or any game API.
      if (get && path === '/login') {
        if (method === 'HEAD') {
          // Optional independently hosted frontend checks this route only.
          res.setHeader('Access-Control-Allow-Origin', '*')
          res.setHeader('Access-Control-Expose-Headers', 'X-Fmm-Login')
          res.setHeader('X-Fmm-Login', '1')
        }
        if (method === 'GET') limit('page:' + req.socket.remoteAddress, 180)
        const mode = new URLSearchParams(req.url.slice(path.length)).get('mode')
        return serve(mode === 'online' ? '/login.html' : '/landing.html')
      }
      if (method === 'POST' && path === '/api/login')
        return json(200, login(req.socket.remoteAddress, await readJson(req), res))
      const session = authorize(req)
      if (get && path === '/api/me') return json(200, { nickname: session.nickname })
      if (get) return serve(path === '/' ? '/landing.html' : path)
      if (method !== 'POST') throw new Failure(405, '请求方法不正确')
      if (path !== '/api/logout' && path !== '/api/ticket') throw new Failure(404, '接口不存在')
      const data = await readJson(req)
      // A stale tab must never enter or log out the account that just signed
      // in elsewhere in this browser. This label is not a bearer credential.
      if (data.view !== undefined && data.view !== session.view) throw new Failure(401, '此页面的登录已失效')
      if (!valid(session, Date.now())) throw new Failure(401, '请重新登录')
      if (path === '/api/logout') {
        revoke(session)
        res.setHeader('Set-Cookie', cookie('', 0))
        return json(200, {})
      }
      limit('ticket:' + session.owner, 30)
      const ticket = token()
      session.tickets.set(digest(ticket), Date.now() + 15_000)
      return json(200, { ticket, view: session.view })
    } catch (e) {
      if (res.destroyed || res.headersSent) return
      if (!req.complete) {
        res.setHeader('Connection', 'close')
        req.resume()
      }
      if (e.status === 429) res.setHeader('Retry-After', '60')
      const code = e instanceof Failure ? e.status : 500
      if (
        code === 401 &&
        (path === '/' || path === '/index.html') &&
        get &&
        req.headers.accept?.includes('text/html') &&
        assets.has('/landing.html')
      )
        return serve('/landing.html', 401)
      json(code, { error: code === 500 ? '服务暂时不可用' : e.message })
    }
  }
  function cleanup(now) {
    for (const session of sessions.values()) {
      if (!valid(session, now)) revoke(session)
      else for (const [key, until] of session.tickets) if (until <= now) session.tickets.delete(key)
    }
    for (const map of [limits, pending]) for (const [key, row] of map) if (row.until <= now) map.delete(key)
  }
  return { handle, checkOrigin, authorize, consume, valid, cleanup }
}
