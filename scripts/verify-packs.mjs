import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { join } from 'node:path'
import { decode } from '../src/pack-format.ts'
import { zoneKeys, zones } from '../src/rules.ts'

const base = process.argv
  .slice(2)
  .find((s) => s.startsWith('--base='))
  ?.slice(7)
const from = process.argv
  .slice(2)
  .find((s) => s.startsWith('--origin='))
  ?.slice(9)
const origin = from ? new URL(from).origin : undefined
if (origin) assert.ok(base, '跨域校验需要同时提供 --base 和 --origin')
const site = process.argv.find((s) => s.startsWith('--site='))?.slice(7) || 'dist'
const index = JSON.parse(await readFile(join(site, 'game-packs.json'), 'utf8'))
assert.equal(index.format, 1)
assert(['main', 'preview'].includes(index.channel))
const dir = join('artifacts', 'r2', '2027-new-year', 'packs', index.channel)
assert.deepEqual(JSON.parse(await readFile(join(dir, 'game-packs.json'), 'utf8')), index)
assert.deepEqual(Object.keys(index.packs).sort(), zoneKeys.slice().sort())
let bytes = 0,
  total = 0
const digest = (b) => createHash('sha256').update(b).digest('hex')
async function remote({ file: filename, size, hash }) {
  const url = new URL(filename, base.replace(/\/*$/, '/'))
  const res = await fetch(url, {
    signal: AbortSignal.timeout(20000),
    headers: origin ? { Origin: origin } : {},
  })
  assert.ok(res.ok, url + ' HTTP ' + res.status)
  if (origin && new URL(res.url).origin !== origin) {
    const allow = res.headers.get('access-control-allow-origin')
    assert.ok(allow === '*' || allow === origin, '资源未允许来自 ' + origin + ' 的跨域读取')
  }
  // A proxy may add a genuine layer of HTTP transport compression. Fetch
  // removes that layer, so verify exactly the bytes that reach the decoder.
  const received = await res.bytes()
  const hint =
    res.headers.get('content-encoding') === 'gzip'
      ? '。检查对象是否把包本身的 gzip 误标成 HTTP Content-Encoding'
      : ''
  assert.equal(received.length, size, filename + ' 下载长度错误' + hint)
  assert.equal(digest(received), hash, filename + ' 下载内容校验失败' + hint)
}

for (const key of zoneKeys) {
  const { file, hash, size, raw } = index.packs[key]
  assert.match(hash, /^[a-f0-9]{64}$/)
  assert.equal(file, index.channel + '-' + key + '-' + hash + '.pack')
  const packed = await readFile(join(site, 'packs', file))
  assert.equal(packed.length, size)
  assert.equal(digest(packed), hash)
  assert.equal(digest(await readFile(join(dir, file))), hash)
  if (base) await remote(index.packs[key])
  const data = gunzipSync(packed)
  assert.equal(data.length, raw)
  const { bricks } = decode(key, data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
  for (const b of bricks) {
    assert.ok(
      Object.values(b).every(Number.isFinite) && b.w > 0 && b.h > 0 && b.d > 0,
      '存在异常方块 ' + JSON.stringify(b)
    )
  }
  console.log(zones[key], bricks.length, '方块', Math.round(size / 1024), 'KiB')
  total += bricks.length
  bytes += packed.length
}
console.log(
  '校验通过',
  total,
  '方块',
  (bytes / 1024 ** 2).toFixed(2),
  'MiB',
  base ? '已比对远端资源' : '已比对站内包和 R2 目录'
)
