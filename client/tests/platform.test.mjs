import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { canonicalOrigin } from '../src/network/target.ts'
import { compatible, clientVersion, protocol, probe } from '../src/network/version.ts'
import { profileScope } from '../src/platform/profile.ts'
import spec from '../../protocol/version.json' with { type: 'json' }

test('use a single secure authority with no userinfo, path, query or fragment', () => {
  assert.equal(canonicalOrigin(' HTTPS://GARDEN.invalid:443/ '), 'https://garden.invalid')
  assert.equal(canonicalOrigin('http://[::1]:4000'), 'http://[::1]:4000')
  for (const value of [
    'http://garden.invalid',
    'http://localhost.invalid',
    'https://guest@garden.invalid',
    'https://@garden.invalid',
    'https://garden.invalid/..',
    'https://garden.invalid?',
    'https://garden.invalid#',
    'https://garden.invalid:0',
    'https://garden.invalid:',
    'ftp://garden.invalid',
    'file:///path',
    'https://garden.invalid\\evil',
    'https://garden.invalid/a',
  ])
    assert.throws(() => canonicalOrigin(value))
})

test('server and account changes never reuse a profile', async () => {
  const key = await profileScope('https://first.invalid', 'visitor')
  assert.equal(key, await profileScope('https://FIRST.invalid:443/', 'Visitor'))
  assert.notEqual(key, await profileScope('https://second.invalid', 'visitor'))
  assert.notEqual(key, await profileScope('https://first.invalid', 'visitor2'))
  assert.match(key, /^room_[0-9a-f]{64}$/)
})

test('protocol, catalog and snow geometry are independently pinned', () => {
  assert.match(clientVersion, /^\d+\.\d+\.\d+/)
  const digest = (path) =>
    createHash('sha256')
      .update(readFileSync(new URL('../../protocol/' + path, import.meta.url)))
      .digest('hex')
  assert.equal(digest('catalog.json'), spec.catalogSha256)
  assert.equal(digest('fixtures/snow/rink.json'), spec.rinkSha256)
  const headers = new Headers({ 'x-fmm-protocol': protocol, 'x-fmm-server-version': '8.0.0' })
  assert.equal(compatible(headers), 'ready')
  headers.set('x-fmm-catalog', spec.catalogSha256)
  assert.equal(compatible(headers), 'ready')
  headers.set('x-fmm-catalog', 'bad')
  assert.equal(compatible(headers), 'catalog')
  headers.set('x-fmm-protocol', 'unknown')
  assert.equal(compatible(headers), 'outdated')
  assert.equal(compatible(new Headers()), 'offline')
})

test('the compatibility probe sends no credentials and never follows a redirect', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://garden.invalid/api/login')
    assert.equal(init.method, 'HEAD')
    assert.equal(init.credentials, 'omit')
    assert.equal(init.redirect, 'error')
    assert.equal(init.body, undefined)
    return new Response(null, { status: 204, headers: { 'x-fmm-protocol': protocol } })
  })
  const abort = new AbortController()
  assert.equal((await probe('https://garden.invalid/', abort.signal)).status, 'ready')
  abort.abort()
  assert.equal((await probe('https://garden.invalid', abort.signal)).status, 'offline')
  assert.equal(request.mock.callCount(), 1)
})
