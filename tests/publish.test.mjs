import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { zoneKeys } from '../src/rules.ts'
import { releaseFiles, obsolete, owned, sites, cdn } from '../scripts/pack-policy.ts'
import { publish, storage, verifyPublic } from '../scripts/publish-worker.mjs'

const manifest = 'game-packs.json'
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
function build(channel = 'main', version = 'A') {
  const files = new Map()
  const packs = {}
  for (const zone of zoneKeys) {
    const body = Buffer.from(zone + (zone === 'town' ? version : ''))
    const hash = digest(body)
    const file = [channel, zone, hash].join('-') + '.pack'
    files.set(file, body)
    packs[zone] = { file, hash, size: body.length, raw: body.length * 2 }
  }
  const index = { channel, format: 1, packs }
  return { index, files }
}
function setup(channel = 'main') {
  const before = build(channel)
  const current = build(channel, 'B')
  const bucket = new Map(before.files)
  bucket.set(manifest, Buffer.from(JSON.stringify(before.index)))
  const events = []
  async function request(method, file, options = {}) {
    const bytes = bucket.get(file)
    const tag = bytes && '"' + digest(bytes) + '"'
    if (method === 'GET')
      return bytes ? new Response(bytes, { headers: { etag: tag } }) : new Response(null, { status: 404 })
    if (method === 'PUT') {
      const pre = options.headers
      if ((pre['If-None-Match'] === '*' && bytes) || (pre['If-Match'] && pre['If-Match'] !== tag))
        return new Response(null, { status: 412 })
      const body = Buffer.from(options.body)
      bucket.set(file, body)
      if (file !== 'publish.lock') events.push(file === manifest ? 'manifest' : 'upload')
      return new Response(null, { headers: { etag: '"' + digest(body) + '"' } })
    }
    assert.equal(method, 'DELETE')
    if (file !== 'publish.lock') events.push('retire')
    bucket.delete(file)
    return new Response(null, { status: 204 })
  }
  const options = {
    channel,
    index: current.index,
    read: (f) => current.files.get(f),
    request,
    deploy: () => events.push('deploy'),
    verify: (origin) => events.push(origin ? 'origin' : 'cdn'),
  }
  return { bucket, options, events, before, current }
}
test('the publisher is restricted to the selected bucket, channel and generated files', () => {
  const { index, files } = build()
  const old = build('main', 'C').index.packs.town.file
  const preview = build('preview').index.packs.town.file
  const unknown = [
    '../' + old,
    preview,
    'tmp/' + old,
    'main-town-X.pack',
    'main-private-' + 'a'.repeat(64) + '.pack',
  ]
  assert.deepEqual(obsolete(index, 'main', [...files.keys(), ...unknown, old]), [old])
  assert.throws(() => releaseFiles(index, 'preview'))
  assert.throws(() => owned('other', old))
  const invalid = structuredClone(index)
  invalid.packs.town.file = preview
  assert.throws(() => releaseFiles(invalid, 'main'))
  const env = {
    R2_ACCOUNT_ID: '0'.repeat(32),
    R2_BUCKET: 'fmm',
    R2_ACCESS_KEY_ID: 'dummy',
    R2_SECRET_ACCESS_KEY: 'dummy',
  }
  assert.throws(() => storage('main', { ...env, R2_BUCKET: 'unrelated' }))
  assert.throws(() => storage('preview', env), /仅允许发布到正式站/)
  const send = storage('main', env)
  for (const file of [...unknown, manifest]) assert.throws(() => send('DELETE', file))
})
test('only the replaced pack is removed after both live sources verify', async () => {
  for (const channel of ['main', 'preview']) {
    const { options, events, bucket, current } = setup(channel)
    assert.deepEqual(await publish(options), { channel, uploaded: 1, reused: 4, retired: 1 })
    assert.deepEqual(events, ['upload', 'cdn', 'deploy', 'origin', 'manifest', 'retire'])
    assert.deepEqual([...bucket.keys()].sort(), [manifest, ...current.files.keys()].sort())
    assert.equal((await publish(options)).uploaded, 0)
    assert.equal(events.filter((x) => x === 'retire').length, 1)
  }
})
test('broken data, credentials and interrupted releases cannot retire working packs', async () => {
  for (const failure of ['local', 'cdn', 'write', 'deploy', 'origin']) {
    const { options, bucket, before } = setup()
    const { request } = options
    if (failure === 'local') options.read = () => Buffer.from('truncated')
    if (failure === 'cdn' || failure === 'origin')
      options.verify = (origin) => {
        if (origin === (failure === 'origin')) throw Error('offline')
      }
    if (failure === 'write')
      options.request = (method, file, settings) =>
        method === 'PUT' && file.endsWith('.pack')
          ? new Response(null, { status: 503 })
          : request(method, file, settings)
    if (failure === 'deploy')
      options.deploy = () => {
        throw Error('failed deploy')
      }
    await assert.rejects(publish(options))
    assert.deepEqual(JSON.parse(bucket.get(manifest)), before.index)
    for (const f of before.files.keys()) assert.ok(bucket.has(f))
  }
})
test('a competing release cannot overwrite the lock and an interrupted cleanup can resume', async () => {
  const { bucket, options, before } = setup()
  const { request } = options
  options.deploy = async () => {
    await assert.rejects(publish(options), /发布进行中/)
  }
  options.request = (method, file, settings) =>
    method === 'DELETE' && file.endsWith('.pack')
      ? new Response(null, { status: 503 })
      : request(method, file, settings)
  await assert.rejects(publish(options), /清理/)
  assert.deepEqual(JSON.parse(bucket.get(manifest)), options.index)
  assert.ok(bucket.has(before.index.packs.town.file))
  const result = await publish({ ...options, request })
  assert.equal(result.retired, 1)
  assert.ok(!bucket.has(before.index.packs.town.file))
  assert.equal(bucket.size, zoneKeys.length + 1)
})
test('a replaced lease or manifest stops publication before obsolete files can be removed', async () => {
  for (const key of ['publish.lock', manifest]) {
    const { bucket, options, before } = setup()
    options.deploy = () => bucket.set(key, Buffer.from('changed'))
    await assert.rejects(publish(options), /发布任务/)
    assert.equal(bucket.get(key).toString(), 'changed')
    assert.ok(bucket.has(before.index.packs.town.file))
  }
})
test('live verification checks CDN CORS, deployed entry and origin pack bytes', async () => {
  const { current } = setup('preview')
  const { index, files } = current,
    html = '<script src="./assets/demo-aB1.js"></script><style id="game-ui">#hud{position:fixed}</style>'
  let fault = ''
  async function get(url) {
    const isCDN = url.startsWith(cdn)
    const name = new URL(url).pathname.split('/').pop()
    if (!isCDN) assert.ok(url.startsWith(sites.preview))
    if (!name)
      return new Response(
        fault === 'site' ? 'old' : fault === 'style' ? html.replace('fixed', 'static') : html,
        { headers: { 'X-Robots-Tag': 'noindex' } }
      )
    if (name === manifest) return Response.json(index)
    return new Response(fault === 'body' ? 'truncated' : files.get(name), {
      headers: { 'Access-Control-Allow-Origin': fault === 'cors' ? 'null' : sites.preview },
    })
  }
  await verifyPublic(index, html, false, get)
  await verifyPublic(index, html, true, get)
  fault = 'cors'
  await assert.rejects(verifyPublic(index, html, false, get), /跨域/)
  fault = 'body'
  await assert.rejects(verifyPublic(index, html, true, get), /下载不一致/)
  fault = 'site'
  await assert.rejects(verifyPublic(index, html, true, get), /其他构建/)
  fault = 'style'
  await assert.rejects(verifyPublic(index, html, true, get), /样式/)
})
