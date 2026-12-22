import { existsSync, mkdirSync, readdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = fileURLToPath(new URL('.', import.meta.url))
const dest = join(here, '.engine', 'src')
// Always refresh from this branch when the original game is available.
const roots = process.env.GAME_ROOT
  ? [resolve(process.env.GAME_ROOT)]
  : [resolve(here, '..'), resolve(here, '../../fmm-2027-new-year')]
const root = roots.find(
  (path) =>
    existsSync(join(path, 'index.html')) &&
    ['main', 'game', 'inventory', 'actors', 'world', 'toys'].every((name) =>
      existsSync(join(path, 'src', name + '.ts'))
    )
)
if (!root && !process.argv.includes('--refresh') && existsSync(join(dest, 'solo-entry.ts'))) process.exit(0)
if (!root) throw Error('请把 GAME_ROOT 指向包含 src/game.ts 的游戏根目录，然后运行 npm run sync。')
mkdirSync(dest, { recursive: true })
for (const f of readdirSync(join(root, 'src'), { withFileTypes: true })) {
  if (f.isFile() && /\.(ts|css)$/.test(f.name)) copyFileSync(join(root, 'src', f.name), join(dest, f.name))
}
// Wrap the standalone entry, without patching the original workspace. This
// keeps the complete single-player UI and saves available without a fetch.
const photos = join(dest, 'photos.ts')
writeFileSync(photos, readFileSync(photos, 'utf8').replace("import './photos.css'", ''))
const main = readFileSync(join(dest, 'main.ts'), 'utf8')
const line = /^start\(\)\.catch\(.*\)$/m
if (!line.test(main)) throw Error('单机入口已变更，请核对断线回退适配器')
const adapter = main
  .replace("import './backpack.css'", '')
  .replace("import './keyboard.css'", '')
  .replace(line, (entry) => 'export function startSolo(){ return ' + entry + ' }')
const page = readFileSync(join(root, 'index.html'), 'utf8')
const body = page.match(/<body>([\s\S]*?)<script type="module" src="\/src\/main.ts">/)?.[1]
if (!body || !body.includes('id="world"') || body.includes('<script'))
  throw Error('单机页面结构已变更，请核对回退界面')
writeFileSync(join(dest, 'solo-entry.ts'), adapter)
writeFileSync(join(dest, 'solo.html'), body)
await import('./ops/layout.mjs')
console.log('已同步单机引擎和离线回退界面', root)
