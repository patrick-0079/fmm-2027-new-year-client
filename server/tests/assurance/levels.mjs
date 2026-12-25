// Real opt-in protection levels, with the same match, real WS delta decoder
// and clock on both sides. No sleep shortcuts in the game.
import { lab, assert, sleep, say, where, elapsed, until, room, watch } from './harness.mjs'
const f = await lab({ healthSecs: 5 })
const response = {}
const shot = (item) => ({
  type: 'launch',
  flight: { item, pos: { x: 0, y: 0, z: 1 }, velocity: { x: 0, y: 0, z: 0 }, seed: 12, yaw: 0.5 },
})
const expect = [
  [1000, 2000, 240, 5000, 1000, 20],
  [1000, 2000, 240, 5000, 2000, 15],
  [2000, 4000, 350, 10000, 3000, 10],
  [4000, 8000, 500, 20000, 5000, 5],
  [0, 0, 1000, 0, 10000, 5],
  [0, 0, 0, 0, 0, 0],
]
let timer
try {
  for (let i = 0; i < 11; i++) f.add(i)
  await f.start()
  const [a, b, c, d, v, u, idle, g, h, j] = await Promise.all(Array.from({ length: 10 }, (_, i) => f.play(i)))
  timer = setInterval(() => {
    for (const p of f.clients) p.send({ type: 'ping', ts: 808 })
  }, 3200)
  const ref = await room('snow', [a, b, c, d])
  await watch(v, ref)
  const change = async (n) => {
    await f.level(n)
    await until(() => [a, v, u].every((p) => p.limits?.level === n), 'L' + n + ' wire')
    const l = u.limits
    assert.deepEqual([...l.fire, l.snow, l.dress, l.hall, l.spectator], expect[n])
    assert.equal(l.admission, n)
    assert.equal(l.safe, false)
  }
  await until(() => a.frames.length > 40, 'snow simulation playing', 10000)
  for (const n of [0, 1, 2, 3, 4, 0]) {
    await change(n)
    await sleep(110)
    const sample = performance.now()
    await sleep(2020)
    const ms = elapsed(sample)
    const rate = (p) => Math.round((p.frames.filter((x) => x >= sample).length * 10000) / ms) / 10
    const viewer = rate(v),
      player = rate(a)
    assert(Math.abs(player - 20) < 1.5, 'player rate ' + player)
    assert(Math.abs(viewer - expect[n][5]) < 1.5, 'viewer rate ' + viewer)
    const ordered = (p) => p.messages.filter((m) => m.op === 'frame' && m.players?.length === 4)
    const seen = new Map(ordered(a).map((m) => [m.at, m.players]))
    const views = ordered(v).filter((m) => seen.has(m.at))
    assert(views.length >= 5)
    for (const m of views) assert.deepEqual(m.players, seen.get(m.at))
    response['L' + n + (n === 0 && response.L0 ? '-restore' : '')] = { player, viewer }
    if (n === 4) {
      assert((await u.go(shot('willow'))).error)
      assert((await u.go(shot('bluewhale'))).error)
      assert(!(await u.go(shot('snowball'))).error)
      say(g, 'arcade', 'enter', { ...ref, watch: true })
      const denial = await g.wait(where('arcade', 'notice'))
      assert(denial.retryMs > 0 || denial.message.includes('忙'))
      say(h, 'mahjong', 'create', { fill: true })
      const refused = await h.wait((m) => m.op === 'notice')
      assert(refused.retryMs > 0 || refused.message.includes('忙'))
      assert(!g.table && !h.table)
    }
  }
  const saved = await u.go(shot('willow'))
  assert(!saved.error)
  say(idle, 'mahjong', 'create', { fill: false })
  await until(() => idle.table, 'waiting room')
  const waiting = idle.table
  await change(5)
  const crisis = performance.now()
  assert((await u.go(shot('snowball'))).error)
  assert((await u.go(shot('willow'))).error)
  say(j, 'arcade', 'enter', { key: waiting.key, game: 'mahjong', code: waiting.code, watch: false })
  const busy = await j.wait((m) => m.op === 'notice')
  assert(busy.retryMs > 0 || busy.message.includes('忙'))
  assert(!j.table)
  const alert = (m) => m.type === 'service' && m.invalid === true
  await v.wait(where('arcade', 'left'))
  response.observerExitMs = elapsed(crisis)
  assert(a.table && v.table == null)
  await until(() => idle.messages.some(alert), 'idle release', 18100)
  response.idleClosedMs = elapsed(crisis)
  assert(!a.messages.some(alert))
  await until(() => a.limits.paused, 'freeze match', 19500)
  response.freezeMs = elapsed(crisis)
  await sleep(250)
  const last = a.frame.at
  await sleep(1800)
  assert.equal(a.frame.at, last)
  assert([a, b, c, d].every((p) => !p.messages.some((m) => m.op === 'result')))
  await until(
    () => [a, b, c, d].every((p) => p.messages.some(alert)),
    'void after continuing severe pressure',
    35000
  )
  response.voidMs = elapsed(crisis)
  assert(response.voidMs >= 58500 && response.voidMs < 65000)
  assert([a, b, c, d].every((p) => !p.messages.some((m) => m.op === 'result') && p.table == null))
  assert.equal(f.clients.size, 10)
  await change(0)
  await until(() => !a.limits.paused, 'thaw')
  const restored = await room('property', [a])
  assert(restored.code)
  await f.level('observe')
  await f.level('auto')
  console.log(
    'OK measured protection and spectator parity, players unaffected, staged pressure recovery and no loss',
    JSON.stringify(response)
  )
} finally {
  clearInterval(timer)
  await f.clean()
}
