// Inject a real, configured festival window and L5 before AND during the
// response interval. Accepted answers survive, missing votes get ten seconds.
import { lab, assert, sleep, say, where, elapsed, until, room } from './harness.mjs'
const f = await lab()
try {
  for (let n = 0; n < 7; n++) f.add(n)
  const start = Date.now() + 7600,
    resume = start + 1800
  f.env.FMM_GAME_PAUSES = JSON.stringify([{ start, resume }])
  await f.start()
  const [a, b, c, s, ...others] = await Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => f.play(i)))
  await room('doudizhu', [a, b, c], { fill: false })
  // Keep the property clock deterministic. Bot turns may be about to end at the pause boundary.
  await room('property', [s, ...others], { fill: false })
  const group = [a, b, c, s, ...others]
  const choice = (p, yes) => say(p, 'arcade', 'resume', { start, yes })
  const latest = (u) => u.messages.findLast(where('arcade', 'pause'))
  const suspended = () => group.every((p) => p.limits.paused && latest(p)?.hold === true && !latest(p).choose)
  await f.level(5)
  await until(suspended, 'held across initial pause', 11000)
  const before = group.map((p) => p.table.play)
  await sleep(Math.max(0, resume + 1200 - Date.now()))
  assert(suspended())
  assert(!a.messages.some(where('arcade', 'live')))
  choice(c, true)
  await f.level(0)
  await until(() => group.every((p) => latest(p)?.choose), 'first voting period')
  const first = latest(a)
  assert.equal(first.until - first.resume, 10000)
  assert(first.resume > resume + 1100)
  assert(latest(c).answer == null)
  choice(a, true)
  for (const p of [s, ...others]) choice(p, true)
  await until(() => [a, s, ...others].every((p) => latest(p)?.answer === true), 'answers acknowledged')
  await f.level(5)
  await until(suspended, 'interrupted votes')
  choice(b, false)
  await sleep(Math.max(0, first.until + 300 - Date.now()))
  assert(!a.messages.some(where('arcade', 'live')))
  assert.deepEqual(
    group.map((p) => p.table?.play?.step),
    before.map((v) => v.step)
  )
  await f.level(0)
  await until(() => group.every((p) => latest(p)?.choose), 'second voting period')
  const vote = latest(a)
  assert.equal(vote.until - vote.resume, 10000)
  assert(vote.resume > first.until && latest(a).answer && latest(s).answer)
  assert(latest(b).answer == null && latest(c).answer == null)
  choice(b, true)
  choice(c, true)
  const lives = await Promise.all(group.map((p) => p.wait(where('arcade', 'live'))))
  const at = lives[0].at
  assert(lives.every((v) => v.at === at && v.start === start))
  assert(at >= vote.resume && at < vote.resume + 1600)
  const delta = at - start
  await until(() => group.every((p, i) => p.table.play.deadline > before[i].deadline), 'clock adjusted')
  for (const [i, p] of group.entries()) {
    const shift = p.table.play.deadline - before[i].deadline
    assert(Math.abs(shift - delta) <= 5, 'time double counted: ' + shift + ' vs ' + delta)
    assert.equal(p.table.play.step, before[i].step)
    assert.equal(p.messages.filter(where('arcade', 'live')).length, 1)
  }
  console.log(
    'OK held through festival, retained choices, ten-second prompt, synchronized single compensation',
    JSON.stringify({
      votePostponedMs: first.resume - resume,
      reopenedAfterMs: vote.resume - first.resume,
      remainingTimeGrantMs: delta,
    })
  )
} finally {
  await f.clean()
}
