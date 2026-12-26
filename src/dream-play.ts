import type { Game, Controls } from './game.ts'
import type { Action } from './blocks.ts'
import { withinReach } from './core/seats.ts'
import { fitsHull, heightAt, support } from './rules.ts'
import type { DreamChapter, DreamPose } from './dream-layout.ts'
import {
  dreamChapter,
  dreamLocations,
  dreamNames,
  dreamPose,
  dreamSpawns,
  dreamX,
  dreamZ,
  folds,
} from './dream-layout.ts'
import { dreamRides, ease, isDreamRide, type DreamRide } from './dream-routes.ts'
import { stageFor, unfoldPaper, type DreamStage } from './dream-stage.ts'
import { DreamCurl } from './dream-curl.ts'
import { WhaleVisit } from './dream-whale.ts'

type DreamMark = 'bookTaken' | 'paperStairs' | 'bookPage2' | 'treeStar' | 'bookPage3' | 'whaleHome'
type Progress = {
  version: 1
  taken: boolean
  folded: boolean
  lamp: boolean
  page: DreamChapter
  star: boolean
  completed: boolean
}
type Anchor = DreamPose & { heading: number; crouching: boolean }
type Turn = { to: DreamChapter | 0; phase: number; arrived: boolean; curl?: DreamCurl }
type Journey = { id: DreamRide; phase: number; start: Anchor }
function readProgress(raw: unknown): Progress {
  const p = raw && typeof raw === 'object' ? (raw as Partial<Progress>) : {}
  const taken = p.version === 1 && p.taken === true
  const folded = taken && p.folded === true
  const page = folded && (p.page === 2 || p.page === 3) ? p.page : 1
  const star = page >= 2 && p.star === true
  return {
    version: 1,
    taken,
    folded,
    lamp: folded && p.lamp === true,
    page: page === 3 && !star ? 2 : page,
    star,
    completed: page === 3 && star && p.completed === true,
  }
}

function anchor(g: Game): Anchor {
  const { x, y, z } = g.pos
  return {
    x,
    y: support(x, z, y, heightAt(x, z), g.nearby(x, z), 0.002, g.body.radius),
    z,
    yaw: g.yaw,
    pitch: g.pitch,
    heading: g.heading,
    crouching: g.crouching,
  }
}

const intro = [
  '把信纸折成台阶，走过桌上的铅笔桥，沿着毛线爬上窗台。',
  '绕着树干走，或在右手边抓住蒲公英。树上的摩天轮正等你送出星星。',
  '沿着光圈踏上气泡，或者跳进大气泡，去北边的云码头见白鲸。',
]

