// Offline reducer. Only successful immutable runs qualify; keep failed
// directories for diagnosis. No DB, player messages, passwords or ticket data.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'

export const matrix = {
  world: {
    scatter50: '花海分散 · 50 人',
    crowd50: '小镇集中 · 50 人',
    fire50: '同步烟花 · 50 人',
    scatter80: '花海分散 · 80 人',
    crowd80: '小镇集中 · 80 人',
    fire80: '同步烟花 · 80 人',
    blend50: '混合 · 50 人',
    blend: '混合 · 80 人',
  },
  games: {
    mahjong: '花灯雀舍 · 20 桌',
    doudizhu: '花火斗地主 · 26 桌',
    property: '星愿大富翁 · 20 桌',
    snow: '雪球大战 · 8 间 5v5',
    'mahjong-bots': '麻将 · 240 个机器人',
    'doudizhu-bots': '斗地主 · 160 个机器人',
    'property-bots': '大富翁 · 400 个机器人',
    'snow-bots': '雪球 · 720 个机器人',
    packed: '麻将 · 76 人观战',
    'property-packed': '大富翁 · 76 人观战',
    'snow-packed': '雪球 · 76 人观战',
    directory: '大厅 · 40 间等待房',
    'directory-live': '大厅 · 40 间雪场',
    login: '对战时 40 人集中登录',
  },
  bursts: { saves: '80 人集中收集', wardrobe: '8 人换装、72 人取图', 'saves-snow': '60 人收集、20 人对战' },
  rush: { rush50: '小镇密集投掷 · 50 人', rush80: '小镇密集投掷 · 80 人' },
  stable: { stable: '80 人持续 60 分钟' },
}
export const groups = {
  world: '世界与混合',
  games: '房间与对战',
  bursts: '存档与自绘',
  rush: '密集投掷',
  stable: '长时间运行',
}
export const versions = {
  a2: 'A · 测量基线',
  b3: 'B · 存储与缓存',
  c3: 'C · 双工作线程',
  d3: 'D · 房间任务',
  e2: 'E · 二进制压缩',
  f1: 'F · 大厅与投掷合包',
}
const keyOrder = Object.values(matrix).flatMap((g) => Object.keys(g))
// C, D and E are retired. Keep every complete measurement, including nine
// complete scenes before the operator stopped the first C game batch.
const retained = new Set([
  'mahjong',
  'doudizhu',
  'property',
  'snow',
  'mahjong-bots',
  'doudizhu-bots',
  'property-bots',
  'snow-bots',
  'packed',
])
export const schedule = Object.fromEntries(
  Object.keys(versions).map((build) => [
    build,
    Object.fromEntries(
      keyOrder.map((name) => [
        name,
        name === 'stable'
          ? 1
          : Object.hasOwn(matrix.games, name) && build === 'c3'
            ? Number(retained.has(name))
            : Object.hasOwn(matrix.games, name) && ['d3', 'e2'].includes(build)
              ? 0
              : 3,
      ])
    ),
  ])
)
export const goal = Object.values(schedule)
  .flatMap((s) => Object.values(s))
  .reduce((a, b) => a + b, 0)
function stoppedBatch(path, names) {
  const file = JSON.parse(read(join(path, 'stopped.json')))
  assert.equal(file.reason, 'campaign-shortened')
  assert.equal(file.interrupted, 'property-packed')
  assert.deepEqual(file.names, names)
  for (const key of ['settings.txt', 'conditions.txt', 'runs.jsonl', ...names.map((n) => n + '.json.gz')]) {
    const hash = createHash('sha256')
      .update(readFileSync(join(path, key)))
      .digest('hex')
    assert.equal(hash, file.sha256[key], key + ' changed after stop')
  }
}
const read = (file) =>
  readFileSync(file, 'utf8')
    .trim()
    .replace(/^\uFEFF/, '')
