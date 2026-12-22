import { build } from 'vite'
import { readdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { cdn, releaseFiles } from './pack-policy.ts'

const channel = process.argv[2]
assert.equal(channel, 'main', '单机版 Worker 构建仅用于正式站，调试时请用 npm run release:debug')
const outDir = join('tmp', 'workers', channel)
// The deploy target fixes both flags, including when a shell has VITE_DEBUG=1.
process.env.PACK_CHANNEL = channel
process.env.VITE_PACK_BASE_URL = cdn + channel
process.env.VITE_DEBUG = '0'
await build({ mode: 'production', build: { outDir, emptyOutDir: true } })
const index = JSON.parse(await readFile(join(outDir, 'game-packs.json'), 'utf8'))
assert.equal(index.channel, channel)
releaseFiles(index, channel)
const files = await readdir(join(outDir, 'assets'))
const assets = await Promise.all(
  files.filter((f) => /\.(js|css)$/.test(f)).map((f) => readFile(join(outDir, 'assets', f), 'utf8'))
)
const code = assets.join('\n') + (await readFile(join(outDir, 'index.html'), 'utf8'))
assert.ok(code.includes(process.env.VITE_PACK_BASE_URL))
assert.equal(
  files.some((f) => /^debug-/.test(f)),
  false
)
for (const marker of ['调试面板', '验收调试', 'debug-open', '模拟北京时间', '试用月光铃']) {
  assert.equal(code.includes(marker), false, '构建开关异常 ' + marker)
}
console.log(channel, '已验证不含调试面板和样式', outDir)
