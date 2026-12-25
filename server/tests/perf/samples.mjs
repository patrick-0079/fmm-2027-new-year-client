import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync, linkSync, statSync, mkdirSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { reference, split } from './cage.mjs'
import { watchProcess } from '../resources.mjs'
export const round = (n) => Math.round(n * 1000) / 1000
export function dist(a) {
  if (!a.length) return null
  const sorted = a.slice().sort((a, b) => a - b)
  const q = (p) => round(sorted[Math.ceil(p * sorted.length) - 1])
  return { n: a.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) }
}
function threadCounters(pid) {
  const state = new Map()
  const dir = '/proc/' + pid + '/task'
  for (const name of readdirSync(dir)) {
    try {
      const total = Number(readFileSync(join(dir, name, 'schedstat'), 'utf8').split(' ')[0])
      state.set(name, total)
    } catch (e) {
      if (e.code !== 'ENOENT' && e.code !== 'ESRCH') throw e
    }
  }
  return state
}
const loop = () => Number(readFileSync('/sys/class/net/lo/statistics/tx_bytes', 'utf8'))
const cgroup = (pid, key) =>
  Number(readFileSync((split ? '/proc/' + pid + '/root' : '') + '/sys/fs/cgroup/memory.' + key, 'utf8'))
const io = (pid) =>
  Object.fromEntries(
    readFileSync('/proc/' + pid + '/io', 'utf8')
      .trim()
      .split('\n')
      .map((v) => {
        const [k, n] = v.split(': ')
        return [k, Number(n)]
      })
  )
