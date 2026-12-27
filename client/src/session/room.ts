import type { Hooks, Pose, Finish, Unregister, GameCommand, Find, RoomEvent } from '../../../src/hooks.ts'
import { isJourneyItem } from '../../../src/core/items.ts'
import { PackSync } from './pack.ts'
import { ServiceState, type ServiceUpdate } from '../reliability.ts'
import { landZones, MIDNIGHT } from '../../../src/rules.ts'
import { Nameplates } from '../tags.ts'
import { Directory } from '../online.ts'
import { ServerClock } from '../clock.ts'
import { contacts, makeSpace } from '../contacts.ts'
import { PictureCache } from '../protocol/art.ts'
import type { Dress } from '../../../src/hooks.ts'
import { Cooldown, itemGates, cooldownNotice, actionNotice, bucket } from '../cooldown.ts'
import { command, move, Decoder } from '../protocol/wire.ts'
import type { Other, Reply, ServerMessage, Welcome, ZoneChange } from '../types.ts'
import type { Monitor } from '../monitor.ts'

import { maps } from '../snow/layout.ts'
import { SnowClub } from '../snow/club.ts'
import { Arcade } from '../arcade/club.ts'
import { closeGuide, readingGuide } from '../arcade/guide.ts'
import { GameHall } from '../games/hall.ts'
import { RoomInvites } from '../games/invites.ts'
import { DoudizhuClub } from '../doudizhu/club.ts'
import type { TableAccess } from '../tables/club.ts'
import { MahjongClub } from '../mahjong/club.ts'
import { PropertyClub } from '../property/club.ts'
import type { ActivityHost } from '../../../src/start.ts'
import { shift, transform } from '../space.ts'

export type Resume = { pose: Pose; meadow: boolean; navigation?: object }
export type View = {
  invites: { allow: boolean }
  beforeMount?: () => void
  roster: (name: string, online: number) => void
  renamed: (error?: string) => void
}
type FindQueue = Map<string, Find> & { epoch?: number; player?: number }
type Pending = { since: number; layout: boolean; done: (result: Reply) => void }
type Action = Parameters<Parameters<Hooks['handle']>[1]>[0]

