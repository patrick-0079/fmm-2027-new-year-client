// Verify the local per-second files against the exported archive. This
// intentionally reconstructs metrics without calling the pressure driver.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { collect, round } from './report.mjs'

const [source, target, mode] = process.argv.slice(2)
assert(
  source && target && (!mode || mode === '--partial'),
  'Usage: node server/tests/perf/verify.mjs RESULTS REPORT [--partial]'
)
const partial = mode === '--partial'
const { rows } = collect(source, { partial })
const archive = JSON.parse(gunzipSync(readFileSync(join(target, 'runs.json.gz'))))
assert.equal(archive.partial, partial)
assert.deepEqual(
  archive.rows,
  rows.map(({ meta, r }) => ({ meta, result: r }))
)
const files = new Map()
for (const line of readFileSync(join(target, 'samples.sha256'), 'utf8').trim().split(/\r?\n/)) {
  const match = line.match(/^([a-f0-9]{64})  ([a-z\d_-]+\/[a-z\d_-]+\.json\.gz)$/)
  assert(match && !files.has(match[2]), 'Malformed or duplicate sample')
  files.set(match[2], match[1])
}
assert.equal(files.size, rows.length)
let records = 0
const over = []
for (const { meta, r, gz } of rows) {
  const key = meta.dir + '/' + meta.name + '.json.gz'
  const input = readFileSync(gz)
  assert.equal(createHash('sha256').update(input).digest('hex'), files.get(key), key)
  assert(files.delete(key))
  const { metrics, samples, report, ts, end } = JSON.parse(gunzipSync(input))
  for (const [field, value] of Object.entries(report)) assert.equal(value, r[field], key + ' ' + field)
  assert.equal(metrics.length, r.internal.samples)
  assert.equal(Math.max(...samples.map((s) => s.thread)), report.peakThread1s)
  assert.equal(Math.max(...samples.map((s) => s.mbps)), report.peakMbps)
  const totals = {},
    peaks = {},
    last = {},
    us = new Map()
  let previous = ts,
    ms = 0,
    peak = 0
  for (const tick of metrics) {
    assert(tick.ts > previous && tick.ts <= end && tick.data.ms > 0, key + ' timestamp')
    previous = tick.ts
    const { data: s } = tick
    ms += s.ms
    peak = Math.max(peak, (8000 * s.count.Outbound) / s.ms)
    for (const [k, v] of Object.entries(s.count)) {
      const old = totals[k] ?? 0
      totals[k] = k.endsWith('Peak') ? Math.max(old, v) : old + v
    }
    for (const [k, v] of Object.entries(s.gauges)) {
      peaks[k] = Math.max(peaks[k] ?? -Infinity, v)
      last[k] = v
    }
    for (const [k, v] of Object.entries(s.us)) {
      if (!us.has(k)) us.set(k, { bins: new Map(), max: 0 })
      const h = us.get(k)
      h.max = Math.max(h.max, v.max)
      let n = 0
      for (const [limit, count] of v.bins) {
        h.bins.set(limit, (h.bins.get(limit) ?? 0) + count)
        n += count
      }
      assert.equal(n, v.n, key + ' ' + k + ' bins')
    }
    if (
      s.count.SnowOverrun ||
      s.count.SnowSkipped ||
      s.us.SnowLate?.max >= 50000 ||
      s.us.SnowRun?.max >= 50000
    )
      over.push({
        key,
        offsetMs: tick.ts - ts,
        lateUs: s.us.SnowLate?.max,
        runUs: s.us.SnowRun?.max,
        skipped: s.count.SnowSkipped,
        overrun: s.count.SnowOverrun,
      })
  }
  const check = r.internal
  records += metrics.length
  assert.equal(ms, check.ms)
  assert.deepEqual(peaks, check.peaks)
  assert.deepEqual(last, check.last)
  assert.deepEqual(totals, check.totals)
  assert.equal(round((0.008 * totals.Inbound) / ms), check.upPayloadMbps)
  assert.equal(round((0.008 * totals.Outbound) / ms), check.outPayloadMbps)
  assert.equal(round(peak / 1e6), check.peakOutMbps)
  assert.equal(us.size, Object.keys(check.us).length)
  for (const [k, { bins, max }] of us) {
    const metric = check.us[k]
    const entries = [...bins.entries()].sort(([a], [b]) => a - b)
    const n = entries.reduce((total, [, count]) => total + count, 0)
    assert.equal(n, metric.n)
    assert.equal(max, metric.max)
    for (const p of [50, 95, 99]) {
      let ordinal = Math.ceil((n * p) / 100)
      const [limit] = entries.find(([, count]) => (ordinal -= count) <= 0)
      assert.equal(Math.min(limit, max || limit), metric['p' + p], key + ' ' + k + ' p' + p)
    }
  }
}
assert.equal(files.size, 0)
console.log(JSON.stringify({ runs: rows.length, records, over }, null, 2))
