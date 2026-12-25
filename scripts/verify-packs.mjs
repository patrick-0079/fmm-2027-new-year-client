import { readFile, readdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { join } from 'node:path'
import { decode } from '../src/pack-format.ts'
import { zoneKeys, zones } from '../src/rules.ts'

const site = process.argv.find((s) => s.startsWith('--site='))?.slice(7) || 'dist'
const index = JSON.parse(await readFile(join(site, 'game-packs.json'), 'utf8'))
assert.equal(index.format, 1)
assert(['main', 'preview'].includes(index.channel))
assert.deepEqual(Object.keys(index.packs).sort(), zoneKeys.slice().sort())
assert.deepEqual(
  (await readdir(join(site, 'packs'))).sort(),
  Object.values(index.packs)
    .map((p) => p.file)
    .sort()
)
let bytes = 0,
  total = 0
const digest = (b) => createHash('sha256').update(b).digest('hex')

for (const key of zoneKeys) {
  const { file, hash, size, raw } = index.packs[key]
  assert.match(hash, /^[a-f0-9]{64}$/)
  assert.equal(file, index.channel + '-' + key + '-' + hash + '.pack')
  const packed = await readFile(join(site, 'packs', file))
  assert.equal(packed.length, size)
  assert.equal(packed[9], 3, '资源包的 gzip 平台标记未统一')
  assert.equal(digest(packed), hash)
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
console.log('校验通过', total, '方块', (bytes / 1024 ** 2).toFixed(2), 'MiB')
