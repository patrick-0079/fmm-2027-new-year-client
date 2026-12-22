import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { readdirSync, cpSync, existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { join, resolve, relative } from 'node:path'
import { zipSync, unzipSync } from 'fflate'
import { strict as assert } from 'node:assert'

const root = fileURLToPath(new URL('../', import.meta.url))

// No game source files, single-player artifacts or deployment settings are
// modified. Only the separately requested site copy gets the optional entry.
export function buildSite(origin, destination) {
  const url = new URL(origin)
  if (
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) ||
    url.origin !== origin
  )
    throw Error('请提供联机登录站点的 HTTPS 源地址，不含路径和末尾斜杠')
  const source = resolve(root, '../dist')
  if (!existsSync(join(source, 'index.html'))) throw Error('请先构建单机前端')
  const client = readFileSync(join(root, 'portal/entry.js'))
  const hash = createHash('sha256').update(client).digest('hex').slice(0, 12)
  const entry = 'garden-' + hash + '.js'
  const original = readFileSync(join(source, 'index.html'), 'utf8')
  const modified = original.replace(
    '</body>',
    `<script defer src="./assets/${entry}" data-garden="${url.origin}"></script></body>`
  )
  if (
    !['options', 'hud', 'hud-tools', 'panel'].every((id) => original.includes('id="' + id + '"')) ||
    !original.includes('class="menu-actions"') ||
    modified === original
  )
    throw Error('请核对单机主界面和菜单结构')
  mkdirSync(destination)
  cpSync(source, destination, { recursive: true })
  writeFileSync(join(destination, 'assets', entry), client)
  writeFileSync(join(destination, 'index.html'), modified)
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
      !/^(index\.html|star\.svg|third-party-licenses\.md|_headers|game-packs\.json|assets\/[\w.-]+\.(?:css|js|svg)|packs\/[\w-]+\.pack)$/.test(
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
if (import.meta.main) {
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
