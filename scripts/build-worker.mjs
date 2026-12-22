import { build } from 'vite'
import { appendFile, readdir, readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { cdn, releaseFiles } from './pack-policy.ts'

const channel = process.argv[2]
assert.ok(channel === 'main' || channel === 'preview', '请选择 main 或 preview')
const debug = channel === 'preview'
const outDir = join('tmp', 'workers', channel)
// The deploy target fixes both flags, including when a shell has VITE_DEBUG=1.
process.env.PACK_CHANNEL = channel
process.env.VITE_PACK_BASE_URL = cdn + channel
process.env.VITE_DEBUG = debug ? '1' : '0'
await build({ mode: debug ? 'debug' : 'production', build: { outDir, emptyOutDir: true } })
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
  debug
)
for (const marker of ['调试面板', '验收调试', 'debug-open', '模拟北京时间', '试用月光铃']) {
  assert.equal(code.includes(marker), debug, '构建开关异常 ' + marker)
}
if (debug) {
  await appendFile(join(outDir, '_headers'), '\n/*\n  X-Robots-Tag: noindex, nofollow\n')
  await writeFile(join(outDir, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
}
console.log(channel, debug ? '已启用验收调试面板' : '已验证不含调试面板和样式', outDir)
