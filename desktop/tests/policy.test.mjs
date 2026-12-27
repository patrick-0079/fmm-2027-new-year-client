import assert from 'node:assert/strict'
import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { test } from 'node:test'
import { join, resolve } from 'node:path'
import { assetPath, origin, entry, gameRequest, relayHeaders, resource, png } from '../policy.cjs'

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
    '/starbay-script-OFL.txt?extra',
    '/starbay-other-OFL.txt',
    '/assets/starbay-round-OFL.txt',
    '/packs/notes.txt',
    '/packs/round.woff2',
    '/assets/script.woff',
    '/script.woff2',
  ])
    assert(!assetPath(root, origin + path))
  assert(!assetPath(root, 'https://foreign.invalid/index.html'))
})

test('bundle local WOFF2 fonts and expose only their OFL texts as plain text', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'garden-fonts-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  await mkdir(join(dir, 'assets'))
  for (const font of ['script', 'round']) {
    const path = 'assets/' + font + '-hash.woff2'
    await copyFile(resolve('src/fonts', font + '.woff2'), join(dir, path))
    const url = origin + '/' + path
    const response = await resource(dir, new Request(url))
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-type'), 'font/woff2')
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.match(response.headers.get('content-security-policy'), /; font-src 'self';/)
    assert.equal(Buffer.from(await response.arrayBuffer()).toString('ascii', 0, 4), 'wOF2')
    assert.equal((await resource(dir, new Request(url, { method: 'POST' }))).status, 404)
    const notice = new Request(origin + '/starbay-' + font + '-OFL.txt')
    const text = await resource(resolve('public'), notice)
    assert.equal(text.status, 200)
    assert.equal(text.headers.get('content-type'), 'text/plain; charset=utf-8')
    assert.match(await text.text(), /SIL OPEN FONT LICENSE Version 1\.1/i)
  }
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
  for (const name of ['x-fmm-protocol', 'x-fmm-catalog', 'x-fmm-rink']) {
    assert.equal(check({ [name]: 'expected' }, 'POST').get(name), 'expected')
  }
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
