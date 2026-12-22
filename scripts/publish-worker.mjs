// Explicit publication only. Vite, local releases and tests never contact R2.
import { AwsClient } from 'aws4fetch'
import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { cdn, sites, checkChannel, owned, releaseFiles, obsolete } from './pack-policy.ts'

const manifest = 'game-packs.json'
const lock = 'publish.lock'
const ttl = 600_000
const digest = (b) => createHash('sha256').update(b).digest('hex')
function ok(response, operation) {
  if (!response.ok) throw Error(operation + ' HTTP ' + response.status)
  return response
}
function etag(response) {
  const tag = response.headers.get('etag')
  if (!tag || tag.startsWith('W/')) throw Error('无法确认 R2 对象的版本')
  return tag
}

export function storage(channel, env) {
  checkChannel(channel)
  const {
    R2_ACCOUNT_ID: account,
    R2_BUCKET: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
  } = env
  if (!/^[0-9a-f]{32}$/.test(account || '') || bucket !== 'fmm' || !accessKeyId || !secretAccessKey)
    throw Error('请配置 fmm 桶的 R2 上传凭据')
  if (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_ACCOUNT_ID !== account)
    throw Error('Worker 和 R2 帐号不一致')
  const client = new AwsClient({ service: 's3', region: 'auto', accessKeyId, secretAccessKey, retries: 0 })
  const root = 'https://' + account + '.r2.cloudflarestorage.com/fmm/2027-new-year/packs/' + channel + '/'
  return (method, file, options = {}) => {
    if (![manifest, lock].includes(file) && !owned(channel, file)) throw Error('资源路径超出发布通道')
    if (method === 'DELETE' && file === manifest) throw Error('拒绝删除资源清单')
    return client.fetch(root + file, {
      ...options,
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
  }
}

async function snapshot(request, file) {
  const r = await request('GET', file, { headers: { 'Accept-Encoding': 'identity' } })
  if (r.status === 404) return { data: null, tag: null }
  ok(r, '读取 ' + file)
  return { data: await r.json(), tag: etag(r) }
}
async function replace(request, file, tag, data) {
  const r = await request('PUT', file, {
    body: JSON.stringify(data, null, 2),
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-transform',
      [tag ? 'If-Match' : 'If-None-Match']: tag || '*',
    },
  })
  if (r.status === 412 || r.status === 409) throw Error('另一个发布任务正在更新 ' + file)
  return etag(ok(r, '写入 ' + file))
}

// Only previous manifests and our own interrupted uploads may supply deletion
// candidates. Never list or delete a prefix, even on the first deployment.
async function acquire(request, index, channel) {
  const files = releaseFiles(index, channel)
  const pending = await snapshot(request, lock)
  if (pending.tag) {
    const p = pending.data
    assert.ok(
      p?.channel === channel &&
        Number.isFinite(p.until) &&
        Array.isArray(p.files) &&
        p.files.every((f) => owned(channel, f)),
      '发布记录不完整'
    )
    if (p.until > Date.now()) throw Error('该通道已有发布进行中')
  }
  const previous = await snapshot(request, manifest)
  const old = previous.tag ? releaseFiles(previous.data, channel) : []
  const candidates = [...new Set([...old, ...(pending.data?.files ?? []), ...files])]
  const record = { channel, owner: randomUUID(), files: candidates }
  let tag = pending.tag
  async function checkpoint(until = Date.now() + ttl) {
    tag = await replace(request, lock, tag, { ...record, until })
  }
  await checkpoint()
  return { checkpoint, previous, obsolete: obsolete(index, channel, candidates) }
}

async function matches(r, p) {
  if (!r.ok) return false
  const b = await r.bytes()
  return b.length === p.size && digest(b) === p.hash
}
async function sync(request, pack, body) {
  const r = await request('GET', pack.file)
  if (r.status !== 404) {
    ok(r, '读取 ' + pack.file)
    if (await matches(r, pack)) return false
  }
  ok(
    await request('PUT', pack.file, {
      body,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Cache-Control': 'public, max-age=31536000, immutable, no-transform',
        'x-amz-meta-sha256': pack.hash,
      },
    }),
    '上传 ' + pack.file
  )
  assert.ok(await matches(await request('GET', pack.file), pack), 'R2 写入校验失败 ' + pack.file)
  return true
}

