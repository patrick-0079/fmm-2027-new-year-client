import './style.css'
import { returnSolo } from './return.ts'
import { paintAll, paint } from '../.engine/src/icons.ts'
import { isRocket, isSuit, objects, outfits, type ObjectId } from '../.engine/src/inventory.ts'
import { MIDNIGHT, SHOW } from '../.engine/src/rules.ts'
import { createScene } from './scene.ts'
import { lookColor } from './visuals.ts'
import { gardenMap } from './atlas.ts'
import { bag, get } from './bag.ts'
import { connection } from './link.ts'
import { nicknameEditor } from './nickname.ts'
import { playSolo } from './solo.ts'
import type { Message, Player } from './types.ts'

paintAll()
const canvas = get<HTMLCanvasElement>('world')
const error = get('state')
get('cancel').onclick = returnSolo
function start() {
  if (!canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })) {
    error.textContent = '需要支持 WebGL 2 的浏览器，请开启硬件加速后刷新。'
    return
  }
  const scene = createScene(canvas, {
    send: (value): boolean => link.command({ type: 'presence', value }),
    signal: (target): boolean => link.command({ type: 'wave', target }),
    tip: (message) => tip(message),
  })
  const events = new AbortController()
  let disposed = false
  const offerSolo = (yes: boolean) => {
    get('solo').hidden = !yes
    get('cancel').hidden = yes
    get('offlineNote').hidden = !yes
  }
  const slowStart = window.setTimeout(() => {
    if (!ready && !disposed) offerSolo(true)
  }, 3500)
  const players = new Map<number, Player>()
  let id = 0,
    noticeTimer = 0,
    showAt: number | null = null,
    ready = false
  const tip = (text: string) => {
    const el = get('notice')
    el.hidden = false
    el.textContent = text
    clearTimeout(noticeTimer)
    noticeTimer = window.setTimeout(() => (el.hidden = true), 3200)
  }
  const setWaiting = (text: string) => {
    ready = false
    get('notice').hidden = true
    scene.photos.reset()
    names.reset()
    scene.paused(true)
    get<HTMLDialogElement>('backpack').close()
    get<HTMLDialogElement>('gardenMap').close()
    get('state').textContent = text
    get('loading').hidden = false
    get('hud').hidden = true
  }
  const link = connection({
    message,
    snapshot: scene.snapshot,
    controls: scene.controls,
    waiting: (text) => {
      setWaiting(text)
      offerSolo(true)
    },
    latency: (ms) => (get('ping').textContent = ms + ' ms'),
    ended: (reason) => {
      if (disposed) return
      setWaiting(reason)
      offerSolo(true)
    },
  })
  const names = nicknameEditor(
    (yes) => {
      if (disposed) return
      scene.paused(!ready || yes)
      if (ready && !yes) canvas.focus()
    },
    (nickname) => link.command({ type: 'rename', nickname })
  )
  const backpack = bag({
    pause: (yes) => scene.paused(!ready || yes),
    select: scene.select,
    photo: scene.photos.shoot,
    command: (body) => {
      if ('item' in body && typeof body.item === 'string') {
        const shot = scene.plan(body.item)
        if (typeof shot === 'string') {
          tip(shot)
          return false
        }
        return link.command({ ...body, ...shot })
      }
      return link.command(body)
    },
    tip,
  })
  const atlas = gardenMap(scene, players, (yes) => scene.paused(!ready || yes))
  get('openMap').onclick = () => atlas.toggle(id)
  function count() {
    atlas.refresh()
    get('online').textContent = players.size + ' 人在线'
  }
  function message(msg: Message) {
    switch (msg.type) {
      case 'welcome': {
        const reconnecting = id !== 0
        id = msg.id
        players.clear()
        for (const p of msg.players) players.set(p.id, p)
        const self = players.get(id)!
        showAt = msg.showAt
        scene.reset(msg)
        names.update(self.nickname)
        get('name').style.borderBottom = '2px solid ' + lookColor(self.look)
        count()
        backpack.outfits(msg.wardrobe)
        backpack.setStock(msg.stock)
        backpack.wear(self.suit)
        backpack.select(backpack.index)
        clearTimeout(slowStart)
        offerSolo(false)
        ready = true
        scene.paused(false)
        get('hud').hidden = false
        get('loading').hidden = true
        canvas.focus()
        tip(
          reconnecting
            ? '已重新连接'
            : msg.first
              ? '见面礼已放入背包，按 B 查看。'
              : '欢迎回来，' + self.nickname
        )
        break
      }
      case 'join':
        players.set(msg.player.id, msg.player)
        scene.join(msg.player)
        count()
        break
      case 'leave':
        players.delete(msg.id)
        scene.leave(msg.id)
        count()
        break
      case 'renamed': {
        const p = players.get(msg.id)
        if (!p) break
        p.nickname = msg.nickname
        if (msg.id === id) {
          names.update(msg.nickname)
          tip('昵称已改为「' + msg.nickname + '」')
        } else {
          scene.rename(msg.id, msg.nickname)
          atlas.refresh()
        }
        break
      }
      case 'renameError':
        if (names.visible) names.fail(msg.error)
        else tip(msg.error)
        break
      case 'presence':
        scene.presence(msg.id, msg.presence)
        break
      case 'wave': {
        const player = players.get(msg.id)
        if (!player) break
        scene.wave(msg.id, msg.at)
        if (msg.gesture) scene.gesture(msg.gesture, msg.id === id)
        else if (msg.id === id) tip('你向大家挥了挥手')
        else if (players.size <= 8) tip(player.nickname + ' 向大家挥了挥手')
        break
      }
      case 'dress': {
        const p = players.get(msg.id)
        if (p) p.suit = msg.suit
        scene.dress(msg.id, msg.suit)
        if (msg.id === id) backpack.wear(msg.suit)
        else if (players.size <= 8 && p && isSuit(msg.suit))
          tip(p.nickname + ' 换上了' + outfits[msg.suit].name)
        break
      }
      case 'effect': {
        scene.effect(msg)
        const p = players.get(msg.id)
        if (msg.id !== id && p && players.size <= 8)
          tip(p.nickname + ' 使用了' + objects[msg.item as ObjectId][0])
        else if (msg.id === id && isRocket(msg.item)) tip('抬头看！向上拖动画面或按 ↑')
        break
      }
      case 'show':
        showAt = msg.showAt
        scene.show(showAt)
        tip('全服一起倒数，向上拖动画面看烟花。')
        break
      case 'result':
        scene.setStock(msg.stock)
        backpack.setStock(msg.stock)
        if (!msg.ok) tip(msg.error ?? '操作失败')
        break
      case 'error':
        tip(msg.error)
        break
    }
  }
  const show = get<HTMLButtonElement>('show')
  const clock = get('showClock')
  function frame() {
    if (disposed) return
    const now = link.now()
    scene.frame(now)
    atlas.frame(now)
    if (ready) {
      const live = now >= MIDNIGHT - 10_000 && now < MIDNIGHT + SHOW * 1000
      if (live || (showAt !== null && now >= showAt + SHOW * 1000)) showAt = null
      const target = live ? MIDNIGHT : showAt
      const left = target === null ? -99 : Math.ceil((target - now) / 1000)
      clock.hidden = left <= -2
      const time = left > 0 ? String(left) : '2027'
      if (!clock.hidden && clock.textContent !== time) clock.textContent = time
      show.disabled = target !== null
      const text = target === null ? '一起预演' : live ? '跨年进行中' : '全服预演中'
      if (get('showLabel').textContent !== text) get('showLabel').textContent = text
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  get('camera').onclick = scene.camera
  const sound = get('sound')
  sound.onclick = () => {
    const on = scene.toggleSound()
    sound.setAttribute('aria-pressed', String(on))
    sound.title = on ? '关闭声音（M）' : '开启声音（M）'
    sound.setAttribute('aria-label', sound.title)
    paint(sound.querySelector('i')!, on ? 'sound' : 'mute')
    canvas.focus()
  }
  get('sit').onclick = scene.interact
  get('selfie').onclick = scene.photos.selfie
  get('wave').onclick = () => link.command({ type: 'wave' })
  show.onclick = () => link.command({ type: 'show' })
  canvas.oncontextmenu = (e) => {
    e.preventDefault()
    if (ready && !names.visible && !backpack.open && !atlas.open && !scene.photos.open) backpack.use()
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        !ready ||
        names.visible ||
        scene.photos.open ||
        e.repeat ||
        e.isComposing ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return
      if (e.code === 'KeyN' && !backpack.open && !atlas.open) return names.open()
      if (e.code === 'KeyG' && !backpack.open) return atlas.toggle(id)
      if (atlas.open) return
      if (e.code === 'KeyB' || e.code === 'KeyI') return backpack.toggle()
      if (backpack.open) return
      if (e.code === 'KeyM') sound.click()
      if (e.code === 'KeyE') scene.interact()
      if (e.code === 'KeyH') get('wave').click()
      if (e.code === 'KeyR') backpack.use()
      if (e.code === 'KeyV') scene.camera()
      if (e.code === 'KeyF' && !show.disabled) show.click()
      if (e.code === 'KeyQ') backpack.nextPage()
      if (e.code === 'KeyP') backpack.camera()
      if (e.code === 'KeyT') scene.photos.selfie()
      if (/^Digit[1-7]$/.test(e.code)) backpack.selectSlot(Number(e.code.slice(-1)) - 1)
    },
    { signal: events.signal }
  )
  function dispose() {
    if (disposed) return
    disposed = true
    ready = false
    clearTimeout(slowStart)
    clearTimeout(noticeTimer)
    events.abort()
    link.stop()
    scene.dispose()
    players.clear()
  }
  get('solo').onclick = () => {
    dispose()
    // A best-effort logout never delays local play, even without a network.
    void link.logout().catch(() => {})
    // Keep refresh and the next visit in solo mode after a disconnected switch.
    history.replaceState(null, '', '/login')
    playSolo()
  }
  get('leave').onclick = get('cancel').onclick = async () => {
    link.stop()
    setWaiting('正在离开花园…')
    try {
      await link.logout()
    } catch {
      try {
        const status = await fetch('/login', {
          method: 'HEAD',
          cache: 'no-store',
          signal: AbortSignal.timeout(2400),
        })
        if (!status.ok) throw Error()
      } catch {
        if (!disposed) {
          setWaiting('联机服务器暂时不可用')
          offerSolo(true)
        }
        return
      }
    }
    if (!disposed) returnSolo()
  }
  void link.open()
  window.addEventListener('pagehide', dispose, { once: true, signal: events.signal })
  window.addEventListener(
    'pageshow',
    (e) => {
      if (e.persisted) location.reload()
    },
    { once: true }
  )
}
try {
  start()
} catch (e) {
  error.textContent = '花园加载失败，请检查 WebGL 2 后刷新。'
  console.error(e)
}
