import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { checkChannel, sites, releaseFiles } from './pack-policy.ts'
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
export async function verifyPublic(index, html, download = fetch) {
  const channel = checkChannel(index.channel)
  releaseFiles(index, channel)
  const site = sites[channel]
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
  assert.equal(page.headers.get('x-robots-tag')?.includes('noindex') ?? false, channel === 'preview')
  const live = await page.text()
  assert.equal(live.includes('<title>【单机预览】'), channel === 'preview')
  assert.ok(!live.includes('data-garden='), '单机站不应包含联机入口')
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
    ? ['deploy', '--config', 'wrangler.jsonc']
    : ['preview', '--config', 'wrangler.preview.jsonc', '--name', 'preview']
}

export async function publish({ channel, branch, index, read, deploy, verify }) {
  const args = deployArgs(channel)
  if (branch && branch !== channel) throw Error('构建分支与发布目标不符')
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
  const index = JSON.parse(await readFile(join(dir, manifest), 'utf8'))
  const html = await readFile(join(dir, 'index.html'), 'utf8')
  await publish({
    channel,
    branch: process.env.WORKERS_CI_BRANCH,
    index,
    read: (file) => readFile(join(dir, 'packs', file)),
    deploy: (args) =>
      execFileSync(process.execPath, [join('node_modules', 'wrangler', 'bin', 'wrangler.js'), ...args], {
        stdio: 'inherit',
        timeout: 240_000,
      }),
    verify: () => waitForRelease(() => verifyPublic(index, html)),
  })
  console.log('发布完成', sites[channel])
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run(process.argv[2])
