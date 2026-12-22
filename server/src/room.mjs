import { WebSocket } from 'ws'
import { Festival } from '../.engine/src/rules.ts'
import { isSupply } from '../.engine/src/inventory.ts'
import { Failure } from './store.mjs'
import { spawn, readPose, readShot } from './world.mjs'

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
function publicPlayer({
  id,
  nickname,
  look,
  suit,
  x,
  y,
  z,
  yaw,
  crouching,
  grounded,
  lantern,
  sparkEnd,
  presence,
}) {
  return { id, nickname, look, suit, x, y, z, yaw, crouching, grounded, lantern, sparkEnd, presence }
}

// One full frame per second. In between, transmit only changed poses. The
// mainland fits well inside ±327 metres, with a centimetre per coordinate.
function snapshot(now, online, full) {
  const all = Buffer.allocUnsafe(8 + 10 * online.size)
  const changes = full ? all : Buffer.allocUnsafe(all.length)
  all.writeDoubleLE(now)
  changes.writeDoubleLE(now)
  let offset = 8,
    used = 8
  for (const p of online.values()) {
    const bits = p.id | (p.crouching ? 1024 : 0) | (p.grounded ? 2048 : 0)
    all.writeUInt16LE(bits, offset)
    all.writeInt16LE(Math.round(p.x * 100), offset + 2)
    all.writeInt16LE(Math.round(p.z * 100), offset + 4)
    all.writeInt16LE(Math.round(p.y * 100), offset + 6)
    all.writeInt16LE(Math.round((p.yaw * 32767) / Math.PI), offset + 8)
    const pose = all.subarray(offset, offset + 10)
    if (!full && !pose.equals(p.lastPose ?? Buffer.alloc(0))) {
      pose.copy(changes, used)
      used += 10
    }
    p.lastPose = pose
    offset += 10
  }
  return { all, delta: full ? all : changes.subarray(0, used) }
}

