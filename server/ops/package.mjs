import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { relative, join } from 'node:path'

// Package only compile-time imports, the compiled client and administration
// entry points. In particular no DB, backups, test output, environment or keys.
const root = fileURLToPath(new URL('../', import.meta.url))
const files = new Set([
  'package.json',
  'node_modules/ws/package.json',
  'node_modules/three/LICENSE',
  'node_modules/ws/LICENSE',
])
const hooks = registerHooks({
  load(url, context, next) {
    if (url.startsWith('file:')) {
      const path = relative(root, fileURLToPath(url)).replaceAll('\\', '/')
      if (
        !/^(\.engine\/src|shared|src|node_modules\/(ws|three|@serenity-kit\/opaque))\/[\w/.-]+\.(ts|js|cjs|mjs)$/.test(
          path
        )
      )
        throw Error('Unexpected dependency ' + path)
      files.add(path)
    }
    return next(url, context)
  },
})
await import('../src/index.mjs')
await import('../src/backup.mjs')
await import('../src/account.mjs')
hooks.deregister()
for (const name of [
  'fmm-game.service',
  'fmm-account',
  'fmm-backup',
  'fmm-retire',
  'deploy-cert',
  'install.sh',
]) {
  if (readFileSync(join(root, 'ops', name)).includes(13))
    throw Error('Linux deployment files must use LF: ' + name)
  files.add('ops/' + name)
}
for (const name of [
  'fixture.mjs',
  'load.mjs',
  'accounts.test.mjs',
  'profile.test.mjs',
  'backup.test.mjs',
  'protocol.test.mjs',
  'seats.test.mjs',
  'tls.test.mjs',
])
  files.add('tests/' + name)
files.add('node_modules/@serenity-kit/opaque/package.json')
files.add('node_modules/@serenity-kit/opaque/LICENSE')
files.add('client/seats.ts')
files.add('.engine/src/furniture.ts')
files.add('dist/landing.html')
files.add('dist/login.html')
files.add('dist/index.html')
for (const name of readdirSync(join(root, 'dist/assets'))) {
  if (!/^[a-z0-9_-]+\.(?:js|css|svg)$/i.test(name)) throw Error('Unexpected client asset ' + name)
  files.add('dist/assets/' + name)
}
const folder = join(root, '.test-results')
mkdirSync(folder, { recursive: true })
const path = join(folder, 'fmm-game.tar.gz')
execFileSync('tar', ['-czf', path, ...Array.from(files).sort()], { cwd: root })
const digest = createHash('sha256').update(readFileSync(path)).digest('hex')
writeFileSync(path + '.sha256', digest + '  fmm-game.tar.gz\n')
console.log('已打包', files.size, '个文件', statSync(path).size, '字节', path)
console.log('SHA256', digest)
