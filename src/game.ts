import type { Clip } from './core/emotes.ts'
import { EffectLoad } from './core/effect-load.ts'
import { StarTrail, Stargazing } from './core/trials.ts'
import { Play } from './play.ts'
import { Rides, isRide, type RidePose } from './rides.ts'
import { ridgeArea } from './ridge-layout.ts'
import { bindRides } from './ridge.ts'
import { bayLandmarks } from './bay-plan.ts'
import { dreamNames, dreamChapter } from './dream-layout.ts'
import { DreamBook } from './dream-play.ts'
import { Gala } from './gala.ts'
import { Passport } from './core/passport.ts'
import { Trinkets } from './trinkets.ts'
import { Charms } from './charms.ts'
import { FableFireworks } from './fable-fireworks.ts'
import type { Fable } from './core/fable.ts'
import { valleyName } from './valley-plan.ts'
import { roofAt } from './shelter.ts'
import { tideName } from './tide-plan.ts'
import { skyName, skyRescue, onSky } from './sky-plan.ts'
import { grids } from './probes.ts'
import { Session } from './core/session.ts'
import { districtIndex } from './core/catalog.ts'
import { movePlayer, shouldStand, type PrepareMovement, type Controls } from './core/movement.ts'
export { neutral, type Controls } from './core/movement.ts'
import { nearestAction, seatHeading, resting } from './core/seats.ts'
import { maxTextureSize } from './probes.ts'
import * as T from 'three'
import { Build, type Action, detailAt, type Chunk } from './blocks.ts'
import { connect, construct } from './world.ts'
import type { Motion } from './district.ts'
import type { Uniforms } from './lighting.ts'
import type { PackResult, PackSource } from './packs.ts'
import type { Screen } from './cinema.ts'
import { Sunlight } from './shadows.ts'
import { galleryReach, night, stream } from './night.ts'
import { Wonders } from './wonders.ts'
import { Tripod } from './tripod.ts'
import { Toys } from './toys.ts'
import { Details } from './effects.ts'
import { Meadow } from './meadow.ts'
import { arrival } from './wild.ts'
import { hearth } from './camp.ts'
import { pieces } from './bell.ts'
import { shopAt } from './surfaces.ts'
import { Backpack, isLauncher, type Lantern } from './inventory.ts'
import {
  bodyFor,
  sameForm,
  standardBody,
  eyeHeight,
  seatOffset,
  type AvatarModel,
  type Form,
} from './avatar-models.ts'
import { sameState, type WardrobeState } from './closet.ts'
import { player, residents } from './actors.ts'
import {
  festivalFrame,
  clamp,
  smooth,
  move,
  CollisionGrid,
  ceiling,
  fitsHull,
  LOFT,
  THIRD,
  HOUSE_Z,
  CINEMA,
  inPlaza,
  FLOOR,
  TOWER,
  support,
  inHouse,
  cameraLimit,
  type Zone,
  zones,
  beijing,
  TestClock,
  origins,
  globalPoint,
  zoneAt,
  heightAt,
  landZones,
  onMap,
} from './rules.ts'

