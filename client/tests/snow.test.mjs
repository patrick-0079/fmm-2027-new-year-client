import test from 'node:test'
import assert from 'node:assert/strict'
import { rink, maps, selectMap } from '../src/snow/layout.ts'
import { teamSizes } from '../src/snow/protocol.ts'
import { Decoder, crc32, snowInput } from '../src/protocol/wire.ts'
import { Prediction, aim, arc, bound, height, origin, solid, step, velocity } from '../src/snow/motion.ts'

const near = (a, b) => assert(Math.abs(a - b) < 1e-6, a + ' != ' + b)
const player = (x = 0, z = 0) => ({ x, y: 0, z, vy: 0, crouched: false, hp: 5, ack: 0, ready: true })

test('snow input carries move, sprint, jump and throw in a single checked sample', () => {
  const packet = snowInput(0x12345678, 65535, 1 | 16 | 64 | 128, Math.PI * 2 - 0.5, 3)
  assert.equal(packet.length, 16)
  const v = new DataView(packet.buffer)
  assert.equal(packet[0], 0x71)
  assert.equal(v.getUint32(1, true), 0x12345678)
  assert.equal(v.getUint16(5, true), 65535)
  assert.equal(packet[7], 209)
  assert.equal(v.getInt16(8, true), -5000)
  assert.equal(v.getInt16(10, true), 12400)
  assert.equal(v.getUint32(12, true), crc32(packet.subarray(0, 12)))
})

test('ice frame decoder validates CRC, size, participant count, phase and health', () => {
  const b = new Uint8Array(25 + 26 + 4)
  const v = new DataView(b.buffer)
  const read = () => {
    v.setUint32(b.length - 4, crc32(b.subarray(0, -4)), true)
    return new Decoder().read(b).value
  }
  b[0] = 0x72
  b[1] = 17
  v.setBigUint64(5, 1790000000000n, true)
  b[17] = 2
  b[20] = 1
  b[23] = 2
  b[25] = 12
  v.setInt16(29, -835, true)
  b[37] = 6
  b[38] = 2
  b[39] = 9 | 32 | 64
  b[42] = 25
  b[49] = 1
  const f = read()
  assert.deepEqual(
    [f.round, f.players[0].maxHp, f.players[0].hp, f.players[0].wins, f.players[0].won],
    [2, 6, 6, 1, true]
  )
  assert.equal(f.players[0].x, -8.35)
  assert.equal(f.players[0].shield, 500)
  assert(f.players[0].crouched && f.players[0].ready)
  assert.equal(f.at, 1790000000000)
  b[17] = 134
  assert.equal(read().roundReason, 'time')
  b[17] = 6
  assert.equal(read().roundReason, 'score')
  b[17] = 130
  assert.throws(() => read())
  b[17] = 2
  read()
  b[37] ^= 1
  assert.throws(() => new Decoder().read(b), /校验/)
  b[37] ^= 1
  for (const [offset, bad] of [
    [20, 0],
    [20, 11],
    [21, 1],
    [22, 1],
    [17, 7],
    [23, 0],
    [37, 7],
    [38, 4],
    [39, 128],
    [39, 9],
  ]) {
    const saved = b[offset]
    b[offset] = bad
    assert.throws(read, /异常/)
    b[offset] = saved
  }
})

test('all four formats decode a full team snapshot and spawn on mirrored sides', () => {
  assert.deepEqual(teamSizes, [2, 3, 4, 5])
  for (const i of maps.keys()) {
    selectMap(i)
    assert.equal(rink.spawns.length, 2 * Math.max(...teamSizes))
    for (const size of [...teamSizes, 6]) {
      const n = size * 2
      const packet = new Uint8Array(25 + 26 * n + 4)
      const v = new DataView(packet.buffer)
      packet[0] = 0x72
      packet[1] = 88
      packet[17] = 1
      packet[23] = 1
      packet[20] = n
      for (let i = 0; i < n; i++) {
        const offset = 25 + i * 26
        packet[offset] = i + 1
        packet[offset + 12] = 5
        packet[offset + 13] = 3
        packet[offset + 14] = 8
        if (i >= rink.spawns.length) continue
        const [x, z] = rink.spawns[i]
        assert.equal(x < 0, i % 2 === 0)
        if (i % 2 === 1) {
          near(x, -rink.spawns[i - 1][0])
          near(z, -rink.spawns[i - 1][1])
        }
        v.setInt16(offset + 4, Math.round(x * 100), true)
        v.setInt16(offset + 8, Math.round(z * 100), true)
      }
      v.setUint32(packet.length - 4, crc32(packet.subarray(0, -4)), true)
      if (size === 6) {
        assert.throws(() => new Decoder().read(packet), /异常/)
        continue
      }
      const frame = new Decoder().read(packet).value
      assert.deepEqual(
        frame.players.map((p) => [p.x, p.z]),
        rink.spawns.slice(0, n)
      )
      assert(frame.players.every((p) => p.ready && p.hp === 5 && p.ammo === 3))
    }
  }
  selectMap(0)
})

