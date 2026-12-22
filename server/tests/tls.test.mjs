import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempDisposable, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:net'
import { request } from 'node:https'
import { WebSocket } from 'ws'
import { start } from '../src/index.mjs'
import { loginProof } from '../shared/channel.ts'
import { identity, next, provision } from './fixture.mjs'

test('a nonlocal listener requires an exact HTTPS origin, certificate and private key', async () => {
  for (const params of [
    { bind: '0.0.0.0' },
    { publicOrigin: 'http://127.0.0.1:15790' },
    { tls: {} },
    { publicOrigin: 'https://127.0.0.1:15790', tls: { cert: 'x', key: 'y' } },
  ])
    await assert.rejects(start({ ...params, dbPath: ':memory:' }), /HTTPS/)
})

test('IP HTTPS and WSS use strict same-origin cookies, trusted assets and one-use tickets', async (t) => {
  const temp = await mkdtempDisposable(join(tmpdir(), 'fmm-tls-'))
  let server
  t.after(async () => {
    await server?.close()
    await temp.remove()
  })
  const tls = { cert: join(temp.path, 'cert.pem'), key: join(temp.path, 'key.pem') }
  const openssl =
    process.env.OPENSSL ||
    'openssl'
  try {
    execFileSync(
      openssl,
      [
        'req',
        '-new',
        '-newkey',
        'ec',
        '-pkeyopt',
        'ec_paramgen_curve:prime256v1',
        '-nodes',
        '-x509',
        '-days',
        '1',
        '-subj',
        '/CN=127.0.0.1',
        '-addext',
        'subjectAltName=IP:127.0.0.1',
        '-keyout',
        tls.key,
        '-out',
        tls.cert,
      ],
      { stdio: 'pipe' }
    )
  } catch (e) {
    if (e.code === 'ENOENT') return t.skip('OpenSSL is needed for a temporary IP certificate')
    throw e
  }
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  await new Promise((r) => probe.close(r))
  const base = 'https://127.0.0.1:' + port
  const dbPath = join(temp.path, 'game.sqlite')
  const user = identity(17)
  await provision(dbPath, user)
  await assert.rejects(
    start({ port, publicOrigin: 'https://127.0.0.2:' + port, tls, bind: '127.0.0.1', dbPath }),
    /证书/
  )
  server = await start({ port, publicOrigin: base, tls, bind: '127.0.0.1', dbPath })
  const ca = await readFile(tls.cert)
  function call(path, body, headers = {}) {
    return new Promise((resolve, reject) => {
      const req = request(
        base + path,
        {
          ca,
          agent: false,
          signal: AbortSignal.timeout(5000),
          method: body ? 'POST' : 'GET',
          headers: { Origin: base, 'Content-Type': 'application/json', ...headers },
        },
        (res) => {
          const chunks = []
          res.on('data', (chunk) => chunks.push(chunk))
          res.on('end', () =>
            resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() })
          )
        }
      )
      req.on('error', reject)
      req.end(JSON.stringify(body))
    })
  }
  assert.equal((await call('/')).status, 401)
  const html = await call('/login')
  assert.equal(html.status, 200)
  assert.ok(!html.text.includes('创建角色'))
  assert.ok(html.headers['content-security-policy'].includes("frame-ancestors 'none'"))
  for (const path of ['/src/account.mjs', '/data/game.sqlite', '/backups/', '/.env', '/api/register'])
    assert.equal((await call(path)).status, 401)
  const client = await loginProof(user.account, user.password)
  const login = client.request
  assert.equal((await call('/api/login', login, { Origin: 'https://127.0.0.1:1' })).status, 403)
  assert.equal((await call('/api/login', login, { Host: '127.0.0.1:1' })).status, 403)
  assert.equal((await call('/api/login', { ...login, password: 'a'.repeat(4600) })).status, 413)
  const challenge = JSON.parse((await call('/api/login', login)).text)
  const response = await call('/api/login', {
    challenge: challenge.challenge,
    proof: client.finish(challenge.response),
  })
  assert.equal(response.status, 200)
  const set = response.headers['set-cookie'][0]
  for (const part of ['__Host-fmm=', 'HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/'])
    assert.ok(set.includes(part))
  const cookie = set.split(';')[0]
  const game = await call('/index.html', undefined, { Cookie: cookie })
  assert.equal(game.status, 200)
  assert.ok(game.text.includes('id="world"'))
  const { ticket } = JSON.parse((await call('/api/ticket', {}, { Cookie: cookie })).text)
  server.reload()
  const ws = new WebSocket(base.replace('https:', 'wss:') + '/ws', {
    ca,
    headers: { Cookie: cookie },
    origin: base,
    handshakeTimeout: 5000,
  })
  await once(ws, 'open')
  const welcome = next(ws, 'welcome')
  ws.send(JSON.stringify({ type: 'hello', ticket }))
  assert.equal((await welcome).players.length, 1)
  const closed = once(ws, 'close', { signal: AbortSignal.timeout(5000) })
  ws.send('x'.repeat(2500))
  assert.equal((await closed)[0], 1009)
})
