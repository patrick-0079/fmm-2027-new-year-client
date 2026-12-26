// One self-contained document. All districts are generated locally by the engine.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const read = (path) => readFile('tmp/offline/' + path, 'utf8')
const page = await read('index.html')
const entry = page.match(/<script type="module"[^>]*src="\.\/(assets\/[\w-]+\.js)"><\/script>/)
assert(entry && !page.includes('modulepreload'), '离线构建要求单一脚本')
const script = await read(entry[1])
const icon = Buffer.from(await read('star.svg')).toString('base64')
const license = [
  await readFile('LICENSE', 'utf8'),
  await read('third-party-licenses.md'),
  await read('starbay-script-OFL.txt'),
  await read('starbay-round-OFL.txt'),
].join('\n\n')
const html = page
  .replace(
    entry[0],
    () => '<script type="module">' + script.replace(/<\/script/gi, '<\\/script') + '</script>'
  )
  .replace('href="./star.svg"', 'href="data:image/svg+xml;base64,' + icon + '"')
  .replace(
    '</body>',
    () =>
      '<template id="licenses">' +
      license.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template>\n</body>'
  )
assert(!html.includes('src="./assets/') && !html.includes('href="./assets/'))
await mkdir('artifacts', { recursive: true })
await writeFile('artifacts/fmm-offline.html', html)
console.log('离线单文件已生成 artifacts/fmm-offline.html')
