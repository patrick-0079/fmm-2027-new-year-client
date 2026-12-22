import { sites, cdn as cdnRoot } from '../scripts/pack-policy.ts'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { launch, output, watch } from './browser-support.mjs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
const browser = await launch()
const hash = (b) => createHash('sha256').update(b).digest('hex')
try {
  for (const channel of process.argv[2] ? [process.argv[2]] : ['preview', 'main']) {
    assert.ok(Object.hasOwn(sites, channel))
    const root = 'tmp/workers/' + channel
    const site = sites[channel]
    const cdn = cdnRoot + channel + '/'
    const index = JSON.parse(await readFile(join(root, 'game-packs.json'), 'utf8'))
    const debug = channel === 'preview'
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
    if (debug) assert.match(response.headers()['x-robots-tag'], /noindex/)
    await p.waitForSelector('#hud:visible', { timeout: 60000 })
    assert.equal(await p.locator('#hud').evaluate((el) => getComputedStyle(el).position), 'fixed')
    assert.equal(await p.locator('style#game-ui').count(), 1)
    await p.keyboard.press('F3')
    if (debug)
      await p.waitForFunction(() => document.querySelector('#stats')?.textContent.includes('5/5'), null, {
        timeout: 60000,
      })
    await p.waitForFunction(
      (urls) => urls.every((url) => performance.getEntriesByName(url, 'resource').length > 0),
      Object.values(index.packs).map(({ file }) => cdn + file),
      { timeout: 60000, polling: 310 }
    )
    await p.waitForTimeout(850)
    await p.screenshot({ path: output + 'live-' + channel + '.jpg', quality: 94 })
    const text = await p.locator('#stats').allTextContents()
    console.log(
      channel,
      site,
      text.flatMap((s) => s.split('\n').filter((line) => line.includes('5/5')))
    )
    assert.equal(await p.locator('#debug').count(), Number(debug))
    assert.equal(await p.evaluate(() => Boolean(window.game || window.audio)), false)
    for (const r of responses)
      console.log(
        '  ',
        r.status(),
        Math.round(r.request().timing().responseEnd) + 'ms',
        r
          .url()
          .replace(cdn, 'R2/')
          .replace(site, '')
          .replace(/-[0-9a-f]{64}/, '')
      )
    for (const r of responses.filter((r) => r.url().includes('/assets/'))) {
      const file = new URL(r.url()).pathname.slice(1)
      assert.equal(hash(await r.body()), hash(await readFile(join(root, file))), file)
    }
    const files = responses.filter((r) => r.url().endsWith('.pack'))
    for (const item of Object.values(index.packs)) {
      const pack = files.find((r) => r.url() === cdn + item.file && r.status() === 200)
      assert.ok(pack, item.file)
      assert.equal((await pack.serverAddr())?.port, 443)
      assert.equal(hash(await pack.body()), item.hash)
    }
    assert.equal(files.filter((r) => r.url().startsWith(site)).length, 0)
    if (debug) {
      assert.match(text[0], /5\/5\s+R2/)
      await p.keyboard.press('F3')
    }
    assert.ok(!errors.length, errors.join('\n'))
    for (const [id, k] of Object.entries({ menu: 'Tab', camera: 'V', bag: 'B', 'open-keys': '/' }))
      assert.equal(await p.innerText('#' + id + ' kbd'), k)
    await p.keyboard.press('Tab')
    await p.waitForSelector('#options:visible')
    await p.keyboard.press('/')
    await p.waitForSelector('#key-page:visible')
    assert.equal((await p.innerText('#key-groups')).includes('F3'), debug)
    await p.keyboard.press('Escape')
    await p.keyboard.press('b')
    await p.keyboard.press('Home')
    await p.keyboard.press('ArrowRight')
    await p.waitForSelector('#backpack [data-item="spring"]:focus')
    await p.keyboard.press('b')
    await p.keyboard.press('p')
    await p.waitForSelector('#shutter:visible')
    await p.keyboard.press('t')
    await p.waitForSelector('#selfie[aria-pressed=true]')
    await p.waitForTimeout(305)
    await p.keyboard.press('p')
    await p.waitForSelector('#last-shot:visible')
    await p.keyboard.press('k')
    await p.waitForFunction(() => document.getElementById('photo').naturalWidth > 100)
    await p.screenshot({ path: output + 'live-' + channel + '-album.jpg', quality: 92 })
    assert.deepEqual(errors, [])
    await p.close()
    console.log('PASS', channel, '线上构建、资源分区、调试入口、按键指南、键盘背包与相机')
  }
} finally {
  await browser.close()
}
