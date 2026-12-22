import { DatabaseSync, backup } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { mkdirSync, renameSync, unlinkSync } from 'node:fs'
import { database, checkFormat } from './database.mjs'
import { join, resolve } from 'node:path'

function check(db) {
  checkFormat(db)
  if (
    db.prepare('PRAGMA quick_check').get().quick_check !== 'ok' ||
    db.prepare('PRAGMA foreign_key_check').get()
  )
    throw Error('SQLite 完整性检查失败')
  for (const table of ['auth_state', 'accounts', 'players', 'receipts']) {
    if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table))
      throw Error('存档缺少 ' + table + ' 表')
  }
  if (!db.prepare('SELECT setup FROM auth_state WHERE id=1').get()?.setup) throw Error('存档缺少登录配置')
}

// A reader sees committed state including the WAL. Never copy the open main
// database file directly, and never publish a partial archive as a save.
export async function saveBackup(dbPath, outputDir) {
  const source = new DatabaseSync(dbPath, { readOnly: true, timeout: 5000 })
  const stamp = new Date().toISOString().replaceAll(':', '-')
  const target = resolve(outputDir, 'garden-' + stamp + '-' + randomUUID().slice(0, 8) + '.sqlite')
  const temp = target + '.partial'
  try {
    check(source)
    mkdirSync(outputDir, { recursive: true, mode: 0o700 })
    await backup(source, temp)
    const archive = new DatabaseSync(temp)
    try {
      archive.exec('PRAGMA journal_mode=DELETE')
      check(archive)
    } finally {
      archive.close()
    }
    renameSync(temp, target)
    return target
  } catch (e) {
    try {
      unlinkSync(temp)
    } catch {}
    throw e
  } finally {
    source.close()
  }
}

if (import.meta.main) {
  process.umask(0o077)
  const root = fileURLToPath(new URL('../', import.meta.url))
  try {
    console.log(
      '已备份并校验存档',
      await saveBackup(database, process.env.FMM_BACKUPS || join(root, 'backups'))
    )
  } catch (e) {
    console.error('备份失败。请确认已启动过游戏且存档可读。', e.message)
    process.exitCode = 1
  }
}