// Verify actual public downloads, including the CORS policy seen from the site.
// A failed CDN check before deployment leaves the previous Worker running.
export async function verifyPublic(index, html, origin = false, download = fetch) {
  const channel = checkChannel(index.channel)
  const site = sites[channel]
  const get = async (url) =>
    ok(
      await download(url, {
        redirect: 'error',
        headers: { Origin: site },
        cache: 'no-store',
        signal: AbortSignal.timeout(25000),
      }),
      '检查 ' + url
    )
  const nonce = '?verify=' + randomUUID()
  if (origin) {
    const page = await get(site + '/' + nonce)
    assert.equal(page.headers.get('x-robots-tag')?.includes('noindex') ?? false, channel === 'preview')
    const live = await page.text()
    const entries = html.match(/assets\/[A-Za-z0-9_.-]+\.(js|css)/g)
    assert.ok(entries?.length && entries.every((file) => live.includes(file)), '站点仍在运行其他构建')
    const ui = html.match(/<style id="game-ui">[\s\S]*?<\/style>/)?.[0]
    assert.ok(ui && live.includes(ui), '线上游戏界面样式与构建不一致')
    assert.deepEqual(await (await get(site + '/' + manifest + nonce)).json(), index)
  }
  const base = origin ? site + '/packs/' : cdn + channel + '/'
  await Promise.all(
    Object.values(index.packs).map(async (p) => {
      const r = await get(base + p.file)
      if (!origin)
        assert.ok(['*', site].includes(r.headers.get('access-control-allow-origin')), 'R2 跨域读取未开放')
      assert.ok(await matches(r, p), '公开下载不一致 ' + p.file)
    })
  )
}

export async function publish({ channel, index, read, request, deploy, verify }) {
  releaseFiles(index, channel)
  const packs = Object.values(index.packs)
  const bodies = await Promise.all(
    packs.map(async (p) => {
      const body = await read(p.file)
      assert.ok(body.length === p.size && digest(body) === p.hash, '本地资源异常 ' + p.file)
      return body
    })
  )
  const { previous, checkpoint, obsolete: stale } = await acquire(request, index, channel)
  let uploaded = 0
  try {
    for (const [i, pack] of packs.entries()) {
      if (await sync(request, pack, bodies[i])) uploaded++
    }
    await verify(false)
    await checkpoint()
    assert.equal((await snapshot(request, manifest)).tag, previous.tag, '远端清单已变更')
    await deploy()
    await verify(true)
    await checkpoint()
    const published = await replace(request, manifest, previous.tag, index)
    const current = await snapshot(request, manifest)
    assert.equal(current.tag, published)
    assert.deepEqual(current.data, index)
    for (const file of stale) {
      await checkpoint()
      const result = await request('DELETE', file)
      if (result.status !== 404) ok(result, '清理 ' + file)
    }
    await checkpoint()
    ok(await request('DELETE', lock), '释放发布锁')
    return { channel, uploaded, reused: packs.length - uploaded, retired: stale.length }
  } catch (error) {
    // Preserve only the file names needed for recovery. A process killed
    // before reaching this point will free its lease automatically by TTL.
    await checkpoint(0).catch(() => {})
    throw error
  }
}

async function run(channel) {
  const env = process.env
  if (env.WORKERS_CI_BRANCH && env.WORKERS_CI_BRANCH !== channel) throw Error('构建分支与发布目标不符')
  const request = storage(channel, env)
  const dir = join('tmp', 'workers', channel)
  const index = JSON.parse(await readFile(join(dir, manifest), 'utf8'))
  const html = await readFile(join(dir, 'index.html'), 'utf8')
  const result = await publish({
    channel,
    index,
    request,
    read: (file) => readFile(join(dir, 'packs', file)),
    deploy: () =>
      execFileSync(
        process.execPath,
        [
          join('node_modules', 'wrangler', 'bin', 'wrangler.js'),
          'deploy',
          '--env',
          channel === 'main' ? '' : channel,
        ],
        {
          stdio: 'inherit',
          timeout: 240_000,
          env: { ...env, CLOUDFLARE_ACCOUNT_ID: env.R2_ACCOUNT_ID },
        }
      ),
    verify: async (origin) => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await verifyPublic(index, html, origin)
        } catch (error) {
          if (attempt === 3) throw error
          await delay(2000 * (attempt + 1))
        }
      }
    },
  })
  console.log('发布完成', sites[channel], result)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await run(checkChannel(process.argv[2]))
