// Fault simulation through the supported configuration or an invalid
// disposable log path. Do not fill real disks or exhaust host memory.
import { lab, assert, sleep, elapsed, until, say, room } from './harness.mjs'
import { writeFileSync, readdirSync, readFileSync, existsSync, unlinkSync, renameSync } from 'node:fs'
import { join } from 'node:path'
const large = [1048576, 1048575, 1048574]
const f = await lab({ notify: true })
const reached = async (test) =>
  until(
    () => {
      const s = f.guard('status')
      return test(s) && s
    },
    'resource reading',
    9000
  )
const result = {}
try {
  f.add(0)
  f.add(1)
  // Log target unavailable on startup. Game service and journal are separate.
  if (existsSync(f.log)) renameSync(f.log, join(f.root, 'initial-admin-logs'))
  writeFileSync(f.log, 'not a log directory')
  await f.start()
  const a = await f.play(0)
  const failed = await reached((s) => s.log?.fallback && s.service?.log)
  assert(failed.log.errors > 0)
  const t = performance.now()
  unlinkSync(f.log)
  await reached((s) => s.log && !s.log.fallback)
  await until(() => f.logs().some((e) => e.event === 'log.recovered'), 'log recovery')
  result.logRecoveredMs = elapsed(t)
  assert.equal(a.ws.readyState, 1)
  assert(!f.hasTestSecret(f.stderr()))
  const backup = f.file + '.safety'
  f.guard('backup')
  await reached((s) => s.maintenance?.backupOk === true)
  const latest = join(
    backup,
    readdirSync(backup).find((x) => x.endsWith('.sqlite'))
  )
  await f.stop()
  // Deliberately corrupt only the backup. The main DB must stay online and a
  // report of failed verification must not be advertised as a valid backup.
  writeFileSync(latest, 'incomplete mock backup')
  f.configure({ diskGib: large, notify: true })
  await f.start()
  const u = await f.play(0)
  const disk = await reached((s) => s.service?.observed?.disk === 5)
  assert.equal(disk.service.level, 0)
  assert.equal(disk.service.admission, 0)
  assert.equal(disk.maintenance.priorBackupValid, false)
  await until(() => u.limits.savingBusy, 'defer writes on existing session')
  await assert.rejects(f.login(1), /login HTTP 503/)
  const bad = await u.request({ type: 'rename', name: '星河见' })
  assert(bad.error)
  assert(!(await u.go({ type: 'use', item: 'sparkler' })).error)
  const db = f.db()
  assert.equal(
    db.prepare('SELECT nickname FROM players WHERE id=?').get(u.welcome.id).nickname,
    u.welcome.name
  )
  db.close()
  assert.equal(readFileSync(latest, 'utf8'), 'incomplete mock backup')
  result.disk = [disk.service.observed.disk, disk.service.level]
  await f.stop()
  f.configure({ hostMemoryMib: large, mode: 'observe' })
  await f.start()
  const observed = await reached((s) => s.service?.observed?.memory === 5)
  assert.equal(observed.service.admission, 0)
  const p = await f.play(0)
  await room('property', [p])
  const activated = await f.level('auto')
  assert.equal(activated.service.level, 5)
  await until(() => p.limits.level === 5, 'memory-only enforced')
  assert(p.table.play)
  assert.equal(p.ws.readyState, 1)
  await f.level('observe')
  await until(() => p.limits.level === 0, 'observe restored')
  result.observeMemory = [observed.service.level, activated.service.level, p.limits.level]
  await f.stop()
  // Keep health checks active when the automatic policy is disabled.
  f.configure({ mode: 'off' })
  await f.start()
  const off = f.guard('status')
  assert(off.watchdog && !off.monitoring)
  assert.throws(() => f.guard('protect', '5'))
  await f.stop()
  f.configure({ mode: 'auto', healthSecs: 2 })
  await f.start()
  const finalUser = await f.play(0)
  assert.equal(finalUser.welcome.name, u.welcome.name)
  const retry = await finalUser.request({ type: 'rename', name: '星河见' })
  assert.equal(retry.name, '星河见')
  f.guard('backup')
  const fixed = await reached(
    (s) => s.maintenance?.backupOk === true && s.maintenance.priorBackupValid === true
  )
  assert(!fixed.log.fallback)
  assert(!fixed.service.missing.length)
  assert.equal(fixed.db.capacity, 1024)
  assert(fixed.host.cpu.threads.length >= 4 && fixed.host.memory.limit === 4294967296)
  result.threads = fixed.host.cpu.threads.length
  result.limitMiB = fixed.host.memory.limit / 1048576
  result.verifiedRecovery = true
  console.log(
    'OK log fallback and recovery, damaged backup, disk-only gates, observation and off modes, confirmed fresh backup',
    JSON.stringify(result)
  )
} finally {
  await f.clean()
}
