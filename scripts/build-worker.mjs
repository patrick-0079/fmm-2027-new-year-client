import { build } from 'vite'
import { readdir, readFile, appendFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { checkChannel, releaseFiles } from './pack-policy.ts'

if (process.env.WORKERS_CI || process.env.WORKERS_CI_BRANCH || process.env.CF_PAGES)
  throw Error('仅允许本机手动构建发布目录')
const channel = checkChannel(process.argv[2])
const outDir = join('tmp', 'workers', channel)
// The deployment channel overrides any VITE_DEBUG inherited from the shell.
const debug = channel === 'preview'
process.env.VITE_DEBUG = debug ? '1' : '0'
await build({ mode: channel === 'preview' ? 'preview' : 'production', build: { outDir, emptyOutDir: true } })
if (channel === 'preview') {
  await appendFile(join(outDir, '_headers'), '\n/*\n  X-Robots-Tag: noindex, nofollow\n')
  await writeFile(join(outDir, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
}
const index = JSON.parse(await readFile(join(outDir, 'game-packs.json'), 'utf8'))
assert.equal(index.channel, channel)
releaseFiles(index, channel)
const files = await readdir(join(outDir, 'assets'))
const assets = await Promise.all(
  files.filter((f) => /\.(js|css)$/.test(f)).map((f) => readFile(join(outDir, 'assets', f), 'utf8'))
)
const code = assets.join('\n') + (await readFile(join(outDir, 'index.html'), 'utf8'))
assert.equal(
  files.some((f) => /^debug-/.test(f)),
  debug
)
for (const marker of ['调试面板', '验收调试', 'debug-open', '模拟北京时间', '试用月光铃']) {
  assert.equal(code.includes(marker), debug, '构建开关异常 ' + marker)
}
console.log(channel, debug ? '已验证调试面板开启' : '已验证调试面板关闭', outDir)
