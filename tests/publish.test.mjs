import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { configPath, siteConfig } from '../scripts/site.mjs'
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
const previewHtml = '<title>【单机预览】芙芙的跨年夜</title>' + html
function setup(channel = 'main') {
  const { index, files } = build(channel)
  const events = []
  const headers = new Headers()
  if (channel === 'preview') headers.set('X-Robots-Tag', 'noindex, nofollow')
  const args = {
    channel,
    branch: channel,
    index,
    read: async (file) => files.get(file),
    deploy: async (command) => {
      events.push('deploy')
      assert.deepEqual(
        command,
        channel === 'preview'
          ? ['preview', '--config', configPath(channel), '--name', 'preview']
          : ['deploy', '--config', configPath(channel)]
      )
    },
    verify: async () => events.push('verify'),
  }
  const web = new Map([
    ['/', channel === 'preview' ? previewHtml : html],
    ['/' + manifest, JSON.stringify(index)],
    ...[...files].map(([f, b]) => ['/packs/' + f, b]),
  ])
  const download = async (url, opts) => {
    assert.equal(new URL(url).origin, sites[channel])
    assert.equal(opts.redirect, 'error')
    const path = new URL(url).pathname
    events.push(path)
    const body = web.get(path)
    return body ? new Response(body, { headers }) : new Response(null, { status: 404 })
  }
  return { index, files, events, args, web, download, headers }
}
test('同一 Worker 在正式域名启用原生预览，两个发布命令读取独立构建目录', async () => {
  const site = 'https://garden.example.invalid'
  const main = siteConfig('main', site, 'garden')
  const preview = siteConfig('preview', 'https://preview.garden.example.invalid', 'garden')
  assert.equal(main.name, 'garden')
  assert.throws(() => siteConfig('main', 'http://invalid', 'garden'))
  assert.throws(() => siteConfig('main', site + '/path', 'garden'))
  assert.throws(() => siteConfig('main', site, ''))
  assert.equal(preview.name, main.name)
  assert.equal(main.assets.directory, '../workers/main')
  assert.equal(preview.assets.directory, '../workers/preview')
  assert.equal(main.workers_dev, false)
  assert.equal(main.preview_urls, false)
  assert.equal(main.routes.length, 1)
  const [domain] = main.routes
  assert.equal(domain.custom_domain, true)
  assert.equal(domain.previews_enabled, true)
  assert.notEqual(domain.enabled, false)
  assert.equal(site, 'https://' + domain.pattern)
  assert.ok(preview.previews)
  assert.equal(preview.routes, undefined)
  assert.equal(preview.route, undefined)
})
test('正式站构建整体发布，随后验收同站页面、清单和五个资源包', async () => {
  const { args, events, index, download, web } = setup()
  await publish(args)
  assert.deepEqual(events, ['deploy', 'verify'])
  events.length = 0
  await verifyPublic(index, html, download)
  assert.deepEqual(events.sort(), [...web.keys()].sort())
})
test('单机预览只发布到命名预览，验收预览首页、清单和五个同域资源包', async () => {
  const { args, events, index, download, web } = setup('preview')
  await publish({ ...args, verify: () => verifyPublic(index, previewHtml, download) })
  assert.equal(events.shift(), 'deploy')
  assert.deepEqual(events.sort(), [...web.keys()].sort())
})
test('预览发布前拒绝正式分支、其他分支、正式清单和混入的正式资源包', async () => {
  for (const change of [
    (a) => (a.branch = undefined),
    (a) => (a.branch = 'main'),
    (a) => (a.branch = 'codex/multiplayer'),
    (a) => (a.index = build('main').index),
    (a) => (a.index.packs.garden = build('main').index.packs.garden),
  ]) {
    const { args, events } = setup('preview')
    change(args)
    await assert.rejects(publish(args), /分支与发布目标不符|通道不符|资源项无效/)
    assert.deepEqual(events, [])
  }
})
test('预览缺少 noindex、标题或资源错误，以及任一单机站包含联机入口时验收失败', async () => {
  for (const change of [
    ({ headers }) => headers.delete('X-Robots-Tag'),
    ({ headers }) => headers.set('X-Robots-Tag', 'nofollow'),
    ({ web }) => web.set('/', html),
    ({ web }) => web.set('/', previewHtml.replace('test.js', 'other.js')),
    ({ web }) => web.set('/' + manifest, JSON.stringify(build('main').index)),
  ]) {
    const site = setup('preview')
    change(site)
    await assert.rejects(verifyPublic(site.index, previewHtml, site.download))
  }
  for (const channel of ['main', 'preview']) {
    const { index, download, web } = setup(channel)
    const page = web.get('/')
    web.set('/', page + '<button data-garden="online">进入联机模式</button>')
    await assert.rejects(verifyPublic(index, page, download), /联机入口/)
  }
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
  assert.equal(events.filter((v) => v.startsWith('/packs/')).length, zoneKeys.length)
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
  assert.equal(releaseFiles(build('preview').index, 'preview').length, zoneKeys.length)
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
