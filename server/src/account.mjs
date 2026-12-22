// Only this command-line entry point provisions identities. No web route imports it.
import { nicknameError } from '../shared/nickname.ts'
import { lookCount } from '../shared/looks.ts'
import { randomBytes } from 'node:crypto'
import * as opaque from '@serenity-kit/opaque'
import { identifier, keyStretching } from '../shared/channel.ts'
import {
  database,
  hostAccount,
  openDatabase,
  signature,
  standard,
  validAccount,
  validPassword,
} from './database.mjs'

function normalize(account) {
  if (!validAccount(account)) throw Error('账号需为 3–24 位字母、数字或下划线')
  return account.toLowerCase()
}
// The original v2 schema requires an unused identity slot even before a
// player joins. Actual guest cosmetics are drawn by the first-entry grant.
function reserveSlot(db) {
  const used = new Set(
    db
      .prepare('SELECT look FROM accounts')
      .all()
      .map((row) => row.look)
  )
  const pool = Array.from({ length: lookCount }, (_, i) => i).filter((i) => i !== signature && !used.has(i))
  if (!pool.length) throw Error('可用形象已经分配完')
  return pool[0]
}

export async function manage(db, action, input) {
  const account = normalize(input.account)
  const isFufu = account === hostAccount(db)
  if (['enable', 'disable'].includes(action)) {
    const r = db
      .prepare('UPDATE accounts SET enabled=?,revision=revision+1 WHERE account=?')
      .run(action === 'enable' ? 1 : 0, account)
    if (!r.changes) throw Error('找不到账号')
    return { account }
  }
  if (action !== 'add' && action !== 'reset') throw Error('无效的账号操作')
  const nickname = input.nickname ?? (isFufu ? '芙芙' : undefined)
  if (action === 'add') {
    const error = nicknameError(nickname)
    if (error) throw Error(error)
    if (isFufu !== (nickname === '芙芙')) throw Error('昵称「芙芙」只供芙芙本人使用')
  }
  const password = input.password ?? randomBytes(18).toString('base64url')
  if (!validPassword(password)) throw Error('密码长度需为 15–128 个字符，不能包含控制符')
  const userIdentifier = await identifier(account)
  const serverSetup = db.prepare('SELECT setup FROM auth_state WHERE id=1').get().setup
  const { clientRegistrationState, registrationRequest } = opaque.client.startRegistration({ password })
  const { registrationResponse } = opaque.server.createRegistrationResponse({
    serverSetup,
    userIdentifier,
    registrationRequest,
  })
  const { registrationRecord } = opaque.client.finishRegistration({
    clientRegistrationState,
    registrationResponse,
    password,
    keyStretching,
  })
  if (action === 'reset') {
    const r = db
      .prepare('UPDATE accounts SET auth_id=?,registration=?,revision=revision+1 WHERE account=?')
      .run(userIdentifier, registrationRecord, account)
    if (!r.changes) throw Error('找不到账号')
    return { account, password }
  }
  db.exec('BEGIN IMMEDIATE')
  try {
    if (
      db.prepare('SELECT 1 FROM accounts WHERE account=? OR nickname=?').get(account, nickname) ||
      db.prepare('SELECT 1 FROM player_profiles WHERE nickname=?').get(nickname)
    )
      throw Error('账号或昵称已存在')
    const look = isFufu ? signature : reserveSlot(db)
    const suit = isFufu ? 'berry' : standard[0]
    db.prepare(
      'INSERT INTO accounts(account,nickname,auth_id,registration,look,initial_suit) VALUES(?,?,?,?,?,?)'
    ).run(account, nickname, userIdentifier, registrationRecord, look, suit)
    db.exec('COMMIT')
    return { account, nickname, password }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

const help = `用法
  fmm-account add 账号 昵称      创建账号，自动生成密码
  fmm-account reset 账号         重置密码，保留角色和背包
  fmm-account disable 账号       停用并撤销在线会话
  fmm-account enable 账号        启用已有账号
  fmm-account list               查看账号和启用状态

为芙芙创建账号时可省略昵称。add 和 reset 可在末尾加 --password-stdin 从管道读取密码。
不要把密码写到命令行参数中。`

async function main(args) {
  if (!args.length || args[0] === '--help') return console.log(help)
  const stdin = args.at(-1) === '--password-stdin'
  if (stdin) args.pop()
  const [action, account, nickname] = args
  if (
    !['add', 'reset', 'disable', 'enable', 'list'].includes(action) ||
    (stdin && !['add', 'reset'].includes(action)) ||
    (action === 'add' ? args.length !== 3 && args.length !== 2 : args.length !== (action === 'list' ? 1 : 2))
  )
    throw Error(help)
  let password
  if (stdin) {
    if (process.stdin.isTTY) throw Error('请从安全管道读取密码，或者省略 --password-stdin 自动生成')
    password = ''
    process.stdin.setEncoding('utf8')
    for await (const chunk of process.stdin) {
      password += chunk
      if (password.length > 512) throw Error('输入太长')
    }
    password = password.replace(/\r?\n$/, '')
  }
  const db = openDatabase(database, 'admin')
  try {
    if (action === 'list') {
      for (const row of db
        .prepare(
          `SELECT a.account,coalesce(d.nickname,a.nickname) AS nickname,a.enabled
        FROM accounts a LEFT JOIN player_profiles d ON d.player=a.id ORDER BY a.id`
        )
        .all())
        console.log(row.account, row.nickname, row.enabled ? '启用' : '停用')
      return
    }
    const result = await manage(db, action, { account, nickname, password })
    console.log(
      '账号',
      result.account,
      result.nickname ?? '',
      { add: '已创建', reset: '密码已重置', enable: '已启用', disable: '已停用' }[action]
    )
    if (result.password && !stdin) console.log('登录密码', result.password)
  } finally {
    db.close()
  }
}
if (import.meta.main) {
  process.umask(0o077)
  try {
    await main(process.argv.slice(2))
  } catch (e) {
    console.error(e.message)
    process.exitCode = 1
  }
}
