import { sites, cdn as cdnRoot } from '../scripts/pack-policy.ts'
import assert from 'node:assert/strict'
import { launch, watch, output } from './browser-support.mjs'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const browser = await launch()
try {
  for (const ch of process.argv[2] ? [process.argv[2]] : ['preview', 'main']) {
    assert.ok(Object.hasOwn(sites, ch))
    const site = sites[ch]
    const cdn = cdnRoot + ch + '/'
    const root = 'tmp/workers/' + ch
    const index = JSON.parse(await readFile(root + '/game-packs.json', 'utf8'))
    // Only the test tab rejects R2. No production settings or files change.
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = watch(p),
      blocked = [],
      received = []
    p.on('response', (r) => {
      if (r.url().startsWith(site + '/packs/')) received.push(r)
    })
    await p.route(cdn + '**', (route) => {
      blocked.push(route.request().url())
      return route.abort('failed')
    })
    const main = await p.goto(site + '/', { timeout: 60000 })
    const addr = await main.serverAddr()
    assert.equal(addr?.port, 443)
    await p.waitForSelector('#hud:visible', { timeout: 60000 })
    await p.keyboard.press('F3')
    const packs = Object.values(index.packs)
    await p.waitForFunction(
      (urls) => urls.every((url) => performance.getEntriesByName(url, 'resource').length > 0),
      packs.map((f) => site + '/packs/' + f.file),
      { timeout: 60000, polling: 310 }
    )
    assert.deepEqual(blocked.sort(), packs.map((p) => cdn + p.file).sort())
    assert.equal(received.length, packs.length)
    for (const pack of packs) {
      const r = received.find((r) => r.url() === site + '/packs/' + pack.file)
      assert.equal(r?.status(), 200)
      assert.equal((await r.serverAddr())?.port, 443)
      assert.equal(
        createHash('sha256')
          .update(await r.body())
          .digest('hex'),
        pack.hash
      )
    }
    if (ch === 'preview') {
      await p.waitForFunction(
        () => document.getElementById('stats')?.textContent.includes('5/5  站内包'),
        null,
        { timeout: 12000 }
      )
    } else assert.equal(await p.locator('#debug').count(), 0)
    await p.screenshot({ path: output + 'live-' + ch + '-fallback.jpg', quality: 92 })
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      ch,
      addr.ipAddress,
      '被拦截的 R2 请求',
      blocked.length,
      '站内包校验成功',
      received.length
    )
    await p.close()

    // An older tab may refer to packs which have already been retired.
    // In a second fresh context fail both routes and use the resulting world.
    const offlinePacks = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const failures = watch(offlinePacks),
      requests = []
    const intercept = (route) => {
      requests.push(route.request().url())
      return route.abort('failed')
    }
    await offlinePacks.route(cdn + '**', intercept)
    await offlinePacks.route(site + '/packs/**', (route) => {
      requests.push(route.request().url())
      return route.fulfill({ status: 404, body: '' })
    })
    const entry = await offlinePacks.goto(site + '/', { timeout: 60000 })
    assert.equal((await entry.serverAddr())?.port, 443)
    await offlinePacks.waitForSelector('#hud:visible', { timeout: 60000 })
    await offlinePacks.waitForFunction(
      (urls) => urls.every((url) => performance.getEntriesByName(url, 'resource').length > 0),
      packs.map((f) => site + '/packs/' + f.file),
      { timeout: 60000, polling: 310 }
    )
    assert.deepEqual(requests.sort(), packs.flatMap((p) => [cdn + p.file, site + '/packs/' + p.file]).sort())
    if (ch === 'preview') {
      await offlinePacks.keyboard.press('F3')
      await offlinePacks.waitForFunction(() =>
        document.getElementById('stats')?.textContent.includes('5/5  生成回退')
      )
      await offlinePacks.keyboard.press('F3')
    }
    await offlinePacks.keyboard.press('p')
    await offlinePacks.waitForSelector('#shutter:visible')
    await offlinePacks.keyboard.press('r')
    await offlinePacks.waitForSelector('#last-shot:visible')
    await offlinePacks.keyboard.press('k')
    await offlinePacks.waitForFunction(() => document.getElementById('photo').naturalWidth > 250)
    assert.deepEqual(failures, [])
    await offlinePacks.screenshot({ path: output + 'live-' + ch + '-generated.jpg', quality: 92 })
    await offlinePacks.close()
    console.log('PASS', ch, '两路下载均不可用时，完成本地生成和拍照')
  }
} finally {
  await browser.close()
}
