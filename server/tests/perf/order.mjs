// One comparison per public room transition. "step" only identifies a
// currently legal action, and may span several independent broadcasts.
import assert from 'node:assert/strict'
import { checkGallery } from '../arcade-gallery.mjs'
const own = { mahjong: 'tiles', doudizhu: 'cards', property: 'hand' }
function publicState(m) {
  const {
    tiles,
    draw,
    waits,
    furiten,
    waitInfo,
    choices,
    cards,
    tips,
    hand,
    autoRent,
    autoGuard,
    shieldFirst,
    offers, // Shop prices are sent only to the active, non-automated buyer.
    visibleHands,
    ...fields
  } = m.play ?? {}
  return JSON.stringify([
    m.number,
    m.key,
    m.epoch,
    m.private,
    m.host,
    m.fill,
    m.rules,
    m.seats,
    m.board,
    fields,
    m.report,
  ])
}
const identical = (a, b, why) => {
  if (a !== b) throw Error(why)
} // no private card diagnostics

// Each room has bounded in-flight entries. A head/tail check catches a frame
// missed by only one recipient, even if that was the very last broadcast.
export class Ledger {
  tracked = new Map()
  compared = 0
  personal = 0
  hands = 0
  settled = 0
  transitions = 0
  sameToken = 0
  peak = 0
  enabled = false
  begin(rooms) {
    this.enabled = true
    // Boundaries can straddle a packet. Capture the first complete transition
    // strictly after the most advanced recipient, not a partially observed one.
    for (const room of rooms) room.floor = Math.max(...[...room.seats, ...room.fans].map((u) => u.seen ?? 0))
  }
  receive(u, m, raw) {
    const r = u.room,
      snow = m.op === 'frame'
    if (!snow) {
      checkGallery(m)
      assert.equal(Boolean(u.watch), m.watch, 'mixed identity')
      if (!u.watch) assert(Number.isInteger(m.self), 'missing participant')
    }
    if (u.streamKey !== m.key) {
      u.seen = undefined
      u.streamKey = m.key
      u.lastPublic = undefined
    }
    const serial = snow ? m.at : m.broadcast
    assert(Number.isSafeInteger(serial), 'invalid serial')
    const publicView = snow ? null : publicState(m)
    if (m.personal) {
      assert(!u.watch && m.type === 'mahjong', 'unexpected private confirmation')
      assert.equal(serial, u.seen, 'advanced on personal acknowledgement')
      identical(u.lastPublic, publicView, 'personal acknowledgement changed public state')
      if (this.enabled) this.personal++
      return
    }
    if (u.seen !== undefined) {
      if (snow) assert(serial > u.seen, 'out-of-order or repeated snow frame')
      else assert.equal(serial, u.seen + 1, 'out-of-order or missing table broadcast')
    }
    u.seen = serial
    if (m.initial) assert(m.watch, 'initial report not for owner')
    if (!snow) {
      if (this.enabled && m.play?.phase === 'meteor' && u.token === m.play.step) this.sameToken++
      u.token = m.play?.step
      u.lastPublic = publicView
    }
    if (!r || serial <= (r.floor ?? 0)) return
    const key = r.game + '/' + m.key + '/' + serial
    let entry = this.tracked.get(key)
    if (!entry) {
      if (!this.enabled || r.changing) return
      entry = {
        seen: new Set(),
        view: publicView,
        // Spectator baselines are independent of participant baselines. Verify decoded state.
        raw: snow ? JSON.stringify(m) : null,
        owner: new Map(),
        at: m.at,
        visible: null,
        observers: null,
      }
      this.tracked.set(key, entry)
      this.transitions++
      if (!snow && !m.play && m.report && u.ended !== m.number) {
        if (r.ended !== m.number) {
          this.settled++
          r.ended = m.number
        }
      }
      this.peak = Math.max(this.peak, this.tracked.size)
      assert(this.tracked.size <= 4096, 'missing broadcasts did not drain')
    } else {
      this.compared++
      assert.equal(m.at, entry.at, 'different server clock on a broadcast')
      if (snow) identical(entry.raw, JSON.stringify(m), 'different battle outcome')
      else identical(entry.view, publicView, 'different public table outcome')
    }
    assert(!entry.seen.has(u.index), 'duplicate delivery')
    entry.seen.add(u.index)
    if (!snow && m.play && r.fans.length) {
      if (m.watch) {
        if (entry.observers) assert(entry.observers.equals(raw), 'spectator bytes differ')
        else {
          entry.observers = raw
          entry.visible = m.play.visibleHands
        }
      } else {
        const hand = m.play[own[m.type]]
        assert(hand !== undefined, 'missing private hand')
        entry.owner.set(m.self, hand)
      }
    }
    if (entry.seen.size === r.seats.length + r.fans.length) {
      if (!snow && m.play && r.fans.length) {
        assert(entry.visible && entry.owner.size === r.seats.length, 'missing dealt view')
        for (const [seat, hand] of entry.owner) {
          identical(JSON.stringify(entry.visible[seat]), JSON.stringify(hand), 'spectator to owner mismatch')
          this.hands++
        }
      }
      this.tracked.delete(key)
    }
  }
  close() {
    this.enabled = false
  }
  check() {
    assert.equal(this.tracked.size, 0, 'missing final broadcasts')
    return {
      compared: this.compared,
      transitions: this.transitions,
      peak: this.peak,
      privateConfirmations: this.personal,
      verifiedHands: this.hands,
      settlements: this.settled,
      sameToken: this.sameToken,
    }
  }
}