test('sprint, diagonal normalization, jumping, crouching and snowball use coexist', () => {
  const a = player()
  step(a, { flags: 1 | 8 | 16 | 64 | 128, yaw: 0 }, 0.05, [])
  near(Math.hypot(a.x, a.z), rink.run * 0.05)
  assert(a.y > 0 && a.vy > 0)
  const b = player()
  step(b, { flags: 1 | 16 | 32 | 64 | 128, yaw: Math.PI / 2 }, 0.05, [])
  near(b.x, rink.sneak * 0.05)
  assert.equal(b.y, 0)
  assert(height(b) < height(a))
  for (let i = 0; i < 16; i++) step(a, { flags: 0, yaw: 0 }, 0.05, [])
  assert.equal(a.y, 0)
})

test('shared rink geometry keeps spawns clear and blocks movement and low shots', () => {
  assert(maps.length >= 5)
  for (const i of maps.keys()) {
    selectMap(i)
    assert(rink.halfWidth * rink.halfDepth >= 14 * 11 * 4)
    for (const [x, z, w, d, h] of rink.blocks) {
      assert(Math.abs(x) + w / 2 <= rink.halfWidth && Math.abs(z) + d / 2 <= rink.halfDepth)
      assert(solid({ x, y: h - 0.2, z }, rink.ball))
    }
    for (const [x, z] of rink.spawns) {
      const p = player(x, z)
      bound(p)
      assert.deepEqual([p.x, p.z], [x, z])
      assert(!solid(origin(p), rink.ball))
    }
    const [x, z, w, , h] = rink.blocks[0]
    const p = player(x - w / 2, z)
    bound(p)
    near(p.x, x - w / 2 - rink.radius)
    assert(solid({ x, y: h, z }, rink.ball))
    assert(!solid({ x, y: h + rink.ball + 0.01, z }, rink.ball))
  }
  selectMap(0)
  const c = player()
  step(c, { flags: 8, yaw: 0 }, 0.05, [player(0.8)])
  near(c.x, 0.8 - 2 * rink.radius)
  const d = player()
  step(d, { flags: 8, yaw: 0 }, 0.05, [{ ...player(0.8), hp: 0 }])
  near(d.x, 0.05 * rink.speed)
})

test('aim cancels gravity at the crosshair depth without changing horizontal direction', () => {
  const from = origin(player(-8)),
    yaw = Math.PI / 2
  const other = player(8)
  const target = aim(from, yaw, 0, [player(2, 2), other])
  near(target.depth, 16)
  const v = velocity(yaw, target.pitch)
  const hit = arc(from, v, target.depth / v.x)
  near(hit.x, 8)
  near(hit.z, 0)
  near(hit.y, from.y)
  assert.equal(aim(from, yaw, 0, [{ ...other, offline: true }]).depth, 12)
})

test('prediction discards acknowledged inputs across wrap and stops extrapolating on a stalled socket', () => {
  const m = new Prediction()
  const walk = { flags: 1, yaw: Math.PI / 2 }
  m.sent({ ...walk, seq: 65535 })
  m.sent({ ...walk, seq: 1 })
  m.confirm({ ...player(), ack: 65535 }, [], false)
  near(m.point.x, 0.05 * rink.speed)
  for (let i = 0; i < 12; i++) m.draw(walk, 0.02)
  near(m.point.x, 0.15 * rink.speed)
  m.confirm({ ...player(8), ack: 1 }, [], true)
  near(m.point.x, 8)
  m.reset()
  assert.equal(m.draw(walk, 0.05), undefined)
})
test('all twenty decks are reachable on foot, support jumps, block shots and have a solid back', () => {
  for (const [map] of maps.entries()) {
    selectMap(map)
    assert.equal(rink.platforms.length, 36)
    for (let i = 0; i < 36; i += 9) {
      const [x, z, w, d, h] = rink.platforms[i],
        [sx, sz] = rink.platforms[i + 8]
      const dx = Math.sign(x - sx),
        dz = Math.sign(z - sz)
      for (const dt of [0.05, 1 / 60, 1 / 120]) {
        const p = player(sx - dx, sz - dz)
        const yaw = Math.atan2(dx, -dz)
        for (let n = 0; n < 2 / dt && Math.hypot(p.x - x, p.z - z) > 0.24; n++)
          step(p, { flags: 17, yaw }, dt, [])
        near(p.y, h)
        assert(solid({ x, z, y: h - 0.01 }, rink.ball))
        assert(!solid(origin(p), rink.ball))
        step(p, { flags: 64, yaw }, dt, [])
        assert(p.y > h)
        for (let n = 0; n < 1 / dt; n++) step(p, { flags: 0, yaw }, dt, [])
        near(p.y, h)
        for (let n = 0; n < 1.8 / dt; n++) step(p, { flags: 1, yaw }, dt, [])
        near(p.y, 0)
        const offset = dx ? w / 2 : d / 2
        const back = player(x + dx * (offset + 0.6), z + dz * (offset + 0.6))
        for (let n = 0; n < 1 / dt; n++) step(back, { flags: n ? 1 : 65, yaw: yaw + Math.PI }, dt, [])
        near(back.y, 0)
        assert(Math.hypot(back.x - x, back.z - z) > offset)
      }
    }
  }
  selectMap(0)
})