export class DreamBook {
  revision = 0
  private progress = readProgress(null)
  private origin?: Anchor
  private turn?: Turn
  private journey?: Journey
  private folding = 0
  private navigating = false
  private pages?: { land: Game['land']; stage: DreamStage }
  private cover?: DreamStage
  private visit?: WhaleVisit
  private lastLetter = 0
  private lastEcho = 0
  readonly dismountAction: Action = {
    id: 'dreamDismount',
    title: '返回登乘点',
    x: 0,
    y: 0,
    z: 0,
    angle: 0,
    range: 2,
  }
  get riding() {
    return !!this.journey
  }
  get turning() {
    return !!this.turn
  }
  // Let the regular swept camera boom frame the vehicle too. The whale's
  // broadside and the turning wheel need more room than an avatar on foot.
  get cameraReach() {
    if (!this.journey) return undefined
    switch (this.journey.id) {
      case 'dreamWhale':
        return 12.81
      case 'dreamWheel':
        return 9.31
      case 'dreamSeed':
      case 'dreamLeaf':
        return 7.74
      case 'dreamTrain':
        return 6.92
      case 'dreamBoat':
      case 'dreamBubble':
        return 6.55
    }
  }
  get busy() {
    return this.riding || !!this.turn || this.folding > 0
  }
  get completed() {
    return this.progress.completed
  }
  save(): Progress {
    return { ...this.progress }
  }
  restore(data: unknown) {
    this.progress = readProgress(data)
    this.turn?.curl?.dispose()
    this.origin = this.journey = this.turn = undefined
    this.folding = this.lastLetter = this.lastEcho = 0
    if (this.cover) this.cover.open = Number(this.progress.taken)
    this.resetPaper()
    this.revision++
  }
  // A saved journal can arrive before or after its bookmark. Merge only
  // durable milestones from this reader, never their private lamp setting,
  // ride, page animation or exact return point. No progress is emitted.
  reconcile(g: Game) {
    const p = this.progress
    const saved = readProgress(g.passport.bookmark())
    if (
      (!saved.taken || p.taken) &&
      (!saved.folded || p.folded) &&
      saved.page <= p.page &&
      (!saved.star || p.star) &&
      (!saved.completed || p.completed)
    )
      return
    // Both inputs are validated prefixes of the same six milestones.
    this.progress = { ...saved, lamp: p.lamp }
    this.revision++
    if (!p.taken && this.cover) this.cover.open = 1
    if (!this.pages) return
    const { land, stage } = this.pages
    if (!p.star && saved.star) stage.star = true
    if (!p.folded && saved.folded && !this.folding) {
      stage.fold = 1
      unfoldPaper(land.blocks, true)
      // A delayed confirmation may arrive while the reader is standing
      // right on the flat letter. Move only if a new tread intersects them.
      if (g.zone === 'dream' && dreamChapter(g.pos.z) === 1 && !this.riding) {
        const { x, y, z } = g.pos
        if (!fitsHull(x, z, y, g.nearby(x, z), g.body, g.crouching)) this.clearLetter(g)
      }
    }
  }
  private clearLetter(g: Game) {
    this.warp(g, dreamPose(1, folds.x, 0, folds.start + 1.38, 0, 0.11))
  }
  // A later bookmark opens earlier pages even if an individual receipt was
  // lost. Send only the action just played, including on a reread. The
  // passport deduplicates it without crediting other inferred milestones.
  onProgress?: (mark: DreamMark) => void
  private remember(patch: Partial<Progress>) {
    this.progress = { ...this.progress, ...patch }
    this.revision++
  }
  // The level can load either before or after the local reader's profile.
  // Restore both colliders and artwork before a saved pose is tested, even
  // when the active camera is still in another district.
  bind(g: Game) {
    const town = g.districts.get('town')?.motion
    if (town && this.cover !== stageFor(town)) {
      this.cover = stageFor(town)
      this.cover.open = Number(this.progress.taken)
    }
    const book = g.districts.get('dream')?.motion
    if (!book) return
    const stage = stageFor(book)
    if (this.pages?.stage === stage && this.pages.land === g.land) return
    this.pages = { land: g.land, stage }
    this.resetPaper()
  }
  private resetPaper() {
    if (!this.pages) return
    const { land, stage } = this.pages
    unfoldPaper(land.blocks, this.progress.folded)
    stage.fold = Number(this.progress.folded)
    stage.lamp = this.progress.lamp
    stage.star = this.progress.star
    stage.ride = undefined
    stage.glow = stage.breeze = stage.phase = 0
  }
  title(id: string): string | undefined {
    const p = this.progress
    if (id === 'bayBook') return p.taken ? '打开《雪国立体书》' : '捡起《雪国立体书》'
    if (id === 'dreamFold' && p.folded) return '查看折好的信纸'
    if (id === 'dreamLight' && p.lamp) return '让灯边的星星歇一歇'
    if (id === 'dreamIndex2' && p.page < 2) return '寻找第二页'
    if (id === 'dreamIndex3' && p.page < 3) return '寻找第三页'
    if (id === 'dreamSea' && !p.star) return '寻找失落的星星'
    if (id === 'dreamWheel' && p.star) return '再坐一次星星摩天轮'
    return undefined
  }
  private warp(g: Game, a: DreamPose & Partial<Anchor>) {
    this.navigating = true
    try {
      g.teleport(a.x, a.z, a.yaw, a.pitch, a.y)
      if (a.heading !== undefined) g.heading = a.heading
      if (a.crouching) g.crouching = true
    } finally {
      this.navigating = false
    }
  }
  private safe(g: Game, a: Anchor) {
    const blocks = g.obstacles(g.nearby(a.x, a.z))
    const ground = support(a.x, a.z, a.y, heightAt(a.x, a.z), blocks, 0.002, g.body.radius)
    return Math.abs(ground - a.y) < 0.002 && fitsHull(a.x, a.z, a.y, blocks, g.body, a.crouching)
  }
  // Change readers on dry land. Returning to the original account restores
  // the page (or the boarding spot), never a suspended mid-air passenger.
  // These two local moves must not replay a travel event into either room.
  get boardingPoint() {
    return this.journey?.start
  }
  park(g: Game) {
    if (g.zone !== 'dream') return
    const origin = this.origin
    const { x, y, z } = g.pos
    const spot = this.journey?.start ?? {
      x,
      y,
      z,
      yaw: g.yaw,
      pitch: g.pitch,
      heading: g.heading,
      crouching: g.crouching,
    }
    this.beforeTeleport(g)
    this.returnToLibrary(g, false)
    return () => {
      this.origin = origin
      const page = dreamChapter(spot.z)
      this.warp(g, this.safe(g, spot) ? spot : dreamSpawns[page])
    }
  }
  private returnToLibrary(g: Game, announce = true) {
    const source = this.origin
    this.origin = undefined
    g.addDistrict('town')
    if (source && this.safe(g, source)) this.warp(g, source)
    else {
      // Debug entry, a new body shape or a recently placed prop may make
      // the old spot unsafe. Search around the real book before falling back.
      const book = g.land.actions.find((a) => a.id === 'bayBook')
      let landing: Anchor | undefined
      if (book)
        for (let i = 0; i < 16; i++) {
          const yaw = book.angle + (i * Math.PI) / 8
          const x = book.x + 1.37 * Math.sin(yaw),
            z = book.z + 1.37 * Math.cos(yaw)
          const y = support(x, z, book.y, heightAt(x, z), g.nearby(x, z), 0.002, g.body.radius)
          const candidate = { x, y, z, yaw, pitch: -0.15, heading: yaw + Math.PI, crouching: false }
          if (Math.abs(y - book.y) < 1.73 && this.safe(g, candidate)) {
            landing = candidate
            break
          }
        }
      if (landing) this.warp(g, landing)
      else this.warp(g, { x: 0, y: 0, z: 11.09, yaw: 0, pitch: -0.106 })
    }
    if (announce) g.session.note({ type: 'travel', zone: g.zone })
  }
  private announce(g: Game, to: DreamChapter | 0) {
    if (to) g.expeditionNotice(dreamNames[to], intro[to - 1])
    else
      g.expeditionNotice(
        this.completed ? '白鲸的礼物' : '红丝带书签',
        this.completed
          ? '梦醒了。下次走到开阔处，抬头看看白鲸。'
          : '书签留在这里，重读时可以从已打开的书页继续。'
      )
  }
  private land(g: Game, to: DreamChapter | 0) {
    if (!to) {
      this.returnToLibrary(g)
      return
    }
    g.addDistrict('dream')
    this.warp(g, dreamSpawns[to])
    this.bind(g)
    if (to > this.progress.page) this.remember({ page: to })
    if (to === 2 || to === 3) this.onProgress?.(`bookPage${to}`)
    g.session.note({ type: 'travel', zone: g.zone })
  }
  private open(g: Game, to: DreamChapter | 0) {
    g.halt()
    g.tripod.clear()
    if (g.reduced) {
      this.land(g, to)
      this.announce(g, to)
    } else this.turn = { to, phase: 0, arrived: false }
    return true
  }
  beforeTeleport(_g: Game) {
    if (this.navigating) return
    this.turn?.curl?.dispose()
    if (this.journey || this.folding) this.resetPaper()
    this.turn = this.journey = undefined
    this.folding = 0
  }
  exit(g: Game) {
    const opening = !!this.turn
    this.beforeTeleport(g)
    if (g.zone !== 'dream') return opening
    this.returnToLibrary(g)
    this.announce(g, 0)
    return true
  }
  // Returning to a bookmark never grants access to an unread chapter. Keep
  // the same safe landing rules as the book on the table in the library.
  readFromPack(g: Game) {
    if (!this.progress.taken || this.busy || g.away || g.seated || g.rides.active || !g.grounded) return false
    if (g.zone === 'dream') return this.open(g, 0)
    this.origin = anchor(g)
    return this.open(g, this.progress.page)
  }
  act(g: Game, id: string) {
    if (id === 'dreamDismount' && this.riding) {
      this.finishRide(g, true)
      return true
    }
    if (this.busy || g.away || g.seated) return false
    const tell = (title: string, detail: string) => {
      g.expeditionNotice(title, detail)
      return true
    }
    const p = this.progress
    if (id === 'bayBook') {
      const book = g.land.actions.find((a) => a.id === 'bayBook')
      if (g.zone !== 'town' || !book || !withinReach(book, g.pos)) return false
      this.bind(g)
      this.onProgress?.('bookTaken')
      if (!p.taken) {
        this.remember({ taken: true })
        return tell('拾到《雪国立体书》', '立体书已放进背包。再打开一次，沿着红丝带走进书里。')
      }
      this.origin = anchor(g)
      return this.open(g, 1)
    }
    if (g.zone !== 'dream') return false
    const action = dreamLocations.find((a) => a.id === id)
    if (!action || action.chapter !== dreamChapter(g.pos.z) || !withinReach({ ...action, angle: 0 }, g.pos))
      return false
    this.bind(g)
    const stage = stageFor(g.motion)
    if (id.startsWith('dreamHome')) return this.open(g, 0)
    if (id === 'dreamBack1') return this.open(g, 1)
    if (id === 'dreamBack2') return this.open(g, 2)
    if (id === 'dreamIndex2') return p.page >= 2 ? this.open(g, 2) : tell('没翻过的书页', intro[0])
    if (id === 'dreamIndex3')
      return p.page >= 3 ? this.open(g, 3) : tell('没翻过的书页', p.page === 1 ? intro[0] : intro[1])
    if (id === 'dreamFold') {
      if (p.folded) this.onProgress?.('paperStairs')
      else {
        // Do not unfold a solid tread through the reader, even if they
        // triggered the letter while standing in the middle of the paper.
        if (g.pos.z < dreamZ[1] + folds.start + g.body.radius) {
          this.clearLetter(g)
        }
        g.halt()
        this.folding = g.reduced ? 1 : 0.0001
      }
      return tell('折信成梯', '从信纸走上书桌。向右过铅笔桥，粉色毛线通往窗台。')
    }
    if (id === 'dreamWindow') {
      return p.folded ? this.open(g, 2) : tell('空白的一页', '先去地毯上折起那封信。')
    }
    if (id === 'dreamLight') {
      stage.lamp = !p.lamp
      this.remember({ lamp: stage.lamp })
      return tell('星星夜灯', stage.lamp ? '几颗星星从灯罩后面飞了出来。' : '灯还亮着，星星安静地睡着了。')
    }
    if (id === 'dreamWind') {
      stage.breeze = 14
      return tell('西风来信', '风从这头吹到那头，把树梢的种子吹上了天空。')
    }
    if (id === 'dreamNest')
      return tell(
        '云端信箱',
        [
          '寄给明年的你。下雪时，记得给小树留一颗星星。',
          '这里的风一吹，叶子就会变成小船。上树后可以坐它飞回家。',
          '摩天轮旁有扇星星门，点亮树顶，就能听到下一页的海浪。',
        ][this.lastLetter++ % 3]
      )
    if (id === 'dreamSea')
      return p.star ? this.open(g, 3) : tell('星星门', '先到旁边的摩天轮，帮小树把星星举到天上。')
    if (id === 'dreamJelly') {
      stage.glow = 18
      return tell('水母提灯', '它们沿着海流，照亮了白鲸停靠的云码头。')
    }
    if (id === 'dreamEcho')
      return tell(
        '海螺里的回声',
        [
          '听，鲸鱼在天上换气。海浪每年都会把小镇的钟声带过来。',
          '等你回到书屋，别忘了抬头看看。鲸鱼也会去看你。',
        ][this.lastEcho++ % 2]
      )
    if (isDreamRide(id)) {
      g.tripod.clear()
      g.emote = undefined
      g.halt()
      const start = anchor(g)
      this.journey = { id, phase: 0, start }
      stage.ride = id
      stage.phase = 0
      this.follow(g, id, 0, true)
      return tell(
        action.title,
        id === 'dreamWheel' && !g.reduced
          ? '升到树顶时，天地会翻转。跳跃或互动可返回。'
          : id === 'dreamWhale'
            ? '绕过倒悬的小镇就回到出发地。跳跃或互动可返回码头。'
            : '转动视角看风景，跳跃或互动可提前返回。'
      )
    }
    return false
  }
  private follow(g: Game, id: DreamRide, u: number, initial = false) {
    const ride = dreamRides[id],
      at = ride.at(u)
    const diff = at.heading - g.heading
    if (initial) {
      g.yaw = at.heading - Math.PI - (id === 'dreamWhale' && !g.first ? 1.29 : 0)
      g.pitch = id === 'dreamWhale' && !g.first ? -0.234 : -0.156
    } else if (!g.reduced) g.yaw += Math.atan2(Math.sin(diff), Math.cos(diff))
    g.heading = at.heading
    g.pos.set(at.x + dreamX, at.y, at.z + dreamZ[ride.page])
    g.vy = g.speed = g.jumpBuffer = g.grace = g.crouchBlend = 0
    g.grounded = g.crouching = false
  }
  private finishRide(g: Game, cancelled = false) {
    if (!this.journey) return
    const { id, start } = this.journey
    const stage = stageFor(g.motion)
    stage.ride = undefined
    stage.phase = 0
    this.journey = undefined
    this.warp(g, cancelled ? start : dreamRides[id].stop)
    if (cancelled) {
      stage.star = this.progress.star
      return
    }
    if (id === 'dreamWheel') {
      stage.star = true
      if (!this.progress.star) this.remember({ star: true })
      this.onProgress?.('treeStar')
      g.expeditionNotice('星树亮了', '从摩天轮旁的星星门翻到最后一页。')
    } else if (id === 'dreamWhale') {
      if (!this.progress.completed) this.remember({ completed: true })
      this.onProgress?.('whaleHome')
      this.open(g, 0)
    }
  }
  step(g: Game, input: Controls, dt: number) {
    if (g.zone === 'town') {
      if (!this.cover) this.bind(g)
      const stage = stageFor(g.motion)
      stage.open = !this.progress.taken ? 0 : g.reduced ? 1 : Math.min(1, stage.open + dt / 0.86)
    }
    const turn = this.turn
    if (turn) {
      turn.phase += dt / 1.98
      if (!turn.arrived && turn.phase >= 0.46) {
        turn.arrived = true
        this.land(g, turn.to)
      }
      if (turn.phase >= 1) {
        turn.curl?.dispose()
        this.turn = undefined
        this.announce(g, turn.to)
      }
      return true
    }
    if (g.zone !== 'dream') {
      if (this.journey || this.folding) this.beforeTeleport(g)
      return false
    }
    if (!this.pages) this.bind(g)
    const stage = stageFor(g.motion)
    stage.breeze = Math.max(0, stage.breeze - dt)
    stage.glow = Math.max(0, stage.glow - dt)
    if (this.folding) {
      this.folding += dt / 1.1
      stage.fold = ease(this.folding)
      if (this.folding >= 1) {
        this.folding = 0
        unfoldPaper(g.land.blocks, true)
        if (!this.progress.folded) this.remember({ folded: true })
        this.onProgress?.('paperStairs')
      }
      return true
    }
    const trip = this.journey
    if (!trip) return false
    if (input.jump) {
      this.finishRide(g, true)
      return true
    }
    trip.phase = Math.min(1, trip.phase + dt / dreamRides[trip.id].seconds)
    stage.phase = trip.phase
    if (trip.id === 'dreamWheel' && trip.phase >= 0.5) stage.star = true
    if (trip.phase >= 1) this.finishRide(g)
    else this.follow(g, trip.id, trip.phase)
    return true
  }
  present(g: Game) {
    const trip = this.journey
    if (trip?.id === 'dreamWheel' && !g.reduced) {
      const roll = ease((trip.phase - 0.14) / 0.32) + ease((trip.phase - 0.54) / 0.32)
      g.camera.rotateZ(Math.PI * roll)
    }
    if (trip?.id === 'dreamWhale' && !g.eyeMode && !g.selfie && !g.reduced) {
      // Keep the whale in frame while still following the reader's look.
      const lift = ease(trip.phase * 11) * ease((1 - trip.phase) * 11)
      g.camera.rotateX(-0.122 * lift)
    }
    if (this.turn && !g.reduced && typeof document !== 'undefined') {
      this.turn.curl ??= new DreamCurl(g, this.turn.to)
      this.turn.curl.show(this.turn.phase)
    }
    const show = this.completed && !this.turn && !g.away && g.zone !== 'dream'
    if (show && !this.visit) this.visit = new WhaleVisit(g)
    this.visit?.update(g, show)
  }
}
