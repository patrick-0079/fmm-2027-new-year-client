import type { Hooks, Pose, Finish, Unregister, GameCommand, Find, RoomEvent } from '../../src/hooks.ts'
import { landZones } from '../../src/rules.ts'
import { ServerClock } from './clock.ts'
import { contacts, makeSpace } from './contacts.ts'
import { Cooldown } from './cooldown.ts'
import { isFirework } from '../../src/core/events.ts'
import { command, move, Decoder } from './wire.ts'
import type { Other, Reply, ServerMessage, Welcome, ZoneChange } from './types.ts'
import type { Monitor } from './monitor.ts'

import { shift, transform } from './space.ts'

export type Resume = { pose: Pose; meadow: boolean }
export type View = {
  roster: (name: string, online: number) => void
  renamed: (error?: string) => void
}
type Pending = { since: number; done: (result: Reply) => void }
type Action = Parameters<Parameters<Hooks['handle']>[1]>[0]

export class Room {
  private readonly api: Hooks
  private readonly socket: WebSocket
  private readonly stats: Monitor
  private readonly view: View
  private readonly pending = new Map<number, Pending>()
  private readonly labels = new Map<number, HTMLElement>()
  private readonly clock = new ServerClock()
  private readonly decoder = new Decoder<ServerMessage>()
  private readonly off: Unregister[] = []
  private readonly finds: Map<string, Find>
  private seq = 0
  private self = 0
  private name = ''
  private gate = new Cooldown(0)
  private pose?: Pose
  private meadow = false
  private switching = 0
  private arrivingUntil = 0
  resume(): Resume | undefined {
    const pose = this.api.readPose(),
      origin = this.api.meadowOrigin()
    if (pose) return { pose: shift(pose, origin, 1), meadow: !!origin }
  }
  private nextPose = 0
  private sentAt = 0
  private lastPacket = performance.now()
  private pingAt = 0
  private pingId = 0
  private lastLabels = 0
  private timer = 0
  private mounted = false
  private handshaking = true
  private opened = performance.now()
  constructor(api: Hooks, socket: WebSocket, stats: Monitor, view: View, finds: Map<string, Find>) {
    this.api = api
    this.socket = socket
    this.stats = stats
    this.view = view
    this.finds = finds
  }
  get id() {
    return this.self
  }
  get ready() {
    return this.mounted
  }
  get nameText() {
    return this.name
  }
  private time = () => Math.round(this.clock.now(performance.now())!)
  private send(data: Uint8Array) {
    const s = this.socket
    if (s.readyState !== WebSocket.OPEN || s.bufferedAmount > 128 * 1024) {
      if (s.readyState === WebSocket.OPEN) s.close(4010)
      return false
    }
    s.send(data as Uint8Array<ArrayBuffer>)
    this.stats.send(data.byteLength, s.bufferedAmount)
    return true
  }
  private request(value: object, done: (reply: Reply) => void) {
    if (!this.mounted || this.pending.size >= 96) return false
    const seq = ++this.seq
    if (!this.send(command({ ...value, seq }))) return false
    this.pending.set(seq, { since: performance.now(), done })
    return true
  }
  rename(name: string) {
    return this.request({ type: 'rename', name }, (r) => {
      if (r.name) {
        this.name = r.name
        this.roster()
      }
      this.view.renamed(r.error)
    })
  }
  private save = (find: Find) => {
    const key = find.category + '/' + find.id
    this.finds.set(key, find)
    this.request({ type: 'find', category: find.category, id: find.id }, (r) => {
      if (!r.error) this.finds.delete(key)
      else this.api.notify('收集进度尚未保存')
    })
  }
  private change = (m: GameCommand) => {
    if (m.type === 'presence') {
      this.flushPose()
      return
    }
    if (m.type === 'dress') return // useProfile publishes the authoritative appearance
    if (
      !this.request({ type: 'go', command: m }, (r) => {
        if (r.error) this.api.notify(r.error)
      })
    )
      this.socket.close(4010)
  }
  private action = (m: Action, finish: Finish<'action'>) => {
    const pyro = isFirework(m)
    if (pyro && !this.gate.begin(this.time())) {
      this.api.notify('每 2 秒只能燃放一次烟花')
      return false
    }
    if (this.pose) this.flushPose()
    const sent = this.request({ type: 'go', command: transform(m, this.api.meadowOrigin(), 1) }, (r) => {
      if (pyro) this.gate.finish(r.error ? undefined : r.at)
      if (r.error || !r.event) {
        finish.cancel()
        this.api.notify(r.error || '操作未确认')
        return
      }
      if (r.spent) this.api.setStock({ ...this.api.readStock(), [r.spent[0]]: r.spent[1] })
      const accepted = finish.accept(
        transform(r.event, this.api.meadowOrigin(), -1) as Parameters<Finish<'action'>['accept']>[0],
        r.at
      )
      if (!accepted && m.type === 'sit') this.change({ type: 'rise' })
    })
    if (!sent) {
      if (pyro) this.gate.finish()
      this.api.notify('连接中断，操作已取消')
      return false
    }
  }
  private roster() {
    this.stats.nearby = this.labels.size
    this.stats.meadow = this.meadow
    this.view.roster(this.name, this.stats.online)
  }
  private add(other: Other, at: number) {
    if (other.id === this.self || this.labels.has(other.id)) return
    const { id, name, ...actor } = other
    if (actor.pose) actor.pose = shift(actor.pose, this.api.meadowOrigin(), -1)
    if (!this.api.setPeer(id, actor, at)) throw Error('无法同步人物')
    const tag = document.createElement('span')
    tag.className = 'guest-tag'
    tag.hidden = true
    tag.textContent = name
    document.getElementById('guest-tags')!.append(tag)
    this.labels.set(id, tag)
    if (this.meadow && performance.now() < this.arrivingUntil && actor.pose) {
      const others = this.api.peers().flatMap((k) => {
        const p = this.api.readPeer(k)?.pose
        return p ? [p] : []
      })
      makeSpace(this.api, others)
    }
  }
  private project = () => {
    const now = performance.now()
    if (now - this.lastLabels < (this.labels.size > 16 ? 48 : 30)) return
    this.lastLabels = now
    const candidates: { tag: HTMLElement; x: number; y: number; distance: number; half: number }[] = []
    const width = innerWidth,
      height = innerHeight
    for (const [id, tag] of this.labels) {
      const pos = this.api.project(id)
      if (!pos) {
        if (!tag.hidden) tag.hidden = true
        continue
      }
      // Conservative text widths avoid measuring layout after every write.
      candidates.push({
        tag,
        x: Math.round(pos.x * width),
        y: Math.round(pos.y * height),
        distance: pos.distance,
        half: 23 + 8 * (tag.textContent?.length ?? 0),
      })
    }
    candidates.sort((a, b) => a.distance - b.distance)
    const placed: typeof candidates = []
    for (const label of candidates) {
      const { tag, x, y, half } = label
      const hidden =
        placed.length >= 12 || placed.some((q) => Math.abs(q.x - x) < q.half + half && Math.abs(q.y - y) < 35)
      if (tag.hidden !== hidden) tag.hidden = hidden
      if (hidden) continue
      placed.push(label)
      tag.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-100%)'
    }
  }
  private flushPose() {
    const pose = this.api.readPose()
    if (pose) {
      const origin = this.api.meadowOrigin()
      if (!!origin !== this.meadow) {
        this.meadow = !!origin
        this.switching++
        this.clearPeers()
        this.roster()
      }
      this.send(move(shift(pose, origin, 1), !!origin))
      this.sentAt = performance.now()
      this.nextPose = this.sentAt + 48
    }
    this.pose = undefined
  }
  private pulse = () => {
    const now = performance.now()
    if (now - this.lastPacket > 8500 || [...this.pending.values()].some((r) => now - r.since > 6000)) {
      this.socket.close(4010)
      return
    }
    if ((this.pose && now >= this.nextPose) || now - this.sentAt > 2000) this.flushPose()
    if (now - this.pingAt >= 2000) {
      this.pingAt = now
      this.send(command({ type: 'ping', ts: ++this.pingId }))
    }
    this.stats.buffered = this.socket.bufferedAmount
  }
  private clearPeers() {
    this.api.clearPeers()
    for (const tag of this.labels.values()) tag.remove()
    this.labels.clear()
  }
  private effect(id: number, event: RoomEvent, at: number) {
    if (id === this.self) return
    const local = transform(event, this.api.meadowOrigin(), -1)
    if (this.labels.has(id)) {
      if (local.type === 'sit') this.api.setPeer(id, { seat: local.key }, at)
      else this.api.apply(id, local, at)
    } else if (this.meadow && local.type === 'launch') {
      // A firework can reach beyond the avatar AOI. Do not create a name tag.
      this.api.apply('distant', local, at)
      this.api.remove('distant')
    }
  }
  private scene(m: Welcome | ZoneChange) {
    const a = this.api
    if (m.scenes)
      for (const zone of landZones) if (!a.setScene(zone, m.scenes[zone])) throw Error('场景状态无效')
    if (!this.meadow)
      makeSpace(
        a,
        m.peers.flatMap((p) => (p.pose ? [p.pose] : []))
      )
    else this.arrivingUntil = performance.now() + 550
    for (const other of m.peers) this.add(other, m.at)
    for (const q of m.hanging) {
      const key = this.labels.has(q.actor) ? q.actor : 'placed'
      a.apply(key, transform(q.event, a.meadowOrigin(), -1), q.at)
      if (key === 'placed') a.remove(key)
    }
  }
  private mount(m: Welcome, resume?: Resume) {
    const a = this.api
    this.name = m.name
    this.self = m.id
    this.gate = new Cooldown(m.fireReady)
    this.clock.welcome(m.at, this.opened, performance.now())
    const scenes = landZones.map((zone) => ({ zone, marks: a.readScene(zone) }))
    this.off.push(() => {
      for (const { zone, marks } of scenes) a.setScene(zone, marks)
    })
    this.off.push(a.clock(this.time))
    const fromField = !!a.meadowOrigin()
    this.stats.online = m.online
    this.off.push(a.shareMeadow(m.meadowSeed))
    this.off.push(a.useProfile(m.profile))
    this.off.push(() => this.clearPeers())
    if (resume && !resume.meadow) a.correctPose(resume.pose)
    if (!(resume?.meadow || (!resume && fromField)) || !a.resumeMeadow(resume?.pose)) this.scene(m)
    this.mounted = true
    this.off.push(
      contacts(a, m.id),
      a.on('frame', this.project),
      a.on('pose', (p) => {
        this.pose = p
      }),
      a.on('change', this.change),
      a.handle('action', this.action),
      a.on('collection', this.save)
    )
    this.flushPose()
    this.change({ type: 'held', item: a.readSelf().hand })
    for (const find of this.finds.values()) {
      a.restoreCollection({ [find.category]: [find.id] })
      this.save(find)
    }
    this.roster()
    this.pingAt = -Infinity
    this.pulse()
    this.timer = window.setInterval(this.pulse, 25)
    if (m.first) a.notify('欢迎来到花园，初始年货已放进背包')
  }
  start(resume: Resume | undefined, done: () => void, failed: () => void) {
    const s = this.socket
    s.onopen = () => {
      this.opened = performance.now()
    }
    s.onmessage = (e) => {
      const received = performance.now()
      this.lastPacket = received
      if (!(e.data instanceof ArrayBuffer)) {
        s.close(4009)
        return
      }
      this.stats.receive(e.data.byteLength)
      let packet
      try {
        packet = this.decoder.read(new Uint8Array(e.data))
      } catch {
        this.stats.corrupt++
        s.close(4009)
        return
      }
      try {
        if (packet.type === 'positions') {
          if (!this.mounted) throw Error()
          if (this.switching || packet.meadow !== this.meadow) return
          this.stats.pose(packet.full)
          this.clock.snapshot(packet.at, received)
          for (const p of packet.positions) {
            if (p.id !== this.self && this.labels.has(p.id))
              this.api.setPose(p.id, shift(p.pose, this.api.meadowOrigin(), -1), packet.at)
          }
          return
        }
        const msg = packet.value
        if (this.handshaking) {
          if (msg.type !== 'welcome') throw Error()
          this.handshaking = false
          this.mount(msg, resume)
          done()
          return
        }
        this.apply(msg, received)
      } catch {
        failed()
      }
    }
  }
  private apply(m: ServerMessage, received: number) {
    if (this.switching && !['zone', 'result', 'pong', 'count'].includes(m.type)) return
    switch (m.type) {
      case 'zone':
        if (!this.switching) throw Error('意外地图切换')
        if (--this.switching > 0) break
        if (m.meadow !== this.meadow) throw Error('地图不同步')
        this.scene(m)
        this.roster()
        break
      case 'count':
        this.stats.online = m.online
        this.roster()
        break
      case 'welcome':
        throw Error()
      case 'pong':
        if (m.ts === this.pingId) {
          this.stats.rtt(received - this.pingAt)
          this.clock.pong(m.at, this.pingAt, received)
        }
        break
      case 'result': {
        const pending = this.pending.get(m.seq)
        this.pending.delete(m.seq)
        pending?.done(m)
        break
      }
      case 'join':
        this.add(m.peer, m.at)
        this.roster()
        break
      case 'leave':
        this.labels.get(m.id)?.remove()
        this.labels.delete(m.id)
        this.decoder.forget(m.id)
        this.api.remove(m.id)
        this.roster()
        break
      case 'renamed': {
        const label = this.labels.get(m.id)
        if (label) label.textContent = m.name
        break
      }
      case 'volley':
        for (const [id, event] of m.shots) {
          this.effect(id, event, m.at)
        }
        break
      case 'event':
        this.effect(m.id, m.event, m.at)
        break
    }
  }
  dispose() {
    const socket = this.socket
    socket.onopen = socket.onmessage = socket.onclose = null
    if (socket.readyState < WebSocket.CLOSING) socket.close()
    clearInterval(this.timer)
    this.pending.clear()
    if (this.mounted) this.api.cancelPending()
    this.mounted = false
    while (this.off.length) this.off.pop()!()
    this.stats.online = this.stats.buffered = this.stats.nearby = 0
    this.stats.meadow = false
    for (const tag of this.labels.values()) tag.remove()
    this.labels.clear()
  }
}
