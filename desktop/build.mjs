import { packager } from '@electron/packager'
import { Resvg } from '@resvg/resvg-js'
import { cp, copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import checksums from 'electron/checksums.json' with { type: 'json' }
import pkg from './package.json' with { type: 'json' }
import client from '../client/package.json' with { type: 'json' }
import { fontNotices } from './policy.cjs'

assert.equal(process.platform, 'win32', '在 Windows 上构建')
assert.equal(pkg.version, client.version, '请先核对游戏与外壳版本')
const electronVersion = pkg.devDependencies.electron
assert.match(
  checksums[`electron-v${electronVersion}-win32-x64.zip`] ?? '',
  /^[a-f0-9]{64}$/i,
  '请重新执行 npm run setup:win'
)
const root = fileURLToPath(new URL('../', import.meta.url))
const output = resolve(root, 'artifacts/windows')
await mkdir(output, { recursive: true })
const temp = await mkdtemp(join(output, 'run-'))
const dir = join(temp, 'application')
const icon = join(temp, 'garden.ico')
const vector = await readFile(join(root, 'public/star.svg'))
const sizes = [16, 24, 32, 48, 64, 128, 256]
const header = Buffer.alloc(6 + 16 * sizes.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(sizes.length, 4)
let offset = header.length
const images = sizes.map((size, i) => {
  const data = new Resvg(vector, { fitTo: { mode: 'width', value: size } }).render().asPng()
  const p = 6 + i * 16
  header[p] = header[p + 1] = size % 256
  header.writeUInt16LE(1, p + 4)
  header.writeUInt16LE(32, p + 6)
  header.writeUInt32LE(data.length, p + 8)
  header.writeUInt32LE(offset, p + 12)
  offset += data.length
  return data
})
await writeFile(icon, Buffer.concat([header, ...images]))
await mkdir(dir)
const { name, productName, version, description, main } = pkg
await writeFile(
  join(dir, 'package.json'),
  JSON.stringify({ name, productName, version, description, main, private: true })
)
for (const file of ['main.cjs', 'preload.cjs', 'policy.cjs', 'updater.cjs'])
  await copyFile(join(root, 'desktop', file), join(dir, file))
await copyFile(join(root, 'app', 'release.json'), join(dir, 'release.json'))
for (const file of ['LICENSE', 'THIRD_PARTY.md']) await copyFile(join(root, file), join(dir, file))
for (const file of [
  'index.html',
  'star.svg',
  'game-packs.json',
  'assets',
  'packs',
  'third-party-licenses.md',
  ...fontNotices,
])
  await cp(join(root, 'tmp/app', file), join(dir, 'site', file), { recursive: true })
const [result] = await packager({
  dir,
  out: temp,
  platform: 'win32',
  arch: 'x64',
  name: 'FMM Garden',
  executableName: 'FMM Garden',
  appVersion: version,
  buildVersion: version,
  electronVersion,
  // Use the same checksums as the locked Electron installer, even when offline.
  download: { checksums },
  asar: true,
  prune: false,
  overwrite: false,
  icon,
  win32metadata: {
    CompanyName: 'patrick-0079',
    ProductName: productName,
    FileDescription: description,
    InternalName: name,
  },
})
await copyFile(join(root, 'LICENSE'), join(result, 'LICENSE-game.txt'))
await copyFile(join(root, 'tmp/app/third-party-licenses.md'), join(result, 'LICENSES-game-components.md'))
for (const file of fontNotices) await copyFile(join(root, 'tmp/app', file), join(result, file))
await writeFile(join(output, 'latest.txt'), result + '\n')
console.log('Windows x64', join(result, 'FMM Garden.exe'))
