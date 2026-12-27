import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createUpdater, release } from '../updater.cjs'

const bytes = Buffer.from('d0cf11e0a1b11ae10102030405', 'hex')
const repo = 'example/game'
const metadata = 'https://api.github.com/repos/' + repo + '/releases/latest'
const mirror = 'https://release-assets.githubusercontent.com/download'
const version = '2.9.1'
function example() {
  const name = 'FMM-Garden-2.10.0-windows-x64.msi'
  return {
    tag_name: 'v2.10.0-main',
    draft: false,
    prerelease: false,
    assets: [
      {
        name,
        state: 'uploaded',
        size: bytes.length,
        digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'),
        browser_download_url: 'https://github.com/' + repo + '/releases/download/v2.10.0-main/' + name,
      },
    ],
  }
}
async function fixture(t, download = () => new Response(bytes), redirect = mirror) {
  const folder = await mkdtemp(join(tmpdir(), 'garden-update-'))
  t.after(() => rm(folder, { recursive: true, force: true, maxRetries: 5 }))
  const calls = []
  const launches = []
  const body = example()
  const update = createUpdater({
    repository: repo,
    folder,
    version,
    async request(url, options) {
      calls.push(url)
      assert.equal(options.redirect, 'manual')
      assert.equal(options.credentials, 'omit')
      assert(!('authorization' in options.headers))
      if (url === metadata) return Response.json(body)
      if (url === body.assets[0].browser_download_url) return Response.redirect(redirect)
      assert.equal(url, mirror)
      return download(options)
    },
    async install(file) {
      assert.deepEqual(await readFile(file), bytes)
      launches.push(file)
    },
    onLaunch() {
      launches.push('quit')
    },
  })
  function send(action) {
    return JSON.parse(update({ action }))
  }
  async function until(phase) {
    for (let n = 0; n < 300; n++) {
      const status = send('updateStatus')
      if (status.phase === phase) return status
      await delay(10)
    }
    assert.equal(send('updateStatus').phase, phase)
  }
  async function start() {
    assert.equal(send('updateCheck').phase, 'checking')
    assert.equal((await until('available')).version, '2.10.0')
    assert.equal(send('updateDownload').phase, 'downloading')
  }
  return { send, until, start, calls, launches, folder, update }
}

test('only a newer main release with one matching, bounded, digested Windows asset is offered', () => {
  assert.equal(release(example(), repo, version).size, bytes.length)
  for (const installed of ['2.10.0', '2.10.1', '3.0.0']) assert(!release(example(), repo, installed))
  for (const changes of [
    { draft: true },
    { prerelease: true },
    { tag_name: 'v2.10.0-preview' },
    { tag_name: 'v02.10.0-main' },
    { tag_name: 'v2.100.0-main' },
    { assets: [] },
    { assets: [...example().assets, ...example().assets] },
  ])
    assert.throws(() => release({ ...example(), ...changes }, repo, version))
  for (const changes of [
    { state: 'new' },
    { size: -1 },
    { size: 536870913 },
    { size: '50' },
    { name: 'wrong.msi' },
    { digest: null },
    { digest: 'sha1:a' },
    { browser_download_url: 'https://foreign.invalid/x' },
  ]) {
    const body = example()
    Object.assign(body.assets[0], changes)
    assert.throws(() => release(body, repo, version))
  }
})

test('no network at startup, no caller paths, no launch without an explicit request after verification', async (t) => {
  const { start, send, launches, until, calls, update } = await fixture(t)
  assert.equal(send('updateInstall').phase, 'idle')
  assert.equal(send('updateDownload').phase, 'idle')
  assert.throws(() => update({ action: 'updateCheck', url: 'https://foreign.invalid' }))
  assert.throws(() => update({ action: 'updateInstall', path: 'other.msi' }))
  assert.deepEqual(calls, [])
  await start()
  const result = await until('ready')
  assert.deepEqual(calls, [metadata, example().assets[0].browser_download_url, mirror])
  assert.deepEqual(launches, [])
  assert.equal(result.received, bytes.length)
  assert(!('path' in result || 'url' in result || 'digest' in result))
  assert.equal(send('updateInstall').phase, 'opening')
  send('updateInstall')
  await until('opened')
  assert.equal(launches.length, 2)
  assert.equal(launches[1], 'quit')
})

test('changed bytes at confirmation time block installation', async (t) => {
  const { start, send, until, folder, launches } = await fixture(t)
  await start()
  await until('ready')
  const [name] = await readdir(folder)
  await writeFile(join(folder, name), Buffer.from(bytes).fill(0, 9))
  send('updateInstall')
  await until('invalid')
  assert.deepEqual(launches, [])
})

test('truncation, length mismatch, wrong hash and untrusted redirects never reach the installer', async (t) => {
  for (const [download, url] of [
    [() => new Response(bytes.slice(1))],
    [() => new Response(Buffer.concat([bytes, bytes]))],
    [() => new Response(bytes, { headers: { 'Content-Length': '9000' } })],
    [() => new Response(Buffer.from(bytes).fill(0, 9))],
    [null, 'https://foreign.invalid/download'],
    [null, mirror.replace('https:', 'http:')],
    [null, mirror.replace('com/', 'com:3000/')],
  ]) {
    const { start, send, until, folder, launches } = await fixture(t, download, url)
    await start()
    await until('invalid')
    assert.equal(send('updateInstall').phase, 'invalid')
    assert.deepEqual(launches, [])
    assert.deepEqual(await readdir(folder), [])
  }
})

test('cancellation removes the partial download and a late result cannot replace the next check', async (t) => {
  const { send, start, until, folder } = await fixture(
    t,
    ({ signal }) =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(bytes.subarray(0, 5))
            signal.addEventListener('abort', () => controller.error(Error('stopped')))
          },
        })
      )
  )
  await start()
  for (let i = 0; i < 300 && !send('updateStatus').received; i++) await delay(10)
  assert.equal(send('updateStatus').received, 5)
  assert.equal(send('updateCancel').phase, 'cancelled')
  send('updateCheck')
  await until('available')
  for (let i = 0; i < 300 && (await readdir(folder)).length; i++) await delay(10)
  assert.deepEqual(await readdir(folder), [])
  assert.equal(send('updateStatus').phase, 'available')
})
