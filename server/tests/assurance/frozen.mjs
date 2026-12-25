// Preserve the amount of elapsed thinking time. Restart once mid-turn and
// again when some players have already accepted a holiday vote.
import { lab, assert, until, sleep, where, say, room } from './harness.mjs'
const f = await lab({ reservationSecs: 15, healthSecs: 3 })
const select = (p) => p.messages.findLast(where('arcade', 'pause'))
const reading = (p) => p.messages.findLast((m) => m.type === 'service' && m.recovering)
const result = {}
try {
  for (let i = 0; i < 3; i++) f.add(i)
  const start = Date.now() + 11500,
    resume = start + 1500
  f.env.FMM_GAME_PAUSES = JSON.stringify([{ start, resume }])
  await f.start()
  const team = await Promise.all([0, 1, 2].map((i) => f.play(i)))
  const source = team[0]
  await room('doudizhu', team, { fill: false })
  const deadline = source.table.play.deadline
  const privateHands = team.map((p) => p.table.play.cards)
  const before = source.table.play.step
  await sleep(4700)
  const killed = Date.now()
  result.remainingBeforeMs = deadline - killed
  assert(result.remainingBeforeMs > 8000)
  await f.stop('SIGKILL')
  await f.start()
  const a = await f.recover(team[0].session)
  await until(() => a.table?.play && reading(a), 'first return')
  await sleep(1650)
  const [b, c] = await Promise.all(team.slice(1).map((p) => f.recover(p.session)))
  const restored = [a, b, c]
  await until(() => restored.every((p) => p.table?.play?.deadline > deadline), 'rejoined table')
  result.remainingAfterMs = a.table.play.deadline - a.table.at
  result.timerErrorMs = result.remainingAfterMs - result.remainingBeforeMs
  assert(
    result.timerErrorMs >= -150 && result.timerErrorMs <= 1400,
    'restart restored elapsed thinking time ' + JSON.stringify(result)
  )
  assert.equal(reading(a).playAt, deadline - result.remainingAfterMs)
  assert.deepEqual(
    restored.map((p) => p.table.play.cards),
    privateHands
  )
  assert.equal(a.table.play.step, before)
  assert(Date.now() < start, 'holiday fixture started too late')
  await until(() => restored.every((p) => select(p)?.choose), 'holiday choice', 11000)
  const vote = (p) => say(p, 'arcade', 'resume', { start, yes: true })
  vote(a)
  await until(() => select(a)?.answer === true, 'vote not durable')
  const remaining = a.table.play.deadline - start
  assert(remaining > 1000)
  await f.stop('SIGKILL')
  await f.start()
  const first = await f.recover(a.session)
  await until(() => reading(first) && select(first)?.hold, 'festival on hold')
  assert.equal(select(first).answer, true)
  assert.equal(select(first).choose, false)
  await sleep(1300)
  const next = [first, ...(await Promise.all([b, c].map((p) => f.recover(p.session))))]
  await until(() => next.every((p) => select(p)?.choose), 'waiting for missing votes')
  for (const p of next) {
    const m = select(p)
    assert.equal(m.until - m.resume, 10000)
    assert.equal(m.answer, p === first ? true : null)
    assert.equal(p.table.play.step, before)
  }
  vote(next[1])
  vote(next[2])
  const live = await Promise.all(next.map((p) => p.wait(where('arcade', 'live'))))
  assert(live.every((v) => v.at === live[0].at))
  await until(() => next.every((p) => p.table.play.deadline > live[0].at), 'thawed deadline')
  result.voteWindowMs = select(first).until - select(first).resume
  result.holidayErrorMs = first.table.play.deadline - live[0].at - remaining
  assert(
    result.holidayErrorMs >= -150 && result.holidayErrorMs <= 1400,
    'festival compensation ' + JSON.stringify(result)
  )
  assert.deepEqual(
    next.map((p) => p.table.play.cards),
    privateHands
  )
  assert(next.every((p) => p.table.play.step === before))
  console.log('OK thinking time, accepted vote, whole restored table thawed once', JSON.stringify(result))
} finally {
  await f.clean()
}
