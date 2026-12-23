import { command, isRebinding, onBindings, textInput } from '../../src/bindings.ts'
import { onlineGuide, onlineKeys, onlineTitle } from './online.ts'
import { paint } from '../../src/icons.ts'
import type { Find, Hooks } from '../../src/hooks.ts'
import { Session, ApiError } from './api.ts'
import { Room, type Resume } from './room.ts'
import { Monitor } from './monitor.ts'
import { createDoor, type SaveLogin } from './door.ts'
import './style.css'

function multiplayer() {
  onlineKeys()
  let api: Hooks
  let host: import('../../src/start.ts').ActivityHost
  let starting: Promise<Hooks> | undefined
  let session: Session | undefined, room: Room | undefined, unblock: (() => void) | undefined
  let retry = 0,
    timer = 0,
    waiting = 0
  let restore: Resume | undefined
  const finds = new Map<string, Find>()
  const stats = new Monitor()
  const invites = { allow: true }
  function startGame() {
    if (!starting)
      starting = new Promise<Hooks>((resolve, reject) => {
        void import('../../src/start.ts')
          .then(({ boot }) =>
            boot({
              exposeHooks: false,
              startPaused: true,
              ready(hooks, activityHost) {
                host = activityHost
                api = hooks
                stats.attach(api)
                onlineGuide()
                unblock ??= api.suspendInput()
                resolve(api)
              },
            })
          )
          .then((result) => {
            if (!result) reject(Error('无法加载花园'))
          })
          .catch(reject)
      })
    return starting
  }
  const tools = document.getElementById('hud-tools')!
  const button = document.createElement('button')
  button.id = 'enter-room'
  button.className = 'glass icon'
  button.dataset.priority = '4'
  button.type = 'button'
  const renameLabel = () => onlineTitle(button, '修改昵称', 'Backslash')
  renameLabel()
  onBindings(renameLabel)
  window.addEventListener(
    'keydown',
    (event) => {
      if (
        !room?.ready ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        isRebinding() ||
        textInput(event) ||
        document.querySelector('dialog[open]') ||
        host.busy() ||
        command(event, 'play') !== 'Backslash'
      )
        return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) button.click()
    },
    true
  )
  button.innerHTML = '<i aria-hidden="true"></i>'
  paint(button.querySelector('i')!, 'fox')
  const identity = document.createElement('div')
  identity.id = 'room-identity'
  identity.className = 'glass'
  identity.innerHTML = '<strong></strong><small hidden></small>'
  document.querySelector('#topbar .place')!.after(identity)
  const title = identity.querySelector('strong')!,
    count = identity.querySelector('small')!
  const leave = document.createElement('button')
  leave.id = 'leave-room'
  leave.type = 'button'
  leave.textContent = '退出登录'
  leave.hidden = true
  document.querySelector('#options .menu-actions')!.prepend(leave)
  tools.prepend(button)
  const labels = document.createElement('div')
  labels.id = 'guest-tags'
  labels.setAttribute('aria-hidden', 'true')
  document.getElementById('hud')!.prepend(labels)

  const door = createDoor(stats, {
    login(user, password, save) {
      const current = new Session()
      session = current
      void current.login(user, password).then(
        () => connect(current, save),
        (error) => loginFailed(current, error)
      )
    },
    rename(name) {
      if (name !== room?.nameText) return !!room?.rename(name)
      resume()
      return true
    },
    cancel: resume,
  })
  const reconnect = document.createElement('dialog')
  reconnect.id = 'room-retry'
  reconnect.innerHTML = '<strong>连接中断，正在重连…</strong><button type="button">退出登录</button>'
  document.body.append(reconnect)
  reconnect.setAttribute('closedby', 'none')
  reconnect.oncancel = (e) => e.preventDefault()
  reconnect.querySelector('button')!.onclick = leave.onclick = () => {
    const panel = document.querySelector<HTMLDialogElement>('#panel')
    if (panel?.open) panel.close()
    signOut()
  }
  button.onclick = () => {
    if (!room?.ready) return
    unblock ??= api.suspendInput()
    door.edit(room.nameText)
  }
  function pause() {
    if (!api) return
    unblock ??= api.suspendInput()
    host.setPaused(true)
  }
  function resume() {
    if (!room?.ready) return
    if (reconnect.open) reconnect.close()
    door.hide()
    unblock?.()
    unblock = undefined
    host.setPaused(false)
    document.getElementById('world')?.focus({ preventScroll: true })
  }
  function stop() {
    clearTimeout(timer)
    clearTimeout(waiting)
    const old = session
    session = undefined
    pause()
    room?.dispose()
    room = undefined
    if (reconnect.open) reconnect.close()
    button.removeAttribute('data-online')
    leave.hidden = count.hidden = true
    title.textContent = count.textContent = ''
    stats.online = 0
    stats.reset()
    finds.clear()
    invites.allow = true
    retry = 0
    restore = undefined
    return old?.close()
  }
  function signOut(message = '') {
    const closing = stop()
    door.show(message, closing)
  }
  function loginFailed(current: Session, error: unknown) {
    if (session !== current) return
    void stop()
    if (error instanceof ApiError && error.status < 500) door.ready(error.message)
    else door.problem('无法连接服务器，请检查网络后重试。')
  }
  function disconnected(current: Session, code: number) {
    if (current !== session) return
    clearTimeout(waiting)
    stats.code = code
    const wasOnline = room?.ready || retry > 0
    if (room?.ready) restore = room.resume()
    pause()
    room?.dispose()
    room = undefined
    if (code === 4001 || code === 4004) return signOut('登录已失效，请重新登录。')
    if (code === 4003) return signOut('花园已满，请稍后再试。')
    if (code === 4009) return signOut('联机数据异常，请刷新页面后重试。')
    if (!wasOnline) return loginFailed(current, new Error())
    if (retry >= 2) return signOut('连接中断，重连两次未成功，请重新登录。')
    door.hide()
    retry++
    stats.reconnects++
    stats.status = '重连中 · ' + retry + '/2'
    reconnect.querySelector('strong')!.textContent = '连接中断，正在重连（' + retry + '/2）…'
    if (!reconnect.open) reconnect.showModal()
    timer = window.setTimeout(() => void connect(current), retry * 800)
  }
  async function connect(current: Session, save?: SaveLogin) {
    if (session !== current) return
    if (!retry) stats.status = '正在入场'
    if (!api) {
      door.loading()
      try {
        await startGame()
      } catch {
        if (current !== session) return
        void stop()
        const details =
          !document.getElementById('reload')!.hidden && document.getElementById('loading')!.textContent
        door.problem(details || '游戏资源加载失败，请刷新页面重试。', true)
        return
      }
      if (current !== session) return
    }
    try {
      const socket = await current.open()
      if (current !== session) {
        socket.close()
        return
      }
      const active = new Room(
        api,
        host,
        socket,
        stats,
        {
          invites,
          roster(name, n) {
            title.textContent = name
            renameLabel()
            button.dataset.online = 'true'
            count.textContent = n + ' 人在线'
            count.hidden = leave.hidden = false
          },
          renamed(reason) {
            if (reason) door.renamed(reason)
            else {
              resume()
              api.notify('昵称已更新')
            }
          },
        },
        finds
      )
      room = active
      const lost = (code: number) => {
        if (active === room) disconnected(current, code)
      }
      stats.reset()
      socket.onclose = (e) => lost(e.code)
      waiting = window.setTimeout(() => lost(1006), 6500)
      active.start(
        restore,
        () => {
          if (active !== room || current !== session) return
          clearTimeout(waiting)
          stats.status = socket.url.startsWith('wss:') ? 'WSS · 已连接' : 'WS · 本地连接'
          retry = 0
          restore = undefined
          resume()
          save?.((text) => {
            if (session === current) api.notify(text)
          })
        },
        () => lost(4009)
      )
    } catch (e) {
      if (session !== current) return
      if (!retry) return loginFailed(current, e)
      const status = e instanceof ApiError ? e.status : 0
      disconnected(current, status === 401 ? 4001 : status === 409 ? 4003 : 1006)
    }
  }
  window.addEventListener('pagehide', () => {
    void stop()
    door.hide()
  })
  // BFCache may freeze an aborted request or an in-flight login.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload()
  })
  door.show()
}

multiplayer()