export function createRoom(db, capacity) {
  let order = 0
  const online = new Map(),
    reserved = new Map()
  const festival = new Festival()
  const counters = { ticks: 0, snapshots: 0, bytes: 0, dropped: 0, peakQueue: 0 }
  const stats = () => ({ ...counters, online: online.size, reserved: reserved.size })

  function send(p, data) {
    const ws = p.ws
    if (ws.readyState !== WebSocket.OPEN) return
    const queue = ws.bufferedAmount
    counters.peakQueue = Math.max(queue, counters.peakQueue)
    if (queue > 256 * 1024) return ws.terminate()
    if (queue > 32 * 1024 && Buffer.isBuffer(data)) {
      counters.dropped++
      p.needsFull = true
      if (++p.lag > 50) ws.terminate()
      return
    }
    if (queue <= 32 * 1024) p.lag = 0
    counters.bytes += Buffer.byteLength(data)
    ws.send(data)
  }
  function broadcast(event) {
    const data = Buffer.isBuffer(event) ? event : JSON.stringify(event)
    for (const p of online.values()) send(p, data)
  }
  // The actor always gets their event before the receipt. Spread only remote
  // copies across time, preserving order and the original set of recipients.
  const effects = []
  let timer,
    quota = 4,
    nextBatch = 0
  function flush() {
    while (quota && effects.length) {
      const { recipients, data } = effects.shift()
      quota--
      for (const peer of recipients) send(peer, data)
    }
    if (timer === undefined && quota < 4) {
      const now = performance.now()
      nextBatch = nextBatch ? Math.max(now + 1, nextBatch + 12) : now + 12
      timer = setTimeout(
        () => {
          timer = undefined
          if (!effects.length) nextBatch = 0
          quota = 4
          flush()
        },
        Math.ceil(nextBatch - now)
      )
    }
  }
  function effect(actor, event) {
    const data = JSON.stringify(event)
    send(actor, data)
    const recipients = [...online.values()].filter((p) => p !== actor)
    if (!recipients.length) return
    effects.push({ data, recipients })
    flush()
  }
  function leave(owner, ws, reserve) {
    const p = online.get(owner)
    if (p?.ws !== ws) return
    if (pending.has(p)) commit()
    online.delete(owner)
    if (reserve) {
      const { x, y, z, yaw, grounded, crouching, nextUse, nextDress, nextWave, lantern, sparkEnd } = p
      reserved.set(owner, {
        x,
        y,
        z,
        yaw,
        grounded,
        crouching,
        nextUse,
        nextDress,
        nextWave,
        lantern,
        sparkEnd,
        until: Date.now() + 60_000,
      })
    }
    broadcast({ type: 'leave', id: p.id })
  }
  function logout(owner) {
    reserved.delete(owner)
    const p = online.get(owner)
    if (!p) return
    leave(owner, p.ws, false)
    p.ws.close(4001, '已退出或在其他地方登录')
  }
  function join(session, ws, now) {
    const { owner, nickname } = session
    const old = online.get(owner)
    if (old) {
      leave(owner, old.ws, true)
      old.ws.close(4001, '已在其他页面进入游戏')
    }
    const saved = reserved.get(owner)
    if (!saved && online.size + reserved.size >= capacity) throw new Failure(409, '花园已满，请稍后再试')
    const { first, ...profile } = db.enter(owner)
    const pos = saved ?? spawn([...online.values(), ...reserved.values()])
    reserved.delete(owner)
    const p = {
      presence: null,
      yaw: 0,
      nextUse: 0,
      nextDress: 0,
      nextWave: 0,

      crouching: false,
      lantern: false,

      sparkEnd: 0,
      needsFull: true,
      ...pos,
      ...profile,
      nickname,
      ws,
      lag: 0,
    }
    broadcast({ type: 'join', player: publicPlayer(p) })
    online.set(owner, p)
    festival.frame(now)
    send(
      p,
      JSON.stringify({
        type: 'welcome',
        first,
        id: p.id,
        players: Array.from(online.values(), publicPlayer),
        stock: p.stock,
        wardrobe: p.wardrobe,
        now,
        showAt: festival.rehearsal,
      })
    )
    return p
  }

  // A four-millisecond window lets a crowd share one durable SQLite commit.
  // Flush before the same player can issue another command or leave the room.
  const pending = new Map()
  let commitTimer,
    pendingEffects = 0,
    pendingShow = false
  function commit() {
    clearTimeout(commitTimer)
    if (!pending.size) return
    const batch = [...pending.values()]
    pending.clear()
    pendingEffects = 0
    pendingShow = false
    try {
      db.save(batch)
    } catch {
      for (const change of batch) change.reply('保存失败，请稍后重试')
      return
    }
    for (const change of batch) change.publish()
  }
  function command(p, msg, now) {
    if (pending.has(p)) commit()
    const { type, item, suit, key } = msg
    const reply = (error) =>
      send(p, JSON.stringify({ type: 'result', key, ok: !error, stock: p.stock, error }))
    if (typeof key !== 'string' || !uuid.test(key)) throw new Failure(400, '命令编号不正确')
    if (type === 'dress' && !p.wardrobe.includes(suit)) return reply('没有这套衣服')
    if (type === 'use' && !isSupply(item) && item !== 'lantern' && item !== 'snowball')
      return reply('没有这件道具')
    const action = type === 'use' ? 'use:' + item : type === 'dress' ? 'dress:' + suit : 'show'
    const previous = db.receipt(p.id, key)
    if (previous) return reply(previous === action ? undefined : '命令编号已使用')
    const stock = { ...p.stock }
    let event
    if (type === 'use') {
      if (now < p.nextUse) return reply('稍等一下再使用')
      if (effects.length + pendingEffects >= 100) return reply('烟花太多了，稍后再试')
      if (isSupply(item) && !stock[item]) return reply('这件道具已经用完')
      const shot = readShot(p, msg)
      if (isSupply(item)) stock[item]--
      event = {
        type: 'effect',
        id: p.id,
        item,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        ...shot,
        crouching: p.crouching,
        at: now,
      }
      if (item === 'lantern') event.lantern = !p.lantern
      pendingEffects++
    } else if (type === 'show') {
      festival.frame(now)
      if (pendingShow || festival.isLive(now) || festival.rehearsal !== null) return reply('烟花秀正在进行')
      event = { type, showAt: now + 10_000 }
      pendingShow = true
    } else {
      if (now < p.nextDress) return reply('稍等一下再换装')
      event = { type: 'dress', id: p.id, suit }
    }
    if (!pending.size) commitTimer = setTimeout(commit, 4)
    pending.set(p, {
      id: p.id,
      key,
      action,
      permanent: type === 'use' && isSupply(item),
      suit: type === 'dress' ? suit : p.suit,
      stock,
      reply,
      publish() {
        p.stock = stock
        if (type === 'use') {
          p.nextUse = now + 500
          if (item === 'lantern') p.lantern = event.lantern
          if (item === 'sparkler') p.sparkEnd = now + 16000
        }
        if (type === 'dress') {
          p.suit = suit
          p.nextDress = now + 350
        }
        if (type === 'show') festival.rehearsal = event.showAt
        if (type === 'use') effect(p, event)
        else broadcast(event)
        reply()
      },
    })
  }

  function process(p, msg, now, session) {
    switch (msg.type) {
      case 'rename': {
        // All requests have already passed the session/revision check. Never
        // take an account, player ID or role from a browser to choose a row.
        const reject = (error) => send(p, JSON.stringify({ type: 'renameError', error }))
        if (
          online.get(session.owner) !== p ||
          typeof msg.key !== 'string' ||
          !uuid.test(msg.key) ||
          Object.keys(msg).some((k) => !['type', 'key', 'nickname'].includes(k))
        )
          return reject('改名请求格式不正确。')
        if (!session.names || session.names.until <= now) session.names = { until: now + 60_000, count: 0 }
        if (++session.names.count > 10) return reject('改名过于频繁，请稍后再试。')
        try {
          const nickname = db.rename(session, msg.nickname)
          p.nickname = session.nickname = nickname
          return broadcast({ type: 'renamed', id: p.id, nickname })
        } catch (err) {
          return reject(err instanceof Failure ? err.message : '昵称保存失败，请稍后再试。')
        }
      }
      case 'pose':
        Object.assign(p, readPose(msg))
        return
      case 'presence': {
        // The relay only stamps the sender and message order. It knows no
        // furniture, capacities, priorities or locks. Entries die on leave.
        const { value } = msg
        if (value !== null && (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,40}\/[0-9]$/.test(value)))
          throw new Failure(400, '互动信息格式不正确')
        p.presence = value === null ? null : { value, order: ++order, x: p.x, y: p.y, z: p.z }
        return broadcast({ type: 'presence', id: p.id, presence: p.presence })
      }
      case 'wave': {
        const { target } = msg
        if (target !== undefined && (typeof target !== 'string' || !/^[a-zA-Z0-9_-]{1,32}$/.test(target)))
          throw new Failure(400, '动作格式不正确')
        if (now < p.nextWave) throw new Failure(429, '请稍后再互动')
        p.nextWave = now + (target ? 700 : 1500)
        const gesture = target ? { target, x: p.x, y: p.y, z: p.z } : undefined
        return broadcast({ type: 'wave', id: p.id, at: now, gesture })
      }
      case 'ping':
        if (!Number.isFinite(msg.sent)) throw new Failure(400, '时间参数不正确')
        return send(p, JSON.stringify({ type: 'pong', sent: msg.sent, now }))
      case 'show':
      case 'use':
      case 'dress':
        return command(p, msg, now)
      default:
        throw new Failure(400, '未知指令')
    }
  }

  function tick(now) {
    counters.ticks++
    for (const [owner, p] of reserved) if (p.until <= now) reserved.delete(owner)
    if (online.size && counters.ticks % 2 === 0) {
      const { all, delta } = snapshot(now, online, counters.snapshots % 10 === 0)
      for (const p of online.values()) {
        const packet = p.needsFull ? all : delta
        p.needsFull = false
        send(p, packet)
      }
      counters.snapshots++
    }
  }
  function close() {
    commit()
    clearTimeout(timer)
  }
  return { stats, join, leave, logout, process, tick, close }
}