const mb = (n) => round(n / 1048576)
function histogram(samples) {
  const result = {}
  for (const rec of samples) {
    for (const [metric, s] of Object.entries(rec.data.us)) {
      const h = (result[metric] ??= { n: 0, max: 0, bins: new Map() })
      h.n += s.n
      h.max = Math.max(s.max, h.max)
      for (const [v, n] of s.bins) h.bins.set(v, (h.bins.get(v) || 0) + n)
    }
  }
  for (const h of Object.values(result)) {
    const pairs = [...h.bins.entries()].sort((a, b) => a[0] - b[0])
    for (const p of [50, 95, 99]) {
      let n = 0
      for (const [v, count] of pairs) {
        n += count
        if (n * 100 >= p * h.n) {
          h['p' + p] = Math.min(v, h.max || v)
          break
        }
      }
    }
    delete h.bins
  }
  return result
}
export function meter(pid) {
  const before = io(pid)
  const stats = watchProcess(pid),
    threads = threadCounters(pid)
  const initial = process.cpuUsage(),
    bytes = loop(),
    start = performance.now(),
    ts = Date.now()
  let last = threads,
    stamp = start,
    tx = bytes
  const samples = []
  const sample = () => {
    const now = performance.now(),
      current = threadCounters(pid),
      traffic = loop()
    const rss = Number(readFileSync('/proc/' + pid + '/status', 'utf8').match(/^VmRSS:\s+(\d+)/m)[1])
    const intervals = [...current].map(([tid, sum]) => sum - (last.get(tid) ?? sum))
    const peak = round(Math.max(0, ...intervals) / (now - stamp) / 1e4)
    samples.push({
      ms: Math.round(now - start),
      rssMiB: round(rss / 1024),
      thread: peak,
      mbps: round((8 * (traffic - tx)) / (now - stamp) / 1e3),
      usedMiB: mb(cgroup(pid, 'current')),
    })
    tx = traffic
    last = current
    stamp = now
  }
  const timer = setInterval(sample, 1000).unref()
  return () => {
    clearInterval(timer)
    const data = stats(),
      now = performance.now(),
      end = Date.now()
    const elapsed = now - start,
      cpu = process.cpuUsage(initial)
    const final = threadCounters(pid)
    const peakThread = round(
      Math.max(0, ...[...final].map(([id, n]) => n - (threads.get(id) ?? 0))) / elapsed / 1e4
    )
    const report = {
      seconds: round(elapsed / 1000),
      cpu: data.cpu,
      procIO: Object.fromEntries(Object.entries(io(pid)).map(([k, v]) => [k, v - before[k]])),
      peak1s: data.maxOneSecond,
      hottestThread: peakThread,
      peakThread1s: Math.max(...samples.map((s) => s.thread)),
      driverCpu: round((cpu.system + cpu.user) / elapsed / 10),
      rssStartMiB: data.start.rss,
      rssEndMiB: data.end.rss,
      highWaterMiB: data.end.highWater,
      freeMiB: mb(cgroup(pid, 'max') - Math.max(...samples.map((s) => s.usedMiB)) * 1048576),
      combinedLoopbackMbps: round((8 * (loop() - bytes)) / elapsed / 1e3),
      peakMbps: Math.max(...samples.map((s) => s.mbps)),
    }
    return { report, samples, ts, end, windows: data.windows }
  }
}
// Read only whitelisted numeric counters from local logs after the process
// drains. Never copy general logs, command lines, identifiers or game data.
// Preserve samples beyond bounded log rotation in this private test dir.
export function spool(env, pid) {
  const dir = join(env.FMM_LOG_DIR, 'game'),
    copy = join(env.FMM_LOG_DIR, 'metrics-' + pid)
  mkdirSync(copy, { recursive: true })
  const harvest = () => {
    for (const file of readdirSync(dir).filter((f) => /^events\.jsonl(\.\d+)?$/.test(f))) {
      try {
        const path = join(dir, file)
        const out = join(copy, String(statSync(path).ino))
        linkSync(path, out)
      } catch (e) {
        if (e.code !== 'ENOENT' && e.code !== 'EEXIST') throw e
      }
    }
  }
  harvest()
  const timer = setInterval(harvest, 60000).unref()
  return () => {
    clearInterval(timer)
    harvest()
    return copy
  }
}
export function attach(data, name, env, pid, archived) {
  const metrics = []
  let errors = 0
  const dir = archived || join(env.FMM_LOG_DIR, 'game')
  for (const file of readdirSync(dir).filter((f) => archived || /^events\.jsonl(\.\d+)?$/.test(f))) {
    for (const line of readFileSync(join(dir, file), 'utf8').trim().split('\n')) {
      if (!line) continue
      const m = JSON.parse(line)
      if (m.pid !== pid || m.ts < data.ts || m.ts > data.end) continue
      if (['error', 'critical'].includes(m.level?.toLowerCase()) || m.event === 'log.overflow') errors++
      // Don't count a partial second from the warm-up as a measured second.
      if (m.event === 'service.metrics' && m.ts >= data.ts + Math.floor(m.data.ms)) metrics.push(m)
    }
  }
  metrics.sort((a, b) => a.ts - b.ts)
  if (reference) {
    assert.equal(metrics.length, 0, 'live reference unexpectedly includes telemetry')
    if (process.env.FMM_SAMPLES)
      writeFileSync(
        join(process.env.FMM_SAMPLES, name + '.json.gz'),
        gzipSync(JSON.stringify({ ...data, metrics }))
      )
    return { telemetry: 'external-only', errors }
  }
  assert(metrics.length >= Math.floor(data.report.seconds) - 3, 'missing performance samples')
  const totals = {},
    peaks = {},
    last = {}
  let ms = 0
  for (const { data: s } of metrics) {
    ms += s.ms
    for (const [key, value] of Object.entries(s.count)) {
      if (key.endsWith('Peak')) totals[key] = Math.max(totals[key] || 0, value)
      else totals[key] = (totals[key] || 0) + value
    }
    for (const [key, value] of Object.entries(s.gauges)) {
      if (key === 'rooms') {
        assert(typeof value === 'object' && value !== null)
        continue
      }
      if (key === 'arcadePaused') {
        assert.equal(value, false)
        continue
      }
      assert(Number.isFinite(value), key)
      peaks[key] = Math.max(peaks[key] ?? -Infinity, value)
      last[key] = value
    }
  }
  const result = {
    samples: metrics.length,
    ms,
    us: histogram(metrics),
    totals,
    peaks,
    last,
    upPayloadMbps: round((8 * totals.Inbound) / ms / 1e3),
    outPayloadMbps: round((8 * totals.Outbound) / ms / 1e3),
    peakOutMbps: round(Math.max(...metrics.map((m) => (m.data.count.Outbound * 8) / m.data.ms / 1e3))),
    errors,
  }
  if (process.env.FMM_SAMPLES) {
    const samples = { ...data, metrics }
    writeFileSync(join(process.env.FMM_SAMPLES, name + '.json.gz'), gzipSync(JSON.stringify(samples)))
  }
  return result
}
