// Serve a real build over one origin, injecting faults only into the pack responses.
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { build } from 'vite'
import { launch, output, watch } from './browser-support.mjs'
const outDir = 'tmp/delivery'
await build({ mode: 'debug', build: { outDir, emptyOutDir: true }, logLevel: 'warn' })
let mode = 'good'
let hits = []
const types = {
  js: 'text/javascript',
  css: 'text/css',
  html: 'text/html; charset=utf-8',
  json: 'application/json',
  svg: 'image/svg+xml',
}
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const name = path.split('/').at(-1)
  if (
    !/^\/packs\/preview-(garden|town|courage|hill|meadow|ridge|dream|tide)-[0-9a-f]{64}\.pack$/.test(path)
  ) {
    if (!/^\/(?:assets\/[\w.-]+|star\.svg)?$/.test(path)) return res.writeHead(404).end()
    const file = name ? path.slice(1) : 'index.html'
    try {
      const body = await readFile(join(outDir, file))
      res.writeHead(200, { 'Content-Type': types[file.split('.').pop()] }).end(body)
    } catch {
      res.writeHead(404).end()
    }
    return
  }
  const first = !hits.includes(name)
  hits.push(name)
  if (mode === 'missing') return res.writeHead(404).end()
  if (mode === 'down' || (mode === 'retry' && first)) return res.writeHead(503).end()
  const bytes = await readFile(join(outDir, 'packs', name))
  if (mode === 'corrupt') bytes[121] ^= 8
  if (mode === 'partial' || (mode === 'stalled' && name.includes('garden'))) {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' })
    res.write(bytes.subarray(0, 145))
    // Deliberately leave one response open until the browser aborts it.
    if (mode === 'partial') res.end()
    return
  }
  if (mode === 'slow' && name.includes('garden')) {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' })
    const span = Math.ceil(bytes.length / 5)
    for (let i = 0; i < 5; i++) {
      if (i) await new Promise((resolve) => setTimeout(resolve, 1570))
      res.write(bytes.subarray(i * span, (i + 1) * span))
    }
    return res.end()
  }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(bytes)
})

server.listen(0, '127.0.0.1')
await once(server, 'listening')
let browser
try {
  const url = 'http://127.0.0.1:' + server.address().port + '/'
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1200, height: 720 } })
  const errors = watch(page)
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(url)) errors.push(req.url())
  })
  async function load(source) {
    await page.goto(url)
    await page.waitForSelector('#hud', { state: 'visible' })
    await page.keyboard.press('F3')
    await page.waitForFunction(() => document.querySelector('#stats').innerText.includes('8/8'), null, {
      timeout: 24500,
    })
    const info = await page.locator('#stats').innerText()
    console.log(
      mode,
      info.split('\n').find((line) => line.includes('8/8')),
      '站内请求',
      hits.length
    )
    assert.ok(info.replace(/\s+/g, ' ').includes('8/8 ' + source), info + ' 预期 ' + source)
    assert.ok(await page.evaluate(() => !window.game))
    assert.deepEqual(errors, [])
  }

  const clear = () => page.evaluate(() => caches.delete('fufu-new-year-2027-v1'))
  async function check(state, source, n, flush = true) {
    if (flush) await clear()
    hits = []
    mode = state
    await load(source)
    assert.equal(hits.length, n, state)
  }
  await check('good', '站内包', 8, false)
  await page.screenshot({ path: output + 'local-pack.png' })
  await check('slow', '站内包', 8)
  await check('down', '缓存', 0, false)
  await page.evaluate(async () => {
    const cache = await caches.open('fufu-new-year-2027-v1')
    for (const req of await cache.keys())
      if (req.url.includes('garden')) await cache.put(req, new Response('bad-cache'))
  })
  await check('good', '站内包', 1, false)
  await check('retry', '站内包', 16)
  for (const fault of ['corrupt', 'partial', 'down']) await check(fault, '生成回退', 16)
  for (const fault of ['missing', 'stalled']) await check(fault, '生成回退', 8)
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

  await check('good', '站内包', 8)
  await page.addInitScript(() => Object.defineProperty(window, 'DecompressionStream', { value: undefined }))
  await check('good', '生成回退', 0, false)
  console.log('PASS 站内加载、缓存复用与修复、失败重试、下载停滞、缓存不可用及本地生成')
} finally {
  await browser?.close()
  server.closeAllConnections()
  server.close()
}
