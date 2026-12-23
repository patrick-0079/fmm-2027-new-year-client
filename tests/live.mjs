import { sites } from '../scripts/pack-policy.ts'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { launch, output, watch } from './browser-support.mjs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
const channel = process.argv[2] ?? 'main'
assert.ok(Object.hasOwn(sites, channel))
const debug = channel === 'preview'
const browser = await launch()
const hash = (b) => createHash('sha256').update(b).digest('hex')
try {
  const root = 'tmp/workers/' + channel
  const site = sites[channel]
  const base = site + '/packs/'
  const index = JSON.parse(await readFile(join(root, 'game-packs.json'), 'utf8'))
  assert.equal(index.channel, channel)
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = watch(p)
  const responses = []
  p.on('response', (r) => {
    if (r.url().includes('.pack') || r.url().includes('/assets/')) responses.push(r)
  })
  p.on('console', (msg) => {
    if (msg.type() === 'warning' && msg.text().includes('资源包')) console.warn(msg.text())
  })
  p.on('requestfailed', (req) => console.warn('请求失败', req.url(), req.failure()?.errorText))
  const response = await p.goto(site + '/?debug=1', { timeout: 60000 })
  const route = await response.serverAddr()
  console.log('直连', route?.ipAddress, route?.port, 'Cloudflare', response.headers()['cf-ray'])
  assert.equal(route?.port, 443)
  assert.ok(route && !['127.0.0.1', '::1'].includes(route.ipAddress))
  assert.equal(response.status(), 200)
  assert.equal((await p.title()).startsWith('【单机预览】'), channel === 'preview')
  assert.equal(response.headers()['x-robots-tag']?.includes('noindex') ?? false, channel === 'preview')
  await p.waitForSelector('#hud:visible', { timeout: 60000 })
  assert.equal(await p.locator('#hud').evaluate((el) => getComputedStyle(el).position), 'fixed')
  assert.equal(await p.locator('style#game-ui').count(), 1)
  assert.equal(await p.locator('#debug-open').count(), Number(debug))
  assert.equal(await p.locator('#debug').isVisible(), false)
  await p.keyboard.press('F3')
  // Worker builds may use a different compression library. Pin the expected URLs
  // to the manifest in the deployed JS, then verify every downloaded digest.
  const remote = process.env.CF_BUILD === '1'
  if (remote) {
    const entry = responses.find((r) => r.status() === 200 && /\/assets\/index-[\w-]+\.js$/.test(r.url()))
    assert.ok(entry, 'Missing published entry')
    const code = (await entry.body()).toString('utf8')
    for (const [zone, item] of Object.entries(index.packs)) {
      const match = code.match(new RegExp(channel + '-' + zone + '-([0-9a-f]{64})[.]pack'))
      assert.ok(match, zone)
      item.file = match[0]
      item.hash = match[1]
    }
  }
  await p.waitForFunction(
    (urls) => urls.every((url) => performance.getEntriesByName(url, 'resource').length > 0),
    Object.values(index.packs).map(({ file }) => base + file),
    { timeout: 60000, polling: 310 }
  )
  if (debug) {
    await p.waitForSelector('#debug #stats:visible')
    await p.waitForFunction(() => document.getElementById('stats').innerText.includes('5/5'))
    assert.match(await p.innerText('#stats'), /5\/5\s+(?:站内包|缓存)/)
    assert.match(await p.innerText('#debug'), /模拟北京时间/)
  } else {
    assert.equal(await p.locator('#debug,#debug-open,#stats,#wire,#trial').count(), 0)
  }
  await p.waitForTimeout(850)
  await p.screenshot({ path: output + 'live-' + channel + '.jpg', quality: 94 })
  console.log(channel, site)
  if (debug) {
    await p.keyboard.press('F3')
    await p.waitForSelector('#debug', { state: 'hidden' })
  }
  assert.equal(await p.evaluate(() => Boolean(window.game || window.audio)), false)
  for (const r of responses)
    console.log(
      '  ',
      r.status(),
      Math.round(r.request().timing().responseEnd) + 'ms',
      r
        .url()
        .replace(site, '')
        .replace(/-[0-9a-f]{64}/, '')
    )
  if (!remote)
    for (const r of responses.filter((r) => r.url().includes('/assets/'))) {
      const file = new URL(r.url()).pathname.slice(1)
      assert.equal(hash(await r.body()), hash(await readFile(join(root, file))), file)
    }
  const files = responses.filter((r) => r.url().endsWith('.pack'))
  for (const item of Object.values(index.packs)) {
    const pack = files.find((r) => r.url() === base + item.file && r.status() === 200)
    assert.ok(pack, item.file)
    assert.equal((await pack.serverAddr())?.port, 443)
    assert.equal(hash(await pack.body()), item.hash)
  }
  assert.equal(files.length, Object.keys(index.packs).length)
  assert.ok(files.every((r) => r.url().startsWith(base)))
  assert.ok(!errors.length, errors.join('\n'))
  for (const [id, k] of Object.entries({ menu: 'O', camera: 'V', bag: 'B', 'dress-up': 'Y' }))
    assert((await p.getAttribute('#' + id, 'aria-keyshortcuts')).split(' ').includes(k))
  await p.keyboard.press('o')
  await p.waitForSelector('#options:visible')
  await p.keyboard.press('/')
  await p.waitForSelector('#key-page:visible')
  assert.equal((await p.innerText('#key-groups')).includes('F3'), debug)
  await p.keyboard.press('x')
  await p.waitForSelector('#options:visible')
  await p.keyboard.press('x')
  await p.keyboard.press('b')
  await p.keyboard.press('y')
  await p.keyboard.press('ArrowRight')
  await p.waitForSelector('#ensemble-list [data-choice="spring"]:focus')
  await p.keyboard.press('Enter')
  await p.waitForSelector('#backpack:visible')
  assert.match(await p.innerText('#wearing'), /朱砂贺岁/)
  await p.keyboard.press('b')
  await p.keyboard.press('p')
  await p.waitForSelector('#shutter:visible')
  await p.keyboard.press('t')
  await p.waitForSelector('#selfie[aria-pressed=true]')
  await p.waitForTimeout(305)
  await p.keyboard.press('q')
  await p.waitForSelector('#last-shot:visible')
  await p.keyboard.press('k')
  await p.waitForFunction(() => document.getElementById('photo').naturalWidth > 100)
  await p.screenshot({ path: output + 'live-' + channel + '-album.jpg', quality: 92 })
  assert.deepEqual(errors, [])
  await p.close()
  console.log('PASS', channel, '线上构建、资源分区、调试入口、按键指南、衣橱、背包与相机')
} finally {
  await browser.close()
}
