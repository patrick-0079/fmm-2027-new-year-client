import assert from 'node:assert/strict'
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { zipSync, unzipSync } from 'fflate'
import { zoneKeys } from '../src/rules.ts'

// Archive only the five files named by this channel's current manifest.
const root = 'artifacts'
const debug = process.argv.includes('--debug')
const site = debug ? 'tmp/debug-dist' : 'dist'
const manifest = 'game-packs.json'
const index = JSON.parse(await readFile(join(site, manifest), 'utf8'))
const channel = index.channel
assert(['main', 'preview'].includes(channel))
const prefix = '2027-new-year/packs/' + channel + '/'
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
await mkdir(root, { recursive: true })

const web = {},
  packs = {}
async function walk(folder = '') {
  const entries = await readdir(join(site, folder), { withFileTypes: true })
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const name = folder + entry.name
    if (entry.isDirectory()) await walk(name + '/')
    else if (entry.isFile()) web[name] = await readFile(join(site, name))
    else throw Error('站点包含不受支持的文件 ' + name)
  }
}
await walk()
assert.ok(web['index.html']?.toString().includes('fufu-pack-base'))
assert.ok(web['_headers'])
assert.equal(Object.keys(web).filter((f) => f.endsWith('.pack')).length, zoneKeys.length)
packs[prefix + manifest] = web[manifest]
for (const zone of zoneKeys) {
  const { file, hash } = index.packs[zone]
  assert.equal(file, channel + '-' + zone + '-' + hash + '.pack')
  assert.equal(digest(web['packs/' + file]), hash)
  packs[prefix + file] = await readFile(join(root, 'r2', prefix, file))
  assert.equal(digest(packs[prefix + file]), hash)
}

const records = []
async function archive(name, files) {
  const entries = Object.fromEntries(
    Object.entries(files).map(([file, data]) => [file, [data, { level: file.endsWith('.pack') ? 0 : 6 }]])
  )
  const bytes = zipSync(entries, { mtime: new Date(2027, 0, 1) })
  const path = join(root, name)
  await writeFile(path, bytes)
  // Compare the bytes in the written archive with each original file.
  const saved = await readFile(path)
  const unpacked = unzipSync(saved)
  assert.deepEqual(Object.keys(unpacked).sort(), Object.keys(files).sort())
  for (const [file, buf] of Object.entries(files)) assert.equal(digest(unpacked[file]), digest(buf))
  console.log(
    '已复核',
    path,
    Object.keys(files).length,
    '个文件',
    (saved.byteLength / 1048576).toFixed(2),
    'MiB'
  )
  records.push(digest(saved) + '  ' + name)
}
const suffix = debug ? '-debug' : ''
await archive('fufu-2027-web' + (debug ? suffix : channel === 'main' ? '' : '-preview') + '.zip', web)
await archive('fufu-2027-r2-' + channel + '.zip', packs)
await writeFile(join(root, 'SHA256SUMS-' + channel + suffix + '.txt'), records.join('\n') + '\n')
