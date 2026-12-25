// Matched stress cases. Recording receipts is separate from durable reads
// after shutdown. Each run has a fresh local database and synthetic accounts.
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { PictureCache } from '../../../client/src/art.ts'
import { dist } from './samples.mjs'

const catalogue = JSON.parse(readFileSync(new URL('../../catalog.json', import.meta.url)))
const painters = 8
const key = (peer, version) => peer + '/' + version
export class Bursts {
  jobs = []
  measured = []
  saves = []
  committed = []
  pending = new Map()
  pictures = 0
  expectedPictures = 0
  served = 0
  duplicate = 0
  revisions = 0
  purges = 0
  repainted = 0
  reprinted = 0
  expectedBroadcasts = 0
  names = []
  waves = new Map()
  constructor(name, duration) {
    this.ticks = duration * 20
    this.textures = name === 'wardrobe'
    this.items = name === 'saves' || name === 'saves-snow'
    if (this.items) {
      assert(duration >= 20)
      const stamps = catalogue.collectibles.stamps
      assert.equal(stamps.length, 12)
      const phases = [stamps.slice(0, 1), stamps.slice(1, 4), stamps.slice(4, 8), stamps.slice(8)]
      for (let i = 0; i < phases.length; i++) {
        const t = Math.floor(20 * (1 + (i * (duration - 10)) / 3))
        this.waves.set(
          t,
          phases[i].map((id) => ({ category: 'stamps', id }))
        )
        if (i < 3) this.waves.set(t + 22, [{ category: 'pieces', id: catalogue.collectibles.pieces[i] }])
        this.waves.set(t + 40, i)
      }
    }
  }

  async save(c, entries) {
    if (typeof entries === 'number') {
      const name = '灯火' + entries + '星' + c.index
      const send = performance.now()
      const r = await c.request({ type: 'rename', name })
      assert.equal(r.error, undefined)
      assert.equal(r.name, name)
      this.names[c.index] = name
      this.committed.push(performance.now() - send)
      return
    }
    for (const { category, id } of entries) {
      for (let k = 0; k < 2; k++) {
        const time = performance.now()
        const r = await c.request({ type: 'find', category, id })
        const latency = performance.now() - time
        assert.equal(r.error, undefined)
        if (k === 1) {
          this.duplicate++
          continue
        }
        if (category === 'stamps') {
          this.saves.push(latency)
          if (r.pending) this.pending.set(c.index + '/' + id, time)
        } else {
          assert(!r.pending)
          this.committed.push(latency)
        }
        this.served++
      }
    }
  }

  change(list, cycle) {
    const deleting = cycle % 4 === 3
    for (const [i, u] of list.slice(0, painters).entries()) {
      const dress = structuredClone(u.welcome.profile.dress)
      if (!deleting) {
        const color = (n) => ((0x210101 + (n + cycle * 37 + i * 129) * 0x13e73) % 0xfffffe) + 1
        const pixels = Object.fromEntries(Array.from({ length: 256 }, (_, j) => [j, color(j)]))
        // Alternate full published dresses with pixel-only revisions.
        dress.form.stature = 104
        dress.look.designs.top = { pattern: 'wave', base: 0xabc123, thread: 0xff22ee, pixels }
      }
      u.nextDress = dress
      const start = performance.now()
      this.jobs.push(
        u.go({ type: 'dress', dress }).then((r) => {
          assert.equal(r.error, undefined)
          this.committed.push(performance.now() - start)
          this.revisions++
        })
      )
    }
    this.expectedBroadcasts += painters * (list.length - painters)
    if (!deleting) this.expectedPictures += painters * (list.length - painters)
  }