export const round = (n) => (Number.isFinite(n) ? Math.round(1000 * n) / 1000 : null)
function numbers(o) {
  const entries = []
  function walk(v, prefix) {
    if (typeof v === 'number' && Number.isFinite(v)) entries.push([prefix, v])
    else if (v !== null && typeof v === 'object' && !Array.isArray(v))
      for (const [k, x] of Object.entries(v)) walk(x, prefix ? prefix + '.' + k : k)
  }
  walk(o, '')
  return Object.fromEntries(entries)
}
function flatten(r, build) {
  const { totals: t, peaks: g, us: h } = r.internal
  // A's successful rename and discovery statements used SQLite autocommit,
  // outside the explicitly batched firework/wardrobe transactions. Their
  // counts are independently checked by the burst client's post-stop SELECTs.
  const implicit = build === 'a2' ? t.FindUpdates + t.RenameUpdates : 0
  if (build === 'a2' && implicit) {
    assert(['saves', 'saves-snow'].includes(r.name))
    assert.equal(t.FindUpdates, r.burst.requests)
    assert.equal(t.RenameUpdates, r.world * 4)
  }
  const writeTransactions = t.DbBatches + implicit
  const visits = r.actions + r.listings
  const sample = (s, p = 'p99') => s?.[p] ?? null
  const ms = (s) => (s?.n ? s.p99 / 1000 : null)
  return {
    ...numbers(r),
    wsMbps: round(r.internal.upPayloadMbps + r.internal.outPayloadMbps),
    down: r.internal.outPayloadMbps,
    up: r.internal.upPayloadMbps,
    peakDown: r.internal.peakOutMbps,
    // Explicit zero on versions without any fire timestamp persistence.
    fireWrites: t.FireUpdates ?? 0,
    warmChecks: r.compared + r.verifiedHands,
    rtt95: sample(r.rttMs, 'p95'),
    p95: sample(r.actionReplyMs, 'p95'),
    p50: sample(r.actionReplyMs, 'p50'),
    login: sample(r.loginMs),
    picture: sample(r.burst?.pictureMs),
    saved: sample(r.burst?.savedMs),
    implicit,
    writeTransactions,
    sqlPerSec: round((writeTransactions * 1000) / r.internal.ms),
    publications: t.PublicEncode,
    framesPerSec: round((t.Frames * 1000) / r.internal.ms),
    decisions: r.actions ? round(r.actions / r.seconds) : null,
    bytesPerVisit: visits ? round(t.Outbound / visits) : null,
    artHitPct: t.ArtHits + t.ArtBuild ? round((100 * t.ArtHits) / (t.ArtHits + t.ArtBuild)) : null,
    listHitPct:
      t.DirectoryHits + t.DirectoryBuild
        ? round((100 * t.DirectoryHits) / (t.DirectoryHits + t.DirectoryBuild))
        : null,
    packPct: t.PackedInput ? round(100 * (1 - t.PackedOutput / t.PackedInput)) : null,
    dbCommitMs: h.DbCommit ? h.DbCommit.p99 / 1000 : null,
    snowLateMs: ms(h.SnowLate),
    snowTickMs: ms(h.SnowRun),
    worldLateMs: ms(h.WorldLate),
    worldTickMs: ms(h.WorldRun),
    artLateMs: ms(h.ArtLate),
    artTickMs: ms(h.ArtRun),
    rtt: sample(r.rttMs),
    action: sample(r.actionReplyMs),
    fire: sample(r.fireReplyMs),
    lobby: sample(r.directoryMs),
    persist: sample(r.burst?.criticalMs),
    maxQueue: t.SendQueuePeak,
    deliveryMs: ms(h.SendWait),
    failures:
      r.conflicts +
      r.dropped +
      r.lost +
      r.rejected +
      r.internal.errors +
      (t.ActorStale ?? 0) +
      (t.ActorRejected ?? 0) +
      (t.UnexpectedClose ?? 0) +
      (t.DbErrors ?? 0) +
      (t.DbRejected ?? 0) +
      (t.DirtyRejected ?? 0) +
      (t.DirtyStale ?? 0) +
      (t.DirtyRetries ?? 0) +
      (t.SendOverflow ?? 0) +
      (t.SlowWrites ?? 0),
    cacheMiB: typeof g.artBytes === 'number' ? round((g.artBytes + g.hallBytes) / 1048576) : null,
  }
}
function readRun(base, build, group, roundId, partial, override) {
  const prefix = group === 'stable' ? `stable-${build}-1` : `${build}-${group}-${roundId}`
  // All three baseline game batches were restarted with an independent
  // login client worker. Original diagnostic batches stay in their own dirs.
  const dir =
    override ??
    (build === 'a2' && group === 'games' && existsSync(join(base, 'a2-games-1r', 'conditions.txt'))
      ? prefix + 'r'
      : prefix)
  assert(/^[a-z0-9_-]+$/.test(dir))
  const path = join(base, dir)
  const expected = Object.keys(matrix[group]).filter((name) => schedule[build][name] >= roundId)
  if (!expected.length) return []
  if (build === 'c3' && group === 'games' && roundId === 1 && existsSync(join(path, 'stopped.json'))) {
    assert(!existsSync(join(path, 'done')), dir + ' must remain marked as stopped')
    stoppedBatch(path, expected)
  } else {
    if (partial && !existsSync(join(path, 'done'))) return []
    assert.equal(read(join(path, 'done')), 'ok', dir + ' unfinished')
  }
  const [scope, node, exe, client, cpu, memory, cores, start] = read(join(path, 'conditions.txt')).split(
    /\r?\n/
  )
  assert.equal(scope, 'Local loopback only')
  assert.equal(cpu, '200000 100000')
  assert.equal(memory, '4294967296')
  const envFile = join(path, 'settings.txt')
  const env = existsSync(envFile)
    ? read(envFile)
        .split(' ')
        .filter((s) => s.startsWith('FMM_'))
        .join(' ')
    : ''
  const meta = {
    build,
    group,
    roundId,
    dir,
    cores,
    start,
    node,
    exe: exe.split(' ')[0],
    client: client.split(' ')[0],
    env,
  }
  const cases = read(join(path, 'runs.jsonl'))
    .split(/\r?\n/)
    .map((s) => JSON.parse(s))
  assert.deepEqual(cases.map((c) => c.name).sort(), [...expected].sort(), dir + ' case inventory')
  return cases.map((r) => checkedSample({ ...meta, name: r.name }, r, join(path, r.name + '.json.gz')))
}
// Supplementary runs have a different CPU allocation, never mix them
// into the strict six-version archive. Both use the same game assertions.
export function checkedSample(meta, r, gz) {
  const { dir, group, build } = meta
  const title = dir + '/' + r.name
  assert.equal(meta.name, r.name)
  assert(Object.hasOwn(matrix[group], r.name))
  const f = flatten(r, build)
  assert.equal(r.warm, 30, title + ' warmup')
  assert(Math.abs(r.seconds - (group === 'stable' ? 3600 : 180)) < 3, title + ' sampling duration')
  assert.equal(f.failures, 0, title + ' integrity')
  assert.equal(r.actions, r.actuated, title + ' unacknowledged')
  assert.equal(r.peers, r.name.endsWith('50') ? 50 : 80)
  assert.equal(r.peers, r.internal.peaks.online)
  const secs = group === 'stable' ? 3600 : 180
  const [tables, playing, crowd, robots, world] = {
    blend: [12, 56, 4, 0, 20],
    blend50: [7, 32, 5, 0, 13],
    stable: [12, 56, 4, 0, 20],
    mahjong: [20, 80, 0, 0, 0],
    doudizhu: [26, 78, 2, 0, 0],
    property: [20, 80, 0, 0, 0],
    snow: [8, 80, 0, 0, 0],
    'mahjong-bots': [80, 80, 0, 240, 0],
    'doudizhu-bots': [80, 80, 0, 160, 0],
    'property-bots': [80, 80, 0, 400, 0],
    'snow-bots': [80, 80, 0, 720, 0],
    packed: [1, 4, 76, 0, 0],
    'property-packed': [1, 4, 76, 0, 0],
    'snow-packed': [1, 4, 76, 0, 0],
    directory: [40, 40, 0, 0, 0],
    'directory-live': [40, 40, 0, 360, 0],
    login: [4, 40, 0, 0, 0],
    'saves-snow': [2, 20, 0, 0, 60],
  }[r.name] ?? [0, 0, 0, 0, r.peers]
  assert.deepEqual(
    [r.rooms, r.players, r.viewers, r.bots, r.world],
    [tables, playing, crowd, robots, world],
    title + ' population'
  )
  assert.equal(r.moves, world * 20 * secs, title + ' movement')
  assert(r.internal.samples >= secs - 3, title + ' metrics')
  if (r.name.startsWith('directory')) assert(r.listings >= 4000, title + ' polling')
  if (r.name.startsWith('blend') || r.name === 'stable') {
    assert.equal(r.launches, (world * secs) / 1.2, title + ' launch count')
    assert(
      r.verifiedHands > 0 && r.settlements > 0 && r.compared > 0 && r.hits > 0,
      title + ' mixed activity'
    )
  }
  if (group === 'rush') {
    assert.equal(r.launches, world * 825, title + ' combined input')
    assert.equal(r.rush.snowMs.n, world * 600, title + ' world snowballs')
    assert.equal(r.rush.ordinaryMs.n, world * 150, title + ' ordinary')
    assert.equal(r.rush.largeMs.n, world * 75, title + ' large')
    assert.equal(r.fireReplyMs.n, r.launches, title + ' launch replies')
  }
  if (r.name === 'stable') {
    assert.equal(r.churn.cycles, 20, title + ' rotations')
    assert.equal(r.churn.reopened, 80, title + ' reopened rooms')
  }
  if (r.name === 'wardrobe') {
    assert.equal(r.burst.changes, 200)
    assert.equal(r.burst.pictures, 10944)
    assert.equal(r.burst.staleRejected, 3456)
  } else if (r.name.startsWith('saves')) {
    assert.equal(r.burst.requests, world * 15)
    assert.equal(r.burst.duplicates, world * 15)
    assert.equal(r.burst.criticalMs.n, world * 7)
    if (build !== 'a2') assert.equal(r.burst.savedMs.n, world * 12)
  }
  assert.equal(r.bots, r.internal.peaks.bots)
  assert.equal(r.viewers, r.internal.peaks.viewers)
  if (r.name.startsWith('fire')) assert.equal(r.launches, r.peers * 150, title + ' synchronized bursts')
  if (r.name === 'login') {
    assert.equal(r.loginMs.n, 40)
    assert(r.maxDriverLateness < 250)
  }
  if (r.burst) assert.equal(r.burst.dbChecked, true)
  if (r.internal.peaks.artBytes !== undefined) {
    assert(
      r.internal.peaks.artBytes <= 24 * 1024 * 1024 && r.internal.peaks.hallBytes <= 8 * 1024 * 1024,
      title + ' cache'
    )
  }
  assert(existsSync(gz))
  return { meta, r, fields: f, gz }
}
function aggregate(items) {
  const axes = new Set(items.flatMap((i) => Object.keys(i.fields)))
  const median = {},
    maximum = {},
    minimum = {}
  for (const axis of axes) {
    const nums = items
      .map((i) => i.fields[axis])
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
    if (!nums.length) continue
    median[axis] = round((nums[Math.floor(nums.length / 2)] + nums[Math.ceil(nums.length / 2) - 1]) / 2)
    maximum[axis] = nums.at(-1)
    minimum[axis] = nums[0]
  }
  return {
    build: items[0].meta.build,
    name: items[0].meta.name,
    group: items[0].meta.group,
    n: items.length,
    median,
    maximum,
    minimum,
  }
}
export function csv(rows) {
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  const cell = (v) =>
    v === null || v === undefined
      ? ''
      : typeof v === 'number'
        ? String(v)
        : JSON.stringify(v).replaceAll('\\"', '""')
  return (
    '\uFEFF' +
    [columns.join(','), ...rows.map((r) => columns.map((k) => cell(r[k])).join(','))].join('\r\n') +
    '\r\n'
  )
}
function series(gz) {
  // One-minute trend for the soak only. Full 1 s series are retained.
  const { samples, metrics, ts } = JSON.parse(gunzipSync(readFileSync(gz)))
  const bins = []
  for (let t = 0; t < 3600000; t += 60000) {
    const rows = samples.filter((v) => v.ms > t && v.ms <= t + 60000)
    const state = metrics.filter((v) => v.ts > ts + t && v.ts <= ts + t + 60000).map((v) => v.data)
    assert(rows.length && state.length)
    const avg = (key) => round(rows.reduce((v, r) => v + r[key], 0) / rows.length)
    const peak = (key) => Math.max(...state.map((s) => s.count[key] || 0))
    bins.push({
      minute: t / 60000 + 1,
      rss: avg('rssMiB'),
      mbps: avg('mbps'),
      thread: avg('thread'),
      queue: peak('SendQueuePeak'),
      finalQueue: state.at(-1).gauges.outQueue,
      finalBytes: state.at(-1).gauges.outBytes,
      finalPending: state.at(-1).gauges.pending,
      pending: peak('DbQueuePeak'),
      actor: peak('ActorQueuePeak'),
      artMiB: round(Math.max(...state.map((s) => (s.gauges.artBytes ?? 0) / 1048576))),
      hallKiB: round(Math.max(...state.map((s) => (s.gauges.hallBytes ?? 0) / 1024))),
    })
  }
  return bins
}