export class Room {
  private readonly api: Hooks
  private readonly host: ActivityHost
  private club?: SnowClub
  private games?: GameHall
  private arcade?: Arcade
  private invitations?: RoomInvites
  private mahjong?: MahjongClub
  private doudizhu?: DoudizhuClub
  private property?: PropertyClub
  private activity?: 'snow' | 'mahjong' | 'doudizhu' | 'property'
  private readonly socket: WebSocket
  private readonly stats: Monitor
  private readonly view: View
  private readonly pending = new Map<number, Pending>()
  private readonly labels = new Map<number, HTMLElement>()
  private readonly clock = new ServerClock()
  private readonly decoder = new Decoder<ServerMessage>()
  private readonly off: Unregister[] = []
  private readonly finds: FindQueue
  private readonly pack: PackSync
  private readonly retryFinds = new Map<string, number>()
  private nextFind = 0
  private seq = 0
  private self = 0
  private name = ''
  private gates = itemGates()
  private outfit = new Cooldown(0, 5000)
  private waitingDress?: { command: Extract<Action, { type: 'dress' }>; finish: Finish<'action'> }
  private readonly service: ServiceState
  private committed?: Dress
  private readonly pictures = new PictureCache()
  private nextPictureRequest = 0
  private hand?: Extract<GameCommand, { type: 'held' }>
  private pose?: Pose
  private meadow = false
  private switching = 0
  private arrivingUntil = 0
  // An opaque key for local navigation only. The login flow drops Resume
  // on sign-out and never serializes the key or sends it to the server.
  private navigation = {}
  resume(): Resume | undefined {
    const pose = this.api.readResumePose(),
      origin = this.api.meadowOrigin()
    if (pose) return { pose: shift(pose, origin, 1), meadow: !!origin, navigation: this.navigation }
  }
  private nextPose = 0
  private sentAt = 0
  private lastPacket = performance.now()
  private pingAt = 0
  private pingId = 0
  private directory?: Directory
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
    finds: FindQueue,
    pack = new PackSync()
  ) {
    this.api = api
    this.host = host
    this.socket = socket
    this.stats = stats
    this.view = view
    this.finds = finds
    this.pack = pack
    this.service = new ServiceState(stats, this.time)
  }
  timeSource() {
    return this.time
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
    const layout = 'type' in value && value.type === 'pack'
    if ((this.activity && !layout) || !this.mounted || this.pending.size >= 96) return false
    const seq = ++this.seq
    if (!this.send(command({ ...value, seq }, position, this.committed))) return false
    this.pending.set(seq, { since: performance.now(), layout, done })
    return true
  }
  rename(name: string) {
    if (this.service.limits?.savingBusy) {
      this.view.renamed('存档服务繁忙，请稍后再试')
      return true
    }
    return this.request({ type: 'rename', name }, (r) => {
      if (r.name) {
        this.name = r.name
        this.roster()
      }
      this.view.renamed(r.error)
    })
  }
  private get commandsPending() {
    if (this.waitingDress) return true
    for (const request of this.pending.values()) if (!request.layout) return true
    return false
  }
  private capturePack = () => {
    this.pack.capture(performance.now())
    this.countUnsaved()
  }
  private countUnsaved() {
    this.stats.unsaved = this.finds.size + Number(this.pack.pending)
  }
  private savePack(now: number, exiting = false) {
    if (!this.mounted || !this.pack.pending || this.finds.size || this.service.saving || this.switching)
      return
    this.pack.flush(
      now,
      (message, reply) =>
        this.request(message, (response) => {
          reply(response)
          this.countUnsaved()
        }),
      (message) => this.api.notify(message),
      exiting
    )
  }
  flushProgress() {
    if (!this.mounted) return
    this.capturePack()
    this.savePack(performance.now(), true)
  }
  private save = (find: Find) => {
    const key = find.category + '/' + find.id
    this.finds.set(key, find)
    this.countUnsaved()
    this.retryFinds.delete(key)
    const retry = () => {
      this.retryFinds.set(key, performance.now() + 5000)
      queueMicrotask(this.flushDress)
    }
    const sent = this.request({ type: 'find', category: find.category, id: find.id }, (r) => {
      if (r.error) {
        if (this.retryFinds.size === 0) this.api.notify('收集进度暂未保存，稍后自动重试')
        retry()
      } else if (!r.pending) this.confirmFind(key)
    })
    if (!sent) retry()
  }
  private confirmFind(key: string) {
    this.retryFinds.delete(key)
    this.finds.delete(key)
    this.countUnsaved()
    this.flushDress()
    if (!this.finds.size) this.flushHand()
  }
  private flushHand = () => {
    const hand = this.hand
    // A freshly earned hand may arrive before its personal find receipt.
    // Only advertise the latest selection once the server can verify it.
    if (hand && isJourneyItem(hand.item) && this.finds.size) return
    this.hand = undefined
    if (hand && this.mounted && !this.activity) this.publish(hand)
  }
  private change = (m: GameCommand) => {
    if (this.activity) return
    // Only collapse replaceable selections within this synchronous turn.
    // An action or zone transition always flushes the held item first.
    if (m.type === 'held') {
      queueMicrotask(this.flushHand)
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
    if (m.type !== 'dress') return this.submit(m, finish)
    if (this.service.saving) {
      this.api.notify(this.service.saving)
      return false
    }
    if (!this.outfit.begin(this.time())) return false
    // A reward is announced at the end of the current interaction. Reserve
    // the outfit now, then let the collection listeners send its unlock.
    this.waitingDress = { command: m, finish }
    queueMicrotask(this.flushDress)
  }
  private flushDress = () => {
    if (!this.mounted || !this.waitingDress) return
    const { command, finish } = this.waitingDress
    const { look } = command.dress
    // Stamps may be batched for seconds. Only wait for the permissions
    // actually needed by this outfit, including a manual wardrobe save.
    const needs = []
    if (look.pin === 'clip') needs.push('rewards/clip')
    if (look.crown) needs.push('rewards/crown')
    if (needs.some((key) => this.retryFinds.has(key))) {
      // Retry the unlock, never an outdated outfit after the player moved on.
      this.waitingDress = undefined
      this.outfit.sync()
      finish.cancel()
      this.api.notify('配饰解锁尚未保存，保存后可在衣橱里穿戴')
      return
    }
    if (needs.some((key) => this.finds.has(key))) return
    this.waitingDress = undefined
    if (this.submit(command, finish) === false) finish.cancel()
  }
  private submit(m: Action, finish: Finish<'action'>) {
    const dressing = m.type === 'dress'
    const index = bucket(m)
    const gate = index === undefined ? undefined : this.gates[index]
    if (index !== undefined && this.service.block(index)) {
      this.api.notify(this.service.block(index))
      return false
    }
    if (index !== undefined && gate && !gate.begin(this.time())) {
      this.api.notify(cooldownNotice(index, this.service.limits?.level))
      return false
    }
    const position = this.pose ? this.takePose() : undefined
    const sent = this.request(
      { type: 'go', command: transform(m, this.api.meadowOrigin(), 1) },
      (r) => {
        gate?.finish(r.error ? undefined : r.at)
        if (dressing) this.outfit.sync(r.dressReady)
        if (r.error || !r.event) {
          finish.cancel()
          this.api.notify(r.error ? actionNotice(r.error) : '操作未确认')
          return
        }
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
      gate?.finish()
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
    const { id, name, art, starlight, ...actor } = other
    if (actor.dress) actor.dress = this.pictures.observe(id, actor.dress, art, performance.now())
    if (actor.pose) actor.pose = shift(actor.pose, this.api.meadowOrigin(), -1)
    if (!this.api.setPeer(id, actor, at)) throw Error('无法同步人物')
    this.api.starlight(id, starlight)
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
  private plates = new Nameplates()
  private project = () => {
    if (!this.labels.size || document.body.classList.contains('photographing')) return
    for (const [id, tag] of this.labels) {
      const pos = this.api.project(id)
      if (pos) this.plates.add(tag, pos.x, pos.y, pos.distance)
      else if (!tag.hidden) tag.hidden = true
    }
    this.plates.flush()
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
    if (now - this.lastPacket > 12500 || [...this.pending.values()].some((r) => now - r.since > 12500)) {
      this.socket.close(4010)
      return
    }
    if (this.retryFinds.size && !this.activity && !this.switching && now >= this.nextFind) {
      this.nextFind = now + 150
      for (const [key, at] of this.retryFinds) {
        if (now < at) continue
        const find = this.finds.get(key)
        if (find) this.save(find)
        break
      }
    }
    this.savePack(now)
    if (!this.arcade?.paused && !this.service.locked) {
      this.club?.pulse(now)
      this.invitations?.pulse(now)
    }
    if (!this.activity && ((this.pose && now >= this.nextPose) || now - this.sentAt > 2000)) this.flushPose()
    const delta = this.time() - MIDNIGHT
    if (now - this.pingAt >= (delta >= -60_000 && delta <= 60_000 ? 750 : 2000)) {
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
    // Never replay a previous incarnation's progress after a server reset.
    if (this.finds.epoch !== m.epoch || this.finds.player !== m.id) {
      this.finds.clear()
      resume = undefined
    } else if (resume?.navigation) this.navigation = resume.navigation
    this.finds.epoch = m.epoch
    this.finds.player = m.id
    for (const [category, id] of m.pending ?? []) {
      this.finds.set(category + '/' + id, { type: 'collection', category, id } as Find)
    }
    this.countUnsaved()
    this.gates = itemGates(m.fireReady)
    this.outfit = new Cooldown(m.dressReady, 5000)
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
    this.off.push(a.useProfile(m.profile, this.navigation))
    a.starlight(null, m.starlight)
    this.off.push(() => a.starlight(null, false))
    this.off.push(() => this.clearPeers())
    this.activity = m.inSnow
      ? 'snow'
      : m.inMahjong
        ? 'mahjong'
        : m.inDoudizhu
          ? 'doudizhu'
          : m.inProperty
            ? 'property'
            : undefined
    resume ??= m.returnTo ?? undefined
    if (this.activity) this.meadow = !!m.returnTo?.meadow
    if (resume && !resume.meadow) a.correctPose(resume.pose)
    const field = (resume?.meadow || (!resume && fromField)) && a.resumeMeadow(resume?.pose)
    if (!field && !this.activity) this.scene(m)
    this.mounted = true
    this.directory = new Directory(
      m.id,
      () => this.send(command({ type: 'players' })),
      () => this.stats.show(true)
    )
    this.off.push(
      contacts(a, m.id),
      a.on('frame', this.project),
      a.on('pose', (p) => {
        this.pose = p
      }),
      a.on('change', this.change),
      a.guardDress(() => this.service.saving || this.outfit.dressNotice(this.time())),
      a.handle('action', this.action),
      a.on('collection', this.save)
    )
    const dismiss = () => {
      this.games?.dismiss()
      this.club?.dismissLobby()
      if (this.mahjong?.active) this.mahjong.home()
      if (this.doudizhu?.active) this.doudizhu.home()
      if (this.property?.active) this.property.home()
    }
    const arcade = (this.arcade = new Arcade(this.host, {
      send: (cmd) => this.send(command({ type: 'arcade', cmd })),
      now: this.time,
      notify: (s) => a.notify(s),
      suspend: () => a.suspendInput(),
      dismiss,
      dismissWatchOverlay: (game) => game === 'property' && !!this.property?.dismissOverlay(),
      beforeBreak: () => {
        this.invitations?.reset()
        if (!this.activity) dismiss()
        this.mahjong?.pause()
        this.doudizhu?.pause()
        this.club?.pause()
        this.property?.pause()
      },
    }))
    if (m.service) this.updateService({ type: 'service', limits: m.service }, true)
    if (m.roomInvites && (m.snow || m.mahjong || m.doudizhu || m.property))
      this.invitations = new RoomInvites({
        now: this.time,
        send: (cmd) => this.send(command({ type: 'roomInvite', cmd })),
        available: () => {
          if (
            this.activity ||
            this.switching ||
            this.service.locked ||
            arcade.paused ||
            document.querySelector('dialog[open]:not(#games-menu)')
          )
            return false
          return !!(
            this.games?.active ||
            this.mahjong?.browsing ||
            this.doudizhu?.browsing ||
            this.property?.browsing ||
            this.club?.browsing ||
            !this.host.busy()
          )
        },
        notify: (msg) => a.notify(msg),
      })
    if (m.snow)
      this.club = new SnowClub({
        invitations: this.invitations,
        invites: this.view.invites,
        api: a,
        host: arcade.stage,
        arcade,
        self: m.id,
        stats: this.stats,
        now: this.service.playTime,
        held: () => this.service.locked,
        send: (v) => this.send(v),
        blocked: () => !!(this.switching || this.commandsPending || document.querySelector('dialog[open]')),
      })
    const tableAccess: TableAccess = {
      invitations: this.invitations,
      now: this.service.playTime,
      held: () => this.service.locked,
      send: (msg) => this.send(command(msg)),
      busy: () =>
        !!(this.activity || arcade.paused || this.host.busy() || document.querySelector('dialog[open]')),
      pending: () => !!(this.switching || this.commandsPending),
      notify: (msg) => a.notify(msg),
      enter: () => {
        const release = a.suspendInput()
        const restore = arcade.present(() => {
          this.mahjong?.tick()
          this.doudizhu?.tick()
          this.stats.frame()
        })
        return () => {
          restore()
          release()
        }
      },
      sound: () => this.host.sound.enabled,
      toggleSound: () => this.host.toggleSound(),
      cue: (kind) =>
        this.host.sound.toy(
          kind === 'tile' ? 'knock' : kind === 'ready' ? 'twinkle' : 'gold',
          0,
          kind === 'tile' ? 0.2 : 0.32
        ),
    }
    if (m.mahjong) this.mahjong = new MahjongClub(tableAccess)
    if (m.doudizhu) this.doudizhu = new DoudizhuClub(tableAccess)
    if (m.property)
      this.property = new PropertyClub(
        tableAccess,
        arcade.stage,
        () => a.suspendInput(),
        () => this.stats.frame()
      )
    if (this.club || this.mahjong || this.doudizhu || this.property) {
      this.games = new GameHall(tableAccess, {
        snow: this.club,
        mahjong: this.mahjong,
        doudizhu: this.doudizhu,
        property: this.property,
      })
    }
    for (const find of this.finds.values()) {
      a.restoreCollection({ [find.category]: [find.id] })
      this.save(find)
    }
    this.pack.attach(a, m, performance.now())
    this.countUnsaved()
    this.off.push(a.on('inventory', this.capturePack))
    if (!this.activity) {
      this.flushPose()
      this.change({ type: 'held', item: a.readSelf().hand })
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
      let packet
      try {
        packet = this.decoder.read(new Uint8Array(e.data))
        this.stats.receive(e.data.byteLength, this.decoder.decodedLength)
      } catch {
        this.stats.receive(e.data.byteLength)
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
          this.view.beforeMount?.()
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
  private updateService(m: ServiceUpdate, first = false) {
    if (m.limits) {
      const l = m.limits
      const next = [...l.fire, l.snow]
      this.gates.forEach((gate, i) => gate.adapt(next[i], first))
      this.outfit.adapt(l.dress, first)
      if (this.arcade) this.arcade.directory.period = l.hall
    }
    if (m.at !== undefined) this.clock.snapshot(m.at, performance.now())
    this.service.apply(m, !!this.activity)
    if (m.reset) {
      // A request sent during an authorization hold was never processed.
      // Do not retry it as if it were a durable operation.
      for (const [seq, request] of this.pending) {
        if (seq <= (m.processed ?? 0)) continue
        this.pending.delete(seq)
        request.done({ type: 'result', seq, error: '连接已恢复，请重新操作', at: this.time() })
      }
      if (!this.activity) {
        this.flushPose()
        this.change({ type: 'held', item: this.api.readSelf().hand })
      }
    }
    if (m.invalid && m.message) this.api.notify(m.message)
  }
  private apply(m: ServerMessage, received: number) {
    if (m.type === 'service') {
      this.updateService(m)
      return
    }
    if (m.type === 'saved') {
      for (const [category, id] of m.items) this.confirmFind(category + '/' + id)
      return
    }
    if (m.type === 'arcade') {
      this.arcade?.accept(m)
      return
    }
    if (m.type === 'roomInvite') {
      this.invitations?.accept(m)
      return
    }
    if (m.type === 'mahjong' || m.type === 'doudizhu' || m.type === 'property') {
      if (m.op === 'table') {
        this.arcade?.directory.close()
        if (m.watch && this.arcade?.watching !== m.type) return
        if (this.activity !== m.type || m.seats.every(Boolean) || m.play) this.invitations?.reset()
        this.clock.snapshot(m.at, received)
        if (this.activity !== m.type) {
          this.games?.dismiss()
          this.club?.dismissLobby()
          if (m.type !== 'mahjong' && this.mahjong?.active) this.mahjong.home()
          if (m.type !== 'doudizhu' && this.doudizhu?.active) this.doudizhu.home()
          if (m.type !== 'property' && this.property?.active) this.property.home()
          this.activity = m.type
          this.hand = this.pose = undefined
          this.switching = 0
          this.clearPeers()
          this.host.clearEffects()
          this.roster()
        }
      }
      if (m.op === 'table' && m.watch && m.type !== 'property') {
        this.arcade?.cards(m)
        return
      }
      if (m.type === 'property') {
        if (m.op === 'table')
          for (const seat of m.seats) {
            const p = seat?.piece
            if (!p?.id) continue
            if (p.id === this.self) p.dress = this.api.readSelf().dress
            else if (p.dress && p.art) p.dress = this.pictures.observe(p.id, p.dress, p.art, received)
          }
        if (m.op === 'table' && m.watch) {
          m.self = 0
          if (m.play) {
            m.play.choices = []
            m.play.hand = []
          }
        }
        this.property?.accept(m)
      } else if (m.type === 'mahjong') this.mahjong?.accept(m)
      else this.doudizhu?.accept(m)
      return
    }
    if (m.type === 'snow') {
      if (!this.club) return
      if (m.op === 'start') {
        this.arcade?.directory.close()
        this.invitations?.reset()
        this.games?.dismiss()
        if (this.mahjong?.active) this.mahjong.home()
        if (this.doudizhu?.active) this.doudizhu.home()
        if (this.property?.active) this.property.home()
        this.activity = 'snow'
        this.stats.snowName = maps[m.map]?.name ?? '雪球对战'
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
    if (m.type === 'zone' && (m.fromSnow || m.fromMahjong || m.fromDoudizhu || m.fromProperty)) {
      this.invitations?.reset()
      this.activity = undefined
      this.service.apply({ type: 'service', recovering: false }, false)
      this.arcade?.leave()
      this.stats.snow = undefined
      if (m.fromMahjong) this.mahjong?.home()
      else if (m.fromDoudizhu) this.doudizhu?.home()
      else if (m.fromProperty) this.property?.home()
      else this.club?.home()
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
      case 'players':
        this.directory?.show(m.people)
        break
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
        if (this.activity === 'property') {
          const dress = this.pictures.receive(m)
          if (dress) this.property?.repaint(m.id, dress)
          break
        }
        if (this.activity === 'snow') {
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
  // The active surface owns its own back action, including seat/leave
  // confirmations. Never infer it from the DOM order of stacked dialogs.
  back() {
    if (readingGuide()) {
      closeGuide(undefined, true)
      return true
    }
    if (this.invitations?.back() || this.arcade?.back() || this.directory?.dismiss()) return true
    if (this.arcade?.paused) return false
    if (this.games?.active) this.games.dismiss()
    else if (this.mahjong?.active) this.mahjong.back()
    else if (this.doudizhu?.active) this.doudizhu.back()
    else if (this.property?.active) this.property.back()
    else return this.club?.handleBack() ?? false
    return true
  }
  dispose() {
    const socket = this.socket
    socket.onopen = socket.onmessage = socket.onclose = null
    if (socket.readyState < WebSocket.CLOSING) socket.close()
    clearInterval(this.timer)
    if (this.mounted) this.pack.detach(performance.now())
    this.service.dispose()
    this.invitations?.dispose()
    this.invitations = undefined
    this.games?.dispose()
    this.games = undefined
    this.club?.dispose()
    this.mahjong?.dispose()
    this.mahjong = undefined
    this.doudizhu?.dispose()
    this.doudizhu = undefined
    this.property?.dispose()
    this.property = undefined
    this.arcade?.dispose()
    this.arcade = undefined
    this.directory?.dispose()
    this.club = undefined
    this.activity = undefined
    this.stats.snow = undefined
    this.pending.clear()
    this.waitingDress = undefined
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
