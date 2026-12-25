// Supplementary fault rehearsal. Never run stress work on the host or online.
// Real, bounded, local activity with reduced alarm limits and shorter recovery
// windows. Keep the release binary, protection path and WS operations unmodified.
import { connect, createServer } from 'node:net'
import { once } from 'node:events'
import { Worker } from 'node:worker_threads'
import { readFileSync, readdirSync } from 'node:fs'
import { lab, assert, sleep, elapsed, until, room } from './harness.mjs'

const cgroup = (name) => readFileSync('/sys/fs/cgroup/' + name, 'utf8').trim()
assert.equal(process.platform, 'linux')
assert.deepEqual(readdirSync('/sys/class/net'), ['lo'], 'requires isolated loopback only')
assert.equal(cgroup('cpu.max'), '200000 100000')
assert.equal(cgroup('memory.max'), '4294967296')
assert(Number(cgroup('memory.current')) < 192 * 1024 * 1024)
const settings = {
  high: [65, 70, 75, 83, 88],
  release: [55, 60, 65, 70, 75],
  sustain: [3, 3, 3, 2, 2],
  hold: [1, 1, 1, 1, 1],
  bandwidthMbps: 1,
  limitPct: [6, 8, 10],
  mode: 'auto',
  notify: true,
}

async function loopback() {
  const server = createServer((s) => s.resume())
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const s = connect(server.address().port, '127.0.0.1')
  await once(s, 'connect')
  const buf = Buffer.alloc(4096)
  // Approx. 2.7 Mbps, between two sockets owned by this script.
  const interval = setInterval(() => {
    if (s.writable && s.writableLength < 65536) s.write(buf)
  }, 12)
  const limit = setTimeout(() => clearInterval(interval), 10000)
  return async () => {
    clearTimeout(limit)
    clearInterval(interval)
    s.end()
    await new Promise((resolve) => server.close(resolve))
  }
}

async function load(axis) {
  if (axis === 'network') return loopback()
  const workers = Array.from(
    { length: axis === 'cpu' ? 2 : 1 },
    () =>
      new Worker(
        `
    const {workerData, parentPort}=require('node:worker_threads')
    const end=performance.now()+9500
    const block=new Int32Array(new SharedArrayBuffer(4))
    if(workerData==='memory'){
      const bytes=Buffer.alloc(416*1024*1024,0x4e)
      Atomics.wait(block,0,0,8800)
      parentPort.postMessage(bytes[bytes.length-1])
    }else{
      while(performance.now()<end){
        const until=performance.now()+93
        while(performance.now()<until) {}
        Atomics.wait(block,0,0,5)
      }
    }
  `,
        { eval: true, workerData: axis }
      )
  )
  return async () => Promise.all(workers.map((w) => w.terminate()))
}

const f = await lab(settings)
const evidence = {}
const shot = () => ({
  type: 'launch',
  flight: { item: 'willow', pos: { x: 1, y: 0, z: 4 }, velocity: { x: 0, y: 0, z: 0 }, seed: 53, yaw: 0 },
})
let beats, stopLoad
try {
  for (let i = 0; i < 5; i++) f.add(i)
  await f.start()
  const [a, b, c, d, peer] = await Promise.all([0, 1, 2, 3, 4].map((i) => f.play(i)))
  const team = [a, b, c, d]
  await room('snow', team)
  const pid = f.proc().pid
  beats = setInterval(() => {
    for (const p of f.clients) p.send({ type: 'ping', ts: 990 })
  }, 900)
  await until(() => a.frames.length >= 65 && peer.limits?.level === 0, 'steady precondition', 16000)
  assert(f.guard('status').host.network.localOnly)
  for (const axis of ['network', 'memory', 'cpu']) {
    assert.equal(f.guard('status').service.observed[axis], 0)
    const mark = peer.messages.length
    const stamp = performance.now()
    const from = a.frames.length
    stopLoad = await load(axis)
    await until(() => peer.limits?.level === 5, 'automatic L5 ' + axis, 7700)
    const hit = elapsed(stamp)
    const status = f.guard('status')
    assert.equal(status.service.observed[axis], 5, JSON.stringify(status.service.observed))
    assert.equal(status.service.observed.disk + status.service.observed.database, 0)
    assert.equal(status.service.admission, 5)
    assert((await peer.go(shot())).error)
    await stopLoad()
    stopLoad = null
    const relief = performance.now()
    await until(() => peer.limits?.level === 0, 'automatic L0 ' + axis, 18000)
    const green = elapsed(relief)
    const stages = peer.messages
      .slice(mark)
      .filter((m) => m.type === 'service' && m.limits)
      .map((m) => m.limits.level)
    const observed = stages.filter((s, i) => i === 0 || stages[i - 1] !== s)
    assert.deepEqual(observed.slice(-6), [5, 4, 3, 2, 1, 0], axis + ' skipped recovery stage')
    assert(!(await peer.go(shot())).error)
    assert.equal(f.clients.size, 5)
    assert.equal(f.proc().pid, pid)
    const frames = a.frames.length - from
    assert(frames > 100)
    const common = new Map(a.messages.filter((m) => m.op === 'frame').map((m) => [m.at, m.players]))
    let compared = 0
    for (const other of team.slice(1)) {
      let count = 0
      for (const m of other.messages) {
        if (m.op !== 'frame' || !common.has(m.at)) continue
        assert.deepEqual(m.players, common.get(m.at))
        count++
      }
      assert(count > 100)
      compared += count
    }
    const host = status.host
    const sample =
      axis === 'cpu'
        ? host.cpu.limitPct
        : axis === 'memory'
          ? host.memory.usedPct
          : host.network.loopback.txBytes
    assert(Number.isFinite(sample))
    evidence[axis] = { detectMs: hit, reliefMs: green, observed, frames, compared, sample }
    await sleep(1100)
  }
  assert.match(cgroup('memory.events'), /^oom_kill 0$/m)
  console.log('OK live resource pressure and automatic recovery', JSON.stringify(evidence))
} finally {
  clearInterval(beats)
  if (stopLoad) await stopLoad()
  await f.clean()
}
