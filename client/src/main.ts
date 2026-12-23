import backdrop from './login-garden.jpg'
import { paint } from '../../src/icons.ts'
import type { Find, Hooks } from '../../src/hooks.ts'
import { Session, ApiError, probe } from './api.ts'
import { Room, type Resume } from './room.ts'
import { Monitor } from './monitor.ts'
import './style.css'

function multiplayer() {
  let api: Hooks
  let host: import('../../src/start.ts').ActivityHost
  let starting: Promise<Hooks> | undefined
  let atDoor = true
  const probing = new AbortController()
  const stats = new Monitor()
  const invites = { allow: true }
  document.body.classList.add('at-door')
  const scene = document.createElement('div')
  scene.id = 'lobby-scene'
  scene.style.setProperty('--garden-photo', 'url("' + backdrop + '")')
  document.body.append(scene)
  function startGame() {
    if (!starting)
      starting = new Promise<Hooks>((resolve, reject) => {
        void import('../../src/start.ts')
          .then(({ boot }) =>
            boot({
              exposeHooks: false,
              ready(hooks, activityHost) {
                host = activityHost
                api = hooks
                stats.attach(api)
                if (dialog.open) unblock ??= api.suspendInput()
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
  button.className = 'glass'
  button.innerHTML = '<i aria-hidden="true"></i><strong>进入联机模式</strong><small hidden></small>'
  paint(button.querySelector('i')!, 'fox')
  const title = button.querySelector('strong')!,
    count = button.querySelector('small')!
  const leave = document.createElement('button')
  leave.id = 'leave-room'
  leave.className = 'glass'
  leave.textContent = '返回单机'
  leave.hidden = true
  tools.prepend(button, leave)
  const labels = document.createElement('div')
  labels.id = 'guest-tags'
  labels.setAttribute('aria-hidden', 'true')
  document.getElementById('hud')!.prepend(labels)

  const dialog = document.createElement('dialog')
  dialog.id = 'room-dialog'
  dialog.setAttribute('aria-labelledby', 'room-title')
  dialog.innerHTML =
    '<form id="room-form">' +
    '<div id="room-brand"><span>2027</span><strong>联机版</strong><small id="room-state" role="status">正在连接…</small></div>' +
    '<div class="room-line"><div class="room-duo" aria-hidden="true"><i></i><i></i></div><h2 id="room-title">一起跨年</h2><button type="button" id="room-back" aria-label="关闭">×</button></div>' +
    '<p id="room-sub">使用分配给你的账号登录，联机存档与单机分开保存。</p>' +
    '<div id="room-login">' +
    '<label>账号<input name="account" autocomplete="username" spellcheck="false" autocapitalize="none" required minlength="3" maxlength="24" placeholder="输入游戏账号"></label>' +
    '<label>密码<input type="password" name="password" autocomplete="current-password" required maxlength="256" placeholder="输入密码"></label></div>' +
    '<label id="room-rename" hidden>显示昵称<input name="nickname" spellcheck="false" autocomplete="off" maxlength="24" placeholder="输入昵称"></label>' +
    '<p id="room-error" role="status" aria-live="polite" hidden></p>' +
    '<div class="room-actions"><button type="button" id="room-cancel">继续单机</button><button type="submit" id="room-submit">登录并进入</button></div></form>'
  document.body.append(dialog)
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!
  paint(el('.room-duo i'), 'fox')
  paint(el('.room-duo i+i'), 'rabbit')
  const form = el<HTMLFormElement>('form'),
    submit = el<HTMLButtonElement>('#room-submit')
  const account = el<HTMLInputElement>('[name=account]'),
    password = el<HTMLInputElement>('[name=password]'),
    nickname = el<HTMLInputElement>('[name=nickname]')
  const error = el('#room-error')
  let session: Session | undefined, room: Room | undefined, unblock: (() => void) | undefined
  let retry = 0,
    timer = 0,
    waiting = 0,
    editing = false,
    restore: Resume | undefined
  const finds = new Map<string, Find>()
  const clear = () => {
    error.hidden = true
    error.textContent = ''
    submit.disabled = false
    submit.textContent = editing ? '保存昵称' : '登录并进入'
  }
  function fail(text: string) {
    clear()
    error.textContent = text
    error.hidden = false
  }
  function dismiss() {
    probing.abort()
    atDoor = false
    document.body.classList.remove('at-door')
    scene.remove()
    if (dialog.open) dialog.close()
    password.value = ''
    unblock?.()
    unblock = undefined
    document.getElementById('world')?.focus({ preventScroll: true })
  }
  function open(rename: boolean) {
    editing = rename
    clear()
    el('#room-title').textContent = rename ? '修改昵称' : atDoor ? '芙芙的跨年夜' : '一起跨年'
    el('#room-sub').textContent = rename
      ? '昵称可用 1–12 个汉字、字母或数字，请勿填写 QQ 号。'
      : '使用分配给你的账号登录，联机存档与单机分开保存。'
    el('#room-cancel').textContent = rename ? '取消' : '进入单机版'
    el('#room-login').hidden = rename
    el('#room-rename').hidden = !rename
    account.disabled = password.disabled = rename
    nickname.disabled = !rename
    nickname.required = rename
    nickname.value = room?.nameText ?? ''
    if (api) unblock ??= api.suspendInput()
    document.exitPointerLock?.()
    if (!dialog.open) dialog.showModal()
    const field = rename ? nickname : account.value ? password : account
    field.focus()
    field.select()
  }
  function solo(message?: string, keepForm = false) {
    clearTimeout(timer)
    clearTimeout(waiting)
    const old = session
    session = undefined
    room?.dispose()
    room = undefined
    old?.close()
    button.disabled = false
    button.removeAttribute('data-online')
    button.title = '进入联机模式'
    leave.hidden = count.hidden = true
    title.textContent = '进入联机模式'
    stats.status = keepForm && atDoor ? '服务器在线' : '单机模式'
    stats.online = 0
    stats.reset()
    finds.clear()
    invites.allow = true
    retry = 0
    restore = undefined
    if (keepForm) {
      if (message) fail(message)
      return
    }
    dismiss()
    void startGame()
      .then((game) => {
        if (message) game.notify(message)
      })
      .catch(() => {
        // A chunk can disappear during a rollout before boot() has installed
        // its error handler. Keep any more specific WebGL error from boot().
        const reload = document.getElementById('reload') as HTMLButtonElement
        if (!reload.hidden) return
        document.getElementById('boot')!.hidden = false
        document.getElementById('loading')!.textContent = '游戏资源加载失败，请重新加载。'
        reload.hidden = false
        reload.onclick = () => location.reload()
        reload.focus({ preventScroll: true })
      })
  }
  function disconnected(current: Session, code: number) {
    if (current !== session) return
    clearTimeout(waiting)
    stats.code = code
    const wasOnline = room?.ready || retry > 0
    if (room?.ready) restore = room.resume()
    room?.dispose()
    room = undefined
    if (!wasOnline) {
      if (atDoor && ![4001, 4003, 4004].includes(code)) solo('联机暂时不可用，已进入单机版')
      else solo(code === 4003 ? '花园已满，请稍后再试' : '暂时无法进入联机花园，可以继续单机游玩。', true)
      return
    }
    if (dialog.open) dismiss()
    if ([4001, 4003, 4004, 4009].includes(code) || retry >= 2) {
      solo(code === 4001 || code === 4004 ? '登录已失效，已返回单机' : '联机暂时不可用，已返回单机')
      return
    }
    retry++
    stats.reconnects++
    stats.status = '重连中 · ' + retry + '/2'
    button.disabled = true
    title.textContent = '正在重连'
    count.hidden = true
    leave.hidden = false
    // Gameplay is temporarily frozen. The return button stays operable
    // through a separate native dialog while the game HUD is inert.
    unblock ??= api.suspendInput()
    reconnect.hidden = false
    reconnect.showModal()
    timer = window.setTimeout(() => void connect(current), retry * 800)
  }
  const reconnect = document.createElement('dialog')
  reconnect.id = 'room-retry'
  reconnect.innerHTML = '<strong>连接中断，正在重连…</strong><button type="button">返回单机</button>'
  document.body.append(reconnect)
  function closeRetry() {
    if (reconnect.open) reconnect.close()
    reconnect.hidden = true
  }
  reconnect.oncancel = (e) => {
    e.preventDefault()
    closeRetry()
    solo()
  }
  reconnect.querySelector('button')!.onclick = () => {
    closeRetry()
    solo()
  }
  async function connect(current: Session) {
    if (session !== current) return
    try {
      if (!retry) stats.status = '正在入场'
      if (!api) {
        submit.textContent = '正在加载花园…'
        await startGame()
        if (current !== session) return
      }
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
            button.title = name + '，点击修改昵称'
            button.dataset.online = 'true'
            count.textContent = n + ' 人在线'
            count.hidden = leave.hidden = false
          },
          renamed(reason) {
            if (!dialog.open || !editing) return
            if (reason) fail(reason)
            else {
              dismiss()
              api.notify('昵称已更新')
            }
          },
        },
        finds
      )
      room = active
      const lost = (code: number) => {
        if (active !== room || current !== session) return
        closeRetry()
        disconnected(current, code)
      }
      stats.reset()
      socket.onclose = (e) => lost(e.code)
      waiting = window.setTimeout(() => lost(1006), 6500)
      active.start(
        restore,
        () => {
          clearTimeout(waiting)
          stats.status = socket.url.startsWith('wss:') ? 'WSS · 已连接' : 'WS · 本地连接'
          retry = 0
          restore = undefined
          button.disabled = false
          closeRetry()
          dismiss()
          account.value = ''
        },
        () => lost(4009)
      )
    } catch (e) {
      if (current !== session) return
      closeRetry()
      if (retry) disconnected(current, e instanceof ApiError && e.status === 401 ? 4001 : 1006)
      else if (atDoor && (!(e instanceof ApiError) || e.status >= 500)) solo('联机暂时不可用，已进入单机版')
      else {
        if (atDoor) el('#room-state').textContent = '服务器在线'
        solo(e instanceof ApiError ? e.message : '暂时无法连接，可以继续单机游玩。', true)
      }
    }
  }

  button.onclick = () => {
    open(!!room?.ready)
  }
  leave.onclick = () => solo('已返回单机')
  const cancel = () => {
    if (editing) dismiss()
    else solo()
  }
  el('#room-back').onclick = el('#room-cancel').onclick = cancel
  dialog.oncancel = (e) => {
    e.preventDefault()
    if (!atDoor) cancel()
  }
  form.oninput = () => {
    if (!submit.disabled) clear()
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (submit.disabled) return
    if (submit.type === 'button') return location.reload()
    clear()
    if (editing) {
      const value = nickname.value.trim()
      if (value === room?.nameText) {
        dismiss()
        return
      }
      if (!/^[\p{Script=Han}A-Za-z0-9]{1,12}$/u.test(value) || /\d{5}/.test(value)) {
        fail('请输入有效昵称，不能含连续 5 位数字。')
        return
      }
      if (!room?.rename(value)) {
        fail('连接中断，请稍后再试。')
        return
      }
      submit.disabled = true
      submit.textContent = '正在保存…'
      return
    }
    const user = account.value.trim()
    if (!/^[A-Za-z0-9_]{3,24}$/.test(user)) {
      fail('请输入分配给你的游戏账号。')
      return
    }
    if (atDoor) {
      probing.abort()
      el('#room-state').textContent = '联机登录中'
    }
    const current = new Session()
    session = current
    submit.disabled = true
    submit.textContent = '正在登录…'
    stats.status = '登录中'
    try {
      const login = current.login(user, password.value)
      password.value = ''
      await login
      if (session === current) await connect(current)
    } catch (e) {
      if (session !== current) return
      if (atDoor && (!(e instanceof ApiError) || e.status >= 500)) {
        solo('联机暂时不可用，已进入单机版')
        return
      }
      if (atDoor) el('#room-state').textContent = '服务器在线'
      solo(e instanceof ApiError ? e.message : '暂时无法连接，可以继续单机游玩。', true)
    }
  }
  window.addEventListener('pagehide', () => {
    if (!api) {
      probing.abort()
      session?.close()
      session = undefined
      return
    }
    closeRetry()
    solo()
  })
  // BFCache may freeze an aborted request or an in-flight login.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload()
  })
  stats.status = '探测中'
  open(false)
  void probe(probing.signal).then((ok) => {
    if (probing.signal.aborted || !atDoor || session) return
    if (ok === 'outdated') {
      stats.status = '版本不一致'
      el('#room-state').textContent = '请刷新页面'
      fail('联机版本已更新，请刷新页面或选择进入单机版。')
      submit.textContent = '刷新页面'
      submit.type = 'button'
      submit.onclick = () => location.reload()
      return
    }
    if (!ok) {
      solo('联机暂时不可用，已进入单机版')
      return
    }
    stats.status = '服务器在线'
    const status = el('#room-state')
    status.dataset.ready = 'true'
    status.textContent = '服务器在线'
  })
}

multiplayer()
