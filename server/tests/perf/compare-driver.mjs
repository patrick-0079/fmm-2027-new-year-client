// Secondary experiment only. Keep the game process on the same two CPUs.
// Move all load-generator threads, including the login worker, to a separate
// pair. Keep the total memory limit of the offline container at four GiB.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { checkedSample, matrix, csv } from './report.mjs'

const [source, dest, mode] = process.argv.slice(2)
assert(
  source && dest && (!mode || ['--run', '--check', '--smoke'].includes(mode)),
  'Usage: node server/tests/perf/compare-driver.mjs RUNNER OUT [--run|--check|--smoke]'
)
const smoke = mode === '--smoke'
const root = resolve(source),
  base = resolve(dest)
assert.notEqual(base, root)
const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const read = (path) => readFileSync(path, 'utf8').trim().replaceAll('\r', '')
const boot = read(join(root, 'boot.sh'))
// Frozen packages are read-only. Only change the process launch and the
// cgroup assertion in this in-memory shell, not the clients or game itself.
const original = '/qa/node tests/arcade-load.mjs ./game "$3" "$4" > /measure/runs.jsonl'
const quota = 'test "$(cut -d\' \' -f1 /sys/fs/cgroup/cpu.max)" = 200000'
assert(boot.includes(original) && boot.includes(quota))
const plan = []
for (let round = 1; round <= 3; round++) {
  for (const workload of ['login', 'blend', 'rush80', 'snow-bots', 'blend50', 'directory']) {
    const group = Object.keys(matrix).find((g) => Object.hasOwn(matrix[g], workload))
    const placement = workload === 'login' ? [round % 2 === 0, round % 2 !== 0] : [true]
    for (const split of placement) plan.push({ id: 'f1', round, workload, group, split })
  }
}
const result = []
for (const { id, round, workload, group, split } of smoke ? plan.slice(0, 2) : plan) {
  const pack = 'matrix6a'
  const dir = [smoke ? 'smoke' : 'pair', id, workload, split ? 'apart' : 'shared', round].join('-')
  const path = join(base, dir),
    load = (f) => read(join(path, f))
  const ncpu = split ? 4 : 2
  const client = split ? '6,7' : '2,3',
    server = '2,3'
  const settings = ['FMM_WORKERS=1', 'FMM_ROOM_ACTORS=0']
  const cpus = split ? server + ',' + client : server
  const seconds = smoke ? '12' : '180',
    warm = smoke ? '3' : '30'
  if (!mode) {
    console.log('would run', dir, 'backend', server, 'client', client, pack)
    continue
  }
  if (mode !== '--check' && !existsSync(join(path, 'done'))) {
    assert(!existsSync(path), 'incomplete experiment ' + dir)
    mkdirSync(path, { recursive: true })
    const shell = boot.replace(quota, quota.replace('200000', String(ncpu * 100000))).replace(
      original,
      () => `# Pin before exec so the runtime, all workers and their descendants inherit.
cat > ./program <<'LAUNCH'
#!/bin/bash
set -eu
taskset -pc ${server} $$ >/dev/null
if [[ $1 == serve ]]; then
  grep '^Cpus_allowed_list:' /proc/$$/status > /measure/server.txt
fi
exec ./game "$@"
LAUNCH
chmod 700 ./program
taskset -pc ${client} $$ >/dev/null
grep '^Cpus_allowed_list:' /proc/$$/status > /measure/client.txt
/qa/node tests/arcade-load.mjs ./program "$3" "$4" > /measure/runs.jsonl`
    )
    const started = Date.now()
    const p = spawnSync(
      'podman',
      [
        ...(process.env.FMM_TEST_CONNECTION ? ['--connection', process.env.FMM_TEST_CONNECTION] : []),
        'run',
        '-i',
        '--rm',
        '--pull=never',
        '--network=none',
        ...settings.flatMap((v) => ['--env', v]),
        '--memory=4g',
        '--cpus=' + ncpu,
        '--cpuset-cpus=' + cpus,
        '-v',
        root + ':/qa:ro',
        '-v',
        path + ':/measure',
        'ubuntu:26.10',
        'bash',
        '-s',
        '--',
        pack,
        id,
        seconds,
        workload,
        warm,
      ],
      { input: shell + '\n', encoding: 'utf8', windowsHide: true }
    )
    writeFileSync(join(path, 'driver.log'), (p.stdout ?? '') + (p.stderr ?? ''))
    if (p.error) throw p.error
    assert.equal(p.status, 0, dir + ' see driver.log')
    console.log('done', dir, (Date.now() - started) / 1000)
  }
  assert.equal(load('done'), 'ok')
  const [scope, node, exePath, inputPath, cpu, mem, cores, start] = load('conditions.txt').split('\n')
  const exe = exePath.split(' ')[0],
    input = inputPath.split(' ')[0]
  assert.equal(scope, 'Local loopback only')
  assert.equal(cpu, ncpu + '00000 100000')
  assert.equal(mem, '4294967296')
  assert.equal(cores, split ? '2-3,6-7' : '2-3')
  assert.equal(exe, hash(join(root, id)))
  assert.equal(input, hash(join(root, pack + '.tar')))
  const allowed = (role) =>
    load(role + '.txt')
      .split(/\s+/)
      .at(-1)
  assert.equal(allowed('server'), '2-3')
  assert.equal(allowed('client'), split ? '6-7' : '2-3')
  const r = JSON.parse(load('runs.jsonl'))
  if (smoke) {
    assert.equal(r.name, workload)
    assert.equal(r.dropped + r.conflicts + r.lost + r.internal.errors, 0)
    assert.equal(r.loginMs.n, 40)
    continue
  }
  const gz = join(path, workload + '.json.gz')
  const meta = {
    dir,
    name: workload,
    group,
    build: id,
    roundId: round,
    exe,
    client: input,
    node,
    start,
    serverCores: allowed('server'),
    driverCores: allowed('client'),
    sha256: hash(gz),
  }
  const row = checkedSample(meta, r, gz)
  result.push({ ...meta, ...row.fields })
}
if (mode && !smoke) {
  assert.equal(result.length, 21)
  writeFileSync(join(base, 'secondary.csv'), csv(result))
  console.log('verified', result.length, 'supplementary tests')
}
