import { execFileSync } from 'node:child_process'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { loadEnv } from 'vite'
import { localRelease } from '../scripts/local-release.mjs'
import { verifySite, waitForRelease } from '../scripts/publish-worker.mjs'

const env = loadEnv('multiplayer', process.cwd(), 'FMM_')
const api = env.FMM_API_ORIGIN
assert(api && new URL(api).origin === api, '请配置 FMM_API_ORIGIN')
const dir = 'tmp/workers/multiplayer'
const config = 'wrangler.multiplayer.jsonc'
const worker = JSON.parse(await readFile(config, 'utf8'))
const site = 'multiplayer.garden.example.invalid'
assert.equal(worker.name, 'fmm-2027-new-year-multiplayer')
assert.equal(worker.assets.directory, './' + dir)
assert.deepEqual(worker.routes, [{ pattern: site, custom_domain: true }])
if (process.argv[2] === 'deploy') {
  assert(api.startsWith('https://'), '公网联机必须使用 TLS')
  const release = localRelease('codex/multiplayer', [['test:multiplayer'], ['build:multiplayer']])
  const index = JSON.parse(await readFile(join(dir, 'game-packs.json'), 'utf8'))
  const html = await readFile(join(dir, 'index.html'), 'utf8')
  assert.equal(index.channel, 'main')
  release.upload(['deploy', '--config', config])
  if (!release.dryRun) {
    await waitForRelease(() =>
      verifySite(index, html, 'https://' + site, (headers, live) => {
        assert(live.includes('<title>【联机】') && live.includes('network-monitor'), '联机登录页不符')
        assert(headers.get('x-robots-tag')?.includes('noindex'), '缺少联机站索引限制')
        const csp = headers.get('content-security-policy') || ''
        assert(
          csp.includes("connect-src 'self' " + api + ' ' + api.replace(/^http/, 'ws') + ';'),
          '联机接口来源不符'
        )
      })
    )
    console.log('线上验收通过', site)
  }
} else {
  assert.equal(process.argv[2], 'build')
  await checkBuild()
}

async function checkBuild() {
  const page = await readFile(join(dir, 'index.html'), 'utf8')
  assert(page.includes('【联机】') && page.includes('network-monitor'))
  assert(!page.includes('debug-hint') && !page.includes('验收调试'))
  const assets = await readdir(join(dir, 'assets'))
  assert(!assets.some((f) => /debug-|\.map$/.test(f)))
  const scripts = (
    await Promise.all(
      assets.filter((f) => f.endsWith('.js')).map((f) => readFile(join(dir, 'assets', f), 'utf8'))
    )
  ).join('')
  assert(
    scripts.includes(api) && scripts.includes('fmm-v5') && !scripts.includes('验收调试'),
    '请使用同一环境重新构建联机版'
  )
  assert(scripts.includes('退出登录') && scripts.includes('记住密码'))
  assert(!/进入单机|继续单机|返回单机/.test(scripts), '联机版不能提供单机入口')
  execFileSync(process.execPath, ['scripts/verify-packs.mjs', '--site=' + dir], { stdio: 'inherit' })
  const headers = await readFile('public/_headers', 'utf8').then((text) => text.replaceAll('\r\n', '\n'))
  await writeFile(
    join(dir, '_headers'),
    // Keep the login page free of injected analytics scripts, including when
    // zone-wide analytics are enabled. Solo headers and asset caching stay intact.
    headers
      .trimEnd()
      .replace(
        '/index.html\n  Cache-Control: no-cache',
        '/index.html\n  Cache-Control: public, no-transform, no-cache'
      ) +
      '\n\n/\n  Cache-Control: public, no-transform, no-cache' +
      "\n\n/*\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' " +
      api +
      ' ' +
      api.replace(/^http/, 'ws') +
      "; media-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'\n"
  )
}
