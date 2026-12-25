import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { checkChannel, sites, releaseFiles } from './pack-policy.ts'
import { prepareSite, configPath } from './site.mjs'
import { localRelease } from './local-release.mjs'
const manifest = 'game-packs.json'
const digest = (b) => createHash('sha256').update(b).digest('hex')
function ok(response, operation) {
  if (!response.ok) throw Error(operation + ' HTTP ' + response.status)
  return response
}

function check(bytes, p) {
  assert.equal(bytes.length, p.size, '资源包长度不符 ' + p.file)
  assert.equal(digest(bytes), p.hash, '资源包内容不符 ' + p.file)
}
export function verifyPublic(index, html, download = fetch) {
  const channel = checkChannel(index.channel)
  return verifySite(
    index,
    html,
    sites[channel],
    (headers, live) => {
      assert.equal(headers.get('x-robots-tag')?.includes('noindex') ?? false, channel === 'preview')
      assert.equal(live.includes('<title>【单机预览】'), channel === 'preview')
      assert.ok(!live.includes('data-garden='), '单机站不应包含联机入口')
    },
    download
  )
}
export async function verifySite(index, html, site, checkPage, download = fetch) {
  releaseFiles(index, checkChannel(index.channel))
  const get = async (url) =>
    ok(
      await download(url, {
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(25000),
      }),
      '检查 ' + url
    )
  const nonce = '?verify=' + randomUUID()
  const page = await get(site + '/' + nonce)
  const live = await page.text()
  checkPage(page.headers, live)
  const entries = html.match(/assets\/[A-Za-z0-9_.-]+\.(js|css)/g)
  assert.ok(entries?.length && entries.every((file) => live.includes(file)), '站点仍在运行其他构建')
  const ui = html.match(/<style id="game-ui">[\s\S]*?<\/style>/)?.[0]
  assert.ok(ui && live.includes(ui), '线上游戏界面样式与构建不一致')
  assert.deepEqual(await (await get(site + '/' + manifest + nonce)).json(), index)
  await Promise.all(
    Object.values(index.packs).map(async (p) => {
      const res = await get(site + '/packs/' + p.file)
      check(new Uint8Array(await res.arrayBuffer()), p)
    })
  )
}

export function deployArgs(channel) {
  checkChannel(channel)
  return channel === 'main'
    ? ['deploy', '--config', configPath(channel)]
    : ['preview', '--config', configPath(channel), '--name', 'preview']
}

export async function publish({ channel, branch, index, read, deploy, verify }) {
  const args = deployArgs(channel)
  if (branch !== channel) throw Error('构建分支与发布目标不符')
  releaseFiles(index, channel)
  for (const p of Object.values(index.packs)) check(await read(p.file), p)
  await deploy(args)
  await verify()
}
// A successful deploy can precede the new asset manifest at an edge location.
// Retry verification only. Never recreate a deployment or skip the hash checks.
export async function waitForRelease(verify, pause = delay) {
  const waits = [2, 4, 6, 10, 15, 15, 20, 20, 20]
  for (let i = 0; ; i++) {
    try {
      return await verify()
    } catch (error) {
      if (i === waits.length) throw error
      await pause(waits[i] * 1000)
    }
  }
}
async function run(channel) {
  checkChannel(channel)
  const dir = join('tmp', 'workers', channel)
  const release = localRelease(channel, [
    [channel === 'preview' ? 'build:site:preview' : 'build:site'],
    ['packs:verify', '--', '--site=' + dir],
  ])
  await prepareSite(channel, sites[channel], process.env.FMM_WORKER_NAME, release.dryRun)
  const index = JSON.parse(await readFile(join(dir, manifest), 'utf8'))
  const html = await readFile(join(dir, 'index.html'), 'utf8')
  await publish({
    channel,
    branch: channel,
    index,
    read: (file) => readFile(join(dir, 'packs', file)),
    deploy: release.upload,
    verify: () => !release.dryRun && waitForRelease(() => verifyPublic(index, html)),
  })
  if (!release.dryRun) console.log('线上验收通过', sites[channel])
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run(process.argv[2])
