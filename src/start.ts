import { parcels } from './core/trials.ts'
import { getHost } from './host.ts'
import { emotes, type Emote } from './core/emotes.ts'
import { FrameLimit } from './core/effect-load.ts'
import { setupBindings, playHints, isRebinding, keyName, titleFor, onBindings } from './bindings.ts'
import { setupTouchEditor } from './touch-editor.ts'
import type { TouchScene } from './touch-layout.ts'
import { trialHud } from './presentation/trial-hud.ts'
import { createHooks, type Hooks } from './hooks.ts'
import { stationItem } from './core/profile.ts'
import { stampFor } from './core/scene-events.ts'
import { feedback } from './presentation/feedback.ts'
import { bindDialog, focusPage, hudBindings, initKeycaps, keycap } from './keyboard.ts'
import { bindPress } from './press.ts'
import { discoveryText } from './wonders.ts'
import { Game } from './game.ts'
import './backpack.css'
import { isStrand } from './core/hanging.ts'
import { Backpack, isLauncher, isRocket, isSupply, isLantern, isTrinket, type Item } from './inventory.ts'
import { bagUI } from './bag-ui.ts'
import { fittingRoom } from './fitting.ts'
import { wardrobeUI } from './wardrobe-ui.ts'
import './wardrobe.css'
import { cameraUI } from './photos.ts'
import { fullscreen } from './display.ts'
import { releaseGraphics } from './world.ts'
import { isPiece } from './bell.ts'
import { fetchPack } from './packs.ts'
import { byId, bindControls } from './input.ts'
import { GardenSound } from './audio.ts'
import { paint, paintAll } from './icons.ts'
import { deviceNotice, SHOW, zoneKeys, type Zone } from './rules.ts'
import { loadType } from './type.ts'
import { atlas } from './atlas.ts'
import { passportUI } from './passport-ui.ts'
import { isKeepsake } from './keepsake-plan.ts'
import { isJourneyItem, travelToy, type JourneyItem } from './core/journey-items.ts'
import { keepsakeUse } from './souvenirs.ts'
import { galaTime } from './gala.ts'
import { fableUses } from './fable-plan.ts'
import { load, save } from './journal.ts'
import { toolbar } from './toolbar.ts'
import { postOffice } from './postcard.ts'
import type { Action } from './blocks.ts'
import './keyboard.css'

declare const __GAME_DEBUG__: boolean

function failed(message: string, error?: unknown) {
  const dialog = byId<HTMLDialogElement>('panel')
  if (dialog.open) dialog.close()
  byId('boot').hidden = false
  byId('loading').textContent = message
  byId('reload').hidden = false
  byId('reload').onclick = () => location.reload()
  byId('reload').focus({ preventScroll: true })
  if (error) console.error(error)
}

// Optional activities share this one WebGL context and audio mixer. These
// capabilities are passed privately to the embedding, never through window.
export type ActivityHost = {
  graphics: Pick<Game, 'renderer' | 'u' | 'lightEffects' | 'effectLevel' | 'reduced'>
  sound: Pick<GardenSound, 'enabled' | 'toy' | 'action'>
  setPaused: (paused: boolean) => void
  intermission: (enabled: boolean) => void
  toggleSound: () => void
  sensitivity: () => number
  busy: () => boolean
  present: (draw: (dt: number) => void) => () => void
  clearEffects: () => void
}
export type RuntimeOptions = {
  ready?: (hooks: Hooks, host: ActivityHost) => void
  touchScenes?: TouchScene[]
  exposeHooks?: boolean
  startPaused?: boolean
  showDeviceNotice?: boolean
}

function graphics(canvas: HTMLCanvasElement, fallback = false) {
  try {
    const gl = canvas.getContext('webgl2', {
      antialias: !fallback,
      alpha: false,
      powerPreference: fallback ? 'default' : 'high-performance',
    })
    return gl && !gl.isContextLost() ? gl : null
  } catch {
    // A WebView may throw instead of returning null when its GPU process is unavailable.
    return null
  }
}

