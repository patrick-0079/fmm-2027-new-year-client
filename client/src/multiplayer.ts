import { command, isRebinding, onBindings, textInput } from '../../src/bindings.ts'
import { onlineGuide, onlineKeys, onlineTitle } from './online.ts'
import { paint } from '../../src/icons.ts'
import type { Find, Hooks } from '../../src/hooks.ts'
import { MIDNIGHT, SHOW } from '../../src/rules.ts'
import { nextDelay, reconnectBudget, terminalMessage } from './session/reconnect.ts'
import { Session, ApiError } from './network/api.ts'
import { PackSync } from './session/pack.ts'
import { Room, type Resume } from './session/room.ts'
import { Monitor } from './monitor.ts'
import { createDoor, type SaveLogin } from './door.ts'
import './style.css'
import { screenNotice } from './viewport.ts'
import { snowTouch } from './snow/touch-layout.ts'

import type { GameHandle, MultiplayerPlatform } from './platform/contracts.ts'
import { canonicalOrigin } from './network/target.ts'

export function multiplayer(platform: MultiplayerPlatform): GameHandle {
  const origin = canonicalOrigin(platform.server.origin)
  // A profile-aware host installs its storage namespace after authentication.
  // Reading overrides at the login screen would silently use the web profile.
  if (!platform.onAuthenticated) onlineKeys()
  let api: Hooks
  let host: import('../../src/start.ts').ActivityHost
  let starting: Promise<Hooks> | undefined
  let session: Session | undefined, room: Room | undefined, unblock: (() => void) | undefined
  let retry = 0,
    timer = 0,
    waiting = 0
  let restore: Resume | undefined
  let retryUntil = 0,
    expiry = 0,
    compact = 0
  let holdClock: (() => void) | undefined
  const clearReconnect = () => {
    clearTimeout(expiry)
    clearInterval(compact)
    retryUntil = 0
    holdClock?.()
    holdClock = undefined
    reconnect.removeAttribute('data-compact')
  }
  const finds = new Map<string, Find>()
  const pack = new PackSync()
  const stats = new Monitor()
  const invites = { allow: true }
  function startGame() {
    if (!starting)
      starting = new Promise<Hooks>((resolve, reject) => {
        void import('../../src/start.ts')
          .then(({ boot }) =>
            boot({
              exposeHooks: false,
              touchScenes: [snowTouch],
              startPaused: true,
              // The room owns the screen warning. A CSS-only hide would still consume Back.
              showDeviceNotice: false,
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
  const identity = document.createElement('button')
  identity.type = 'button'
  identity.id = 'room-identity'
  identity.className = 'glass'
  identity.title = '查看在线玩家与网络状态'
  identity.setAttribute('aria-controls', 'online-list')
  identity.setAttribute('aria-expanded', 'false')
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

  const door = createDoor(stats, platform, {
    login(user, password, save) {
      const current = new Session(origin)
      session = current
      void current
        .login(user, password)
        .then(async () => {
          if (session !== current) return
          if (platform.onAuthenticated) {
            await platform.onAuthenticated(user)
            if (session !== current) return
            onlineKeys()
          }
          await connect(current, save)
        })
        .catch((error) => loginFailed(current, error))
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
  // Do not drop a pickup between the interaction and its save receipt. The
  // pending queue lives only for this login, including a short reconnect.
  const saving = document.createElement('dialog')
  saving.id = 'room-saving'
  saving.setAttribute('aria-labelledby', 'room-saving-title')
  saving.innerHTML = `<strong id="room-saving-title" aria-live="polite"></strong>
    <p>保存后会自动退出。现在退出可能丢失刚收集的物品或最近的快捷栏调整。</p>
    <div class="room-actions"><button type="button" autofocus>取消退出</button>
    <button type="button">仍然退出</button></div>`
  document.body.append(saving)
  const [stay, force] = saving.querySelectorAll('button')
  let checking = 0,
    enableExit = 0
  const cancelExit = () => {
    clearInterval(checking)
    clearTimeout(enableExit)
    force.onclick = null
    if (saving.open) saving.close()
  }
  stay.onclick = cancelExit
  saving.oncancel = cancelExit
  function unsaved() {
    if (pack.pending && finds.size) return '收集进度和背包布局尚未保存'
    if (pack.pending) return '背包布局尚未保存'
    return finds.size ? '还有 ' + finds.size + ' 项收集未确认保存' : ''
  }
  function requestExit(proceed: () => void) {
    if (saving.open) return
    const finishExit = () => {
      cancelExit()
      const panel = document.querySelector<HTMLDialogElement>('#panel')
      if (panel?.open) panel.close()
      proceed()
    }
    room?.flushProgress()
    if (!unsaved()) return finishExit()
    const current = session
    const title = saving.querySelector('strong')!
    force.disabled = true
    force.onclick = finishExit
    enableExit = window.setTimeout(() => (force.disabled = false), 1200)
    const check = () => {
      if (session !== current || !saving.open) return cancelExit()
      room?.flushProgress()
      const text = unsaved()
      if (!text) return finishExit()
      if (title.textContent !== text) title.textContent = text
    }
    saving.showModal()
    check()
    checking = window.setInterval(check, 100)
  }
  reconnect.querySelector('button')!.onclick = leave.onclick = () => requestExit(signOut)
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
    cancelExit()
    clearTimeout(timer)
    clearTimeout(waiting)
    const old = session
    clearReconnect()
    session = undefined
    pause()
    room?.dispose()
    room = undefined
    if (reconnect.open) reconnect.close()
    button.removeAttribute('data-online')
    leave.hidden = count.hidden = true
    title.textContent = count.textContent = ''
    identity.removeAttribute('aria-label')
    stats.dismiss()
    stats.online = 0
    stats.reset()
    finds.clear()
    pack.clear()
    stats.unsaved = 0
    invites.allow = true
    retry = 0
    restore = undefined
    return old?.close()
  }
  function signOut(message = '') {
    if (message && unsaved()) message += ' ' + unsaved() + '。'
    const closing = stop()
    if (platform.home && starting) {
      door.hide()
      void Promise.all([closing, door.settled()]).finally(() => platform.home?.(message))
    } else door.show(message, closing)
  }
  function loginFailed(current: Session, error: unknown) {
    if (session !== current) return
    if (error instanceof ApiError && error.status === 412)
      return signOut(
        error.message +
          (platform.home ? '，请返回启动页检查更新或更换服务器。' : '，请刷新页面或联系管理员。')
      )
    // A native document is bound to one save namespace. After the engine
    // starts, a failed first ticket must release it before another account.
    if (platform.home && starting) return signOut('入场未完成，请重新选择服务器。')
    void stop()
    if (error instanceof ApiError && (error.status < 500 || error.status === 503))
      door.ready(error.message + (error.retryMs ? '（' + Math.ceil(error.retryMs / 1000) + ' 秒后）' : ''))
    else door.problem('无法连接服务器，请检查网络后重试。')
  }
  function disconnected(current: Session, code: number, suggested = 0) {
    if (current !== session) return
    if (!reconnect.open) cancelExit()
    clearTimeout(waiting)
    clearTimeout(timer)
    stats.code = code
    const wasOnline = room?.ready || retry > 0
    const carry = room?.ready ? room.timeSource() : undefined
    if (room?.ready) restore = room.resume()
    pause()
    room?.dispose()
    room = undefined
    const terminal = terminalMessage(code)
    if (terminal) return signOut(terminal)
    if (!wasOnline) return loginFailed(current, new Error())
    if (!retryUntil) {
      retryUntil = performance.now() + reconnectBudget
      expiry = window.setTimeout(() => {
        if (session === current && retryUntil) signOut('连接中断已超过 90 秒，请重新登录。')
      }, reconnectBudget)
      if (carry) {
        // Keep the calibrated clock and the existing town renderer during
        // a short interruption. Input and manual launches stay suspended.
        holdClock = api.clock(carry)
        const show = () => {
          const t = carry()
          const playing = t >= MIDNIGHT - 60_000 && t < MIDNIGHT + SHOW * 1000
          reconnect.toggleAttribute('data-compact', playing)
          host.setPaused(!playing)
        }
        show()
        compact = window.setInterval(show, 250)
      }
    }
    const left = retryUntil - performance.now()
    if (left <= 0) return signOut('连接中断已超过 90 秒，请重新登录。')
    door.hide()
    const delay = nextDelay(retry, suggested)
    retry++
    stats.reconnects++
    stats.status = '重连中 · 第 ' + retry + ' 次'
    reconnect.querySelector('strong')!.textContent =
      (code === 1013 ? '服务器暂忙' : '连接中断') +
      '，' +
      Math.ceil(Math.min(left, delay) / 1000) +
      ' 秒后重试'
    if (!reconnect.open) reconnect.showModal()
    if (delay < left) timer = window.setTimeout(() => void connect(current), delay)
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
      const socket = await current.open(retry > 0)
      if (current !== session) {
        socket.close()
        return
      }
      reconnect.querySelector('strong')!.textContent = '正在同步游戏进度…'
      const active = new Room(
        api,
        host,
        socket,
        stats,
        {
          invites,
          beforeMount() {
            // A clock source may only be replaced at a verified welcome frame.
            holdClock?.()
            holdClock = undefined
            clearInterval(compact)
            host.setPaused(true)
          },
          roster(name, n) {
            title.textContent = name
            renameLabel()
            button.dataset.online = 'true'
            count.textContent = n + ' 人在线'
            identity.setAttribute('aria-label', name + '，' + n + ' 人在线，查看在线玩家')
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
        finds,
        pack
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
          clearReconnect()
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
      const status = e instanceof ApiError ? e.status : 0
      if (!retry || status === 412) return loginFailed(current, e)
      disconnected(
        current,
        status === 401 ? 4001 : status === 409 ? 4003 : status === 503 || status === 429 ? 1013 : 1006,
        e instanceof ApiError ? e.retryMs : 0
      )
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
  screenNotice(() => api?.suspendInput())
  return {
    requestExit,
    back() {
      if (saving.open) {
        cancelExit()
        return true
      }
      if (stats.dismiss() || door.back()) return true
      return !reconnect.open && !!room?.back()
    },
    async stop() {
      door.hide()
      await Promise.all([stop(), door.settled()])
    },
  }
}
