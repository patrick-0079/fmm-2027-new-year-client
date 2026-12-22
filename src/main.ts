import { pads, targets, strike } from './fair.ts'
import { bindDialog, focusPage, hudBindings, initKeycaps } from './keyboard.ts'
import { clues } from './wonders.ts'
import { Game } from './game.ts'
import './backpack.css'
import { Backpack, isLauncher, isRocket, isSupply, type Item } from './inventory.ts'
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
import { deviceNotice, SHOW, zoneAt, zoneKeys, type Zone } from './rules.ts'
import { drawMap } from './atlas.ts'
import { journal, interact, load, save, drawSecrets } from './journal.ts'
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

async function start() {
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
  game.toys.onSound = (cue, pan, v) => audio.toy(cue, pan, v)
  const stored = load('seed')
  const seed = stored ? Number(stored) : Math.floor(Math.random() * 4294967296)
  game.seed = Number.isInteger(seed) ? seed >>> 0 : 2027
  const canSave = save('seed', String(game.seed))
  for (const id of load('pieces').split(',')) if (isPiece(id)) game.pieces.add(id)
  game.pack = new Backpack(load('inventory'), game.pieces)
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
  const collect = journal()
  const value = (id: string) => byId<HTMLInputElement>(id)
  const reduced = value('reduce')
  const leftUse = value('left-use')
  leftUse.checked = load('left-use') === 'true'
  function mouseGuide() {
    byId('mouse-guide').textContent = leftUse.checked
      ? '左键或 R 使用道具，空手时左键挥手。按 X 随时挥手，Q 或 Esc 释放鼠标。'
      : '左键挥手，点按右键或按 R 使用道具。设置中可改用左键，Q 或 Esc 释放鼠标。'
  }
  mouseGuide()
  leftUse.onchange = () => {
    mouseGuide()
    save('left-use', String(leftUse.checked))
  }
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
  // A throw can cross districts. Trigger the target without awarding a visit stamp.
  game.toys.onHit = (id) => {
    const location = targets.includes(id) ? 'range' : id
    const target = game.land.actions.find((a) => a.id === location)
    if (!target || game.away) return
    const motion = game.districts.get(zoneAt(target.x, target.z))?.motion
    if (!motion) return
    motion.trigger(id)
    const previousWins = motion.state.count('bullseye') + motion.state.count('tuneWin')
    const feedback = strike(motion, id)
    const win = previousWins < motion.state.count('bullseye') + motion.state.count('tuneWin')
    const offset = (targets.indexOf(id) - 1) * 1.019
    const reaction =
      location === 'range'
        ? {
            ...target,
            id,
            x: target.x + offset * Math.cos(target.angle),
            z: target.z - offset * Math.sin(target.angle),
          }
        : target
    game.details.start(reaction, game.time)
    audio.action(id, win)
    if (feedback) tip(feedback)
    if (id === 'bell') game.wonders.meet(game, target)
    else if (id.startsWith('snow')) tip('啪嗒！雪人换了条围巾')
    else if (id === 'apple') tip('小心，苹果落下来啦')
  }
  game.wonders.onReveal = (key) => {
    const [name, , text, icon] = clues[key]
    pockets.sync()
    tip('手帐拾遗 · ' + name)
    say(name, text, icon)
    audio.discovery(key)
  }
  const inspector = __GAME_DEBUG__
    ? await import('./debug.ts')
        .then(({ debug }) => debug(game, tip, controls.release, () => ring(true)))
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
    panel.close()
    canvas.focus({ preventScroll: true })
  }
  const closet = wardrobeUI(game, portrait, (changed) => {
    if (changed) audio.action('dress')
    const saved = pockets.sync()
    close()
    if (changed && saved === false) {
      if (panel.open) {
        panel.close()
        canvas.focus({ preventScroll: true })
      }
      tip('浏览器未允许保存，搭配仅本次有效')
    } else if (changed && !panel.open) tip('已换上新搭配')
  })
  const photos = cameraUI(game, {
    tip,
    open: () => open('photo-page'),
    close,
    click: () => audio.action('shutter'),
    sound: (id) => audio.action(id),
    sync: pockets.sync,
  })
  let transitioning = false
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
    controls.release()
    photos.cancel()
    game.halt()
    transitioning = true
    byId('crossfade').classList.add('active')
    speech.hidden = true
    hintEnd = 0
    tipBox.hidden = true
    audio.action('travel')
    // Prioritise the tiny meadow palette for a returning player who rings
    // immediately after loading. A slow CDN must never strand them in a fade.
    const palette = game.away ? Promise.resolve() : loadDistrict('meadow')
    const deadline = new Promise<void>((resolve) => window.setTimeout(resolve, 760))
    window.setTimeout(
      async () => {
        await Promise.race([palette, deadline])
        game.travel(trial)
        displayBell()
        controls.release()
        requestAnimationFrame(() => {
          byId('crossfade').classList.remove('active')
          transitioning = false
          if (game.away) tip('按 L 或点月光铃，回到出发的地方')
        })
      },
      game.reduced ? 0 : 277
    )
  }
  function open(section = 'options') {
    controls.release()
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
  }
  let mailbox: Action | undefined
  const writeCard = postOffice(open, close, (saved) => {
    if (!mailbox) return
    respond(mailbox)
    if (!saved) tip('浏览器未允许保存，贺卡只在本次散步中可见')
    mailbox = undefined
  })
  function act() {
    const a = game.near()
    if (!a) return
    if (a.id === 'post') {
      mailbox = a
      writeCard()
    } else respond(a)
  }
  function respond(a: Action) {
    const wasSeated = game.seated
    const lines = interact(game, a)
    if (!wasSeated) game.details.start(a, game.time)
    if (isPiece(a.id)) {
      game.pack.collect(a.id as Item, game.ready)
      displayBell()
    }
    if (!game.trialVisit) {
      const pickup: Record<string, Item> = {
        florist: 'flowers',
        balloons: 'helium',
      }
      if (pickup[a.id]) game.pack.add(pickup[a.id])
    }
    if (a.id === 'tailor' || a.id === 'wardrobe') {
      returnFromCloset = ''
      open('wardrobe')
    }
    pockets.sync()
    const stamp = game.trialVisit ? '' : collect(a.id)
    if (stamp) tip(stamp)
    if (lines) say(...lines)
    if (game.seated && !wasSeated) tip('按移动键或再次互动即可起身')
    if (!game.seated && !wasSeated) {
      if (pads.includes(a.id)) {
        const motion = game.motion
        const previous = motion.state.count('tuneWin')
        tip(strike(motion, a.id))
        audio.action(a.id, motion.state.count('tuneWin') > previous)
      } else audio.action(a.id)
      game.wonders.meet(game, a)
    }
  }
  function use(id: Item) {
    if (transitioning) return
    if (id === 'camera') return photos.shoot()
    if (panel.open && isLauncher(id)) {
      game.pack.equip(id)
      close()
      return tip(leftUse.checked ? '对准十字，按 R 或左键发射' : '对准十字，按 R 或点按右键发射')
    }
    if (panel.open) close()
    if (id === 'moonbell') return ring()
    if (isPiece(id)) return open('bell-page')
    if (id === 'sparkler') {
      if (game.spark > 0) return tip('手上的仙女棒还亮着呢')
      game.ignite()
      audio.action('sparks')
    } else if (id === 'lantern') {
      game.lamp = !game.lamp
      audio.action('dress')
      tip(game.lamp ? '点亮了提灯' : '提灯已熄灭')
    } else if (id === 'flowers' || id === 'helium') {
      if (id === 'flowers') game.bouquet = !game.bouquet
      if (id === 'helium') game.balloon = game.balloon >= 3 ? -1 : game.balloon + 1
      audio.action('dress')
    } else if (id === 'shell') {
      audio.action('shell')
      if (game.away) game.wonders.listen(game)
      tip(game.away ? '听，点点浮光在往水母的方向走' : '贴近海螺，能听见花海远处的潮声')
    } else if (isSupply(id) || id === 'snowball') {
      const problem = game.toys.launch(game, id)
      if (problem) return tip(problem)
      if (isRocket(id)) tip('抬头看，烟花会在发射点正上方绽放')
    }
    game.swing()
    pockets.sync()
  }
  function run(key: string) {
    if (transitioning) return
    if (key === 'MousePrimary') key = leftUse.checked && game.pack.hand ? 'Use' : 'Swing'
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
      case 'KeyR':
        if (game.pack.hand) use(game.pack.hand)
        else if (game.near()) act()
        else tip('按数字键或滚轮选中物品，按 B 整理背包')
        break
      case 'Slash':
        open('key-page')
        break
      case 'Home':
        if (game.away) ring()
        else {
          controls.release()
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
        save('view', game.first ? 'first' : 'third')
        tip(game.first ? '第一人称' : '第三人称')
        break
      case 'KeyE':
        act()
        break
      case 'KeyM':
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
      case 'Escape':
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
        open()
        break
      case 'KeyO':
      case 'Tab':
        open()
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
  let raf = 0
  function render(now: number) {
    raf = 0
    if (document.hidden || locked) return
    const delta = Math.max(0, (now - last) / 1000),
      dt = Math.min(0.086, delta)
    last = now
    game.adapt(delta)
    if (transitioning) controls.release()
    const input = controls.read(dt, value('sensitivity').valueAsNumber / 10)
    const time = Date.now()
    photos.beforeFrame(now, transitioning)
    if (game.takingPhoto) inspector?.hideLines()
    const f = game.step(dt, input, time)
    if (panel.open && !byId('wardrobe').hidden) closet.check(now)
    photos.finishFrame()
    photos.sync()
    document.body.classList.toggle('view-first', game.eyeMode)
    if (byId('stance').hidden === game.crouching) {
      byId('stance').hidden = !game.crouching
      byId('crouch').setAttribute('aria-pressed', String(game.crouching))
    }
    pockets.sync()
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
    const a = game.near(),
      action = a ? (game.seated ? '起身' : a.title) : ''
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
  document.addEventListener('visibilitychange', () => {
    audio.focus(!document.hidden && !locked)
    if (document.hidden) {
      photos.cancel()
      cancelAnimationFrame(raf)
      raf = 0
    } else if (!raf) {
      last = performance.now()
      raf = requestAnimationFrame(render)
    }
  })
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    locked = true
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
    locked = false
    byId('boot').hidden = true
    canvas.focus({ preventScroll: true })
    audio.focus(!document.hidden)
    last = performance.now()
    if (!raf && !document.hidden) raf = requestAnimationFrame(render)
  })
  if (__GAME_DEBUG__ && import.meta.env.DEV) Object.assign(window, { game, audio })
  render(performance.now())
  byId('boot').hidden = true
  hud.hidden = false
  if (!canSave) tip('浏览器存储不可用，收集进度可能无法保存')
  // One scene, staged construction. Walking to an unfinished area always
  // takes priority, even if a request for its pack is still pending.
  for (const id of zoneKeys.slice(1)) {
    await new Promise<void>((done) => setTimeout(done, 390))
    await loadDistrict(id)
  }
}
start().catch((e) => failed('花园加载失败，请重新加载。', e))
