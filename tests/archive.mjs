import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { launch, watch } from './browser-support.mjs'
import { releaseFiles } from '../scripts/pack-policy.ts'
async function check(browser, debug) {
  const archive = unzipSync(await readFile(`artifacts/fufu-2027-web${debug ? '-debug' : ''}.zip`))
  const index = JSON.parse(new TextDecoder().decode(archive['game-packs.json']))
  const paths = releaseFiles(index, debug ? 'preview' : 'main').map((f) => '/walk/packs/' + f)
  const types = {
    js: 'text/javascript',
    css: 'text/css',
    html: 'text/html; charset=utf-8',
    json: 'application/json',
    svg: 'image/svg+xml',
    pack: 'application/octet-stream',
  }
  const hits = []
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0]
    const f = path === '/walk/' ? 'index.html' : path.slice(6)
    if (!path.startsWith('/walk/') || !Object.hasOwn(archive, f)) return res.writeHead(404).end()
    if (f.endsWith('.pack')) hits.push(path)
    res
      .writeHead(200, { 'Content-Type': types[f.split('.').pop()] || 'application/octet-stream' })
      .end(archive[f])
  })
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = 'http://127.0.0.1:' + server.address().port
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = watch(page)
    page.on('request', (r) => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith(origin + '/walk/')) errors.push(r.url())
    })
    await page.addInitScript(() =>
      window.addEventListener('fmm:ready', ({ detail }) => (window.port = detail))
    )
    await page.goto(origin + '/walk/')
    await page.waitForSelector('#hud:visible')
    await page.waitForFunction(
      () => performance.getEntriesByType('resource').filter((e) => e.name.endsWith('.pack')).length === 5
    )
    await page.waitForFunction(() => window.port?.districts().length === 5)
    assert.deepEqual(hits.sort(), paths.sort())
    assert.equal(await page.locator('#debug').count(), Number(debug))
    assert.deepEqual(errors, [])
    await page.close()
    console.log('PASS', debug ? '调试' : '正式', 'ZIP 从子目录加载五个资源包，无站外请求')
  } finally {
    server.closeAllConnections()
    server.close()
  }
}
const browser = await launch()
try {
  await check(browser, false)
  await check(browser, true)
} finally {
  await browser.close()
}
