// 40 independent clients completing a password challenge must not stall
// the Node event loop driving the other 40 snow players. The worker runs
// in the same two-core quota. It posts only to its own parent in memory.
import assert from 'node:assert/strict'
import { parentPort, Worker } from 'node:worker_threads'
import { readdirSync } from 'node:fs'
import { driver } from '../../../client/tests/driver.mjs'

if (parentPort) {
  assert.deepEqual(readdirSync('/sys/class/net'), ['lo'])
  const { login } = driver('https://127.0.0.1:18762', 'https://localhost')
  parentPort.on('message', async ({ index, password }) => {
    assert(Number.isInteger(index) && index >= 40 && index < 80)
    const token = await login('stars' + index, password)
    parentPort.postMessage({ index, token })
  })
}

export function loginWave() {
  const pending = new Map()
  const worker = new Worker(new URL(import.meta.url))
  let stopped = false
  worker.on('message', ({ index, token }) => {
    const done = pending.get(index)
    assert(done && token)
    pending.delete(index)
    done(token)
  })
  worker.on('exit', (code) => {
    if (!stopped) throw Error('Unexpected login client exit ' + code)
  })
  return {
    enter(index, password) {
      assert(!stopped && !pending.has(index))
      return new Promise((resolve) => {
        pending.set(index, resolve)
        worker.postMessage({ index, password })
      })
    },
    async close() {
      stopped = true
      await worker.terminate()
    },
  }
}