export function collect(base, options = {}) {
  const partial = !!options.partial
  const { builds = versions, scenarios = matrix, reruns = {} } = options
  const rows = [],
    totals = [],
    soaks = []
  const executables = {},
    clients = {},
    lanes = {}
  let node
  for (const id of Object.keys(builds)) {
    for (const group of Object.keys(scenarios)) {
      const batch = []
      const rounds = group === 'stable' ? 1 : 3
      for (let i = 1; i <= rounds; i++) {
        const samples = readRun(base, id, group, i, partial, reruns[[id, group, i].join('/')])
        if (!samples.length) continue
        const m = samples[0].meta
        // Identical logical cores and driver runtime within a comparison.
        // The group-to-core mapping may differ on another host.
        lanes[group] ??= m.cores
        node ??= m.node
        assert.equal(m.node, node, m.dir + ' changed Node runtime')
        assert.equal(m.cores, lanes[group], m.dir + ' changed CPU affinity')
        const range = m.cores.match(/^(\d+)[,-](\d+)$/)
        assert(
          range &&
            Number(range[2]) > Number(range[1]) &&
            (m.cores.includes(',') || Number(range[2]) === Number(range[1]) + 1),
          m.dir + ' requires two CPUs'
        )
        executables[id] ??= m.exe
        assert.equal(m.exe, executables[id], m.dir + ' changed binary')
        const lane = [group, id === 'f1' ? 'v5-list' : id === 'e2' ? 'v5' : 'v4'].join('/')
        clients[lane] ??= m.client
        assert.equal(m.client, clients[lane], m.dir + ' changed harness')
        if (['b3', 'c3', 'd3', 'e2', 'f1'].includes(id)) {
          assert(m.env.includes('FMM_WORKERS=' + (['b3', 'e2', 'f1'].includes(id) ? 1 : 2)))
          assert(m.env.includes('FMM_ROOM_ACTORS=' + (id === 'd3' ? 1 : 0)))
        }
        for (const row of samples) {
          if (group === 'stable') soaks.push(...series(row.gz).map((v) => ({ build: id, ...v })))
          batch.push(row)
        }
      }
      for (const name of Object.keys(matrix[group])) {
        const list = batch.filter((v) => v.r.name === name)
        const expected = schedule[id][name]
        assert(
          list.length <= expected && (partial || list.length === expected),
          id + '/' + name + ' coverage'
        )
        if (!list.length) continue
        totals.push(aggregate(list))
        rows.push(...list)
      }
    }
  }
  if (executables.b3) {
    for (const k of ['c3', 'd3']) if (executables[k]) assert.equal(executables[k], executables.b3)
  }
  if (!partial && builds === versions && scenarios === matrix) assert.equal(rows.length, goal)
  return { matrix, groups, builds, partial, rows, totals, soaks, schedule, goal }
}