export class Game {
  readonly rides = new Rides()
  readonly dreamBook = new DreamBook()
  readonly gala = new Gala()
  readonly passport = new Passport()
  readonly trinkets: Trinkets
  readonly charms: Charms
  private ownFable?: FableFireworks
  private guestFable?: FableFireworks
  fableNotice: (text: string) => void = () => {}
  private get fables() {
    return (this.ownFable ??= new FableFireworks(this.scene, this.u))
  }
  lightFable(id: string) {
    if (!this.passport.collected.has(id)) return
    const plan = this.fables.plan(this, id)
    if (typeof plan === 'string') this.fableNotice(plan)
    else if (!this.session.dispatch(plan)) this.fableNotice('等上一朵烟花升空再试试')
  }
  showFable(plan: Fable, self: boolean, age: number) {
    if (this.away || this.zone === 'dream' || age >= 5.12) return
    if (self) {
      const msg = this.fables.replay(this, plan, age)
      if (msg) this.fableNotice(msg)
    } else if (!this.indoors && Math.hypot(plan.center.x - this.pos.x, plan.center.z - this.pos.z) < 68) {
      this.guestFable ??= new FableFireworks(this.scene, this.u)
      this.guestFable.replay(this, plan, age)
    }
  }
  clearKeepsakes() {
    this.gala?.close()
    this.charms?.clear()
    this.ownFable?.clear()
    this.guestFable?.clear()
  }
  useSouvenir: () => void = () => {}
  celebrationAge = Infinity
  private readonly pages: T.Group[] = []
  expeditionNotice: (title: string, detail: string) => void = () => {}
  readonly session: Session
  readonly trail = new StarTrail()
  readonly focus = new Stargazing()
  readonly play: Play
  renderer: T.WebGLRenderer
  sunlight = new Sunlight()
  camera = new T.PerspectiveCamera(53.5, 1, 0.047, 165)
  scene = new T.Scene()
  details = new Details(this.scene)
  toys: Toys
  tripod: Tripod
  wonders = new Wonders()
  private trialCrown = false
  private sparkHand: Backpack['hand'] = null
  ignite() {
    this.sparkHand = this.pack.hand
    this.spark = 16
  }
  land = new Build()
  private grid = new CollisionGrid()
  // Nearby characters and projectiles use the same spatial index. Unloaded
  // regions are appended lazily, with no world-sized copy per simulation step.
  nearby(x: number, z: number) {
    return this.away ? this.build.blocks : this.grid.near(this.land.blocks, x, z)
  }
  obstacles(fixed = this.build.blocks) {
    return this.toys.blocks.length || this.tripod.placed || (!this.away && this.tripod.otherBlocks.length)
      ? fixed.concat(this.toys.blocks, this.tripod.blocks, this.away ? [] : this.tripod.otherBlocks)
      : fixed
  }
  field?: Meadow
  away = false
  sharedMeadow = false
  get privateMeadow() {
    return this.away && !this.sharedMeadow
  }
  trialVisit = false
  seed = 2027
  pieces = new Set<string>()
  get ready() {
    return pieces.every((p) => this.pieces.has(p.id))
  }
  get build() {
    return this.away ? this.field!.build : this.land
  }
  get worldX() {
    return this.pos.x + (this.away ? this.field!.ox : 0)
  }
  get worldZ() {
    return this.pos.z + (this.away ? this.field!.oz : 0)
  }
  private returnPoint = { x: 0, y: 0, z: 11.09, yaw: 0, pitch: -0.106, heading: Math.PI }
  private effectLoad = new EffectLoad()
  fps = 0
  particles = 'auto'
  get effectLevel() {
    if (this.particles === 'low') return 2
    if (this.particles === 'medium') return 1
    if (this.particles === 'high' || this.takingPhoto) return 0
    return this.effectLoad.level
  }
  get lightEffects() {
    return (this.particles === 'auto' && this.lightMode) || this.effectLevel === 2
  }
  get lightMode() {
    return this.quality === 'low' || (this.compact && this.quality === 'auto')
  }
  clock = new TestClock()
  districts = new Map<Zone, { scene: T.Scene; u: Uniforms; motion: Motion; detail: Chunk[] }>()
  get zone(): Zone {
    return this.away ? 'meadow' : zoneAt(this.pos.x, this.pos.z)
  }
  hero!: ReturnType<typeof player>
  residents?: ReturnType<typeof residents>
  screens!: (Screen | null)[]
  effects!: ReturnType<typeof night>
  get motion() {
    return this.away ? this.field!.motion : this.districts.get(this.zone)!.motion
  }
  u!: Uniforms
  clockView = beijing(Date.now())
  sources = new Map<Zone, PackSource>()
  get worldLoaded() {
    return this.sources.size === landZones.length + 1
  }
  get source() {
    return this.sources.get(this.zone) ?? '载入中'
  }
  private actorUniforms!: Uniforms
  private actorLightRegion: Zone = 'garden'
  compact = false
  hideActor = false
  takingPhoto = false
  photoZoom = 1
  selfie = false
  get eyeMode() {
    return this.first && !this.selfie
  }
  bouquet = false
  pack = new Backpack()
  get wardrobe() {
    return this.pack.wardrobe
  }
  get body(): AvatarModel {
    return this.pack?.wardrobe?.body ?? standardBody
  }
  get nearView() {
    return 1.463 * this.body.width
  }

