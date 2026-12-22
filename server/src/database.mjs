import { server as opaque } from '@serenity-kit/opaque'
import { signature, lookCount } from '../shared/looks.ts'
import { ready } from '../shared/channel.ts'
import { randomInt } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync, constants as sql } from 'node:sqlite'

import { boxes, suits } from '../.engine/src/inventory.ts'

await ready

export const database = process.env.FMM_DB || fileURLToPath(new URL('../data/game.sqlite', import.meta.url))
export { signature }
export const standard = suits.filter((suit) => suit !== 'tide')
// Only an accepted first entry consumes a guest appearance. Offline or
// disabled profiles retain their look, independently of the current room.
export function guestAppearance(assigned) {
  const used = new Set(assigned.map((row) => row.look))
  const pool = Array.from({ length: lookCount }, (_, i) => i).filter((i) => i !== signature && !used.has(i))
  if (!pool.length) throw Error('可用形象已经分配完')
  return { look: pool[randomInt(pool.length)], initial_suit: standard[randomInt(standard.length)] }
}
// Online stock is independent of the unlimited single-player backpack.
export const supplies = Object.freeze({
  sakura: 8,
  comet: 8,
  fountain: 6,
  crackers: 6,
  sparkler: 12,
  willow: 4,
  frost: 4,
  peony: 4,
  rosette: 3,
  thunder: 3,
  wheel: 2,
})
if (boxes.length !== Object.keys(supplies).length || !boxes.every((id) => Object.hasOwn(supplies, id)))
  throw Error('请为每种联机烟花配置初始数量')
export const specialGift = Object.fromEntries(Object.entries(supplies).map(([id, n]) => [id, n * 10]))
export const validAccount = (x) => typeof x === 'string' && /^[A-Za-z0-9_]{3,24}$/.test(x)
export const validPassword = (x) =>
  typeof x === 'string' && [...x].length >= 15 && [...x].length <= 128 && !/[\u0000-\u001f\u007f]/.test(x)
// Kept out of the client, release archive and source control. Bind once on
// database creation so resetting the environment cannot change ownership.
export const fufu = (process.env.FMM_HOST_ACCOUNT ?? 'host_fufu').toLowerCase()
if (!validAccount(fufu)) throw Error('FMM_HOST_ACCOUNT 需为 3–24 位字母、数字或下划线')
export function hostAccount(db) {
  // Before host_account was added, the schema bound the reserved look and
  // nickname to exactly one account. Preserve it even when disabled.
  const config = db.prepare('SELECT * FROM auth_state WHERE id=1').get()
  return (
    config.host_account ??
    db.prepare("SELECT account FROM accounts WHERE look=? AND nickname='芙芙'").get(signature)?.account ??
    fufu
  )
}

export const format = 0x464d4d32
export function checkFormat(db) {
  if (
    db.prepare('PRAGMA application_id').get().application_id !== format ||
    db.prepare('PRAGMA user_version').get().user_version !== 2
  )
    throw Error('不能使用旧试演服或其他格式的存档，请指定新的游戏数据库')
}

export function openDatabase(path, mode = 'game') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(path, { timeout: 3000, defensive: true })
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF')
    // Never take over an untrusted self-signup database, even if the path was changed by mistake.
    if (
      !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get() &&
      db.prepare('PRAGMA application_id').get().application_id === 0
    ) {
      db.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE IF NOT EXISTS auth_state(
          id INTEGER PRIMARY KEY CHECK(id=1), setup TEXT NOT NULL, host_account TEXT NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS accounts(
          id INTEGER PRIMARY KEY CHECK(id BETWEEN 1 AND ${lookCount}),
          account TEXT UNIQUE NOT NULL CHECK(account=lower(account)),
          nickname TEXT COLLATE NOCASE UNIQUE NOT NULL,
          auth_id TEXT NOT NULL UNIQUE CHECK(length(auth_id)=64),
          registration TEXT NOT NULL CHECK(length(registration)=256),
          revision INTEGER NOT NULL DEFAULT 1,
          enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
          look INTEGER UNIQUE NOT NULL CHECK(look BETWEEN 0 AND ${lookCount - 1}),
          initial_suit TEXT NOT NULL,
          CHECK((account='${fufu}') = (nickname='芙芙')),
          CHECK((account='${fufu}') = (look=${signature}))
        ) STRICT;
        CREATE TABLE IF NOT EXISTS players(
          id INTEGER PRIMARY KEY REFERENCES accounts(id),
          suit TEXT NOT NULL, stock TEXT NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS receipts(
          player INTEGER NOT NULL REFERENCES players(id), key TEXT NOT NULL,
          action TEXT NOT NULL, permanent INTEGER NOT NULL,
          UNIQUE(player,key)
        ) STRICT;
        CREATE INDEX IF NOT EXISTS recent ON receipts(player,permanent);
        PRAGMA application_id=${format};
        PRAGMA user_version=2;
      `)
      db.prepare('INSERT OR IGNORE INTO auth_state(id,setup,host_account) VALUES(1,?,?)').run(
        opaque.createSetup(),
        fufu
      )
      db.exec('COMMIT')
    }
    checkFormat(db)
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA journal_size_limit=16777216')
    // Old saves already have a character if and only if they have a backpack.
    // Reserve the old design for those players, leaving unused accounts empty.
    db.exec(`CREATE TABLE IF NOT EXISTS player_profiles(
      player INTEGER PRIMARY KEY REFERENCES players(id),
      nickname TEXT COLLATE NOCASE UNIQUE NOT NULL CHECK(length(nickname) BETWEEN 1 AND 12),
      look INTEGER UNIQUE NOT NULL CHECK(look BETWEEN 0 AND ${lookCount - 1}),
      initial_suit TEXT NOT NULL
    ) STRICT;
    INSERT INTO player_profiles(player,nickname,look,initial_suit)
      SELECT a.id,a.nickname,a.look,a.initial_suit FROM accounts a JOIN players p ON p.id=a.id
      WHERE NOT EXISTS (SELECT 1 FROM player_profiles WHERE player=a.id)`)
    if (mode === 'game') {
      // Runtime can read credentials but cannot provision or reset them through its SQL connection.
      const read = new Set([sql.SQLITE_READ, sql.SQLITE_SELECT, sql.SQLITE_TRANSACTION, sql.SQLITE_FUNCTION])
      db.setAuthorizer((action, table, column) => {
        if (read.has(action)) return sql.SQLITE_OK
        if (
          table === 'player_profiles' &&
          (action === sql.SQLITE_INSERT || (action === sql.SQLITE_UPDATE && column === 'nickname'))
        )
          return sql.SQLITE_OK
        if ((action === sql.SQLITE_INSERT || action === sql.SQLITE_UPDATE) && table === 'players')
          return sql.SQLITE_OK
        if ((action === sql.SQLITE_INSERT || action === sql.SQLITE_DELETE) && table === 'receipts')
          return sql.SQLITE_OK
        return sql.SQLITE_DENY
      })
    }
    return db
  } catch (e) {
    db.close()
    throw e
  }
}
