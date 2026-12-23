import type { Hooks, Pose, Finish, Unregister, GameCommand, Find, RoomEvent } from '../../src/hooks.ts'
import { landZones } from '../../src/rules.ts'
import { ServerClock } from './clock.ts'
import { contacts, makeSpace } from './contacts.ts'
import { PictureCache } from './art.ts'
import type { Dress } from '../../src/hooks.ts'
import { Cooldown } from './cooldown.ts'
import { isFirework } from '../../src/core/events.ts'
import { command, move, Decoder } from './wire.ts'
import type { Other, Reply, ServerMessage, Welcome, ZoneChange } from './types.ts'
import type { Monitor } from './monitor.ts'

import { SnowClub } from './snow/club.ts'
import type { ActivityHost } from '../../src/start.ts'
import { shift, transform } from './space.ts'

export type Resume = { pose: Pose; meadow: boolean }
export type View = {
  invites: { allow: boolean }
  roster: (name: string, online: number) => void
  renamed: (error?: string) => void
}
type Pending = { since: number; done: (result: Reply) => void }
type Action = Parameters<Parameters<Hooks['handle']>[1]>[0]

export class Room {
  private readonly api: Hooks
  private readonly host: ActivityHost
  private club?: SnowClub
  private snow = false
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
  private outfit = new Cooldown(0)
  private committed?: Dress
  private readonly pictures = new PictureCache()
  private nextPictureRequest = 0
  private hand?: Extract<GameCommand, { type: 'held' }>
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
  constructor(
    api: Hooks,
    host: ActivityHost,
    socket: WebSocket,
    stats: Monitor,
    view: View,
    finds: Map<string, Find>
  ) {
    this.api = api
    this.host = host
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
  private request(value: object, done: (reply: Reply) => void, position?: Uint8Array) {
    if (this.snow || !this.mounted || this.pending.size >= 96) return false
    const seq = ++this.seq
    if (!this.send(command({ ...value, seq }, position, this.committed))) return false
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
  private flushHand = () => {
    const hand = this.hand
    this.hand = undefined
    if (hand && this.mounted && !this.snow) this.publish(hand)
  }
  private change = (m: GameCommand) => {
    if (this.snow) return
    // Only collapse replaceable selections within this synchronous turn.
    // An action or zone transition always flushes the held item first.
    if (m.type === 'held') {
      if (!this.hand) queueMicrotask(this.flushHand)
      this.hand = m
      return
    }
    this.flushHand()
    if (m.type === 'presence') {
      this.flushPose()
      return
    }
    if (m.type === 'dress') return // useProfile publishes the authoritative appearance
    this.publish(m)
  }
  private publish(m: GameCommand) {
    if (
      !this.request({ type: 'go', command: m }, (r) => {
        if (r.error) this.api.notify(r.error)
      })
    )
      this.socket.close(4010)
  }
  private action = (m: Action, finish: Finish<'action'>) => {
    this.flushHand()
    const dressing = m.type === 'dress'
    if (dressing && !this.outfit.begin(this.time())) return false
    const pyro = isFirework(m)
    if (pyro && !this.gate.begin(this.time())) {
      this.api.notify('每 2 秒只能燃放一次烟花')
      return false
    }
    const position = this.pose ? this.takePose() : undefined
    const sent = this.request(
      { type: 'go', command: transform(m, this.api.meadowOrigin(), 1) },
      (r) => {
        if (pyro) this.gate.finish(r.error ? undefined : r.at)
        if (dressing) this.outfit.sync(r.dressReady)
        if (r.error || !r.event) {
          finish.cancel()
          this.api.notify(r.error || '操作未确认')
          return
        }
        if (r.spent) this.api.setStock({ ...this.api.readStock(), [r.spent[0]]: r.spent[1] })
        if (dressing && r.event.type === 'dress') {
          // The receipt acknowledges precisely our own submitted bytes.
          this.committed = m.dress
          if (!finish.accept(undefined, r.at)) this.socket.close(4010)
          return
        }
        const accepted = finish.accept(
          transform(r.event, this.api.meadowOrigin(), -1) as Parameters<Finish<'action'>['accept']>[0],
          r.at
        )
        if (!accepted && m.type === 'sit') this.change({ type: 'rise' })
      },
      position
    )
    if (!sent) {
      if (dressing) this.outfit.sync()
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
    const { id, name, art, ...actor } = other
    if (actor.dress) actor.dress = this.pictures.observe(id, actor.dress, art, performance.now())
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
    const data = this.takePose()
    if (data) this.send(data)
  }
  private takePose() {
    this.pose = undefined
    const pose = this.api.readPose()
    if (pose) {
      const origin = this.api.meadowOrigin()
      if (!!origin !== this.meadow) {
        this.meadow = !!origin
        this.switching++
        this.clearPeers()
        this.roster()
      }
      this.sentAt = performance.now()
      this.nextPose = this.sentAt + 48
      return move(shift(pose, origin, 1), !!origin)
    }
  }
  private pulse = () => {
    const now = performance.now()
    if (now - this.lastPacket > 8500 || [...this.pending.values()].some((r) => now - r.since > 6000)) {
      this.socket.close(4010)
      return
    }
    this.club?.pulse(now)
    if (!this.snow && ((this.pose && now >= this.nextPose) || now - this.sentAt > 2000)) this.flushPose()
    if (now - this.pingAt >= 2000) {
      this.pingAt = now
      this.send(command({ type: 'ping', ts: ++this.pingId }))
    }
    // A stream of staggered changes can wake every pulse. Keep these bulk
    // fetches under the 16/s allowance without delaying any game input.
    if (
      !this.switching &&
      this.pictures.pending &&
      now >= this.nextPictureRequest &&
      this.socket.bufferedAmount < 32768
    ) {
      const wants = this.pictures.requests(now)
      if (wants.length) {
        this.nextPictureRequest = now + 70
        this.send(command({ type: 'art', wants }))
      }
    }
    this.stats.buffered = this.socket.bufferedAmount
  }
  private clearPeers() {
    this.pictures.clear()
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
    this.outfit = new Cooldown(m.dressReady)
    // A pre-upgrade JSON design has no stored binary baseline.
    if (m.dressReady > 0) this.committed = m.profile.dress
    this.stats.pictures = this.pictures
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
    this.snow = !!m.inSnow
    resume ??= m.returnTo ?? undefined
    if (this.snow) this.meadow = !!m.returnTo?.meadow
    if (resume && !resume.meadow) a.correctPose(resume.pose)
    const field = (resume?.meadow || (!resume && fromField)) && a.resumeMeadow(resume?.pose)
    if (!field && !this.snow) this.scene(m)
    this.mounted = true
    this.off.push(
      contacts(a, m.id),
      a.on('frame', this.project),
      a.on('pose', (p) => {
        this.pose = p
      }),
      a.on('change', this.change),
      a.guardDress(() => this.outfit.dressNotice(this.time())),
      a.handle('action', this.action),
      a.on('collection', this.save)
    )
    if (m.snow)
      this.club = new SnowClub({
        invites: this.view.invites,
        api: a,
        host: this.host,
        self: m.id,
        stats: this.stats,
        now: this.time,
        send: (v) => this.send(v),
        blocked: () => !!(this.switching || this.pending.size || document.querySelector('dialog[open]')),
      })
    if (!this.snow) {
      this.flushPose()
      this.change({ type: 'held', item: a.readSelf().hand })
    }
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
    if (m.type === 'snow') {
      if (!this.club) return
      if (m.op === 'start') {
        this.snow = true
        this.hand = this.pose = undefined
        this.switching = 0
        this.clearPeers()
        this.host.clearEffects()
        this.roster()
      }
      if (m.op === 'frame') {
        this.clock.snapshot(m.at, received)
        this.stats.pose(true)
        for (const p of m.players) if (p.gone || p.offline) this.pictures.leave(p.id)
        this.stats.snow = m.players.filter(
          (p) => p.id !== this.self && !p.gone && !p.offline && p.id !== 0
        ).length
      }
      if (m.op === 'start' || m.op === 'roster') {
        for (const p of m.players) {
          if (p.id === this.self) p.dress = this.api.readSelf().dress
          else if (p.dress && p.art) p.dress = this.pictures.observe(p.id, p.dress, p.art, received)
        }
      }
      this.club.accept(m)
      return
    }
    if (m.type === 'zone' && m.fromSnow) {
      this.snow = false
      this.stats.snow = undefined
      this.club?.home()
      this.clearPeers()
      this.meadow = m.meadow
      this.switching = 0
      if (m.meadow === !!this.api.meadowOrigin()) this.scene(m)
      this.flushPose()
      this.change({ type: 'held', item: this.api.readSelf().hand })
      for (const find of this.finds.values()) this.save(find)
      this.roster()
      return
    }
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
        this.pictures.leave(m.id)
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
      case 'pattern': {
        const dress = this.pictures.repaint(m.id, m.art, received)
        if (dress) this.effect(m.id, { type: 'dress', dress }, m.at)
        break
      }
      case 'picture': {
        if (this.snow) {
          const dress = this.pictures.receive(m)
          if (dress) this.club?.repaint(m.id, dress)
          break
        }
        if (!this.labels.has(m.id)) break
        const dress = this.pictures.receive(m)
        if (dress) this.api.apply(m.id, { type: 'dress', dress }, this.time())
        break
      }
      case 'event':
        if (m.event.type === 'dress' && this.labels.has(m.id)) {
          const dress = this.pictures.observe(m.id, m.event.dress, m.art ?? [], received)
          this.effect(m.id, { type: 'dress', dress }, m.at)
        } else this.effect(m.id, m.event, m.at)
        break
    }
  }
  dispose() {
    const socket = this.socket
    socket.onopen = socket.onmessage = socket.onclose = null
    if (socket.readyState < WebSocket.CLOSING) socket.close()
    clearInterval(this.timer)
    this.club?.dispose()
    this.club = undefined
    this.snow = false
    this.stats.snow = undefined
    this.pending.clear()
    if (this.mounted) this.api.cancelPending()
    this.mounted = false
    while (this.off.length) this.off.pop()!()
    this.stats.online = this.stats.buffered = this.stats.nearby = 0
    this.stats.meadow = false
    this.stats.pictures = undefined
    this.committed = undefined
    this.hand = undefined
    for (const tag of this.labels.values()) tag.remove()
    this.labels.clear()
  }
}