  receive(u, m) {
    if (this.items && m.type === 'saved') {
      for (const [category, id] of m.items) {
        assert.equal(category, 'stamps')
        const k = u.index + '/' + id
        assert(this.pending.has(k), 'receipt missing or repeated')
        this.measured.push(performance.now() - this.pending.get(k))
        this.pending.delete(k)
      }
    }
    if (!this.textures || !u.viewer) return
    const painter = this.owners.get(m.id)
    if (!painter) return
    const peer = m.id
    if (m.type === 'picture') {
      const task = u.needed.get(key(peer, m.versions[0]))
      assert(task, 'stale or unrequested picture')
      assert.deepEqual(u.cache.receive(m), task.dress, 'stale picture data')
      u.needed.delete(key(peer, m.versions[0]))
      this.pictures++
      this.measured.push(performance.now() - task.asked)
    } else if (m.type === 'pattern' || (m.type === 'event' && m.event.type === 'dress')) {
      const versions = m.art
      this.reprinted++
      const old = u.last.get(peer)
      if (old) assert.notDeepEqual(old, versions)
      const t = performance.now()
      const base =
        m.type === 'pattern'
          ? u.cache.repaint(peer, versions, t)
          : u.cache.observe(peer, m.event.dress, versions, t)
      if (m.type === 'pattern') this.repainted++
      if (!versions.some(Boolean)) {
        assert.deepEqual(base, painter.nextDress)
        assert(old && old[0])
        // A stale client request must not recover the removed art from LRU.
        u.send({ type: 'art', wants: [[peer, old]] })
        this.purges++
      } else {
        assert(versions[0] && base)
        u.needed.set(key(peer, versions[0]), { dress: painter.nextDress, asked: 0 })
      }
      u.last.set(peer, versions)
    }
  }
  step(list, i) {
    if (i < 0) return
    if (this.items && this.waves.has(i)) {
      for (const c of list) this.jobs.push(this.save(c, this.waves.get(i)))
    }
    if (!this.textures) return
    if (i === 0) {
      this.owners = new Map(list.slice(0, painters).map((c) => [c.welcome.id, c]))
      for (const u of list.slice(painters)) {
        u.viewer = true
        u.needed = new Map()
        u.last = new Map()
        u.cache = new PictureCache()
      }
    }
    if (i >= 40 && (i - 40) % 140 === 0 && i + 75 < this.ticks) this.change(list, (i - 40) / 140)
    // Clients fetch the same revisions in six staggered cohorts.
    for (const u of list.slice(painters)) {
      if (!u.needed.size || i % 12 !== 2 * (u.index % 6)) continue
      const t = performance.now()
      const wants = u.cache.requests(t)
      if (wants.length) {
        for (const [id, mask] of wants) u.needed.get(key(id, mask[0])).asked = t
        u.send({ type: 'art', wants })
      }
    }
  }
  async done() {
    await Promise.all(this.jobs)
    if (this.items) {
      assert.equal(this.pending.size, 0, 'unconfirmed find')
      assert.equal(this.duplicate, this.served)
    }
    if (this.textures) {
      assert(this.pictures > 0)
      assert.equal(this.pictures, this.expectedPictures)
      assert.equal(this.reprinted, this.expectedBroadcasts)
      assert(this.repainted > 0)
    }
  }
  check(list, path) {
    if (!this.items && !this.textures) return {}
    const db = new DatabaseSync(path, { readOnly: true })
    try {
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
      if (this.items) {
        assert.equal(this.served, list.length * 15)
        const rows = db
          .prepare(
            'SELECT p.nickname AS name, f.category, f.item FROM finds AS f JOIN players AS p ON f.player=p.id'
          )
          .all()
        const actual = new Set(rows.map((r) => r.name + '/' + r.category + '/' + r.item))
        assert.equal(actual.size, rows.length)
        assert.equal(rows.length, this.served)
        for (const u of list)
          for (const category of ['stamps', 'pieces']) {
            for (const item of catalogue.collectibles[category]) {
              assert(
                actual.has(this.names[u.index] + '/' + category + '/' + item),
                'missing durable discovery or nickname'
              )
            }
          }
      }
      if (this.textures) {
        const rows = db.prepare('SELECT nickname,length(art) size FROM players').all()
        for (const u of this.owners.values()) {
          const row = rows.find((r) => r.nickname === u.welcome.name)
          assert(row, 'unknown painter')
          assert.equal(
            row.size > 10,
            !!u.nextDress.look.designs.top?.pixels &&
              Object.keys(u.nextDress.look.designs.top.pixels).length > 0
          )
        }
      }
    } finally {
      db.close()
    }
    return {
      burst: {
        requests: this.served,
        duplicates: this.duplicate,
        changes: this.revisions,
        pictures: this.pictures,
        staleRejected: this.purges,
        patterns: this.repainted,
        dbChecked: true,
        criticalMs: dist(this.committed),
        stampAckMs: dist(this.saves),
        savedMs: this.items ? dist(this.measured) : null,
        pictureMs: this.textures ? dist(this.measured) : null,
      },
    }
  }
}
