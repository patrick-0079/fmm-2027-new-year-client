import { strict as assert } from 'node:assert'
import { dist } from './samples.mjs'

// 20 inputs/s. Far meadow clusters have no shared AOI, even for fireworks.
export class WorldLoad {
  constructor(name, count) {
    this.rush = name.startsWith('rush')
    this.field = name.startsWith('scatter')
    this.sync = name.startsWith('fire') || name === 'blend' || name === 'blend50' || name === 'stable'
    this.n = count
  }
  seen = new Map()
  people = []
  players = []
  delivered = 0
  expect = 0
  launches = 0
  moves = 0
  positionFrames = 0
  waits = []
  ordinary = []
  big = []
  snow = []
  tasks = []
  site(i) {
    const block = this.field ? Math.floor(i / 5) : 0
    return {
      x: (this.field ? 340000000 + 340 * block : 0) + (i % 10) - 5,
      z: (this.field ? -550000000 : 0) + Math.floor(i / 10),
    }
  }
  async setup(list) {
    this.players = list
    for (const [i, u] of list.entries()) {
      u.walker = i
      u.visible = new Set()
      u.group = this.field ? Math.floor(i / 5) : 0
    }
    if (this.field) {
      for (const id of ['ribbon', 'silver', 'stone']) {
        const replies = await Promise.all(
          list.map((c) => c.request({ type: 'find', category: 'pieces', id }))
        )
        assert(
          replies.every((r) => !r.error),
          'failed meadow entrance requirement'
        )
      }
      await Promise.all(
        list.map(async (c, i) => {
          c.pose({ ...this.site(i), y: 0, yaw: 0, grounded: true, crouching: false }, true)
          await c.wait((q) => q.type === 'zone' && q.meadow)
        })
      )
    }
    this.ready = true
  }
  receive(u, m, measure) {
    if (!this.ready || u.walker === undefined) return
    if (m.type === 'positions') {
      if (measure) {
        assert.equal(!!m.meadow, this.field)
        for (const p of m.positions) u.visible.add(p.id)
        this.positionFrames++
      }
      return
    }
    const seen = (id, event) => {
      if (event.type !== 'launch') return
      const key = id + '/' + m.at + '/' + event.flight.seed
      const batch = this.seen.get(key) ?? new Set()
      if (this.rush) {
        const b = event.flight
        const a = batch.reference
        if (!a) batch.reference = b
        else
          assert(
            a.item === b.item &&
              a.seed === b.seed &&
              a.pos.x === b.pos.x &&
              a.pos.y === b.pos.y &&
              a.pos.z === b.pos.z &&
              a.velocity.x === b.velocity.x &&
              a.velocity.y === b.velocity.y &&
              a.velocity.z === b.velocity.z &&
              a.yaw === b.yaw,
            'flight changed between sender and observers'
          )
      }
      assert(!batch.has(u.index), 'duplicate fire display')
      batch.add(u.index)
      if (batch.size === this.n) {
        this.seen.delete(key)
      } else this.seen.set(key, batch)
      this.delivered++
    }
    const own = u.welcome.id
    if (m.type === 'volley') {
      for (const [id, event] of m.shots) if (id !== own) seen(id, event)
    } else if (m.event?.type === 'launch') seen(m.type === 'result' ? own : m.id, m.event)
  }
  step(i, measure) {
    for (const u of this.players) {
      const { x, z } = this.site(u.walker)
      const yaw = ((u.index * 2.4 + i * 0.11) % (2 * Math.PI)) - Math.PI
      u.pose(
        {
          x: x + 0.65 * Math.sin(yaw),
          y: 0,
          z: z + 0.65 * Math.cos(yaw),
          yaw,
          grounded: true,
          crouching: false,
        },
        this.field
      )
      if (measure) this.moves++
      // 1.2 s leaves room for a delayed client frame without relaxing the
      // server-side limit. Check every accepted launch on every connection.
      const snow = this.rush && i % 6 === 1,
        big = this.rush && i % 48 === 15
      if (((this.sync || this.rush) && i % 24 === 5) || snow || big) {
        this.expect += this.n
        const sent = performance.now()
        if (measure) this.launches++
        this.tasks.push(
          u
            .go({
              type: 'launch',
              flight: {
                item: snow ? 'snowball' : big ? 'bluewhale' : 'sakura',
                pos: this.rush
                  ? { x: x + 1.36 * Math.sin(yaw), y: snow ? 1.46 : 0.013, z: z + 1.36 * Math.cos(yaw) }
                  : { x, y: 0.013, z: z - 2.68 },
                velocity: snow
                  ? { x: 15.7 * Math.sin(yaw), y: 5.3 + Math.cos(yaw + u.index), z: 15.7 * Math.cos(yaw) }
                  : { x: 0, y: 0, z: 0 },
                yaw: this.rush ? yaw : 0,
                seed: u.index,
              },
            })
            .then((r) => {
              assert(!r.error, 'unexpected synchronized launch rejection')
              assert.equal(r.event.type, 'launch')
              if (measure) {
                const elapsed = performance.now() - sent
                this.waits.push(elapsed)
                if (this.rush) (snow ? this.snow : big ? this.big : this.ordinary).push(elapsed)
              }
            })
        )
      }
    }
  }
  async finish() {
    await Promise.all(this.tasks)
    assert.equal(this.delivered, this.expect, 'unequal fire fanout')
    assert.equal(this.seen.size, 0, 'missing launch delivery')
    for (const u of this.players) {
      const expected = new Set(
        this.players.filter((v) => v.group === u.group && v !== u).map((v) => v.welcome.id)
      )
      u.visible.delete(u.welcome.id)
      // Only the garden login wave may include newly admitted idle players.
      if (this.sync && this.n !== this.players.length) {
        for (const id of expected) assert(u.visible.has(id))
      } else assert.deepEqual(u.visible, expected, 'world AOI')
    }
    return {
      moves: this.moves,
      positionFrames: this.positionFrames,
      launches: this.launches,
      fireReplyMs: dist(this.waits),
      ...(this.rush
        ? { rush: { snowMs: dist(this.snow), ordinaryMs: dist(this.ordinary), largeMs: dist(this.big) } }
        : {}),
      fireDisplaysWithWarmup: this.delivered,
    }
  }
}
