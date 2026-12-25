// Crash, interrupted initialization, crash before all clients return,
// and an explicit clean stop. All data and ports belong to this fixture.
import { lab, assert, sleep, until, room, say, elapsed } from './harness.mjs'
import { readFileSync, writeFileSync, statSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const f = await lab({ healthSecs: 90, reservationSecs: 55 })
const result = {}
function bootFailure(extra = {}) {
  const x = spawnSync(f.bin, ['serve'], { env: { ...f.env, ...extra }, timeout: 15000, encoding: 'utf8' })
  assert(!x.error && x.status !== 0 && x.signal === null, 'unexpected startup outcome')
}
const marker = () => JSON.parse(readFileSync(f.file + '.generation', 'utf8'))
const equal = (party, before) => {
  for (const [i, h] of party.entries()) {
    assert.equal(h.table.key, before[i].key)
    assert.equal(h.table.play.step, before[i].play.step)
    assert.deepEqual(h.table.play.cards, before[i].play.cards)
    assert.deepEqual(
      h.table.seats.map((s) => s.points),
      before[i].seats.map((s) => s.points)
    )
  }
}
try {
  for (let n = 0; n < 5; n++) f.add(n)
  await f.start()
  const party = await Promise.all([0, 1, 2].map((i) => f.play(i)))
  await room('doudizhu', party, { fill: false, privateRoom: true })
  const before = party.map((p) => p.table)
  const original = marker().generation
  await f.stop('SIGKILL')
  bootFailure({ FMM_CAPACITY: '0' })
  assert(!marker().clean && marker().generation !== original)
  result.afterFailedStartupMs = await f.start()
  const returned = await f.recover(party[0].session)
  await until(() => returned.table?.play, 'first seat after failed start')
  assert.equal(marker().crashes, 2)
  await until(() => f.guard('status').service?.admission === 4, 'restricted admission')
  await f.rejected(party[0].session)
  await f.stop('SIGKILL')
  result.interruptedRecoveryMs = await f.start()
  assert.equal(marker().crashes, 3)
  await f.rejected(party[0].session)
  const newParty = await Promise.all([returned, ...party.slice(1)].map((p) => f.recover(p.session)))
  await until(() => newParty.every((p) => p.table?.play), 'return on second restart')
  equal(newParty, before)
  await until(() => f.guard('status').service?.admission === 5, 'safe mode')
  const world = await f.play(3)
  assert(world.limits.safe === true)
  say(world, 'mahjong', 'create', { fill: true })
  await world.wait((m) => m.op === 'notice' && m.message.includes('忙'))
  assert(!world.table)
  assert((await world.go({ type: 'use', item: 'sparkler' })).error)
  await f.stop('SIGKILL')
  result.cooldownMs = await f.start()
  assert(result.cooldownMs >= 4950 && marker().crashes === 4)
  const again = await Promise.all(newParty.map((p) => f.recover(p.session)))
  await until(() => again.every((p) => p.table?.play), 'all players after repeated recovery')
  equal(again, before)
  assert(f.guard('recover').accepted)
  await until(() => f.guard('status').service?.admission === 0, 'recover with healthy sources', 10000)
  await f.stop()
  assert(marker().clean)
  await f.start()
  assert.equal(marker().crashes, 0)
  for (const c of again) await f.rejected(c.session)
  const worldAgain = await f.play(3)
  assert(!worldAgain.table && !worldAgain.limits.safe)
  await f.stop()
  for (const suffix of ['', '.recovery.sqlite', '.generation']) {
    const p = f.file + suffix,
      old = readFileSync(p)
    const garbage = Buffer.from('deliberately-invalid-test-data')
    writeFileSync(p, garbage)
    bootFailure()
    assert(garbage.equals(readFileSync(p)), 'boot replaced damaged file')
    writeFileSync(p, old)
  }
  console.log(
    'OK three crash chain, before-ready failure, old proofs invalid, private match restored, safe start and untouched corrupt files',
    JSON.stringify(result)
  )
} finally {
  await f.clean()
}