export async function start(options: RuntimeOptions = {}) {
  // The reload shortcut also needs its label when WebGL initialization fails.
  initKeycaps()
  const fonts = loadType()
  const resetRecording = setupBindings()
  const canvas = byId<HTMLCanvasElement>('world')
  const native = !!getHost()?.native
  let gl = graphics(canvas)
  let retired = false
  let disposeRenderer: (() => void) | undefined
  if (native) {
    // A native profile change loads a new document. Never drop a resumable page's context.
    window.addEventListener('pagehide', (event) => {
      if (event.persisted || retired) return
      retired = true
      disposeRenderer?.()
      if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
    })
    if (!gl) {
      byId('loading').textContent = '正在重新连接图形设备…'
      // The previous WebView surface can still be draining. Three reuses this canvas's context.
      for (const delay of [100, 300, 700]) {
        await new Promise<void>((done) => setTimeout(done, delay))
        if (retired) return
        gl = graphics(canvas, true)
        if (gl) break
      }
    }
  }
  if (!gl) {
    failed(
      native
        ? '暂时无法启动 WebGL 2。请完全退出应用后重新打开。若仍失败，请检查设备图形支持并更新系统组件。'
        : '需要 WebGL 2 才能进入花园。请开启浏览器硬件加速，或换用支持 WebGL 2 的电脑、平板。'
    )
    return
  }
  const initial = await fetchPack('garden', (received, total) => {
    byId('loading').textContent =
      received === total
        ? '正在点亮花园的灯笼…'
        : '正在铺上初雪　' + Math.floor((100 * received) / total) + '%'
  })
  byId('loading').textContent = '正在布置跨年花园…'
  await Promise.race([fonts, new Promise<void>((resolve) => setTimeout(resolve, 850))])
  if (retired) return
  const game = new Game(canvas, initial)
  const pending = new Map<Zone, Promise<void>>()
  function loadDistrict(id: Zone) {
    if (game.sources.has(id)) return Promise.resolve()
    const existing = pending.get(id)
    if (existing) return existing
    const request = fetchPack(id)
      .then(async (pack) => {
        if (id !== 'meadow' && 'requestIdleCallback' in window) {
          await new Promise<void>((done) => window.requestIdleCallback(() => done(), { timeout: 450 }))
        }
        game.addDistrict(id, pack)
      })
      .finally(() => pending.delete(id))
    pending.set(id, request)
    return request
  }
  const audio = new GardenSound(load('sound') !== 'off' && typeof AudioContext === 'function')
  game.toys.onSound = (cue, pan, v, remote) => audio.toy(cue, pan, v, remote)
  const stored = load('seed')
  const seed = stored ? Number(stored) : Math.floor(Math.random() * 4294967296)
  game.seed = Number.isInteger(seed) ? seed >>> 0 : 2027
  const canSave = save('seed', String(game.seed))
  for (const id of load('pieces').split(',')) if (isPiece(id)) game.pieces.add(id)
  try {
    game.passport.restore(JSON.parse(load('passport', 'null')))
  } catch {
    /* The rest of the save is still usable. */
  }
  try {
    game.dreamBook.restore(JSON.parse(load('dream', 'null')))
  } catch {
    /* Ignore just the unreadable bookmark, not the rest of the save. */
  }
  const previousRevision = game.passport.revision
  game.passport.dream(game.dreamBook.save(), true)
  let bookmark = game.dreamBook.revision,
    passRevision = game.passport.revision === previousRevision ? -1 : previousRevision
  game.pack = new Backpack(load('inventory'), game.pieces, game.passport)
  game.dreamBook.reconcile(game)
  const solo = {}
  const displays = new WeakMap<object, { hidden: boolean; hintEnd: number }>()
  let viewer = solo
  const hooks = createHooks(
    game,
    (blocked) => {
      hud.inert = panel.inert = blocked
      controls.overlay(blocked)
    },
    tip,
    (next = solo) => {
      photos.cancel()
      trip++
      transitioning = false
      byId('crossfade').classList.remove('active')
      controls.clearMotion()
      // A fitting-room draft can never cross account boundaries.
      returnFromCloset = ''
      returnToOptions = false
      if (isRebinding()) resetRecording()
      leavePanel()
      displays.set(viewer, { hidden: hud.hidden === true, hintEnd })
      const display = displays.get(next)
      hud.hidden = display?.hidden ?? false
      hintEnd = display?.hintEnd ?? game.time + 18
      clearTimeout(restoreTimer)
      hudNotice.hidden = true
      map.switchProfile(viewer, next)
      passport.switchProfile(viewer, next)
      viewer = next
      byId('hand-label').hidden = true
      speech.hidden = tipBox.hidden = true
      displayBell()
    },
    () => {
      displayBell()
    }
  )
  game.beforeRender = hooks.update
  paintAll()
  const panel = byId<HTMLDialogElement>('panel'),
    hud = byId('hud'),
    controlHints = byId('hints')
  const button = byId<HTMLButtonElement>('action'),
    area = byId('area')
  const notice = byId('notice'),
    speech = byId('speech'),
    tipBox = byId('tip')
  const sound = byId<HTMLButtonElement>('sound')
  function showSound() {
    const enabled = audio.enabled
    titleFor(sound, enabled ? '关闭声音' : '开启声音', 'KeyM')
    paint(sound.querySelector('i')!, enabled ? 'sound' : 'mute')
    sound.setAttribute('aria-pressed', String(enabled))
  }
  showSound()
  const collapseTools = toolbar()
  const map = atlas(game)
  const value = (id: string) => byId<HTMLInputElement>(id)
  const reduced = value('reduce')
  game.first = load('view') === 'first'
  game.reduced = reduced.checked =
    load('motion', String(matchMedia('(prefers-reduced-motion: reduce)').matches)) === 'true'
  reduced.onchange = () => {
    game.reduced = reduced.checked
    save('motion', String(game.reduced))
  }
  for (const key of ['sensitivity', 'music', 'sfx']) {
    const slider = value(key)
    slider.value = load(key, slider.value)
    const reading = slider.parentElement!.querySelector('output')!
    const update = () =>
      (reading.value =
        key === 'sensitivity' ? (slider.valueAsNumber / 10).toFixed(1) + '×' : slider.value + '%')
    update()
    slider.oninput = () => {
      update()
      save(key, slider.value)
      updateLevels()
    }
  }
  function updateLevels() {
    audio.levels(value('music').valueAsNumber, value('sfx').valueAsNumber)
  }
  updateLevels()
  for (const key of ['quality', 'fps', 'particles'] as const) {
    const buttons = [...byId(key).querySelectorAll<HTMLButtonElement>('button')]
    const initial = load(key, '')
    function apply(b: HTMLButtonElement) {
      const next = b.dataset.value!
      if (key === 'fps') game.fps = Number(next)
      else game[key] = next
      for (const item of buttons) {
        item.setAttribute('aria-pressed', String(item === b))
        item.tabIndex = item === b ? 0 : -1
      }
    }
    apply(buttons.find((b) => b.dataset.value === initial) ?? buttons[0])
    for (const b of buttons)
      b.onclick = () => {
        apply(b)
        save(key, b.dataset.value!)
        if (key === 'quality') game.resize()
      }
  }
  let tipTimer = 0,
    speechTimer = 0,
    hintEnd = 18
  let kind: ReturnType<typeof deviceNotice> = ''
  const dismissed = new Set<ReturnType<typeof deviceNotice>>()
  let locked = false
  let lastTip = -Infinity
  let tipRevision = 0
  function tip(msg: string, duration = 2850) {
    // Count repeated messages even when the toast itself is still visible.
    tipRevision++
    const now = performance.now()
    msg = playHints(msg, 'camera')
    if (now - lastTip < 430 && !tipBox.hidden && tipBox.textContent === msg) return
    lastTip = now
    clearTimeout(tipTimer)
    tipBox.textContent = msg
    tipBox.hidden = false
    tipTimer = window.setTimeout(() => (tipBox.hidden = true), duration)
  }
  function say(name: string, text: string, icon: string) {
    speech.hidden = false
    speech.querySelector('strong')!.textContent = name
    speech.querySelector('p')!.textContent = playHints(text, 'camera')
    paint(speech.querySelector('i')!, icon)
    clearTimeout(speechTimer)
    speechTimer = window.setTimeout(() => (speech.hidden = true), 6350)
  }
  game.expeditionNotice = (title, detail) => say(title, detail, 'moon')
  game.fableNotice = (msg) => {
    if (!notice.hidden) byId('accept').click()
    tip(msg, msg.includes(' · ') ? 850 : 2200)
    audio.action('gift')
  }
  game.useSouvenir = () => {
    const id = game.passport.pinned
    if (
      !isKeepsake(id) ||
      !game.pack.allows(id) ||
      !game.passport.collected.has(id) ||
      game.play.inputBlocked ||
      transitioning
    )
      return
    if (game.rides.active || game.dreamBook.busy) return tip('抵达后再玩藏品吧')
    speech.hidden = true
    if (Object.hasOwn(fableUses, id)) return game.lightFable(id)
    const msg = game.charms.play(game, id)
    if (msg) tip(msg)
    audio.action('swing')
  }
  game.passport.onMark = ({ page, goal, current, complete, unlocked }) => {
    if (goal.kind === 'find') {
      game.pack.syncJourney(game.passport)
      audio.action('gift', true)
      const ready = game.passport.ready(page.id)
      say('拾到' + goal.name, '已放进背包。' + keepsakeUse(goal.id) + '按 B 试试。', 'passport')
      tip(ready ? page.name + '已集齐，按 End 去合成' + page.reward : '按 End 打开游园册，查看收藏与线索。')
    } else if (complete && game.passport.ready(page.id) && !unlocked) {
      tip(page.name + '已集齐，按 End 去合成' + page.reward, 4900)
    } else tip('游园册 · ' + goal.name + '　' + (complete ? '已盖章' : current + ' / ' + goal.needed))
  }
  function syncPassport() {
    const p = game.passport
    if (passRevision === p.revision) return
    const changed = passRevision >= 0
    passRevision = p.revision
    game.pack.syncJourney(p)
    passport.refresh()
    if (changed && !game.pack.temporary && !save('passport', JSON.stringify(p.save())))
      tip('游园册只能暂存在当前页面')
  }
  function resize() {
    game.resize()
    if (options.showDeviceNotice === false) return
    const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0
    const handheld = getHost()?.screen?.handheld
    const phone = touch && !handheld && Math.min(screen.width, screen.height) < 550
    kind = deviceNotice(innerWidth, innerHeight, touch, phone, {
      width: screen.width,
      height: screen.height,
      scale: window.devicePixelRatio,
    })
    if (!kind) {
      notice.hidden = true
      return
    }
    const [title, text] = {
      resolution: [
        '屏幕低于 720p',
        '部分界面可能显示不全。建议使用 1280 × 720 或更高分辨率的屏幕。关闭提示即可继续游玩。',
      ],
      phone: ['建议用电脑或平板打开', '手机屏幕较小，换用电脑或横屏平板能看到更完整的花园。'],
      rotate: [
        '建议横屏体验',
        handheld ? '开启自动旋转，把设备横过来游玩。' : '把平板横过来，能看到更宽的花园。',
      ],
      narrow: ['窗口偏窄', '请把窗口拉宽一些，建议接近 16 ∶ 9。'],
      wide: ['窗口偏宽', '请增加窗口高度，或稍微收窄窗口。'],
    }[kind]
    notice.querySelector('strong')!.textContent = title
    notice.querySelector('p')!.textContent = text
    notice.hidden = dismissed.has(kind)
  }
  byId('accept').onclick = () => {
    notice.hidden = true
    dismissed.add(kind)
  }
  byId('dismiss').onclick = () => (speech.hidden = true)
  window.addEventListener('resize', resize)
  resize()
  const controls = bindControls(canvas, panel, run, tip, () => game.pack.hand === 'camera')
  const fullScreen = fullscreen(tip, resize)
  let fitting: ReturnType<typeof fittingRoom> | undefined
  const portrait = () => (fitting ??= fittingRoom(game))
  const pockets = bagUI(game, use, portrait)
  game.wonders.onHint = tip
  feedback(game, audio, {
    tip,
    say,
    wardrobe() {
      returnFromCloset = ''
      open('wardrobe')
    },
    refresh() {
      pockets.sync()
    },
    pickup() {
      if (!game.pack.temporary) save('pieces', [...game.pieces].join(','))
      displayBell()
    },
  })
  game.wonders.onReveal = (key) => {
    const [name, , text, icon] = discoveryText(game, key)
    pockets.sync()
    tip(name)
    say(name, text, icon)
    audio.discovery(key)
  }
  const inspector = __GAME_DEBUG__
    ? await import('./debug.ts')
        .then(({ debug }) =>
          debug(
            game,
            tip,
            (shown) => (shown ? controls.suspend() : controls.resume()),
            () => ring(true)
          )
        )
        .catch(() => {
          tip('调试面板加载失败，可以继续游玩')
          return null
        })
    : null
  let returnToOptions = false
  let restoreTimer = 0
  const hudNotice = byId('restore-hud')
  onBindings(() => {
    hudNotice.hidden = true
    tipBox.hidden = speech.hidden = true
  })
  let returnFromCloset = ''
  // An external logout button can close the native dialog before releasing
  // the profile. End the game's menu pause even if the dialog is gone.
  let menuActive = false
  function leavePanel() {
    if (!menuActive) return
    menuActive = false
    if (!byId('touch-editor').hidden) touchEditor.stop()
    passport.hide()
    if (panel.open) panel.close()
    game.session.note({ type: 'menu', page: null })
  }
  const goesToSettings = () =>
    !byId('bindings').hidden || !byId('touch-editor').hidden || (!byId('key-page').hidden && returnToOptions)
  const close = () => {
    if (!byId('wardrobe').hidden && returnFromCloset) {
      const page = returnFromCloset
      returnFromCloset = ''
      open(page, true)
      return
    }
    if (goesToSettings()) {
      returnToOptions = false
      resetRecording()
      open('options')
      return
    }
    leavePanel()
    canvas.focus({ preventScroll: true })
    controls.resume()
  }
  const touchEditor = setupTouchEditor(options.touchScenes, close)
  const passport = passportUI(game, byId('passport'), close, (id) => {
    game.pack.syncJourney(game.passport)
    if (!game.pack.allows(id)) return
    open('backpack')
    pockets.focusItem(id)
  })
  const closet = wardrobeUI(game, portrait, (changed, pending) => {
    if (changed && !pending) audio.action('dress')
    const saved = pockets.sync()
    close()
    if (changed && saved === false) {
      if (panel.open) {
        close()
      }
      tip('无法保存到本机，搭配仅本次有效')
    } else if (changed && !panel.open) tip(pending ? '等待确认新搭配…' : '已换上新搭配')
  })
  const photos = cameraUI(game, {
    tip,
    open: () => open('photo-page'),
    close,
    click: () => audio.action('shutter'),
    sound: (id) => audio.action(id),
    sync: pockets.sync,
  })
  let transitioning = false,
    trip = 0
  const returnBook = byId<HTMLButtonElement>('bookmark')
  const balcony = byId<HTMLButtonElement>('watch-sky')
  const finale = byId('sky-count')
  let countdown = ''
  let skyTime = -Infinity
  let frameTime = 0
  const skiScore = byId('ski-score')
  let skiing = false
  returnBook.onclick = () => run('Home')
  const nameReturn = () => {
    titleFor(returnBook, '收好书签，回到出发地', 'Home')
    returnBook.querySelector('kbd')!.textContent = keyName('Home')
  }
  onBindings(nameReturn)
  nameReturn()
  function displayBell() {
    const inside = game.zone === 'dream'
    byId('home').hidden = game.away || inside
    returnBook.hidden = !inside
    document.body.classList.toggle('in-field', game.away)
  }
  displayBell()
  function ring(trial = false) {
    if (transitioning) return
    if (game.zone === 'dream') return tip('点红书签合上书，就可以摇铃前往花海')
    if (game.rides.active) return tip('请先下车再摇铃')
    if (!trial && (game.pack.hand !== 'moonbell' || !game.ready)) return
    controls.clearMotion()
    photos.cancel()
    game.halt()
    transitioning = true
    const visit = ++trip
    byId('crossfade').classList.add('active')
    speech.hidden = true
    hintEnd = 0
    tipBox.hidden = true
    audio.action('travel')
    // Prioritise the tiny meadow palette for a returning player who rings
    // immediately after loading. A slow connection must never strand them in a fade.
    const palette = game.away ? Promise.resolve() : loadDistrict('meadow')
    const deadline = new Promise<void>((resolve) => window.setTimeout(resolve, 760))
    window.setTimeout(
      async () => {
        await Promise.race([palette, deadline])
        if (visit !== trip) return
        game.travel(trial)
        displayBell()
        controls.clearMotion()
        requestAnimationFrame(() => {
          if (visit !== trip) return
          byId('crossfade').classList.remove('active')
          transitioning = false
          if (game.away) tip('再次使用手里的月光铃，可以回到出发地')
        })
      },
      game.reduced ? 0 : 277
    )
  }
  // A panel or a pause can arrive before the next render, especially with
  // a frame cap. Take the requested frame without advancing the simulation.
  function flushPhoto() {
    if (!game.takingPhoto || locked) return
    inspector?.hideLines()
    // Keep the visible fireworks instant even at the last frame of the show.
    game.present(0, game.gala.active ? frameTime : hooks.clock(Date.now()))
    photos.finishFrame()
  }
  function open(section = 'options', returning = false) {
    flushPhoto()
    collapseTools()
    if (section !== 'passport') passport.hide()
    controls.suspend()
    game.halt()
    if (!byId('touch-editor').hidden) touchEditor.stop()
    panel.querySelectorAll('section').forEach((el) => (el.hidden = el.id !== section))
    panel.classList.toggle('settings-mode', section === 'options')
    panel.classList.toggle('bindings-mode', section === 'bindings')
    panel.classList.toggle('layout-mode', section === 'touch-editor')
    panel.classList.toggle('emote-mode', section === 'emote-page')
    panel.classList.toggle('guide-mode', section === 'key-page')
    panel.classList.toggle('map-mode', section === 'map-page')
    panel.classList.toggle('mail-mode', section === 'mailbox')
    panel.classList.toggle('bag-mode', section === 'backpack')
    panel.classList.toggle('wardrobe-mode', section === 'wardrobe')
    if (section === 'wardrobe') closet.open()
    const backLabel =
      section === 'wardrobe'
        ? returnFromCloset
          ? '取消试穿，返回背包'
          : '取消试穿'
        : goesToSettings()
          ? '返回设置'
          : '返回游戏'
    titleFor(byId('back'), backLabel, 'KeyX', section)
    panel.classList.toggle('photo-mode', section === 'photo-page')
    const headings: Record<string, [string, string]> = {
      'emote-page': ['表情动作', 'heart'],
      passport: ['星湾游园册', 'passport'],
      'key-page': ['按键指南', 'keys'],
      'photo-page': ['本机相册', 'lens'],
      backpack: ['旅行背包', 'bag'],
      wardrobe: ['角色衣橱', 'coat'],
      bindings: ['自定义键位', 'keys'],
      'touch-editor': ['触控布局', 'keys'],
      options: ['游戏设置', 'firework'],
      mailbox: ['元旦贺卡', 'letter'],
      'map-page': [game.away ? '花海' : '花园地图', 'map'],
    }
    const heading = headings[section]
    panel.querySelector('h2')!.textContent = heading[0]
    paint(byId('panel-icon'), heading[1])
    if (!panel.open) panel.showModal()
    if (section === 'touch-editor') touchEditor.start()
    if (section === 'passport') passport.show()
    if (section === 'backpack') pockets.open(returning)
    if (section === 'map-page') map.open()
    if (section === 'photo-page') void photos.load()
    focusPage(byId(section))
    menuActive = true
    game.session.note({ type: 'menu', page: section })
  }
  let mailbox: Action | undefined
  const writeCard = postOffice(open, close, (saved) => {
    if (!mailbox) return
    game.session.note({ type: 'postcard', action: 'send' })
    respond(mailbox)
    if (!saved) tip('无法保存到本机，贺卡只在本次散步中可见')
    mailbox = undefined
  })
  function act(swingOnMiss = false) {
    if (game.play.inputBlocked) return
    if (game.rides.active) {
      game.stand()
      return
    }
    const toy = game.toys.target(game)
    if (toy) {
      game.session.dispatch(toy.command, game.privateMeadow)
      return
    }
    const a = game.near()
    if (!a) {
      if (swingOnMiss && game.swing()) audio.action('swing')
      return
    }
    if (a.id === 'post') {
      game.session.note({ type: 'postcard', action: 'write' })
      mailbox = a
      writeCard(stampFor(game.motion.state))
    } else respond(a)
  }
  function respond(a: Action) {
    if (game.play.act(a)) return
    const item = stationItem(a.id)
    if (item && !game.pack.allows(item)) return tip('当前角色不能领取这件道具')
    if (item && game.pack.quantity(item) === 0) return tip('这件道具已经用完了')
    tip('这里暂时无法互动')
  }
  function playJourney(id: JourneyItem) {
    if (!game.pack.allows(id) || !game.pack.slots.includes(id)) return
    if (game.rides.active || game.dreamBook.busy) return tip('抵达后再玩吧')
    if (id === 'bookTaken') {
      if (panel.open) close()
      if (game.away) return tip('摇响月光铃，离开花海后再翻开书吧')
      if (!game.sources.has('dream')) {
        void loadDistrict('dream')
        return tip('书页正在展开，稍后再翻一次吧')
      }
      if (!game.dreamBook.readFromPack(game)) return tip('请起身，站稳以后再翻书')
      // A refused read must not swap the return bell out of a full belt.
      game.pack.equip(id)
      pockets.sync()
      photos.cancel()
      controls.clearMotion()
      audio.action('travel')
      return
    }
    if (panel.open) {
      game.pack.equip(id)
      pockets.sync()
      close()
    }
    if (id === 'parade') {
      if (!game.passport.complete) return
      if (skyTime >= 12 && skyTime < 46) return tip('跨年巡游正在进行，散场后再召唤星鲸吧')
      if (game.celebrationAge < 34) return tip('星鲸还在夜空中，抬头找一找')
      game.celebrationAge = 0
      return tip('星鲸巡游开始了，抬头看看吧！')
    }
    const toy = travelToy(id)
    if (toy && game.passport.equip(toy)) {
      game.trinkets.play(game, toy)
      audio.action('gift')
    } else if (isKeepsake(id) && game.passport.pin(id)) game.useSouvenir()
  }
  function use(id: Item) {
    if (transitioning || game.play.inputBlocked) return
    if (!game.privateMeadow && game.pack.quantity(id) === 0) return tip('这件道具已经用完了')
    if (isJourneyItem(id)) return playJourney(id)
    if (id === 'camera') return photos.shoot()
    if (panel.open && (isLauncher(id) || isTrinket(id) || isStrand(id))) {
      game.pack.equip(id)
      close()
      if (isStrand(id)) return tip('瞄准墙面或屋檐下按 Q 挂鞭，左键 / E 点火。面向空地按 Q 直接燃放')
      if (isTrinket(id)) return tip('按 Q 摇一摇' + game.pack.name(id))
      return tip('对准十字，按 Q 或点按右键发射')
    }
    if (isPiece(id)) return tip('收齐三件信物就能合成月光铃')
    if (id === 'moonbell' && panel.open) {
      game.pack.equip(id)
      pockets.sync()
      close()
      return tip('已拿起月光铃，按 Q 或右键摇铃')
    }
    if (panel.open) close()
    if (id === 'moonbell') return ring()
    if (id === 'sparkler') {
      if (game.spark > 0) return tip('手上的仙女棒还亮着呢')
      game.play.use(id)
    } else if (isLantern(id) || isTrinket(id) || id === 'flowers' || id === 'helium') game.play.use(id)
    else if (id === 'shell') game.session.note({ type: 'shell' })
    else if (isSupply(id) || id === 'snowball') {
      const before = tipRevision
      const problem = game.play.launch(id)
      if (problem) {
        // An action handler may already have explained the refusal.
        if (before === tipRevision) tip(problem)
        return
      }
      if (id === 'skywriter') tip('对准不同位置按 Q，写满四颗星就会连成一圈')
      if (id === 'express' || id === 'pawprint' || id === 'lion') tip('靠近按 E，或试试朝它扔雪球')
      if (isRocket(id)) tip('抬头看，烟花会在发射点正上方绽放')
    }
    // An item already carries its own hand motion. Sending a second gesture
    // would animate refused attempts and double the host's work per shot.
    if (id === 'shell') game.animateSwing()
    pockets.sync()
  }
  function toggleSound() {
    try {
      const enabled = audio.toggle()
      save('sound', enabled ? 'on' : 'off')
      showSound()
      tip(enabled ? '已开启声音' : '声音已关闭')
    } catch {
      tip('未能启用声音，请重试')
    }
  }
  function dismissOverlay() {
    if (game.gala.active) {
      game.gala.close()
      return true
    }
    if (collapseTools()) return true
    if (inspector?.isOpen()) inspector.toggle()
    else if (!speech.hidden) speech.hidden = true
    else if (!notice.hidden) byId('accept').click()
    else if (hud.hidden) {
      hud.hidden = false
      hudNotice.hidden = true
    } else return false
    return true
  }
  function run(key: string) {
    if (transitioning) return
    if (key === 'Insert') {
      if (game.gala.blocked(game)) return
      if (skyTime >= SHOW) return tip('本次跨年演出已结束')
      if (!galaTime(skyTime)) return tip('跨年倒数开始后，就能切换观景镜头')
      if (game.dreamBook.turning || game.takingPhoto) return
      controls.clearMotion()
      game.gala.toggle(game, skyTime)
      return
    }
    if (game.play.inputBlocked) return
    if (game.gala.active && key !== 'KeyM' && key !== 'KeyZ' && key !== 'KeyH') {
      if (game.pack.hand === 'camera' && (key === 'KeyQ' || key === 'Use' || key === 'MousePrimary')) {
        photos.shoot()
        flushPhoto()
        return
      }
      game.gala.close()
      if (key === 'KeyX' || key.startsWith('Mouse')) return
    }
    if (/^Digit[1-9]$/.test(key)) return pockets.select(Number(key.slice(-1)) - 1)
    switch (key) {
      case 'BracketLeft':
      case 'BracketRight':
      case 'Next':
      case 'Prev':
        if (photos.framing() && (key === 'Next' || key === 'Prev')) {
          photos.zoom(key === 'Prev' ? 1 : -1)
          break
        }
        pockets.select(game.pack.selected + (key === 'Next' || key === 'BracketRight' ? 1 : -1))
        break
      case 'Comma':
        if (!byId('more-tools').hidden) byId('more-tools').click()
        break
      case 'Semicolon':
        if (!byId('open-card').hidden) byId('open-card').click()
        break
      case 'Period':
        if (game.seated) return tip('先起身再做动作吧')
        open('emote-page')
        break
      case 'KeyF':
        if (game.play.perform('wave')) audio.action('swing')
        break
      case 'Swing':
        if (game.swing()) audio.action('swing')
        break
      case 'Use':
      case 'KeyQ':
        if (game.pack.hand) use(game.pack.hand)
        else tip('按数字键或滚轮选中物品，按 B 整理背包')
        break
      case 'Slash':
        returnToOptions = false
        open('key-page')
        break
      case 'Home':
        if (!game.away) {
          controls.clearMotion()
          game.home()
        }
        break
      case 'KeyY':
        returnFromCloset = ''
        open('wardrobe')
        break
      case 'KeyB':
        open('backpack')
        break
      case 'KeyZ':
        void fullScreen()
        break
      case 'KeyP':
        photos.switchCamera()
        break
      case 'KeyK':
        open('photo-page')
        break
      case 'KeyU':
        if (game.rides.active || game.dreamBook.busy) return tip('到站后再架设相机')
        photos.stand()
        break
      case 'NumpadAdd':
      case 'Equal':
        photos.zoom(1)
        break
      case 'NumpadSubtract':
      case 'Minus':
        photos.zoom(-1)
        break
      case 'KeyT':
        photos.toggle()
        break
      case 'KeyV':
        game.tripod.viewing = false
        game.selfie = false
        game.first = !game.first
        game.session.note({ type: 'view', first: game.first })
        save('view', game.first ? 'first' : 'third')
        tip(game.first ? '第一人称' : '第三人称')
        break
      case 'MousePrimary':
      case 'KeyE':
        if (key === 'MousePrimary' && photos.framing()) photos.shoot()
        else act(key === 'MousePrimary')
        break
      case 'KeyM':
        toggleSound()
        break
      case 'KeyG':
        open('map-page')
        break
      case 'End':
        open('passport')
        break
      case 'Quote':
        if (!game.passport.equipped) return tip('按 End 打开游园册，合成并佩戴一件玩具')
        playJourney(`craft.${game.passport.equipped}`)
        break
      case 'PageUp':
        if (!game.passport.pinned) return tip('按 B 在背包里使用一件藏品，就能设为常用')
        game.useSouvenir()
        break
      case 'PageDown':
        if (!game.passport.complete) return tip('合成七件玩具后，就能召唤星鲸巡游')
        playJourney('parade')
        break
      case 'KeyH':
        hud.hidden = !hud.hidden
        clearTimeout(restoreTimer)
        hudNotice.hidden = !hud.hidden
        if (hud.hidden) {
          hudNotice.textContent = '按 ' + keyName('KeyH') + ' 恢复界面'
          restoreTimer = window.setTimeout(() => (hudNotice.hidden = true), 2400)
        }
        break
      case 'KeyX':
        dismissOverlay()
        break
      case 'KeyO':
        open()
        break
    }
  }
  for (const [index, kind] of (Object.keys(emotes) as Emote[]).entries()) {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.emote = kind
    const n = String((index + 1) % 10)
    button.dataset.key = 'Digit' + n
    button.setAttribute('aria-label', emotes[kind][0])
    const icon = document.createElement('i')
    paint(icon, kind)
    button.append(icon, emotes[kind][0])
    button.onclick = () => {
      close()
      if (game.seated) return tip('先起身再做动作吧')
      if (game.play.perform(kind)) {
        audio.action('swing')
        if (game.first && !game.tripod.viewing) tip('按 V 切到第三人称看完整动作', 1800)
      }
    }
    byId('emote-page').append(button)
    keycap(button, button.dataset.key)
  }
  for (const [id, code] of Object.entries(hudBindings)) {
    const press = () => {
      run(code)
      if (!panel.open) canvas.focus({ preventScroll: true })
    }
    if (id === 'action') bindPress(button, press)
    else byId(id).onclick = press
  }
  for (const id of ['resume', 'back']) byId(id).onclick = close
  byId('guide').onclick = () => {
    returnToOptions = true
    open('key-page')
  }
  byId('customize').onclick = () => {
    resetRecording()
    open('bindings')
  }
  byId('bindings-return').onclick = close
  byId('edit-touch').onclick = () => open('touch-editor')
  byId('guide-settings').onclick = () => open()
  byId('guide-return').onclick = () => {
    returnToOptions = false
    close()
  }
  byId('bag-wardrobe').onclick = () => {
    pockets.cancelDrag()
    returnFromCloset = 'backpack'
    open('wardrobe')
  }
  // A touch action can replace a full-screen page before the finger lifts.
  // Only a press that also began on the backdrop may dismiss the dialog.
  let backdropPress = false
  window.addEventListener(
    'pointerdown',
    (e) => {
      backdropPress = e.target === panel
    },
    true
  )
  panel.addEventListener('click', (e) => {
    if (!backdropPress || e.target !== panel) return
    const r = panel.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  })
  bindDialog(panel, { close, bagKey: pockets.keydown })
  getHost()?.onBack?.(() => {
    if (panel.open) {
      if (isRebinding()) resetRecording()
      else if (byId('backpack').hidden || !pockets.cancelHold()) close()
      return true
    }
    if (game.gala.active && !game.gala.blocked(game)) return dismissOverlay()
    if (transitioning || game.play.inputBlocked) return false
    if (dismissOverlay()) return true
    if (game.pack.hand !== 'camera') return false
    photos.switchCamera()
    return true
  })
  let last = performance.now(),
    view = '',
    lastTime = '',
    prompt = ''
  const updateTrial = trialHud(game, byId('trail-cue'))
  let activity: ((dt: number) => void) | undefined
  const frameLimit = new FrameLimit()
  const lifecycle = getHost()?.activity
  let raf = 0
  let paused = !!options.startPaused
  function render(now: number) {
    raf = 0
    if (document.hidden || locked || paused || lifecycle?.suspended()) return
    if (!frameLimit.allow(now, game.fps)) {
      raf = requestAnimationFrame(render)
      return
    }
    const delta = Math.max(0, (now - last) / 1000),
      dt = Math.min(0.086, delta)
    last = now
    game.adapt(delta)
    if (activity) {
      activity(dt)
      audio.interlude(game)
      raf = requestAnimationFrame(render)
      return
    }
    if (transitioning) controls.clearMotion()
    const input = controls.read(dt, value('sensitivity').valueAsNumber / 10)
    frameTime = hooks.clock(Date.now())
    if (game.takingPhoto) inspector?.hideLines()
    const f = game.step(dt, input, frameTime, hooks.contacts())
    skyTime = f.seconds
    const gazing = game.gala.active
    const remaining = gazing && skyTime < 0 ? String(Math.ceil(-skyTime)) : ''
    if (countdown !== remaining) {
      countdown = remaining
      finale.hidden = !remaining
      finale.querySelector('b')!.textContent = remaining
    }
    balcony.hidden = !galaTime(skyTime) || game.gala.blocked(game) || game.takingPhoto
    if (hud.classList.contains('overlook') !== gazing) {
      hud.classList.toggle('overlook', gazing)
      balcony.setAttribute('aria-pressed', String(gazing))
      balcony.querySelector('span')!.textContent = gazing ? '返回角色' : '烟花观景'
    }
    hud.classList.toggle('turning', game.dreamBook.turning)
    const runSki = game.rides.active === 'hillSki'
    if (runSki || skiing) {
      const { score, total, time, next, finished, best } = game.rides.ski
      skiScore.hidden = !runSki
      if (runSki) {
        const gate = next === '冲线' ? next : '下一道 · ' + next
        if (skiScore.firstElementChild!.textContent !== gate) skiScore.firstElementChild!.textContent = gate
        const result = score + ' / ' + total + '　' + time.toFixed(1) + ' 秒'
        if (skiScore.lastElementChild!.textContent !== result) skiScore.lastElementChild!.textContent = result
      } else if (finished)
        say(
          '追风雪道',
          '用时 ' +
            time.toFixed(2) +
            ' 秒，穿过 ' +
            score +
            ' / ' +
            total +
            ' 道旗门。本次游玩最佳 ' +
            best +
            ' 道。',
          'moon'
        )
      skiing = runSki
    }
    if (bookmark !== game.dreamBook.revision) {
      bookmark = game.dreamBook.revision
      if (!game.pack.temporary && !save('dream', JSON.stringify(game.dreamBook.save())))
        tip('这次的书签只能暂存在当前页面')
    }
    syncPassport()
    if (panel.open && !byId('wardrobe').hidden) closet.check(now)
    photos.finishFrame()
    map.tick(now)
    photos.sync()
    document.body.classList.toggle('view-first', game.eyeMode)
    if (byId('stance').hidden === game.crouching) {
      byId('stance').hidden = !game.crouching
      byId('crouch').setAttribute('aria-pressed', String(game.crouching))
    }
    pockets.sync()
    updateTrial()
    audio.frame(game, f.seconds, dt)
    const label = game.location
    if (view !== label) {
      area.textContent = label
      view = label
      displayBell()
    }
    const clock = game.clockView.clock
    if (lastTime !== clock) {
      byId('time').textContent = clock
      lastTime = clock
    }
    const site = game.toys.site
    const hint = byId('mount-hint')
    hint.hidden = !site
    if (site) {
      const label = site.clear
        ? (site.mount === 'wall' ? '挂在墙上' : '挂在下方') + ' · 右键 / Q'
        : '空间不足，换个挂点'
      const instruction = playHints(label)
      if (hint.textContent !== instruction) hint.textContent = instruction
      hint.classList.toggle('blocked', !site.clear)
    }
    const a = game.near(),
      action =
        game.toys.target(game)?.label ??
        (a
          ? game.rides.active
            ? '下车'
            : game.seated
              ? '起身'
              : game.play.visitOnly(a.id)
                ? '收集到访纪念'
                : (game.dreamBook.title(a.id) ?? a.title)
          : '')
    if (action !== prompt) {
      button.hidden = !action
      button.querySelector('span')!.textContent = action
      prompt = action
    }
    if (game.speed > 0) hintEnd = Math.min(hintEnd, game.time + 4.3)
    controlHints.style.opacity =
      game.time < hintEnd && !a && speech.hidden && (f.seconds < -10 || f.seconds >= SHOW) ? '1' : '0'
    inspector?.tick(delta, a)
    raf = requestAnimationFrame(render)
  }
  function updateActivity() {
    const active = !document.hidden && !locked && !paused && !lifecycle?.suspended()
    audio.focus(active)
    if (!active) {
      flushPhoto()
      cancelAnimationFrame(raf)
      raf = 0
    } else if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(render)
    }
  }
  lifecycle?.changed(updateActivity)
  document.addEventListener('visibilitychange', updateActivity)
  const unlock = (event: Event) => {
    if (event.isTrusted && !document.hidden && !retired) audio.unlock()
  }
  // Do this synchronously while the browser still grants user activation.
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'])
    window.addEventListener(type, unlock, { passive: true, capture: true })
  disposeRenderer = () => {
    locked = true
    audio.release(true)
    cancelAnimationFrame(raf)
    raf = 0
    game.renderer.dispose()
  }
  canvas.addEventListener('webglcontextlost', (e) => {
    if (retired) return
    e.preventDefault()
    locked = true
    game.session.note({ type: 'context', state: 'lost' })
    photos.cancel()
    game.takingPhoto = false
    cancelAnimationFrame(raf)
    raf = 0
    controls.release()
    if (document.pointerLockElement) document.exitPointerLock()
    audio.focus(false)
    game.sunlight.release(game.u)
    releaseGraphics(game.scene)
    game.toys.releaseGraphics()
    game.field?.releaseGraphics()
    failed('图形设备连接已中断，正在等待恢复…')
  })
  canvas.addEventListener('webglcontextrestored', () => {
    if (retired) return
    game.sunlight.invalidate()
    game.session.note({ type: 'context', state: 'restored' })
    locked = false
    byId('boot').hidden = true
    if (!paused && !lifecycle?.suspended()) canvas.focus({ preventScroll: true })
    updateActivity()
  })
  if (__GAME_DEBUG__ && import.meta.env.DEV) Object.assign(window, { game, audio })
  try {
    options.ready?.(hooks.api, {
      graphics: game,
      sound: audio,
      setPaused(value) {
        if (paused === value) return
        paused = value
        updateActivity()
      },
      intermission(enabled) {
        if (enabled === !!game.gala.intermission) return
        // The entire HUD is inert during a game. Move only the invitation
        // and countdown outside it, never unlock a seat, movement or items.
        if (enabled) {
          game.gala.intermission = () => !paused && !locked && !activity && hooks.onlyLock()
          document.body.append(balcony, finale)
        } else {
          game.gala.intermission = undefined
          game.gala.close()
          balcony.hidden = finale.hidden = true
          hud.prepend(balcony, finale)
        }
      },
      toggleSound,
      sensitivity: () => value('sensitivity').valueAsNumber / 10,
      busy: () =>
        !!(
          transitioning ||
          locked ||
          game.play.inputBlocked ||
          panel.open ||
          game.seated ||
          game.dreamBook.busy ||
          game.gala.active ||
          game.takingPhoto ||
          game.selfie ||
          game.tripod.viewing ||
          (game.trail.current > 0 && game.trail.current < parcels.length) ||
          game.focus.held > 0
        ),
      clearEffects: () => {
        game.toys.clear()
        game.clearKeepsakes()
        game.trinkets.update(game, null, 0)
        game.celebrationAge = Infinity
      },
      present(draw) {
        game.halt()
        activity = draw
        return () => {
          if (activity === draw) {
            activity = undefined
            last = performance.now()
            game.resize()
          }
        }
      },
    })
  } catch (error) {
    console.error('[game ready]', error)
  }
  if (options.exposeHooks !== false) window.dispatchEvent(new CustomEvent('fmm:ready', { detail: hooks.api }))
  updateActivity()
  byId('boot').hidden = true
  hud.hidden = false
  if (!canSave) tip('本机存储不可用，收集进度可能无法保存')
  // One scene, staged construction. Walking to an unfinished area always
  // takes priority, even if a request for its pack is still pending.
  for (const id of zoneKeys.slice(1)) {
    await new Promise<void>((done) => setTimeout(done, 390))
    await loadDistrict(id)
  }
  return hooks.api
}
export function boot(options?: RuntimeOptions) {
  return start(options).catch((e) => failed('花园加载失败，请重新加载。', e))
}
