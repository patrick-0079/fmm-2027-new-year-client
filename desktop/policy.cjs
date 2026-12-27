const { extname, join, resolve, sep } = require('node:path')
const { readFile } = require('node:fs/promises')
const origin = 'https://app.fmm.invalid'
const entry = origin + '/index.html'
const fontNotices = ['starbay-script-OFL.txt', 'starbay-round-OFL.txt']
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.pack': 'application/octet-stream',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.md': 'text/plain; charset=utf-8',
}
const csp = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' https: wss: http://localhost:* ws://localhost:* http://127.0.0.1:* ws://127.0.0.1:*",
  "base-uri 'none'",
  "object-src 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
].join('; ')

function assetPath(folder, source) {
  const url = new URL(source)
  if (url.origin !== origin || url.username || url.password || url.search || url.hash) return
  const path = url.pathname
  if (extname(path) === '.woff2' && !path.startsWith('/assets/')) return
  if (extname(path) === '.txt') {
    if (!fontNotices.includes(path.slice(1))) return
  } else if (
    !/^\/(?:index\.html|star\.svg|game-packs\.json|third-party-licenses\.md|(?:assets|packs)\/[a-zA-Z0-9_.-]+)$/.test(
      path
    )
  )
    return
  const file = resolve(join(folder, path.slice(1)))
  if (!file.startsWith(resolve(folder) + sep) || !types[extname(file)]) return
  return file
}
function gameRequest(source, method) {
  let url
  try {
    url = new URL(source)
  } catch {
    return false
  }
  if (url.origin === origin || url.username || url.password || url.search || url.hash) return false
  const loopback = ['127.0.0.1', 'localhost'].includes(url.hostname)
  if (url.protocol === 'wss:' || (loopback && url.protocol === 'ws:'))
    return url.pathname === '/ws' && method === 'GET'
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) return false
  if (method === 'HEAD') return url.pathname === '/api/login'
  return (method === 'POST' || method === 'OPTIONS') && /^\/api\/(login|ticket|logout)$/.test(url.pathname)
}
// Electron reconstructs the request outside the renderer. Preserve the
// packaged document's fixed origin for the server's allowlist check.
function relayHeaders(request) {
  if (!gameRequest(request.url, request.method)) return
  const source = request.headers
  if (source.has('origin') && source.get('origin') !== origin) return
  const headers = new Headers({ Origin: origin })
  for (const name of [
    'accept',
    'content-type',
    'authorization',
    'x-fmm-protocol',
    'x-fmm-catalog',
    'x-fmm-rink',
    'access-control-request-method',
    'access-control-request-headers',
  ]) {
    if (source.has(name)) headers.set(name, source.get(name))
  }
  return headers
}

async function resource(folder, request) {
  const path = assetPath(folder, request.url)
  if (!path || request.method !== 'GET') return new Response(null, { status: 404 })
  try {
    const data = await readFile(path)
    return new Response(data, {
      headers: {
        'Content-Type': types[extname(path)],
        'Content-Security-Policy': csp,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    })
  } catch {
    return new Response(null, { status: 404 })
  }
}

function png(command) {
  const { value, name } = command
  if (
    typeof value !== 'string' ||
    value.length > 23 * 1024 * 1024 ||
    typeof name !== 'string' ||
    name.length > 180
  )
    throw Error('图片无效')
  const data = Buffer.from(value, 'base64')
  if (
    data.length > 16 * 1024 * 1024 ||
    data.length < 33 ||
    data.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
  )
    throw Error('仅支持 PNG')
  return {
    data,
    filename:
      'FMM-' +
      name
        .replace(/\.png$/i, '')
        .replace(/[^\p{L}\p{N} _-]/gu, '_')
        .slice(0, 90) +
      '.png',
  }
}

module.exports = { origin, entry, fontNotices, assetPath, gameRequest, relayHeaders, resource, png }
