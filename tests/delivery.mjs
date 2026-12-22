// Build with a second HTTP origin serving the same bytes an R2 bucket would
// serve. No account, real uploads or changes to the user's .env are needed.
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { build, preview } from 'vite'
import { launch, output, watch } from './browser-support.mjs'

const outDir = 'tmp/delivery'
let mode = 'good'
let hits = []
let runtimeHits = 0
const remote = createServer(async (req, res) => {
  const name = req.url.split('/').at(-1)
  if (!/^preview-(garden|town|courage|hill|meadow)-[0-9a-f]{64}\.pack$/.test(name)) {
    res.writeHead(404).end()
    return
  }
  hits.push(name)
  if (req.url.startsWith('/manual/')) runtimeHits++
  if (mode === 'down') {
    res.writeHead(503, { 'Access-Control-Allow-Origin': '*' }).end()
    return
  }
  const bytes = await readFile(join(outDir, 'packs', name))
  if (mode === 'corrupt') bytes[121] ^= 8
  if (mode === 'partial' || (mode === 'stalled' && name.includes('garden'))) {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Access-Control-Allow-Origin': '*' })
    res.write(bytes.subarray(0, 145))
    // Deliberately leave one response open until the browser aborts it.
    if (mode === 'partial') res.end()
    return
  }
  if (mode === 'slow' && name.includes('garden')) {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Access-Control-Allow-Origin': '*' })
    const span = Math.ceil(bytes.length / 5)
    for (let i = 0; i < 5; i++) {
      if (i) await new Promise((resolve) => setTimeout(resolve, 1570))
      res.write(bytes.subarray(i * span, (i + 1) * span))
    }
    return res.end()
  }
  res
    .writeHead(200, { 'Content-Type': 'application/octet-stream', 'Access-Control-Allow-Origin': '*' })
    .end(bytes)
})
remote.listen(0, '127.0.0.1')
await once(remote, 'listening')
process.env.VITE_PACK_BASE_URL = 'http://127.0.0.1:' + remote.address().port + '/2027-new-year/packs/preview/'
process.env.PACK_CHANNEL = 'preview'
let browser, server
try {
  await build({ mode: 'debug', build: { outDir, emptyOutDir: true }, logLevel: 'warn' })
  server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 4209 }, logLevel: 'warn' })
  const url = server.resolvedUrls.local[0]
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1200, height: 720 } })
  const errors = watch(page)
  async function load(source) {
    await page.goto(url)
    await page.waitForSelector('#hud', { state: 'visible' })
    await page.keyboard.press('F3')
    await page.waitForFunction(() => document.querySelector('#stats').innerText.includes('5/5'), null, {
      timeout: 24500,
    })
    const info = await page.locator('#stats').innerText()
    console.log(
      mode,
      info.split('\n').find((line) => line.includes('5/5')),
      '远端请求',
      hits.length
    )
    assert.ok(info.replace(/\s+/g, ' ').includes('5/5 ' + source), info + ' 预期 ' + source)
    assert.ok(await page.evaluate(() => !window.game))
    assert.deepEqual(errors, [])
  }
  await load('R2')
  assert.equal(hits.length, 5)
  await page.screenshot({ path: output + 'remote-pack.png' })
  await page.evaluate(() => caches.delete('fufu-new-year-2027-v1'))
  mode = 'slow'
  hits = []
  await load('R2')
  assert.equal(hits.length, 5)
  console.log('PASS 慢速持续下载不会重新请求')
  hits = []
  mode = 'down'
  await load('缓存')
  assert.deepEqual(hits, [])
  await page.evaluate(async () => {
    const cache = await caches.open('fufu-new-year-2027-v1')
    for (const req of await cache.keys())
      if (req.url.includes('garden')) await cache.put(req, new Response('bad-cache'))
  })
  mode = 'good'
  await load('R2')
  assert.equal(hits.length, 1)
  await page.evaluate(async () => {
    await caches.delete('fufu-new-year-2027-v1')
  })
  hits = []
  mode = 'corrupt'
  await load('站内包')
  assert.equal(hits.length, 5)
  await page.evaluate(async () => {
    await caches.delete('fufu-new-year-2027-v1')
  })
  hits = []
  const index = join(outDir, 'index.html')
  const html = await readFile(index, 'utf8')
  const manual = 'http://127.0.0.1:' + remote.address().port + '/manual/'
  await writeFile(
    index,
    html.replace('name="fufu-pack-base" content=""', 'name="fufu-pack-base" content="' + manual + '"')
  )
  mode = 'good'
  await load('R2')
  assert.equal(runtimeHits, 5)
  await page.evaluate(async () => {
    await caches.delete('fufu-new-year-2027-v1')
  })
  await writeFile(
    index,
    html.replace('name="fufu-pack-base" content=""', 'name="fufu-pack-base" content="::INVALID"')
  )
  hits = []
  await load('站内包')
  assert.equal(hits.length, 0)
  await page.evaluate(async () => {
    await caches.delete('fufu-new-year-2027-v1')
  })
  await writeFile(index, html)
  for (const fault of ['partial', 'stalled']) {
    hits = []
    mode = fault
    await load('站内包')
    assert.equal(hits.length, 5)
    await page.evaluate(() => caches.delete('fufu-new-year-2027-v1'))
  }
  await page.addInitScript(() => {
    if (sessionStorage.blockedCache) return
    sessionStorage.blockedCache = '1'
    Object.defineProperty(window, 'Worker', {
      value: class {
        constructor() {
          throw Error('Worker blocked')
        }
      },
    })
    Object.defineProperty(window, 'caches', { value: { open: () => new Promise(() => {}) } })
  })
  hits = []
  mode = 'good'
  await load('R2')
  assert.equal(hits.length, 5)
  console.log('PASS 部分包、下载停滞、缓存无响应、禁用工作线程')
  mode = 'down'
  hits = []
  await page.route(url + 'packs/**', (r) => r.abort())
  await load('生成回退')
  assert.ok(hits.length >= 5)
  await page.unroute(url + 'packs/**')
  await page.addInitScript(() => Object.defineProperty(window, 'DecompressionStream', { value: undefined }))
  hits = []
  await load('生成回退')
  assert.equal(hits.length, 0)
  console.log('PASS 跨域资源、运行时地址、缓存复用与修复、损坏、站内和本地生成回退')
} finally {
  await browser?.close()
  await server?.close()
  remote.closeAllConnections()
  remote.close()
}