export function exportData(input, dir) {
  mkdirSync(dir, { recursive: true })
  const save = (name, data) => writeFileSync(join(dir, name), data)
  save('runs.csv', csv(input.rows.map(({ meta, fields }) => ({ ...meta, ...fields }))))
  save(
    'stats.csv',
    csv(
      input.totals.flatMap(({ build, name, group, n, median, maximum, minimum }) =>
        Object.keys(median)
          .sort()
          .map((field) => ({
            build,
            group,
            name,
            n,
            field,
            median: median[field],
            maximum: maximum[field],
            minimum: minimum[field],
          }))
      )
    )
  )
  if (input.soaks.length) save('soak.csv', csv(input.soaks))
  const results = { ...input, rows: input.rows.map(({ meta, r }) => ({ meta, result: r })) }
  save('runs.json.gz', gzipSync(JSON.stringify(results)))
}
const pct = (x, y) => (Number.isFinite(x) && Number.isFinite(y) && y ? round(100 * (x / y - 1)) : null)
function audit(all) {
  const summary = []
  for (const id of Object.keys(all.builds)) {
    const matches = all.rows.filter((r) => r.meta.build === id)
    if (!matches.length) continue
    const sum = (k) => matches.reduce((a, b) => a + (b.fields[k] ?? 0), 0)
    const worst = (k) => Math.max(...matches.map((r) => r.fields[k] ?? -1))
    summary.push({
      id,
      cases: matches.length,
      checked: sum('compared'),
      hands: sum('verifiedHands'),
      settle: sum('settlements'),
      errors: sum('failures'),
      skips: sum('internal.totals.SnowSkipped'),
      overrun: sum('internal.totals.SnowOverrun'),
      snowLateP99: worst('snowLateMs'),
      snowRunP99: worst('snowTickMs'),
      highRSS: worst('highWaterMiB'),
      maxCpu: worst('cpu'),
      rttP99: worst('rtt'),
      actionP99: worst('action'),
      fireP99: worst('fire'),
      criticalP99: worst('persist'),
    })
  }
  console.table(summary)
  const candidates = Object.keys(all.builds).filter((k) => summary.some((s) => s.id === k))
  const last = candidates.at(-1)
  const first = candidates[0]
  if (last && first !== last) {
    const diffs = []
    for (const name of keyOrder) {
      const runs = all.totals.filter((t) => t.name === name)
      const a = runs.find((r) => r.build === first)?.median,
        b = runs.find((r) => r.build === last)?.median
      if (!a || !b) continue
      diffs.push({
        name,
        baseline: first,
        candidate: last,
        from: a.cpu,
        to: b.cpu,
        change: pct(b.cpu, a.cpu),
        downFrom: a.down,
        downTo: b.down,
        changeWs: pct(b.down, a.down),
      })
    }
    console.table(diffs)
  }
}
if (import.meta.main) {
  const [base, target, mode] = process.argv.slice(2)
  assert(base && target, 'expected RESULTS OUTPUT [--partial]')
  const input = collect(resolve(base), { partial: mode === '--partial' })
  assert(input.rows.length, 'No completed measurements found')
  exportData(input, resolve(target))
  audit(input)
}
