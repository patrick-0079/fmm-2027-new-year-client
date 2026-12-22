import { sites } from '../scripts/pack-policy.ts'
import assert from 'node:assert/strict'
import { launch, watch, output } from './browser-support.mjs'
import { readFile } from 'node:fs/promises'

const ch = process.argv[2] ?? 'main'
assert.equal(ch, 'main', '单机版只验收正式站')
const browser = await launch()
try {
  assert.ok(Object.hasOwn(sites, ch))
  const site = sites[ch]
  const root = 'tmp/workers/' + ch
  const index = JSON.parse(await readFile(root + '/game-packs.json', 'utf8'))
  // An older tab may refer to packs which have already been retired.
  const packs = Object.values(index.packs)
  const offlinePacks = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const failures = watch(offlinePacks),
    requests = []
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
  assert.deepEqual(requests.sort(), packs.map((p) => site + '/packs/' + p.file).sort())
  assert.equal(await offlinePacks.locator('#debug').count(), 0)
  await offlinePacks.keyboard.press('p')
  await offlinePacks.waitForSelector('#shutter:visible')
  await offlinePacks.keyboard.press('q')
  await offlinePacks.waitForSelector('#last-shot:visible')
  await offlinePacks.keyboard.press('k')
  await offlinePacks.waitForFunction(() => document.getElementById('photo').naturalWidth > 250)
  assert.deepEqual(failures, [])
  await offlinePacks.screenshot({ path: output + 'live-' + ch + '-generated.jpg', quality: 92 })
  await offlinePacks.close()
  console.log('PASS', ch, '站内资源包不可用时，完成本地生成和拍照')
} finally {
  await browser.close()
}
