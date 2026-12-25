import test from 'node:test'
import assert from 'node:assert/strict'
import { localRelease, releaseHead } from '../scripts/local-release.mjs'

const sha = 'a'.repeat(40)
const other = 'b'.repeat(40)
const branches = ['main', 'preview', 'multiplayer-web']
const env = { npm_execpath: 'npm-cli.js' }

function git(branch, changes = {}) {
  return (command, ...args) => {
    switch (command) {
      case 'branch':
        return (changes.branch ?? branch) + '\n'
      case 'ls-remote':
        assert.deepEqual(args, ['--exit-code', 'origin', 'refs/heads/' + branch])
        return changes.remote ?? sha + '\trefs/heads/' + branch + '\n'
      case 'rev-parse':
        return (changes.commit ?? sha) + '\n'
      case 'status':
        assert.ok(args.includes('-z') && args.includes('--untracked-files=all'))
        return changes.files ?? ''
      default:
        throw Error('意外的 Git 操作 ' + command)
    }
  }
}

test('三个目标都需要检出匹配分支、远程完整 SHA 一致、待发布文件已提交', () => {
  for (const branch of branches) {
    const files = '?? doc/fireworks/封面.png\0?? output/pdf/report.zip\0'
    assert.equal(releaseHead(branch, git(branch)), sha)
    assert.throws(() => releaseHead(branch, git(branch, { files })))
    for (const changes of [
      { branch: '' },
      { branch: 'other' },
      { commit: other },
      { remote: '' },
      { remote: sha + '\trefs/heads/other' },
      { files: ' M src/main.ts\0' },
      { files: 'M  client/worker.mjs\0' },
      { files: '?? public/new.txt\0' },
      { files: files + '?? src/未提交.ts\0' },
      { files: 'D  doc/manual.md\0' },
    ]) {
      assert.throws(() => releaseHead(branch, git(branch, changes)))
    }
  }
})

test('先核对、再构建、上传前重新核对，Wrangler 记录对应提交', () => {
  const events = []
  const build = [['build:site'], ['packs:verify', '--', '--site=tmp/workers/main']]
  const plan = localRelease('main', build, {
    args: [],
    env,
    head: (branch) => {
      events.push(branch)
      return sha
    },
    run: (...args) => events.push(args),
  })
  plan.upload(['deploy', '--config', 'wrangler.jsonc'])
  assert.deepEqual(events.slice(0, 4), [
    'main',
    ...build.map((cmd) => [env.npm_execpath, 'run', ...cmd]),
    'main',
  ])
  assert.equal(events.length, 5)
  assert.match(events[4][0], /wrangler\.js$/)
  assert.deepEqual(events[4].slice(1), ['deploy', '--config', 'wrangler.jsonc', '--message', 'main@' + sha])
})

test('演练和只读验收会构建及核对，但绝不调用上传命令', () => {
  for (const mode of [
    { args: ['--dry-run'], env },
    { args: ['--verify-only'], env },
    { args: [], env: { ...env, npm_config_dry_run: 'true' } },
    { args: [], env: { ...env, npm_config_verify_only: 'true' } },
  ]) {
    const calls = []
    const plan = localRelease('preview', [['build:site:preview']], {
      ...mode,
      head: () => sha,
      run: (...args) => calls.push(args),
    })
    plan.upload(['preview'])
    assert.deepEqual(calls, [[env.npm_execpath, 'run', 'build:site:preview']])
  }
})

test('拒绝云构建和未知参数，Git 不可用、分支在构建时前进、构建失败均停止上传', () => {
  const guard = { args: [], env, head: () => sha, run: () => assert.fail('不应执行命令') }
  const start = (overrides) => localRelease('main', [], { ...guard, ...overrides })
  assert.throws(() => start({ env: { ...env, WORKERS_CI_BRANCH: 'main' } }), /本地手动/)
  assert.throws(() => start({ env: { ...env, WORKERS_CI: '1' } }), /本地手动/)
  assert.throws(() => start({ args: ['--dryrun'] }), /可选参数/)
  const offline = () => {
    throw Error('offline')
  }
  assert.throws(() => start({ head: offline }), /offline/)
  assert.throws(() => localRelease('main', [['build:site']], { ...guard, run: offline }), /offline/)
  const heads = [sha, other]
  assert.throws(() => start({ head: () => heads.shift() }).upload(['deploy']), /提交发生变化/)
})
