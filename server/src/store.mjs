import { server as opaque } from '@serenity-kit/opaque'
import { nicknameError } from '../shared/nickname.ts'
import { failMessage } from '../shared/channel.ts'
import { suits } from '../.engine/src/inventory.ts'
import {
  guestAppearance,
  hostAccount,
  signature,
  openDatabase,
  standard,
  specialGift,
  supplies,
} from './database.mjs'

const legacyItems = ['sakura', 'comet', 'fountain', 'crackers', 'sparkler']

export class Failure extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function store(path) {
  const db = openDatabase(path)
  const host = hostAccount(db)
  const serverSetup = db.prepare('SELECT setup FROM auth_state WHERE id=1').get().setup
  const auth = db.prepare('SELECT id,registration,revision FROM accounts WHERE auth_id=? AND enabled=1')
  const display = db.prepare(`SELECT coalesce(d.nickname,a.nickname) AS nickname
    FROM accounts a LEFT JOIN player_profiles d ON a.id=d.player WHERE a.id=?`)
  const taken = db.prepare(`SELECT 1 FROM accounts WHERE nickname=? AND id<>?
      UNION ALL SELECT 1 FROM player_profiles WHERE nickname=? AND player<>? LIMIT 1`)
  const putName = db.prepare('UPDATE player_profiles SET nickname=? WHERE player=?')
  const status = db.prepare('SELECT revision FROM accounts WHERE id=? AND enabled=1')
  const profile = db.prepare(`
    SELECT a.id,a.account,a.nickname,a.look AS reserved,d.look,d.initial_suit,p.suit,p.stock
    FROM accounts a LEFT JOIN players p ON a.id=p.id
    LEFT JOIN player_profiles d ON d.player=a.id WHERE a.id=? AND a.enabled=1`)
  const assigned = db.prepare('SELECT look FROM player_profiles')
  const createProfile = db.prepare(
    'INSERT INTO player_profiles(player,nickname,look,initial_suit) VALUES(?,?,?,?)'
  )
  const grant = db.prepare('INSERT INTO players(id,suit,stock) VALUES(?,?,?)')
  const previous = db.prepare('SELECT action FROM receipts WHERE player=? AND key=?')
  const record = db.prepare('INSERT INTO receipts VALUES(?,?,?,?)')
  const update = db.prepare('UPDATE players SET suit=?,stock=? WHERE id=?')
  // Retain all finite grants/spends. Bound receipts for unlimited snowballs,
  // lanterns, wardrobe changes and rehearsals so these cannot grow without limit.
  const prune = db.prepare(`
    DELETE FROM receipts WHERE player=? AND permanent=0 AND rowid <=
      (SELECT rowid FROM receipts WHERE player=? AND permanent=0 ORDER BY rowid DESC LIMIT 1 OFFSET 256)`)
  const current = ({ owner, revision }) => status.get(owner)?.revision === revision
  function challenge(userIdentifier, startLoginRequest) {
    const row = auth.get(userIdentifier)
    // OPAQUE supplies a simulated record for unknown and disabled accounts.
    const { loginResponse, serverLoginState } = opaque.startLogin({
      serverSetup,
      userIdentifier,
      startLoginRequest,
      registrationRecord: row?.registration ?? null,
    })
    return {
      loginResponse,
      finish(finishLoginRequest) {
        opaque.finishLogin({ serverLoginState, finishLoginRequest })
        const identity = row && { owner: row.id, revision: row.revision }
        if (!identity || !current(identity)) throw new Failure(401, failMessage)
        return { ...identity, nickname: display.get(row.id).nickname }
      },
    }
  }

  function rename(identity, value) {
    const nickname = typeof value === 'string' ? value.trim() : value
    const error = nicknameError(nickname)
    if (error) throw new Failure(400, error)
    const owner = identity.owner
    db.exec('BEGIN IMMEDIATE')
    try {
      if (!current(identity)) throw new Failure(401, '请重新登录')
      // Reserve initial names as well, so 芙芙 can always switch back.
      if (taken.get(nickname, owner, nickname, owner))
        throw new Failure(409, '这个昵称已有人使用，请换一个。')
      if (!putName.run(nickname, owner).changes) throw new Failure(409, '请先进入花园。')
      db.exec('COMMIT')
      return nickname
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function enter(owner) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const data = loadPlayer(owner)
      db.exec('COMMIT')
      return data
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  function loadPlayer(owner) {
    const row = profile.get(owner)
    if (!row) throw new Failure(401, '请重新登录')
    const special = row.account === host && row.reserved === signature
    const first = row.stock === null
    if (first)
      Object.assign(
        row,
        special ? { look: signature, initial_suit: 'berry' } : guestAppearance(assigned.all())
      )
    if (!Number.isInteger(row.look) || (row.look === signature) !== special)
      throw Error('Invalid saved appearance')
    const gift = special ? specialGift : supplies
    const wardrobe = special ? [...suits] : [row.initial_suit]
    const suit = first ? row.initial_suit : row.suit
    const saved = first ? {} : JSON.parse(row.stock)
    // Only the exact five-item format qualifies. A corrupt current inventory
    // must never turn a missing or depleted stack into a refill.
    const upgrade =
      !first &&
      Object.keys(saved).length === legacyItems.length &&
      legacyItems.every((id) => Object.hasOwn(saved, id))
    const stock = first || upgrade ? { ...gift, ...saved } : saved
    if (
      (!special && !standard.includes(row.initial_suit)) ||
      !wardrobe.includes(suit) ||
      Object.keys(stock).length !== Object.keys(gift).length ||
      !Object.entries(gift).every(
        ([item, max]) => Number.isInteger(stock[item]) && stock[item] >= 0 && stock[item] <= max
      )
    )
      throw Error('Invalid saved inventory')
    if (first) {
      grant.run(owner, suit, JSON.stringify(stock))
      createProfile.run(owner, row.nickname, row.look, row.initial_suit)
    }
    if (upgrade) update.run(suit, JSON.stringify(stock), owner)
    return { id: row.id, look: row.look, suit, stock, wardrobe, first }
  }

  // A successful command and its receipt survive a restart together. The caller
  // publishes only after commit, and never broadcasts an effect on replay.
  function save(batch) {
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const { id, key, action, suit, stock, permanent } of batch) {
        record.run(id, key, action, permanent ? 1 : 0)
        if (!permanent) prune.run(id, id)
        if (!update.run(suit, JSON.stringify(stock), id).changes) throw new Error('Player missing')
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  return {
    enter,
    rename,
    save,
    challenge,
    current,
    receipt: (id, key) => previous.get(id, key)?.action,
    close: () => db.close(),
  }
}
