// Replay a frozen run without rebuilding it or connecting to a real endpoint.
// The input directory is a local trusted benchmark bundle, never a URL.
// Usage: node repeat.mjs RUNNER OUT [version] [group] [round] [--run]
import { versions, matrix } from './report.mjs'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { resolve, join } from 'node:path'

const args = process.argv.slice(2)
const run = args.at(-1) === '--run'
if (run) args.pop()
assert(args.length >= 2 && args.length <= 5, 'expected RUNNER OUTPUT [version] [group] [round] [--run]')
const [source, output, version = 'f1', suite = 'all', repeat = 'all'] = args
const root = resolve(source)
const out = resolve(output)
assert.notEqual(out, root)
const pick = (list, select) => {
  const options = Object.keys(list)
  if (select === 'all') return options
  assert(options.includes(select))
  return [select]
}
const lanes = { world: '0,1', games: '4,5', bursts: '6,7', rush: '6,7', stable: '2,3' }
let count = 0
for (const group of pick(matrix, suite)) {
  const cases = Object.keys(matrix[group])
  const soak = group === 'stable',
    seconds = soak ? 3600 : 180,
    warm = 30
  const rounds = soak ? ['1'] : ['1', '2', '3']
  const cores = lanes[group]
  for (const id of pick(versions, version)) {
    if (id !== 'f1') {
      console.log('archived measurements only', id, group)
      continue
    }
    const pack = 'matrix6a'
    for (const r of repeat === 'all' ? rounds : [repeat]) {
      if (!rounds.includes(r)) {
        assert(soak && suite === 'all' && ['2', '3'].includes(r))
        continue
      }
      const name = soak
        ? 'stable-' + id + '-' + r
        : id + '-' + group + '-' + r + (group === 'games' && id === 'a2' ? 'r' : '')
      const offset = ((+r - 1) * (group === 'rush' ? 1 : 2)) % cases.length
      const inputs = cases.slice(offset).concat(cases.slice(0, offset)).join(',')
      const settings =
        id === 'a2'
          ? []
          : ['FMM_WORKERS=' + (['c3', 'd3'].includes(id) ? 2 : 1), 'FMM_ROOM_ACTORS=' + Number(id === 'd3')]
      const target = join(out, name)
      if (existsSync(join(target, 'done'))) {
        console.log('kept existing', name)
        continue
      }
      console.log(run ? 'run' : 'would run', name, inputs, cores, pack)
      count += cases.length
      if (!run) continue
      for (const file of [id, pack + '.tar', 'node', 'boot.sh', 'openssl', 'modules.tar'])
        assert(existsSync(join(root, file)), file)
      assert(!existsSync(target), 'stopped or partial result exists, choose a fresh output directory')
      mkdirSync(target, { recursive: true })
      writeFileSync(
        join(target, 'settings.txt'),
        [...settings, id, inputs, name, seconds, warm, pack, cores].join(' ') + '\n',
        { flag: 'wx' }
      )
      const p = spawnSync(
        'podman',
        [
          ...(process.env.FMM_TEST_CONNECTION ? ['--connection', process.env.FMM_TEST_CONNECTION] : []),
          'run',
          '--rm',
          '--pull=never',
          '--network=none',
          ...settings.flatMap((v) => ['--env', v]),
          '--memory=4g',
          '--cpus=2',
          '--cpuset-cpus=' + cores,
          '-v',
          root + ':/qa:ro',
          '-v',
          target + ':/measure',
          'ubuntu:26.10',
          'bash',
          '/qa/boot.sh',
          pack,
          id,
          String(seconds),
          inputs,
          String(warm),
        ],
        { stdio: 'inherit', windowsHide: true }
      )
      if (p.error) throw p.error
      assert.equal(p.status, 0, name)
      assert(existsSync(join(target, 'done')))
    }
  }
}
console.log(run ? 'finished' : 'planned', count, 'samples')