  modelProblem(form: Form, shape = bodyFor(form)) {
    if (sameForm(form, this.wardrobe.state.form)) return ''
    if (this.rides?.active) return '下车后再调整体型吧'
    const blocks = this.obstacles()
    const { x, y, z } = this.seated ? this.standAt : this.pos
    if (!fitsHull(x, z, y, blocks, shape, !this.seated && this.crouching))
      return this.seated ? '起身的位置太窄，请先到开阔处换模型' : '这里空间不足，请到开阔处换模型'
    // A smaller footprint may lose its footing at the very edge of a ledge.
    if (this.grounded && support(x, z, y, this.terrain(x, z), blocks, 0.002, shape.radius) < y - 0.02)
      return '脚下没有足够的支撑，请离开边缘再试'
    if (this.seated && !resting(this.seated.id)) {
      const base = this.seated.y - seatOffset(shape)
      const cap = ceiling(this.pos.x, this.pos.z, base + shape.shoulder, blocks, shape.radius)
      if (base + shape.height > cap + 0.0001) return '座位上方空间不足，请先起身'
    }
    if (this.away) {
      const a = this.returnPoint
      const ground = support(a.x, a.z, a.y, heightAt(a.x, a.z), this.land.blocks, 0.002, shape.radius)
      if (Math.abs(a.y - ground) > 0.02 || !fitsHull(a.x, a.z, a.y, this.land.blocks, shape, true))
        return '这个模型无法安全返回出发点，请回到小镇后再换'
    }
    return ''
  }
  tryDress(next: WardrobeState, confirmed = false) {
    const reason = this.modelProblem(next.form)
    if (reason) return reason
    const resize = !sameForm(next.form, this.wardrobe.state.form)
    if (sameState(this.wardrobe.state, next)) return ''
    if (!this.wardrobe.commit(next, confirmed)) return '暂时无法穿戴这件装扮'
    if (resize && this.seated) this.pos.y = this.renderedY = this.seated.y - seatOffset(this.body)
    return ''
  }
  lamp = false
  lampStyle: Lantern = 'lantern'
  punch = 0
  swing() {
    if (this.punch > 0.201) return false
    return this.session.dispatch({ type: 'gesture', kind: 'swing' }, this.privateMeadow)
  }
  animateSwing() {
    this.emote = undefined
    this.punch = 0.383
    if (!this.seated) this.heading = this.yaw + Math.PI
    return true
  }
  // Correct a local simulation error without restarting the scene or
  // destroying active projectiles, the tripod or the player's view.
  acceptsPose(p: import('./core/events.ts').Pose, body = this.body) {
    const { x, y, z, crouching, grounded } = p
    if (this.privateMeadow || (!this.away && !onMap(x, z)) || Math.abs(y) > 200) return false
    if (!this.away) this.addDistrict(zoneAt(x, z))
    const blocks = this.obstacles(this.nearby(x, z))
    const base = support(x, z, y, this.terrain(x, z), blocks, 0.002, body.radius)
    if (
      y < base - 0.002 ||
      (grounded && Math.abs(y - base) > 0.025) ||
      !fitsHull(x, z, y, blocks, body, crouching)
    )
      return false
    return true
  }
  correctPose(p: import('./core/events.ts').Pose) {
    if (this.seated || !this.acceptsPose(p)) return false
    const { x, y, z, crouching, grounded } = p
    const far = (this.pos.x - x) ** 2 + (this.pos.y - y) ** 2 + (this.pos.z - z) ** 2 > 4
    if (far) {
      this.halt()
      this.renderedY = y
      this.play.resetTrials()
    }
    this.pos.set(x, y, z)
    this.grounded = grounded
    this.crouching = crouching
    if (grounded || far) this.vy = 0
    this.heading = p.yaw + Math.PI
    this.hero.root.rotation.y = this.heading
    if (this.first && !this.selfie) this.yaw = p.yaw
    return true
  }
  // Coordinate jumps default to the street or deck above a submerged
  // floor. Visits to cellars and higher galleries provide a level.
  private landing(x: number, z: number) {
    const ground = heightAt(x, z)
    if (ground >= 0) return ground
    return support(x, z, 0, ground, this.nearby(x, z), 0.226, this.body.radius)
  }
  canStand(x: number, z: number) {
    if (this.away)
      return Math.abs(x) < Number.MAX_SAFE_INTEGER / 32 && Math.abs(z) < Number.MAX_SAFE_INTEGER / 32
    if (!onMap(x, z)) return false
    this.addDistrict(zoneAt(x, z))
    const pp = { x, z }
    move(pp, 0, 0, this.landing(x, z), this.build.blocks, this.body.height, 0.102, this.body.radius)
    return Math.hypot(x - pp.x, z - pp.z) < 0.02
  }
  get wreath() {
    return this.trialVisit ? this.trialCrown : !!this.pack?.wardrobe?.look.crown
  }
  toggleCrown(applied?: () => void) {
    if (!this.trialVisit) return this.wardrobe.toggle('crown', applied)
    this.trialCrown = !this.trialCrown
    applied?.()
    return true
  }
  pos = new T.Vector3(0, 0, 11.09)
  yaw = 0
  pitch = -0.106
  distance = 5.17
  first = false
  seated: Action | null = null
  standAt = new T.Vector3()
  speed = 0
  velocity = new T.Vector2()
  jumpBuffer = 0
  grace = 0
  vy = 0
  grounded = true
  crouching = false
  crouchBlend = 0
  terrain = (x: number, z: number) => (this.away ? this.field!.floor(x, z) : heightAt(x, z))
  time = 0
  pet = 0
  spark = 0
  emote?: Clip
  wave = 0
  balloon = -1
  reduced = false
  quality = 'auto'
  ratio = 1
  private elapsed = 0
  private samples = 0
  private longFrames = 0
  heading = Math.PI
  private aim = new T.Vector3()
  private shoulder = 0
  private renderedY = 0
  private lastView = false
  private watchAction = ''
  constructor(canvas: HTMLCanvasElement, initial?: PackResult, session = new Session()) {
    this.session = session

    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.scene.background = new T.Color(0x101e50)
    this.scene.add(this.camera)
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    this.compact =
      gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) < maxTextureSize ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4

