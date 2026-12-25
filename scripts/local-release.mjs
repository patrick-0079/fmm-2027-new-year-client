import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

function git(...args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    timeout: 30_000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  })
}

// Check the actual checkout and GitHub tip, never a potentially stale origin/* ref.
export function releaseHead(branch, read = git) {
  if (read('branch', '--show-current').trim() !== branch) throw Error('请在 ' + branch + ' 分支发布')
  const ref = 'refs/heads/' + branch
  const remote = read('ls-remote', '--exit-code', 'origin', ref).trim()
  const head = read('rev-parse', 'HEAD').trim()
  if (!/^[0-9a-f]{40}$/.test(head) || remote !== head + '\t' + ref)
    throw Error('本地提交与 GitHub 不一致，请先核对并推送 ' + branch)
  const files = read('status', '--porcelain=v1', '-z', '--untracked-files=all').split('\0')
  // Untracked artwork and exported reports are outside the build inputs.
  if (files.some((file) => file && !/^\?\? (doc\/|output\/pdf\/)/.test(file)))
    throw Error('存在尚未提交的改动，请检查 git status')
  return head
}

function node(...args) {
  execFileSync(process.execPath, args, { stdio: 'inherit', timeout: 240_000 })
}

export function localRelease(
  branch,
  commands,
  { args = process.argv.slice(3), env = process.env, head = releaseHead, run = node } = {}
) {
  if (env.WORKERS_CI || env.WORKERS_CI_BRANCH) throw Error('请在本地手动发布，已拒绝 Workers Builds')
  if (args.length > 1 || (args.length && !['--dry-run', '--verify-only'].includes(args[0])))
    throw Error('可选参数为 --dry-run 或 --verify-only')
  if (!env.npm_execpath) throw Error('请通过 npm run deploy 命令执行发布')
  const dryRun = args[0] === '--dry-run' || env.npm_config_dry_run === 'true'
  const verifyOnly = args[0] === '--verify-only' || env.npm_config_verify_only === 'true'
  const commit = head(branch)
  console.log('核对通过', branch, commit)
  for (const command of commands) run(env.npm_execpath, 'run', ...command)
  return {
    dryRun,
    upload(argv) {
      if (head(branch) !== commit) throw Error('构建期间提交发生变化，请重新发布')
      if (dryRun || verifyOnly) {
        console.log('已跳过上传', branch, commit, dryRun ? '本地演练' : '只读验收')
        return
      }
      run(join('node_modules', 'wrangler', 'bin', 'wrangler.js'), ...argv, '--message', branch + '@' + commit)
    },
  }
}
