import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { zoneKeys } from '../src/rules.ts'
import { releaseFiles, sites } from '../scripts/pack-policy.ts'
import { publish, verifyPublic, waitForRelease } from '../scripts/publish-worker.mjs'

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

const html = '<style id="game-ui">body{margin:0}</style><script src="./assets/index-test.js"></script>'
function setup() {
  const { index, files } = build()
  const events = []
  const args = {
    channel: 'main',
    branch: 'main',
    index,
    read: async (file) => files.get(file),
    deploy: async () => events.push('deploy'),
    verify: async () => events.push('verify'),
  }
  const web = new Map([
    ['/', html],
    ['/' + manifest, JSON.stringify(index)],
    ...[...files].map(([f, b]) => ['/packs/' + f, b]),
  ])
  const download = async (url, opts) => {
    assert.equal(new URL(url).origin, sites.main)
    assert.equal(opts.redirect, 'error')
    const path = new URL(url).pathname
    events.push(path)
    const body = web.get(path)
    return body ? new Response(body) : new Response(null, { status: 404 })
  }
  return { index, files, events, args, web, download }
}
test('正式站构建整体发布，随后验收同站页面、清单和五个资源包', async () => {
  const { args, events, index, download, web } = setup()
  await publish(args)
  assert.deepEqual(events, ['deploy', 'verify'])
  events.length = 0
  await verifyPublic(index, html, download)
  assert.deepEqual(events.sort(), [...web.keys()].sort())
})
test('边缘节点暂时保留旧版时只重试验收，持续不一致时明确失败', async () => {
  const { args, events, index, download, web } = setup()
  const stale = html.replace('test.js', 'other.js')
  web.set('/', stale)
  let elapsed = 0
  const verify = () => verifyPublic(index, html, download)
  await publish({
    ...args,
    verify: () =>
      waitForRelease(verify, async (ms) => {
        elapsed += ms
        if (elapsed >= 65000) web.set('/', html)
      }),
  })
  assert.equal(events.filter((v) => v === 'deploy').length, 1)
  assert.equal(events.filter((v) => v.startsWith('/packs/')).length, 5)
  web.set('/', stale)
  let failures = 0
  await assert.rejects(
    waitForRelease(verify, async () => {
      if (++failures > 12) throw Error('未停止')
    }),
    /其他构建/
  )
})
test('发布前拒绝其他站点、异常路径、缺失和损坏的包', async () => {
  for (const change of [
    (a) => (a.channel = 'preview'),
    (a) => (a.branch = 'multiplayer'),
    (a) => (a.index = build('preview').index),
    (a) => (a.index.packs.garden.file = '../' + a.index.packs.garden.file),
    (a) => (a.index.packs.hill = a.index.packs.town),
    (a) => delete a.index.packs.town,
    (a) => (a.index.format = 0),
    (a) => a.index.packs.courage.size++,
    (a) => (a.index.packs.hill.raw = -1),
    (a) => (a.read = async () => null),
    (a) => (a.read = async (f) => Buffer.alloc([...build().files.get(f)].length)),
  ]) {
    const { args, events } = setup()
    change(args)
    await assert.rejects(publish(args))
    assert.deepEqual(events, [])
  }
  assert.equal(releaseFiles(build('preview').index, 'preview').length, 5)
})
test('发布或验收失败时返回错误', async () => {
  const { args, events } = setup()
  const fail = async () => {
    throw Error('failed')
  }
  await assert.rejects(publish({ ...args, deploy: fail }), /failed/)
  assert.deepEqual(events, [])
  await assert.rejects(publish({ ...args, verify: fail }), /failed/)
  assert.deepEqual(events, ['deploy'])
})
test('页面、样式、清单或任一站内资源与本次构建不符时验收失败', async () => {
  for (const change of [
    (w) => w.set('/', html.replace('test.js', 'other.js')),
    (w) => w.set('/', html.replace('margin', 'padding')),
    (w) => w.set('/' + manifest, JSON.stringify(build('main', 'B').index)),
    (w) => w.delete('/' + manifest),
    ...[...build().files].flatMap(([f, b]) => [
      (w) => w.delete('/packs/' + f),
      (w) => w.set('/packs/' + f, Buffer.alloc(b.length)),
    ]),
  ]) {
    const { index, web, download } = setup()
    change(web)
    await assert.rejects(verifyPublic(index, html, download))
  }
})
