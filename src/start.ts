import { parcels } from './core/trials.ts'
import { trialHud } from './presentation/trial-hud.ts'
import { createHooks, type Hooks } from './hooks.ts'
import { stationItem } from './core/profile.ts'
import { stampFor } from './core/scene-events.ts'
import { feedback } from './presentation/feedback.ts'
import { bindDialog, focusPage, hudBindings, initKeycaps } from './keyboard.ts'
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
import { pieces, isPiece } from './bell.ts'
import { fetchPack } from './packs.ts'
import { byId, bindControls } from './input.ts'
import { GardenSound } from './audio.ts'
import { paint, paintAll } from './icons.ts'
import { deviceNotice, SHOW, zoneKeys, type Zone } from './rules.ts'
import { drawMap } from './atlas.ts'
import { journal, load, save, drawSecrets } from './journal.ts'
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
  toggleSound: () => void
  sensitivity: () => number
  busy: () => boolean
  present: (draw: (dt: number) => void) => () => void
  clearEffects: () => void
}
export type RuntimeOptions = {
  ready?: (hooks: Hooks, host: ActivityHost) => void
  exposeHooks?: boolean
  startPaused?: boolean
}
export async function start(options: RuntimeOptions = {}) {
  initKeycaps()
  const canvas = byId<HTMLCanvasElement>('world')
  if (!canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })) {
    failed('需要 WebGL 2 才能进入花园。请开启浏览器硬件加速，或换用支持 WebGL 2 的电脑、平板。')
    return
  }
  const initial = await fetchPack('garden', (received, total) => {
    byId('loading').textContent =
      received === total
        ? '正在点亮花园的灯笼…'
        : '正在铺上初雪　' + Math.floor((100 * received) / total) + '%'
  })
  byId('loading').textContent = '正在布置跨年花园…'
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
  const audio = new GardenSound()
  game.toys.onSound = (cue, pan, v, remote) => audio.toy(cue, pan, v, remote)
  const stored = load('seed')
  const seed = stored ? Number(stored) : Math.floor(Math.random() * 4294967296)
  game.seed = Number.isInteger(seed) ? seed >>> 0 : 2027
  const canSave = save('seed', String(game.seed))
  for (const id of load('pieces').split(',')) if (isPiece(id)) game.pieces.add(id)
  game.pack = new Backpack(load('inventory'), game.pieces)
  const hooks = createHooks(
    game,
    (blocked) => {
      hud.inert = panel.inert = blocked
      controls.overlay(blocked)
    },
    tip,
    () => {
      photos.cancel()
      trip++
      transitioning = false
      byId('crossfade').classList.remove('active')
      controls.clearMotion()
      // A fitting-room draft can never cross account boundaries.
      returnFromCloset = ''
      if (panel.open) close()
      byId('hand-label').hidden = true
      speech.hidden = tipBox.hidden = true
      drawBook()
      displayBell()
    },
    () => {
      drawBook()
      displayBell()
    }
  )
  game.beforeRender = hooks.update
  paintAll()
  const panel = byId<HTMLDialogElement>('panel'),
    hud = byId('hud'),
    hints = byId('hints')
  const button = byId('action'),
    area = byId('area')
  const notice = byId('notice'),
    speech = byId('speech'),
    tipBox = byId('tip')
  const sound = byId<HTMLButtonElement>('sound')
  const drawBook = journal(game)
  const value = (id: string) => byId<HTMLInputElement>(id)
  const reduced = value('reduce')
  game.first = load('view') === 'first'
  const qualitySetting = load('quality', 'auto')
  game.quality = ['high', 'low', 'auto'].includes(qualitySetting) ? qualitySetting : 'auto'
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
  function quality() {
    byId('quality')
      .querySelectorAll('button')
      .forEach((b) => {
        b.setAttribute('aria-pressed', String(game.quality === b.dataset.value))
        b.tabIndex = game.quality === b.dataset.value ? 0 : -1
        b.onclick = () => {
          game.quality = b.dataset.value!
          save('quality', game.quality)
          game.resize()
          quality()
        }
      })
  }
  quality()
  let tipTimer = 0,
    speechTimer = 0,
    hintEnd = 18
  let dismissed = '',
    kind = '',
    locked = false
  let lastTip = -Infinity
  function tip(msg: string, duration = 2850) {
    const now = performance.now()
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
    speech.querySelector('p')!.textContent = text
    paint(speech.querySelector('i')!, icon)
    clearTimeout(speechTimer)
    speechTimer = window.setTimeout(() => (speech.hidden = true), 6350)
  }
  function resize() {
    game.resize()
    const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0
    const phone = touch && Math.min(screen.width, screen.height) < 550
    kind = deviceNotice(innerWidth, innerHeight, touch, phone)
    if (!kind) {
      dismissed = ''
      notice.hidden = true
      return
    }
    const [title, text] = {
      phone: ['建议用电脑或平板打开', '手机屏幕较小，换用电脑或横屏平板能看到更完整的花园。'],
      rotate: ['建议横屏体验', '把平板横过来，能看到更宽的花园。'],
      narrow: ['窗口偏窄', '请把窗口拉宽一些，建议接近 16 ∶ 9。'],
      wide: ['窗口偏宽', '请增加窗口高度，或稍微收窄窗口。'],
    }[kind as 'phone' | 'rotate' | 'narrow' | 'wide']
    notice.querySelector('strong')!.textContent = title
    notice.querySelector('p')!.textContent = text
    notice.hidden = dismissed === kind
  }
  byId('accept').onclick = () => {
    notice.hidden = true
    dismissed = kind
  }
  byId('dismiss').onclick = () => (speech.hidden = true)
  window.addEventListener('resize', resize)
  resize()
  const controls = bindControls(canvas, panel, run, tip)
  const fullScreen = fullscreen(tip, resize)
  let fitting: ReturnType<typeof fittingRoom> | undefined
  const portrait = () => (fitting ??= fittingRoom(game))
  const pockets = bagUI(game, use, portrait)
  game.wonders.onHint = tip
  feedback(game, audio, {
    tip,
    say,
    visit(id) {
      const stamp = drawBook(id)
      if (stamp) tip(stamp)
    },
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
    tip('手帐拾遗 · ' + name)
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
  let returnFromCloset = ''
  const close = () => {
    if (!byId('wardrobe').hidden && returnFromCloset) {
      const page = returnFromCloset
      returnFromCloset = ''
      open(page)
      return
    }
    delete panel.dataset.tabToggle
    panel.close()
    game.session.note({ type: 'menu', page: null })
    canvas.focus({ preventScroll: true })
    controls.resume()
  }
  const closet = wardrobeUI(game, portrait, (changed, pending) => {
    if (changed && !pending) audio.action('dress')
    const saved = pockets.sync()
    close()
    if (changed && saved === false) {
      if (panel.open) {
        close()
      }
      tip('浏览器未允许保存，搭配仅本次有效')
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
  function displayBell() {
    const available = game.away || game.ready
    const description = game.away ? '摇铃返回' : game.ready ? '前往花海' : '月光铃'
    const button = byId('bell')
    button.title = description + '（L）'
    button.classList.toggle('ready', available)
    button.querySelector('span')!.textContent = description
    byId('pieces').hidden = available
    byId('pieces').textContent = game.pieces.size + ' / ' + pieces.length
    byId('home').querySelector('span')!.textContent = game.away ? '摇铃返回' : '回到花拱门'
    byId('open-bell').querySelector('span')!.textContent = description
    document.body.classList.toggle('in-field', game.away)
  }
  displayBell()
  function ring(trial = false) {
    if (transitioning) return
    if (!trial && !game.ready && !game.away) {
      open('bell-page')
      return
    }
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
          if (game.away) tip('按 L 或点月光铃，回到出发的地方')
        })
      },
      game.reduced ? 0 : 277
    )
  }
  function open(section = 'options') {
    controls.suspend()
    photos.cancel()
    game.halt()
    panel.querySelectorAll('section').forEach((el) => (el.hidden = el.id !== section))
    panel.classList.toggle('settings-mode', section === 'options')
    panel.classList.toggle('guide-mode', section === 'key-page')
    panel.classList.toggle('map-mode', section === 'map-page')
    panel.classList.toggle('bag-mode', section === 'backpack')
    panel.classList.toggle('wardrobe-mode', section === 'wardrobe')
    if (section === 'wardrobe') closet.open()
    byId('back').setAttribute('aria-label', section === 'wardrobe' ? '取消试穿' : '返回游戏')
    panel.classList.toggle('photo-mode', section === 'photo-page')
    if (section === 'backpack') pockets.open()
    const headings: Record<string, [string, string]> = {
      'key-page': ['按键指南', 'keys'],
      'photo-page': ['本机相册', 'lens'],
      backpack: ['旅行背包', 'bag'],
      wardrobe: ['角色衣橱', 'coat'],
      options: ['游戏设置', 'firework'],
      mailbox: ['元旦贺卡', 'letter'],
      album: ['跨年手帐', 'book'],
      'bell-page': ['月光铃', 'bell'],
      'map-page': ['散步地图', 'map'],
    }
    const heading = headings[section]
    panel.querySelector('h2')!.textContent = heading[0]
    paint(byId('panel-icon'), heading[1])
    if (section === 'bell-page') {
      const list = byId('ingredients')
      list.replaceChildren()
      for (const p of pieces) {
        const item = document.createElement('div')
        item.innerHTML = '<i></i><div><strong>' + p.name + '</strong><small>' + p.hint + '</small></div>'
        if (game.pieces.has(p.id)) item.innerHTML += '<span class="picked">已拾取</span>'
        paint(item.querySelector('i')!, p.icon)
        list.append(item)
      }
    }
    if (section === 'map-page') drawMap(game)
    if (section === 'album') drawSecrets(game)
    if (!panel.open) panel.showModal()
    if (section === 'photo-page') void photos.load()
    focusPage(byId(section))
    game.session.note({ type: 'menu', page: section })
  }
  let mailbox: Action | undefined
  const writeCard = postOffice(open, close, (saved) => {
    if (!mailbox) return
    game.session.note({ type: 'postcard', action: 'send' })
    respond(mailbox)
    if (!saved) tip('浏览器未允许保存，贺卡只在本次散步中可见')
    mailbox = undefined
  })
  function act(swingOnMiss = false) {
    if (game.play.inputBlocked) return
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
  function use(id: Item) {
    if (transitioning || game.play.inputBlocked) return
    if (!game.privateMeadow && game.pack.quantity(id) === 0) return tip('这件道具已经用完了')
    if (id === 'camera') return photos.shoot()
    if (panel.open && (isLauncher(id) || isTrinket(id) || isStrand(id))) {
      game.pack.equip(id)
      close()
      if (isStrand(id)) return tip('瞄准墙面或屋檐下按 Q 挂鞭，左键 / E 点火。面向空地按 Q 直接燃放')
      if (isTrinket(id)) return tip('按 Q 摇一摇' + game.pack.name(id))
      return tip('对准十字，按 Q 或点按右键发射')
    }
    if (isPiece(id)) return open('bell-page')
    if (panel.open) close()
    if (id === 'moonbell') return ring()
    if (id === 'sparkler') {
      if (game.spark > 0) return tip('手上的仙女棒还亮着呢')
      game.play.use(id)
    } else if (isLantern(id) || isTrinket(id) || id === 'flowers' || id === 'helium') game.play.use(id)
    else if (id === 'shell') game.session.note({ type: 'shell' })
    else if (isSupply(id) || id === 'snowball') {
      const problem = game.play.launch(id)
      if (problem) return tip(problem)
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
      sound.title = enabled ? '关闭声音（M）' : '开启声音（M）'
      sound.setAttribute('aria-label', sound.title)
      const audioMode = byId('audio-mode')
      audioMode.querySelector('span')!.textContent = enabled ? '关闭声音' : '开启声音'
      for (const btn of [sound, audioMode]) {
        paint(btn.querySelector('i')!, enabled ? 'sound' : 'mute')
        btn.setAttribute('aria-pressed', String(enabled))
      }
      tip(enabled ? '已开启声音' : '声音已关闭')
    } catch {
      tip('当前浏览器未能启用声音')
    }
  }
  function run(key: string) {
    if (transitioning || game.play.inputBlocked) return
    if (/^Digit[1-9]$/.test(key)) return pockets.select(Number(key.slice(-1)) - 1)
    switch (key) {
      case 'BracketLeft':
      case 'BracketRight':
      case 'Next':
      case 'Prev':
        pockets.select(game.pack.selected + (key === 'Next' || key === 'BracketRight' ? 1 : -1))
        break
      case 'KeyX':
      case 'Swing':
        if (game.swing()) audio.action('swing')
        break
      case 'Use':
      case 'KeyQ':
        if (game.pack.hand) use(game.pack.hand)
        else tip('按数字键或滚轮选中物品，按 B 整理背包')
        break
      case 'Slash':
        open('key-page')
        break
      case 'Home':
        if (game.away) ring()
        else {
          controls.clearMotion()
          game.home()
        }
        break
      case 'KeyY':
        returnFromCloset = ''
        open('wardrobe')
        break
      case 'KeyI':
      case 'KeyB':
        open('backpack')
        break
      case 'KeyZ':
        void fullScreen()
        break
      case 'KeyL':
        ring()
        break
      case 'KeyP':
        photos.shoot()
        break
      case 'KeyK':
        open('photo-page')
        break
      case 'KeyU':
        photos.stand()
        break
      case 'KeyN':
        photos.delay()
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
        act(key === 'MousePrimary')
        break
      case 'KeyM':
        toggleSound()
        break
      case 'KeyJ':
        open('album')
        break
      case 'KeyG':
        open('map-page')
        break
      case 'KeyH':
        hud.hidden = !hud.hidden
        break
      case 'KeyF':
        if (inspector?.isOpen()) {
          inspector.toggle()
          return
        }
        if (!speech.hidden) {
          speech.hidden = true
          return
        }
        if (!notice.hidden) {
          byId('accept').click()
          return
        }
        if (hud.hidden) {
          hud.hidden = false
          return
        }
        break
      case 'KeyO':
      case 'Tab':
        open()
        panel.dataset.tabToggle = String(key === 'Tab')
        break
    }
  }
  for (const [id, code] of Object.entries(hudBindings)) {
    byId(id).onclick = () => {
      run(code)
      if (!panel.open) canvas.focus({ preventScroll: true })
    }
  }
  for (const id of ['resume', 'back', 'explore', 'map-close', 'guide-return']) byId(id).onclick = close
  for (const [id, command] of Object.entries({
    'view-mode': 'KeyV',
    'audio-mode': 'KeyM',
    home: 'Home',
    'open-bell': 'KeyL',
  })) {
    byId(id).onclick = () => {
      close()
      run(command)
    }
  }
  byId('guide').onclick = () => open('key-page')
  byId('guide-settings').onclick = () => open()
  byId('locate').onclick = () => open('map-page')
  byId('stamps').onclick = () => open('album')
  byId('atlas').onclick = () => open('map-page')
  for (const [id, origin] of [
    ['bag-wardrobe', 'backpack'],
    ['settings-wardrobe', 'options'],
  ]) {
    byId(id).onclick = () => {
      returnFromCloset = origin
      open('wardrobe')
    }
  }
  byId('open-bag').onclick = () => open('backpack')
  byId('fullscreen').onclick = () => {
    close()
    void fullScreen()
  }
  panel.addEventListener('click', (e) => {
    if (e.target !== panel) return
    const r = panel.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close()
  })
  bindDialog(panel, { close, bagKey: pockets.keydown })
  let last = performance.now(),
    view = '',
    lastTime = '',
    prompt = ''
  const updateTrial = trialHud(game, byId('trail-cue'))
  let activity: ((dt: number) => void) | undefined
  let raf = 0
  let paused = !!options.startPaused
  function render(now: number) {
    raf = 0
    if (document.hidden || locked || paused) return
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
    const time = hooks.clock(Date.now())
    photos.beforeFrame(now, transitioning)
    if (game.takingPhoto) inspector?.hideLines()
    const f = game.step(dt, input, time, hooks.contacts())
    if (panel.open && !byId('wardrobe').hidden) closet.check(now)
    photos.finishFrame()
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
      if (hint.textContent !== label) hint.textContent = label
      hint.classList.toggle('blocked', !site.clear)
    }
    const a = game.near(),
      action =
        game.toys.target(game)?.label ??
        (a ? (game.seated ? '起身' : game.play.visitOnly(a.id) ? '收集到访纪念' : a.title) : '')
    if (action !== prompt) {
      button.hidden = !action
      button.querySelector('span')!.textContent = action
      prompt = action
    }
    if (game.speed > 0) hintEnd = Math.min(hintEnd, game.time + 4.3)
    hints.style.opacity =
      game.time < hintEnd && !a && speech.hidden && (f.seconds < -10 || f.seconds >= SHOW) ? '1' : '0'
    inspector?.tick(delta, a)
    raf = requestAnimationFrame(render)
  }
  function updateActivity() {
    const active = !document.hidden && !locked && !paused
    audio.focus(active)
    if (!active) {
      photos.cancel()
      cancelAnimationFrame(raf)
      raf = 0
    } else if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(render)
    }
  }
  document.addEventListener('visibilitychange', updateActivity)
  canvas.addEventListener('webglcontextlost', (e) => {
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
    game.sunlight.invalidate()
    game.session.note({ type: 'context', state: 'restored' })
    locked = false
    byId('boot').hidden = true
    if (!paused) canvas.focus({ preventScroll: true })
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
      toggleSound,
      sensitivity: () => value('sensitivity').valueAsNumber / 10,
      busy: () =>
        !!(
          transitioning ||
          locked ||
          game.play.inputBlocked ||
          panel.open ||
          game.seated ||
          game.takingPhoto ||
          game.selfie ||
          game.tripod.viewing ||
          !byId('cancel-capture').hidden ||
          (game.trail.current > 0 && game.trail.current < parcels.length) ||
          game.focus.held > 0
        ),
      clearEffects: () => game.toys.clear(),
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
  if (paused) updateActivity()
  else render(performance.now())
  byId('boot').hidden = true
  hud.hidden = false
  if (!canSave) tip('浏览器存储不可用，收集进度可能无法保存')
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
