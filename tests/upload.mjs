import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { strict as assert } from 'node:assert'
import { gzipSync } from 'node:zlib'
import { unzipSync } from 'fflate'
const { channel } = JSON.parse(await readFile('dist/game-packs.json', 'utf8'))
assert.ok(['main', 'preview'].includes(channel))
const archive = unzipSync(await readFile('artifacts/fufu-2027-r2-' + channel + '.zip'))
let mode = ''
const server = createServer((req, res) => {
  const b = archive[req.url.slice(1)]
  if (!b) return res.writeHead(404).end()
  if (mode !== 'blocked') res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:4173')
  if (mode === 'gzip' || mode === 'transport') res.setHeader('Content-Encoding', 'gzip')
  res
    .writeHead(200, { 'Content-Type': 'application/octet-stream' })
    .end(mode === 'transport' ? gzipSync(b) : b)
})
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  for (mode of ['standard', 'transport', 'blocked', 'gzip']) {
    const run = () =>
      promisify(execFile)(process.execPath, [
        'scripts/verify-packs.mjs',
        '--base=http://127.0.0.1:' + server.address().port + '/2027-new-year/packs/' + channel + '/',
        '--origin=http://127.0.0.1:4173',
      ])
    if (mode === 'blocked') await assert.rejects(run, /跨域读取/)
    else if (mode === 'gzip') await assert.rejects(run, /下载长度错误/)
    else await run()
    console.log('PASS', mode)
  }
} finally {
  server.closeAllConnections()
  server.close()
}
