import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { readdirSync, cpSync, existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { join, resolve, relative } from 'node:path'
import { zipSync, unzipSync } from 'fflate'
import { strict as assert } from 'node:assert'
import { cdn } from '../../scripts/pack-policy.ts'

const root = fileURLToPath(new URL('../', import.meta.url))

// No game source files, single-player artifacts or deployment settings are
// modified. Only the separately requested site copy gets the optional entry.
export function buildSite(origin, destination) {
  const source = resolve(root, '../dist')
  if (!existsSync(join(source, 'index.html'))) throw Error('请先构建单机前端')
  mkdirSync(destination)
  cpSync(source, destination, { recursive: true })
  return attach(origin, destination)
}

function attach(origin, destination) {
  const url = new URL(origin)
  if (
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) ||
    url.origin !== origin
  )
    throw Error('请提供后端 API 的 HTTPS 源地址，不含路径和末尾斜杠')
  const manifest = JSON.parse(readFileSync(join(root, 'dist/.vite/manifest.json'), 'utf8'))
  const login = manifest['src/login.ts'].file
  assert.match(login, /^assets\/login-[\w-]+\.js$/)
  for (const { file } of Object.values(manifest)) {
    if (!/^assets\/[\w-]+\.(js|jpg)$/.test(file)) throw Error('联机资源路径不正确')
    const target = join(destination, file)
    if (existsSync(target)) throw Error('联机文件与单机产物重名 ' + file)
    cpSync(join(root, 'dist', file), target)
  }
  const licenses = join(destination, 'third-party-licenses.md')
  const notice = readFileSync(join(root, 'node_modules/@serenity-kit/opaque/LICENSE'), 'utf8')
  writeFileSync(
    licenses,
    (existsSync(licenses) ? readFileSync(licenses, 'utf8') : '') + '\n\n## @serenity-kit/opaque\n\n' + notice
  )
  const client = readFileSync(join(root, 'portal/entry.js'))
  const hash = createHash('sha256').update(client).digest('hex').slice(0, 12)
  const entry = 'garden-' + hash + '.js'
  const original = readFileSync(join(destination, 'index.html'), 'utf8')
  const modified = original.replace(
    '</body>',
    `<script defer src="./assets/${entry}" data-garden="${url.origin}" data-entry="./${login}"></script></body>`
  )
  if (
    !['options', 'hud', 'hud-tools', 'panel'].every((id) => original.includes('id="' + id + '"')) ||
    !original.includes('class="menu-actions"') ||
    modified === original
  )
    throw Error('请核对单机主界面和菜单结构')
  writeFileSync(join(destination, 'assets', entry), client)
  writeFileSync(join(destination, 'index.html'), modified)
  // Apply only to this optional frontend. Keep the original site's asset
  // caching rules, preview noindex flag, local workers and CDN pack fallback.
  const headers = join(destination, '_headers')
  const rules = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "worker-src 'self' blob:",
    "media-src 'self' blob: data:",
    "connect-src 'self' " + new URL(cdn).origin + ' ' + origin + ' ' + origin.replace(/^http/, 'ws'),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ]
  // Keep proxies from injecting extra scripts into the page hosting login.
  const home = 'Cache-Control: public, max-age=0, must-revalidate, no-transform'
  const existing = readFileSync(headers, 'utf8')
    .replaceAll('\r\n', '\n')
    .trimEnd()
    .replace('/index.html\n  Cache-Control: no-cache', '/\n  ' + home + '\n\n/index.html\n  ' + home)
  assert.ok(existing.includes('/\n  ' + home))
  writeFileSync(
    headers,
    existing +
      (existing.includes('\n/*\n') ? '' : '\n\n/*') +
      '\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Content-Security-Policy: ' +
      rules.join('; ') +
      '\n'
  )
  return destination
}
function zipSite(source, archive) {
  // A new archive contains exactly this build's files, including the five
  // local zone packs. The standalone site can be updated without the relay.
  const entries = {}
  for (const item of readdirSync(source, { recursive: true, withFileTypes: true })) {
    if (item.isDirectory()) continue
    if (!item.isFile()) throw Error('不支持软链接或特殊文件')
    const path = join(item.parentPath, item.name)
    const name = relative(source, path).replaceAll('\\', '/')
    if (
      !/^(index\.html|star\.svg|third-party-licenses\.md|_headers|game-packs\.json|assets\/[\w.-]+\.(?:css|js|svg|jpg)|packs\/[\w-]+\.pack)$/.test(
        name
      )
    )
      throw Error('请核对新增静态资源 ' + name)
    entries[name] = [readFileSync(path), { level: name.endsWith('.pack') ? 0 : 6 }]
  }
  const files = Object.keys(entries)
  assert.ok(files.includes('index.html') && files.filter((f) => f.endsWith('.pack')).length === 5)
  writeFileSync(archive, zipSync(entries, { mtime: new Date(2027, 0, 1) }))
  const copy = unzipSync(readFileSync(archive))
  assert.deepEqual(Object.keys(copy).sort(), files.sort())
  for (const file of files) assert.ok(entries[file][0].equals(copy[file]))
  console.log('已逐文件核对', archive)
}
if (import.meta.main && process.argv[2] === '--preview') {
  const origin = process.argv[3] || process.env.FMM_API_ORIGIN
  if (!origin || !origin.startsWith('https://')) throw Error('请指定预览版的 HTTPS API 地址')
  const dir = resolve(root, '../tmp/workers/preview')
  const packs = JSON.parse(readFileSync(join(dir, 'game-packs.json'), 'utf8'))
  assert.equal(packs.channel, 'preview')
  assert.match(readFileSync(join(dir, '_headers'), 'utf8'), /X-Robots-Tag: noindex/)
  attach(origin, dir)
  console.log('预览站已加入联机模块', dir)
} else if (import.meta.main) {
  const origin = process.argv[2] || process.env.FMM_ORIGIN
  if (!origin) throw Error('请使用 npm run site -- https://公网IP:15790')
  const folder = join(root, '.test-results')
  mkdirSync(folder, { recursive: true })
  const output = buildSite(origin, join(mkdtempSync(join(folder, 'site-')), 'web'))
  const archive = join(folder, 'garden-site.zip')
  zipSite(output, archive)
  zipSite(resolve(root, '../dist'), join(folder, 'garden-solo.zip'))
  console.log('带联机入口的独立单机站点', output, '\n静态部署包', archive)
}
