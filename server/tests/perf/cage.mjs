// Optional child-process adapter. The unmodified server runs in a separate
// 2 CPU / 4 GiB cgroup. Only the network and PID namespaces are shared.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { EventEmitter } from 'node:events'

export const split = process.env.FMM_TEST_CAGE === '1'
export const reference = process.env.FMM_REFERENCE_BUILD === '1'
const raw = (key) => readFileSync('/shared/' + key, 'utf8').trim()
const waitFor = async (name, seconds) => {
  for (let i = 0; i < seconds * 50; i++) {
    if (existsSync('/shared/' + name)) return
    await wait(20)
  }
  throw Error('server cage timeout on ' + name)
}
export async function startCage(path) {
  assert(split && /^\/shared\/stars-[a-zA-Z0-9]+\/(?:local|wardrobe|saves|saves-snow)\.sqlite$/.test(path))
  for (const key of ['status', 'child']) if (existsSync('/shared/' + key)) unlinkSync('/shared/' + key)
  writeFileSync('/shared/order', path + '\n')
  await waitFor('child', 9)
  const pid = Number(raw('child'))
  const child = new EventEmitter()
  child.pid = pid
  child.exitCode = null
  child.kill = (signal) => {
    assert.equal(signal, 'SIGTERM')
    if (!existsSync('/shared/status')) process.kill(pid, 'SIGTERM')
    waitFor('status', 53).then(
      () => {
        child.exitCode = Number(raw('status'))
        child.emit('exit', child.exitCode)
      },
      (err) => child.emit('error', err)
    )
  }
  assert(pid > 1)
  const status = readFileSync('/proc/' + pid + '/status', 'utf8')
  assert.equal(status.match(/^Cpus_allowed_list:\s+(.*)$/m)[1], '2-3')
  assert.equal(readFileSync('/proc/' + pid + '/comm', 'utf8').trim(), 'game')
  return child
}
