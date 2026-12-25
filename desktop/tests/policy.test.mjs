import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolve } from 'node:path'
import { assetPath, origin, entry, gameRequest, relayHeaders, png } from '../policy.cjs'

test('serve only the packaged document, licensed assets and world packs', () => {
  const root = resolve('tmp/app')
  assert.equal(assetPath(root, entry), resolve(root, 'index.html'))
  assert(assetPath(root, origin + '/packs/main-town-hash.pack'))
  for (const path of [
    '/main.cjs',
    '/assets/../secret',
    '/%2e%2e/package.json',
    '/assets/%2fetc.js',
    '/index.html?x=1',
    '/assets/data.log',
  ])
    assert(!assetPath(root, origin + path))
  assert(!assetPath(root, 'https://foreign.invalid/index.html'))
})

test('restrict requests to the game endpoints, never accept insecure remote transport', () => {
  assert(gameRequest('https://garden.invalid/api/login', 'HEAD'))
  assert(gameRequest('http://127.0.0.1:15790/api/ticket', 'POST'))
  assert(gameRequest('wss://garden.invalid/ws', 'GET'))
  for (const url of [
    'http://garden.invalid/api/login',
    'https://garden.invalid/api/login?value',
    'file:///api/login',
    origin + '/api/login',
    'https://garden.invalid/index.html',
    'ws://garden.invalid/ws',
  ])
    assert(!gameRequest(url, 'POST'))
  assert(!gameRequest('ws://garden.invalid/ws', 'GET'))
})

test('photo export sanitizes suggested names and rejects non-image data', () => {
  const image = Buffer.alloc(40)
  Buffer.from('89504e470d0a1a0a', 'hex').copy(image)
  const { filename } = png({ value: image.toString('base64'), name: '../name.js' })
  assert.match(filename, /^FMM-[\w-]+\.png$/)
  assert.throws(() => png({ value: 'bad', name: 'photo' }))
})

test('the HTTPS relay identifies only the bundled origin and forwards only API headers', () => {
  const url = 'https://garden.invalid/api/login'
  const check = (headers, method = 'HEAD') => relayHeaders(new Request(url, { method, headers }))
  assert.equal(check({}).get('origin'), origin)
  assert.equal(check({ origin }).get('origin'), origin)
  assert(!check({ origin: 'https://foreign.invalid' }))
  assert(!check({}, 'GET'))
  const request = check(
    { 'content-type': 'application/octet-stream', cookie: 'test', authorization: 'example' },
    'POST'
  )
  assert.equal(request.get('authorization'), 'example')
  assert.equal(request.get('content-type'), 'application/octet-stream')
  assert(!request.has('cookie'))
})
