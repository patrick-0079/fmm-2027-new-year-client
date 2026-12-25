// Run from the client root after building a trusted Linux server checkout.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempDisposableSync, readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { driver } from '../client/tests/driver.mjs'
import { compatible } from '../client/src/network/version.ts'

assert(process.argv[2], 'npm run test:server -- <server-checkout> [release-binary]')
const server = resolve(process.argv[2])
const files = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
    .sort()
const local = resolve('protocol')
const remote = join(server, 'protocol')
assert.deepEqual(files(local), files(remote), '协议文件清单不一致')
for (const file of files(local)) {
  assert(readFileSync(join(local, file)).equals(readFileSync(join(remote, file))), '协议副本不同 ' + file)
}
assert(readFileSync(join(local, 'catalog.json')).equals(readFileSync(join(server, 'catalog.json'))))
console.log('PASS protocol snapshot and catalog')
if (process.argv[3] === '--compare-only') process.exit(0)
assert.equal(process.platform, 'linux', 'Linux is required to start the game server')
const bin = resolve(process.argv[3] || join(server, 'target/release/fmm-game'))
const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const { port } = listener.address()
await new Promise((done) => listener.close(done))
using directory = mkdtempDisposableSync(join(tmpdir(), 'fmm-contract-'))
const root = directory.path
const origin = 'http://127.0.0.1:4390'
const env = {
  PATH: process.env.PATH,
  LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH,
  HOME: root,
  FMM_DB: join(root, 'test.sqlite'),
  FMM_LOG_DIR: join(root, 'logs'),
  FMM_BACKUPS: join(root, 'backups'),
  FMM_BIND: '127.0.0.1',
  PORT: String(port),
  FMM_CLIENT_ORIGINS: origin,
  FMM_GAME_PAUSES: '[]',
}
const { call, login, connect, post } = driver('http://127.0.0.1:' + port, origin)
const password = randomBytes(16).toString('hex')
let service
const peers = []
try {
  for (const [id, name] of [
    ['guest_one', '雪松'],
    ['guest_two', '小鹿'],
  ])
    execFileSync(bin, ['account', 'add', id, name, '--password-stdin'], {
      env,
      cwd: root,
      input: password,
      stdio: ['pipe', 'ignore', 'inherit'],
      timeout: 10000,
    })
  service = spawn(bin, ['serve'], { env, cwd: root, stdio: ['ignore', 'ignore', 'inherit'] })
  await once(service, 'spawn')
  for (let i = 0; i < 120; i++) {
    assert.equal(service.exitCode, null, 'server exited early')
    const response = await call('/api/login', { method: 'HEAD' }).catch(() => undefined)
    if (response) {
      assert.equal(response.status, 204)
      assert.equal(compatible(response.headers), 'ready')
      assert(response.headers.get('x-fmm-catalog'))
      break
    }
    if (i === 119) throw Error('server startup timed out')
    await delay(50)
  }
  for (const id of ['guest_one', 'guest_two']) peers.push(await connect(await login(id, password)))
  const [first, second] = peers
  assert.equal(second.welcome.peers[0].id, first.welcome.id)
  const { peer } = await first.wait((m) => m.type === 'join' && m.peer.id === second.welcome.id)
  for (const key of ['profile', 'account', 'token', 'stock']) assert.equal(peer[key], undefined)
  await second.close()
  await first.wait((m) => m.type === 'leave' && m.id === second.welcome.id)
  await first.close()
  for (const peer of peers) await post('logout', {}, peer.token)
  console.log('PASS client OPAQUE, ticket, two WebSocket peers, public roster and logout')
} finally {
  for (const peer of peers) peer.ws.terminate()
  if (service?.pid && service.exitCode === null && !service.signalCode) {
    const exited = once(service, 'exit')
    service[Symbol.dispose]()
    await exited
  }
}
