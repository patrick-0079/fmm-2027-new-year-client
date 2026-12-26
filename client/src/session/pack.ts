import type { PackLayout } from '../../../src/core/items.ts'
import type { Hooks } from '../../../src/hooks.ts'
import type { Reply, Welcome } from '../types.ts'

type Holder = Pick<Hooks, 'readPack' | 'arrangePack'>
type Send = (message: { type: 'pack' } & PackLayout, reply: (r: Reply) => void) => boolean
const same = (a: PackLayout, b: PackLayout) =>
  a.selected === b.selected &&
  a.slots.length === b.slots.length &&
  a.slots.every((id, i) => b.slots[i] === id)

// One instance per login. Keep the latest intent in memory until acknowledged,
// including while reconnecting. No storage key, room broadcast or actor state.
export class PackSync {
  private owner?: { id: number; epoch: number }
  private api?: Holder
  private saved?: PackLayout
  private desired?: PackLayout
  private sending?: object
  private first = Infinity
  private after = 0
  private retry = 0
  private warned = false

  get pending() {
    return !!(this.sending || this.desired)
  }
  attach(api: Holder, welcome: Pick<Welcome, 'id' | 'epoch' | 'profile'>, now: number) {
    const { id, epoch, profile } = welcome
    const resume = this.owner?.id === id && this.owner.epoch === epoch ? this.desired : undefined
    this.clear()
    if (profile.pack === undefined || epoch === undefined) return
    this.api = api
    this.owner = { id, epoch }
    this.saved = api.readPack()
    // arrangePack filters against this profile's grants, including pending
    // receipts restored before attach. Never infer ownership from the layout.
    if (resume && api.arrangePack(resume)) this.capture(now)
  }
  capture(now: number) {
    if (!this.api || !this.saved) return
    const current = this.api.readPack()
    if (!this.sending && same(current, this.saved)) {
      this.desired = undefined
      this.first = Infinity
      return
    }
    if (this.desired && same(current, this.desired)) return
    this.desired = current
    this.first = Math.min(this.first, now)
    this.after = Math.min(now + 350, this.first + 1500)
  }
  // Debouncing avoids writes for intermediate swaps and rapid wheel scrolling.
  // A deliberate exit can bypass that delay, but never a server retry window.
  flush(now: number, send: Send, notify: (s: string) => void, exiting = false) {
    const intent = this.desired
    if (!this.api || !intent || this.sending || now < this.retry || (!exiting && now < this.after)) return
    const ticket = (this.sending = {})
    const sent = send({ type: 'pack', ...intent }, (reply) => {
      if (this.sending !== ticket) return
      this.sending = undefined
      if (reply.error) {
        this.retry = performance.now() + Math.max(350, reply.retryMs ?? 1500)
        if (!this.warned) notify('背包布局暂未保存，稍后自动重试')
        this.warned = true
      } else {
        this.saved = intent
        this.warned = false
      }
      // Changes can happen after send and even before the next render.
      this.capture(performance.now())
    })
    if (!sent) {
      this.sending = undefined
      this.retry = now + 350
    } else this.first = Infinity
  }
  detach(now: number) {
    this.capture(now)
    this.api = undefined
    this.sending = this.saved = undefined
  }
  clear() {
    this.api = this.owner = this.saved = this.desired = this.sending = undefined
    this.first = Infinity
    this.after = this.retry = 0
    this.warned = false
  }
}