    this.addDistrict('garden', initial)
    this.effects = night(this.scene, this.u)
    this.actorUniforms = { ...this.u }
    this.toys = new Toys(this.scene, this.actorUniforms)
    this.trinkets = new Trinkets(this.scene, this.actorUniforms)
    this.charms = new Charms(this.scene, this.actorUniforms)
    this.passport.onRecord = (id) => this.session.note({ type: 'collection', category: 'journey', id })
    this.dreamBook.onProgress = (id) => {
      if (this.passport.collect(id)) this.pack.syncJourney(this.passport)
    }
    this.play = new Play(this)
    this.play.catalog.add(districtIndex('garden', this.land.actions, this.land.blocks))
    this.tripod = new Tripod(this.scene, this.actorUniforms)
    this.hero = player(this.scene, this.camera, this.actorUniforms)
    this.resize()
  }
  addDistrict(zone: Zone, pack?: PackResult) {
    if (this.sources.has(zone)) return
    const { scene, build, screens, motion } = construct(zone, !!pack?.data, this.session.scenes[zone])
    if (pack?.data) build.bricks = pack.data.bricks
    this.sources.set(zone, pack?.source ?? '本地生成')
    if (zone === 'meadow') {
      this.field = new Meadow(this.u, build.bricks, this.seed, this.session.scenes.meadow)
      this.scene.add(this.field.scene)
      this.session.note({ type: 'district', zone })
      return
    }
    const textureLimit = this.renderer.capabilities.maxTextureSize
    const u = build.finish(scene, zone, pack?.data?.baked, this.compact, textureLimit)
    const o = origins[zone]
    u.uOrigin.value.set(o.x, o.z, o.d)
    scene.position.set(o.x, 0, o.z)
    if (o.d === -1) scene.rotation.y = Math.PI
    scene.updateMatrixWorld()
    this.scene.add(scene)
    if (zone === 'town') motion.state.trail = this.trail
    if (zone === 'ridge' || zone === 'hill' || zone === 'tide') bindRides(motion, this.rides, this.hero?.root)
    motion.pieces = this.pieces
    motion.state.collected = this.passport.collected
    motion.init(u)
    if (zone === 'dream') {
      // Group after all static and animated meshes exist. Scene-owned sky
      // effects stay global, and retain control of their own visibility.
      for (const child of [...scene.children]) {
        const z = child.userData.pageZ ?? child.position.z
        if (z < 140) continue
        const i = dreamChapter(z) - 1
        const group = (this.pages[i] ??= new T.Group())
        group.add(child)
      }
      for (const group of this.pages) if (group) scene.add(group)
    }
    if (zone === 'garden') {
      this.u = u
      this.screens = screens
      this.residents = residents(scene, u)
    } else {
      u.uTime = this.u.uTime
      u.uFlash = this.u.uFlash
      u.uSea = this.u.uSea
      u.uDim = this.u.uDim
      u.uWand = this.u.uWand
      u.uLantern = this.u.uLantern
      u.uHero = this.u.uHero
      u.uHeroSize = this.u.uHeroSize
      u.uDay = this.u.uDay
      u.uHour = this.u.uHour
      u.uDusk = this.u.uDusk
      u.uQuality = this.u.uQuality
      u.uDepth = this.u.uDepth
      u.uShadowMatrix = this.u.uShadowMatrix
      u.uSun = this.u.uSun
      if (zone === 'courage') stream(scene, u, 'courage')
    }
    const actionStart = this.land.actions.length,
      boxStart = this.land.blocks.length
    connect(this.land, zone, build)
    if (zone !== 'garden')
      this.play.catalog.add(
        districtIndex(zone, this.land.actions.slice(actionStart), this.land.blocks.slice(boxStart))
      )
    this.districts.set(zone, { scene, u, motion, detail: build.detail })
    if (zone === 'dream' || zone === 'town') this.dreamBook.bind(this)
    this.session.note({ type: 'district', zone })
  }
  go(zone: Zone, x = 0, z = zone === 'garden' ? 11.09 : 12.171, yaw = 0, pitch = -0.106, level?: number) {
    if (zone === 'meadow') {
      if (this.away) this.camp()
      else this.travel(true)
      return
    }
    if (this.away) this.travel()
    this.addDistrict(zone)
    const g = globalPoint(zone, x, z)
    this.teleport(g.x, g.z, yaw + (origins[zone].d === -1 ? Math.PI : 0), pitch, level)
  }
  resize() {
    const w = innerWidth,
      h = innerHeight
    this.camera.aspect = w / h
    this.camera.fov =
      (this.eyeMode ? 8 : 0) +
      Math.min(79, Math.max(51, (2 * Math.atan(0.886 / Math.min(1.86, w / h)) * 180) / Math.PI))
    this.camera.updateProjectionMatrix()
    const factor = this.quality === 'high' ? 1.5 : this.quality === 'low' ? 0.74 : this.ratio
    const budget = this.quality === 'high' ? 4e6 : this.quality === 'low' ? 8.3e5 : 2.18e6
    const ratio = Math.min(devicePixelRatio * Math.min(factor, 1), factor, Math.sqrt(budget / (w * h)))
    const canvas = this.renderer.domElement
    if (
      this.renderer.getPixelRatio() !== ratio ||
      canvas.width !== Math.floor(w * ratio) ||
      canvas.height !== Math.floor(h * ratio)
    )
      this.renderer.setDrawingBufferSize(w, h, ratio)
    this.u.uQuality.value = this.quality === 'low' ? 0 : 1
  }
  adapt(delta: number) {
    this.effectLoad.sample(this.time < 1.3 || this.takingPhoto ? 0 : delta, this.particles === 'auto')
    if (this.quality !== 'auto' || delta > 0.24 || delta <= 0 || this.time < 1.3) return
    this.elapsed += delta
    if (delta > 0.043) this.longFrames++
    if (++this.samples >= 80) {
      const fps = this.samples / this.elapsed,
        old = this.ratio
      // Steady 30 Hz is common in battery saver and remote displays.
      if (fps < 27 || this.longFrames > 13) this.ratio = Math.max(0.63, this.ratio - 0.127)
      else if (!this.effectLoad.level && (fps > 54 || (fps > 29 && this.longFrames < 2 && this.ratio < 0.98)))
        this.ratio = Math.min(1.25, this.ratio + 0.065)
      if (Math.abs(old - this.ratio) > 0.01) this.resize()
      this.elapsed = this.samples = this.longFrames = 0
    }
  }
  halt() {
    this.velocity.set(0, 0)
    this.speed = 0
    this.jumpBuffer = 0
  }
  stand() {
    if (!this.seated) return
    this.session.dispatch({ type: 'rise' }, this.privateMeadow)
    if (this.seated) this.leaveSeat()
  }
  leaveSeat() {
    if (!this.seated) return
    const dock = this.rides?.stop()
    if (dock) {
      this.pos.set(dock.x, dock.y, dock.z)
      this.renderedY = dock.y
      this.halt()
      this.vy = 0
      this.grounded = true
    } else this.pos.copy(this.standAt)
    this.seated = null
  }
  private followRide(p: RidePose, board = false) {
    const old = this.heading
    this.heading = p.heading
    this.pos.set(p.x, p.y - seatOffset(this.body), p.z)
    this.renderedY = this.pos.y
    if (board) {
      this.yaw = p.heading - Math.PI
      this.pitch = clamp(p.pitch, -0.78, 0.65)
    } else if (this.rides.active !== 'ridgeBumper' && !this.reduced) {
      // Follow bends without overwriting the passenger's free look.
      this.yaw += Math.atan2(Math.sin(p.heading - old), Math.cos(p.heading - old))
    }
  }
  sit(action: Action) {
    this.standAt.copy(this.pos)
    this.emote = undefined
    this.seated = action
    this.pos.set(action.x, action.y - seatOffset(this.body), action.z)
    this.vy = this.speed = 0
    this.grounded = true
    this.crouching = false
    this.velocity.set(0, 0)
    if (isRide(action.id)) {
      this.tripod.clear()
      this.rides.clock = this.session.time / 1000
      const slot = 'key' in action ? Number(String(action.key).split('/').pop()) : 0
      if (this.rides.start(action.id, slot) && this.rides.current) this.followRide(this.rides.current, true)
      return
    }
    this.heading = seatHeading(action)
    if (resting(action.id)) {
      this.yaw = action.angle
      this.pitch = this.eyeMode ? 0.183 : action.id === 'benchTent' ? -0.33 : -0.65
    }
    if (action.id.startsWith('seat')) {
      this.yaw = action.angle
      this.pitch = this.first
        ? Math.atan2(
            2.89 - (action.y + eyeHeight(this.body, 0) - seatOffset(this.body)),
            Math.hypot(action.x - CINEMA.x, action.z - CINEMA.z)
          )
        : 0.097
    }
  }
  travel(trial = false) {
    if (!this.away && this.zone === 'dream') return false
    if (!this.away && !trial && !this.ready) return false
    this.stand()
    this.addDistrict('meadow')
    const field = this.field!
    this.wonders?.clear(true)
    if (!this.away) {
      const { x, y, z } = this.pos
      this.returnPoint = {
        x,
        // Preserve the supporting surface, including a low step or crate.
        // A jump in progress resumes with both feet safely on that surface.
        y: support(x, z, y, heightAt(x, z), this.land.blocks, 0.002, this.body.radius),
        z,
        yaw: this.yaw,
        pitch: this.pitch,
        heading: this.heading,
      }
      if (trial) this.trialCrown = this.wreath
      this.trialVisit = trial
      this.away = true
      this.camp()
    } else {
      this.away = false
      this.trialCrown = false
      this.trialVisit = false
      field.clear()
      const { x, y, z, yaw, pitch, heading } = this.returnPoint
      this.teleport(x, z, yaw, pitch)
      this.pos.y = this.renderedY = y
      this.heading = heading
    }
    this.u.uMeadow.value = Number(this.away)
    field.scene.visible = this.away
    this.session?.note({ type: 'travel', zone: this.zone })
    this.wave = 0.644
    return true
  }
  camp() {
    if (this.away) this.teleport(arrival.x, arrival.z, 0, -0.105)
  }
  home() {
    if (this.zone === 'dream') {
      this.dreamBook.exit(this)
      return
    }
    this.go('garden')
    this.session.note({ type: 'respawn', zone: this.zone })
  }
  teleport(x: number, z: number, yaw = 0, pitch = -0.106, level?: number) {
    this.dreamBook?.beforeTeleport(this)
    this.stand()
    this.emote = undefined
    this.play?.resetTrials()
    this.details?.clear()
    this.clearKeepsakes?.()
    this.toys?.clear()
    this.tripod?.clear()
    this.takingPhoto = false
    this.wonders?.clear()
    const y =
      level ?? (this.away ? this.field!.floor(x - this.field!.ox, z - this.field!.oz) : this.landing(x, z))
    this.pos.set(x, y, z)
    if (this.away) {
      const f = this.field!
      this.pos.x -= f.ox
      this.pos.z -= f.oz
      f.stream(this.pos, this.lightMode)
      const landing = () =>
        support(
          this.pos.x,
          this.pos.z,
          y,
          f.floor(this.pos.x, this.pos.z),
          this.build.blocks,
          0.226,
          this.body.radius
        )
      this.pos.y = landing()
      move(this.pos, 0, 0, this.pos.y, this.build.blocks, this.body.height, 0.002, this.body.radius)
      this.pos.y = landing()
    }
    this.yaw = yaw
    this.pitch = pitch
    this.heading = yaw + Math.PI
    this.distance = (5.17 * this.body.height) / standardBody.height
    this.renderedY = this.pos.y
    this.vy = this.speed = 0
    this.grounded = true
    this.jumpBuffer = this.grace = 0
    this.crouching = false
    this.crouchBlend = 0
    this.velocity.set(0, 0)
  }
  get indoors() {
    if (this.away || this.zone === 'dream') return false
    const { x, y, z } = this.pos
    return y < -0.35 || (this.zone === 'garden' && inHouse(x, z) && y < 17) || roofAt(x, z) > y + 1.8
  }
  get location() {
    const { x, z } = this.pos
    if (this.away && Math.hypot(this.worldX - hearth.x, this.worldZ - hearth.z) < 7.87) return '花海营地'
    if (this.zone === 'town' && Math.abs(x) < 5.7 && Math.abs(z - origins.town.z + TOWER.z) < 5.7)
      return this.pos.y > TOWER.deck - 0.33 ? '钟楼观景台' : '迎新钟楼'
    if (this.zone === 'town')
      return (
        shopAt(-x, origins.town.z - z)?.[4] ??
        bayLandmarks.find(([, a, b]) => Math.hypot(x - a, z - b) < 11)?.[0] ??
        zones.town
      )
    if (this.zone === 'ridge') return ridgeArea(x, this.pos.y, z)
    if (this.rides?.active === 'skyShip') return '云帆巡航'
    if (this.zone === 'tide') return skyName(x, this.pos.y, z) ?? tideName(x, this.pos.y, z)
    if (this.zone === 'dream') return dreamNames[dreamChapter(z)]
    const valley = !this.away && valleyName(x, this.pos.y, z)
    if (valley) return valley
    if (this.zone !== 'garden') return zones[this.zone]
    if (inHouse(x, z) && this.indoors) {
      if (this.pos.y >= FLOOR + THIRD - 0.3) return '小屋三楼'
      return this.pos.y >= FLOOR + LOFT - 0.3 ? '小屋二楼' : '晚安小屋'
    }
    if (inPlaza(x, z)) return '团圆合照广场'
    if (z < HOUSE_Z + 4 && z > HOUSE_Z && Math.abs(x) < 7.8) return '小屋门廊'
    if (x > 5 && z > -8.71 && z < 3.4 && heightAt(x, z) > 0) return '露天放映场'
    if (x > 14.3) return '星光小溪'
    if (x < -6.2 && Math.abs(z) < 4.9) return '气球小摊'
    if (Math.hypot(x, z - 1) < 5.6) return '爱心广场'
    return '初雪花园'
  }
  near() {
    if (this.seated) return this.seated
    if (this.dreamBook?.riding) return this.dreamBook.dismountAction
    if (this.dreamBook?.busy) return
    const { x, z } = this.pos
    const found = nearestAction(
      this.build.actions,
      { x, y: this.pos.y ?? heightAt(x, z), z },
      this.yaw,
      this.away,
      this.pieces,
      this.watchAction,
      this.play?.hideStation
    )
    this.watchAction = found?.id ?? ''
    return found
  }
  get facing() {
    return this.hero.root.rotation.y
  }
  beforeMove?: (input: Controls, dt: number) => void
  cancelSeat?: () => void
  beforeRender?: (dt: number) => void
  syncWorldTime = false
  step(dt: number, input: Controls, now: number, prepare?: PrepareMovement) {
    const blocks = this.simulate(dt, input, now, prepare)
    return this.present(dt, now, blocks)
  }
  simulate(dt: number, input: Controls, now: number, prepare?: PrepareMovement) {
    this.time += dt
    if (
      this.gala.active &&
      (shouldStand(input) || input.crouch || Math.abs(input.lookX) + Math.abs(input.lookY) > 0.002)
    )
      this.gala.close()
    this.celebrationAge += dt
    this.tripod.updateGuests(this)
    this.pet = Math.max(0, this.pet - dt)
    this.punch = Math.max(0, this.punch - dt)
    this.wave = Math.max(0, this.wave - dt)
    this.spark = this.sparkHand === this.pack.hand ? Math.max(0, this.spark - dt) : 0
    const p = this.pos
    if (this.pack.hand !== 'camera') this.tripod.viewing = false
    if (this.tripod.viewing) this.tripod.aim(input.lookX, input.lookY)
    else {
      this.yaw -= input.lookX
      this.pitch = clamp(this.pitch - input.lookY, -1.29, 1.374)
    }
    // Let background packs finish unless the player is about to cross a boundary.
    // Check actual zone edges so expanding one district won't affect the spawn point.
    if (!this.away && this.districts.size < landZones.length) {
      const margin = 4.5
      this.addDistrict(zoneAt(p.x, p.z))
      this.addDistrict(zoneAt(p.x - margin, p.z))
      this.addDistrict(zoneAt(p.x + margin, p.z))
      this.addDistrict(zoneAt(p.x, p.z - margin))
      this.addDistrict(zoneAt(p.x, p.z + margin))
    }
    if (!this.away) this.beforeMove?.(input, dt)
    const riding = this.rides.active
    if ((this.seated || this.cancelSeat) && (riding ? input.jump : shouldStand(input))) {
      this.cancelSeat?.()
      if (this.seated) this.stand()
    }
    const fixed = this.nearby(p.x, p.z)
    const b = this.obstacles(fixed)
    this.rides.clock = this.syncWorldTime ? now / 1000 : this.time
    if (this.rides.active) {
      const cars =
        this.rides.active === 'ridgeBumper'
          ? this.rides.guests.filter((p) => p.id === 'ridgeBumper')
          : undefined
      const pose = this.rides.update(dt, input, this.yaw, cars)
      if (pose?.done) {
        this.passport.ride(this.rides.active, this.rides.ski.score)
        this.stand()
      } else if (pose) this.followRide(pose)
    } else if (!riding && !this.dreamBook.step(this, input, dt))
      movePlayer(
        this,
        this.body,
        input,
        dt,
        b,
        this.tripod.viewing ? this.tripod.yaw : this.yaw,
        this.yaw,
        this.first,
        this.privateMeadow ? undefined : prepare
      )
    if (this.away) this.field!.stream(p, this.lightMode)
    else if (!this.rides.active && p.y < -1.12 && onSky(p.x, p.z)) {
      const landing = skyRescue(p.x, p.z)
      this.teleport(landing.x, landing.z, this.yaw, -0.1, landing.y)
      this.expeditionNotice('浮鲸空港', '云帆把你送回了最近的停靠点。')
    }
    this.session.tick(this.syncWorldTime ? now : this.time * 1000)
    this.play.festival(festivalFrame(this.clock.now(now)).seconds)
    this.play.sync()
    this.play.advance(dt)
    this.wonders.simulate(this, dt)
    this.toys.simulate(this, dt)
    return riding ? this.obstacles(this.nearby(p.x, p.z)) : b
  }
  present(dt: number, now: number, b = this.obstacles(this.nearby(this.pos.x, this.pos.z))) {
    const p = this.pos,
      shape = this.body,
      scale = shape.height / standardBody.height
    const sx = Math.sin(this.yaw),
      cz = Math.cos(this.yaw)
    const ambient = this.session.time / 1000
    this.crouchBlend +=
      (Number(this.crouching) - this.crouchBlend) * (this.reduced ? 1 : 1 - Math.exp(-23 * dt))
    if (this.dreamBook.riding) this.renderedY = p.y
    else this.renderedY += (p.y - this.renderedY) * (1 - Math.exp(-(this.grounded ? 22 : 47) * dt))
    const y = this.renderedY
    this.hero.root.position.set(p.x, y, p.z)
    if (this.pack.hand !== 'camera') this.selfie = false
    const throughLens = this.tripod.update(this)
    const lens = throughLens ? this.tripod.lens : this.camera
    const zoom = this.pack.hand === 'camera' && (!this.tripod.placed || throughLens) ? this.photoZoom : 1
    if (lens.zoom !== zoom) {
      lens.zoom = zoom
      lens.updateProjectionMatrix()
    }
    const posing = throughLens && !this.seated && this.speed < 0.22
    this.hero.root.rotation.y = posing
      ? Math.atan2(this.tripod.lens.position.x - p.x, this.tripod.lens.position.z - p.z)
      : this.selfie
        ? this.yaw
        : this.heading
    this.u.uHero.value.set(p.x, p.y, p.z)
    this.u.uHeroSize.value.set(shape.radius / standardBody.radius, scale)
    if (!this.away && this.zone !== this.actorLightRegion) {
      const { uOrigin, uGridStart, uGridSize, uContact, uCottage, uLight, uOcclusion } = this.districts.get(
        this.zone
      )!.u
      const lights = { uOrigin, uGridStart, uGridSize, uContact, uCottage, uLight, uOcclusion }
      Object.assign(this.actorUniforms, lights)
      Object.assign(this.hero.uniforms, lights)
      this.actorLightRegion = this.zone
    }
    const room = this.indoors
    const cam = this.camera
    if (this.eyeMode !== this.lastView) {
      this.resize()
      this.lastView = this.eyeMode
    }
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
    // Let the view rotate past the boom when looking high into the sky.
    // Otherwise the ground pushes the camera directly under the avatar's
    // hat and the lower half of a vertically launched shell disappears.
    const boomPitch =
      this.selfie || this.pitch <= 0.48 ? this.pitch : 0.48 + 0.128 * Math.tanh((this.pitch - 0.48) / 0.128)
    const horizontal = Math.cos(boomPitch)
    const back = this.aim.set(sx * horizontal, -Math.sin(boomPitch), cz * horizontal)
    // Sweep the angled boom as a whole, so leaning over the throwing
    // shoulder never pushes the camera through a wall or a railing.
    const aimingBall =
      !this.first && (this.pack.hand === 'snowball' || isLauncher(this.pack.hand)) && !this.seated
    const target = aimingBall ? 0.234 * shape.width : 0
    this.shoulder += (target - this.shoulder) * (this.reduced ? 1 : 1 - Math.exp(-12 * dt))
    if (this.shoulder > 0.001) {
      back.x += cz * this.shoulder
      back.z -= sx * this.shoulder
      back.normalize()
    }
    // When seated the hip is inside the seat collider. Only surfaces above
    // the shoulders can cap the eye, never the slats or the backrest.
    const cap = ceiling(p.x, p.z, this.seated ? p.y + shape.shoulder + 0.016 : p.y, b, shape.radius) - 0.16
    const eye = Math.min(
      cap,
      resting(this.seated?.id) ? this.seated!.y + 0.62 : y + eyeHeight(shape, this.crouchBlend)
    )
    // Lift the boom as the player looks up. Keep hats and shoulders below
    // the centre of the sky, still subject to overhead beams and railings.
    const lift = 1.326 * smooth(0.016, 0.529, this.pitch) + 0.376 * smooth(0.5, 1.07, this.pitch)
    // In the lift the roof travels with the seat. Keep the boom below it
    // and inside the shaft, even when the player looks up or down.
    const inLift = this.rides.active === 'ridgeLift' || this.rides.active === 'ridgeLiftBack'
    let offset = (room ? 0.363 : 0.504) + lift
    if (inLift) offset = 0
    else if (resting(this.seated?.id)) offset = -0.22
    else if (this.selfie) offset = -0.24
    else if (this.first) offset = 0
    const pivot = Math.min(cap, eye + offset * scale)
    let reach = 0
    if (!this.eyeMode) {
      const ideal =
        (this.selfie
          ? 2.82
          : (this.dreamBook.cameraReach ?? (room ? 4.38 : 5.17 - 2.45 * smooth(0.45, 1.04, this.pitch)))) *
        scale
      // Stay in front of the lamps lining the back of the cinema.
      const limit = inLift ? 0.7 : this.seated?.id.startsWith('seat') ? Math.min(ideal, 3.4) : ideal
      reach = cameraLimit(p.x, pivot, p.z, back.x, back.y, back.z, limit, this.build.blocks)
      if (!this.away) reach = galleryReach(p, pivot, back, reach)
      for (const dynamic of [this.toys.blocks, this.tripod.blocks, this.tripod.otherBlocks]) {
        if (dynamic.length) reach = cameraLimit(p.x, pivot, p.z, back.x, back.y, back.z, reach, dynamic)
      }
      if (back.y < 0.02) {
        for (let r = 0.3; r < reach + 0.22; r += 0.218) {
          const x = p.x + back.x * r,
            z = p.z + back.z * r
          const floor = this.away ? this.field!.floor(x, z) : heightAt(x, z)
          if (pivot + back.y * r < floor + (this.away ? 0.387 : 0.411)) {
            reach = r - 0.27
            break
          }
        }
      }
      reach = Math.max(0, reach)
    }
    this.distance =
      reach < this.distance
        ? reach
        : Math.min(reach, this.distance + (reach - this.distance) * (1 - Math.exp(-6 * dt)))
    const eyeView = !throughLens && (this.eyeMode || this.distance < this.nearView)
    const extension = this.eyeMode ? 0 : inLift ? 1 : smooth(0.233, this.nearView, this.distance)
    cam.position.set(p.x, eye + (pivot - eye) * extension, p.z)
    if (!this.eyeMode) cam.position.addScaledVector(back, this.distance * extension)
    else if (this.pitch < -0.062) {
      // The eyes are forward of the neck. A small, swept offset when
      // looking down lets the player see over a handrail without clipping.
      const lean = cameraLimit(
        p.x,
        eye,
        p.z,
        -sx,
        0,
        -cz,
        0.218 * shape.width * smooth(0.062, 0.458, -this.pitch),
        b
      )
      cam.position.x -= sx * lean
      cam.position.z -= cz * lean
    }
    this.hero.applyAppearance(shape, this.wardrobe.look, this.wardrobe.badge)
    const held = this.tripod.placed && this.pack.hand === 'camera' ? null : this.pack.hand
    const equipped = held === 'helium' && this.balloon >= 0
    this.hero.carry(equipped || this.selfie ? null : held, this.lamp, this.lampStyle)
    this.hero.update(
      dt,
      this.time,
      this.speed,
      !this.grounded,
      !!this.seated,
      eyeView,
      cam.aspect,
      this.balloon,
      this.spark,
      this.selfie ? 1 : Math.min(1, this.wave * 2),
      this.reduced,
      this.crouchBlend,
      this.punch > 0 ? 1 - this.punch / 0.383 : 0,
      this.seated ?? undefined,
      this.emote,
      this.session.time
    )
    this.hero.wreath.visible = this.wreath
    this.hero.starClip.visible = this.wardrobe.look.pin === 'clip'
    this.hero.flowers.visible = !this.hero.posed && this.bouquet && this.spark <= 0 && !held
    if (this.hideActor || (this.takingPhoto && eyeView)) {
      this.hero.root.visible = false
      this.hero.hand.visible = false
      this.hero.wandFirst.visible = false
      this.hero.toolFirst.visible = false
      this.hero.lampFirst.visible = false
      if (this.hideActor) this.u.uHero.value.y = -5
    }
    this.residents?.(this.time, p.x, p.z, Math.min(1, this.pet * 1.5))
    const current = this.clock.now(now)
    const frame = festivalFrame(current)
    this.u.uDim.value = frame.dim
    this.screens[0]?.set(frame.text, frame.dim > 0.5)
    this.screens[1]?.set(frame.tv, frame.dim > 0.5)
    this.clockView = beijing(current)
    const { day, dusk, hour } = this.clockView
    this.u.uDay.value = day
    this.u.uDusk.value = dusk
    this.u.uHour.value = hour
    const balcony = this.gala.frame(this, frame.seconds)
    const display = balcony ?? lens
    const vantage = display.position
    const viewer = balcony ? vantage : p
    this.u.uSea.value = !this.away && vantage.z > 115 && vantage.x >= -50 ? smooth(0.4, 1.7, -vantage.y) : 0
    const inBook = this.zone === 'dream'
    if (inBook) this.pages.forEach((page, i) => (page.visible = i === dreamChapter(p.z) - 1))
    const illumination =
      frame.seconds >= 12 && frame.seconds < 46
        ? frame.seconds - 12
        : Math.min(this.session.scenes.ridge.age('ridgeIllumination'), this.celebrationAge)
    for (const [zone, d] of this.districts) {
      if (zone === 'meadow') continue
      const o = origins[zone]
      const x = (viewer.x - o.x) * o.d,
        z = (viewer.z - o.z) * o.d
      const { left, back, width, depth } = grids[zone]
      const distance = Math.hypot(
        Math.max(0, left - x, x - left - width),
        Math.max(0, back - z, z - back - depth)
      )
      const cruise =
        zone === 'tide' &&
        (this.rides.active === 'skyShip' || this.rides.guests.some((a) => a.id === 'skyShip'))
      d.scene.visible =
        !this.away &&
        (zone === 'dream') === inBook &&
        (cruise || distance < (this.lightMode ? 74 : 108) || zone === 'garden')
      if (d.scene.visible) {
        d.motion.state.wall = current
        d.motion.state.illumination = illumination
        d.motion.state.view = vantage
        detailAt(d.detail, (vantage.x - o.x) * o.d, (vantage.z - o.z) * o.d, this.lightMode, vantage.y)
        d.motion.update(ambient, dt, x, z, hour, day, this.reduced)
      }
    }
    this.effects(
      ambient % 86400,
      frame.seconds,
      this.renderer.domElement.height,
      this.quality === 'low',
      this.reduced,
      this.effectLevel,
      inBook,
      viewer,
      vantage,
      !!balcony
    )
    if (this.away) {
      this.u.uSun.value
        .set(Math.cos(((hour - 6) * Math.PI) / 12) * day - 0.42 * (1 - day), 0.972, -0.57)
        .normalize()
      this.field!.update(p, ambient, dt, hour, day, this.reduced)
      this.sunlight.invalidate()
    } else this.sunlight.update(this.renderer, this.scene, this.u, p, this.districts.size, this.compact)
    this.beforeRender?.(dt)
    this.dreamBook.present(this)
    this.trinkets.update(this, this.passport.equipped, dt)
    this.charms.update(this, dt)
    this.ownFable?.update(this, dt)
    this.guestFable?.update(this, dt)
    this.gala.animate(this, frame.seconds, display)
    this.details.update(this, dt, ambient)
    this.renderer.render(this.scene, display)
    return frame
  }
}
