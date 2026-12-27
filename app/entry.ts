import { launch } from '../client/src/platform/launch.ts'
import { installHost } from '../src/host.ts'
import { paint } from '../src/icons.ts'
import { profileScope } from '../client/src/platform/profile.ts'
import { canonicalOrigin } from '../client/src/network/target.ts'
import type { GameHandle, ServerTarget } from '../client/src/platform/contracts.ts'
import { device } from './device.ts'
import { layout, listRow, button } from './layout.ts'
import { updatePanel } from './update.ts'
import { serverList, androidServerList, accountVault } from './storage.ts'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
async function start() {
  const { system, port, toggle } = await device((event) => {
    if (event === 'back') back()
    if (event === 'quit') askQuit()
    if (event === 'fullscreen' || event === 'windowed') screenState()
  })
  const { root, about, confirm } = layout(system.info)
  const updates = port && updatePanel(root, system.info, port)
  const vault = accountVault(port)
  const localServers = serverList(
    {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    vault
  )
  let servers = localServers
  const menu = el('welcome-choose'),
    panel = el('welcome-panel'),
    title = el('welcome-title')
  const list = el('welcome-list'),
    note = el('welcome-note')
  const form = el<HTMLFormElement>('server-form')
  const label = form.querySelector<HTMLInputElement>('[name=name]')!
  const origin = form.querySelector<HTMLInputElement>('[name=origin]')!
  const plus = el<HTMLButtonElement>('add-server')
  const status = el('welcome-status')
  let section: 'home' | 'servers' | 'form' | 'accounts' = 'home'
  let editing = false,
    temporaryServer = false,
    saving = false,
    fromList = false,
    busy = false,
    leaving = false,
    revision = 0
  let game: GameHandle | undefined
  document.body.classList.add('native-game')
  document.body.classList.remove('at-door')
  el('boot').hidden = true
  function message(text = '') {
    status.textContent = text
    status.hidden = !text
  }
  try {
    message(sessionStorage.getItem('fmm.return') ?? '')
    sessionStorage.removeItem('fmm.return')
  } catch {
    message()
  }
  function screenState() {
    const b = el('window-mode')
    const active = system.info.fullscreen
    paint(b.querySelector('i')!, active ? 'shrink' : 'full')
    b.title = active ? '退出全屏' : '进入全屏'
    b.setAttribute('aria-label', b.title)
  }
  function show(where: typeof section, heading = '', description = '') {
    const id = ++revision
    section = where
    menu.hidden = where !== 'home'
    panel.hidden = !menu.hidden
    plus.hidden = where !== 'servers'
    form.hidden = where !== 'form'
    list.replaceChildren()
    title.textContent = heading
    note.hidden = !description
    note.textContent = description
    message()
    if (menu.hidden) title.focus({ preventScroll: true })
    root.querySelector('.welcome-scroll')!.scrollTop = 0
    return id
  }
  function question(heading: string, detail: string, action: string, accept: () => void) {
    if (leaving || confirm.open || document.querySelector('#room-saving[open]')) return
    el('confirm-title').textContent = heading
    confirm.querySelector('p')!.textContent = detail
    const yes = el('confirm-yes')
    yes.textContent = action
    yes.onclick = () => {
      confirm.close()
      accept()
    }
    confirm.showModal()
    el('confirm-no').focus()
  }
  function requestExit(quit: boolean) {
    const proceed = () => void leave('', quit)
    if (game?.requestExit) game.requestExit(proceed)
    else proceed()
  }
  function askQuit() {
    question('退出游戏？', '结束当前游玩并关闭应用。', '退出', () => requestExit(true))
  }
  function askHome() {
    question('返回启动页？', '当前游戏会关闭。联机角色将退出登录。', '返回启动页', () => requestExit(false))
  }
  async function leave(notice = '', quit = false) {
    if (leaving) return
    leaving = true
    const photo = system.pendingPhoto
    const closing = game?.stop().catch(() => {})
    if (closing || photo)
      await Promise.race([
        Promise.allSettled([closing, photo]),
        new Promise((done) => setTimeout(done, photo ? 12000 : 3500)),
      ])
    if (quit && port) {
      try {
        await system.exit()
        return
      } catch {
        leaving = false
        message('关闭失败，请重试。')
        return
      }
    }
    try {
      if (notice) sessionStorage.setItem('fmm.return', notice)
    } catch {
      /* optional status */
    }
    location.reload()
  }
  function back() {
    if (confirm.open) {
      confirm.close()
      return
    }
    if (about.open) {
      about.close()
      return
    }
    if (updates?.back()) return
    if (saving) return
    if (busy) {
      const notice = document.querySelector<HTMLButtonElement>('#screen-shape[open] button')
      if (notice && !notice.hidden) return notice.click()
      // Never operate a hidden room while the portrait notice covers it.
      if (!notice) {
        if (game?.back?.()) return
        if (!document.querySelector('dialog[open]:not(#panel)') && system.back()) return
      }
      if (document.body.classList.contains('at-door')) void leave()
      else askHome()
    } else if (section === 'home') askQuit()
    else if (section === 'accounts' || (section === 'form' && fromList)) showServers()
    else show('home')
  }
  function edit(item?: ServerTarget) {
    fromList = !!list.childElementCount
    show('form', item ? '修改服务器名称' : '添加服务器', item ? '地址与账号绑定。连接新地址请另行添加。' : '')
    editing = !!item
    origin.readOnly = editing
    label.value = item?.label ?? ''
    origin.value = item?.origin ?? ''
    form.querySelector('button')!.textContent = temporaryServer
      ? '临时使用'
      : editing
        ? '保存名称'
        : '保存服务器'
    if (temporaryServer) message('本机列表暂不可用。本次仍可登录，服务器地址不会保存。')
  }
  function temporaryLogin() {
    // Never overwrite inaccessible records, including an unmigrated list.
    temporaryServer = true
    servers = serverList({ getItem: () => null, setItem: () => {} }, vault)
    edit()
  }
  async function chooseOnline() {
    temporaryServer = false
    servers = localServers
    if (system.info.runtime === 'android') {
      const id = show('servers', '我的服务器')
      plus.hidden = true
      try {
        const stored = await androidServerList(vault)
        if (revision !== id) return
        servers = stored
      } catch {
        if (revision === id) temporaryLogin()
        return
      }
    }
    showServers()
  }
  async function saveList<T>(action: () => Promise<T>, done: (value: T) => void, failure?: string) {
    if (saving) return
    saving = panel.inert = true
    let result: T
    try {
      result = await action()
    } catch (err) {
      message(
        failure ??
          (err instanceof Error && !(err instanceof DOMException)
            ? err.message
            : '无法保存，请检查本机存储权限。')
      )
      return
    } finally {
      saving = panel.inert = false
    }
    done(result)
  }
  function showServers() {
    show('servers', '我的服务器')
    let entries: ServerTarget[]
    try {
      entries = servers.all()
    } catch {
      return temporaryLogin()
    }
    if (!entries.length) {
      edit()
      return
    }
    for (const entry of entries) {
      const row = listRow(
        entry.label || new URL(entry.origin).host,
        entry.origin,
        'lantern',
        () => void accounts(entry)
      )
      row.append(
        button('改名', () => edit(entry)),
        button(
          '移除',
          () => {
            question(
              '移除服务器？',
              entry.origin + ' 的本机登录记录也会清除，服务器上的角色和存档不受影响。',
              '移除',
              () =>
                void saveList(() => servers.remove(entry.origin), showServers, '未能清除本机记录，请重试。')
            )
          },
          'welcome-remove'
        )
      )
      list.append(row)
    }
  }
  async function accounts(server: ServerTarget) {
    const id = show('accounts', server.label || '选择账号', server.origin)
    const fresh = button('登录游戏', () => void play(server), 'welcome-action')
    list.append(fresh)
    try {
      const names = await vault.names(server.origin)
      if (id !== revision) return
      fresh.textContent = names.length ? '使用其他账号' : '登录游戏'
      for (const name of names) {
        const row = listRow(name, '填入登录页，确认后进入', 'fox', () => void play(server, name))
        row.append(
          button(
            '移除',
            () =>
              question('移除本机账号？', '仅清除 ' + name + ' 在这个服务器的本机登录记录。', '移除', () => {
                void vault.remove(server.origin, name).then(
                  () => accounts(server),
                  () => message('删除失败，请重试。')
                )
              }),
            'welcome-remove'
          )
        )
        list.insertBefore(row, fresh)
      }
    } catch {
      if (id !== revision) return
      message('本机账号不可用。仍可手动登录。')
      list.append(
        button(
          '清除此服务器的本机账号',
          () =>
            question('清除账号？', '不影响服务器端存档。', '清除', () => {
              void vault.remove(server.origin).then(
                () => accounts(server),
                () => message('请检查本机存储权限。')
              )
            }),
          'welcome-remove'
        )
      )
    }
  }
  async function play(server?: ServerTarget, user?: string) {
    if (busy) return
    updates?.stop()
    busy = true
    revision++
    root.hidden = true
    document.body.classList.toggle('at-door', !!server)
    el('boot').hidden = !!server
    const home = button('返回启动页', askHome)
    home.id = 'return-home'
    document.querySelector('#options .menu-actions')!.prepend(home)
    try {
      if (!server) game = await launch({ mode: 'solo', host: system.host('solo') })
      else {
        game = await launch({
          mode: 'online',
          platform: {
            server,
            credentials: vault.select(server.origin, user),
            onAuthenticated: async (account) => {
              installHost(system.host(await profileScope(server.origin, account)))
            },
            home: (notice) => void leave(notice),
          },
        })
      }
    } catch {
      el('loading').textContent = '未能打开游戏，请返回启动页重试。'
      document.body.classList.remove('at-door')
      el('boot').hidden = el('reload').hidden = false
      el('reload').onclick = () => void leave()
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    void saveList(
      () => {
        const address = canonicalOrigin(origin.value)
        if (port && address.startsWith('http://[::1]'))
          throw Error('请使用 http://127.0.0.1 或 http://localhost 进行本机调试。')
        if (!editing && servers.all().some((s) => s.origin === address)) throw Error('服务器已经在列表中。')
        return servers.put({ origin: address, label: label.value })
      },
      (entry) => {
        if (editing) showServers()
        else void accounts(entry)
      }
    )
  }
  el('welcome-back').onclick = back
  el('choose-solo').onclick = () => void play()
  el('choose-online').onclick = () => void chooseOnline()
  el('window-mode').onclick = () => void toggle().catch(() => message('当前窗口无法切换全屏。'))
  el('exit-app').onclick = askQuit
  el('about-app').onclick = () => about.showModal()
  about.querySelector('button')!.onclick = () => about.close()
  el('confirm-no').onclick = () => confirm.close()
  plus.onclick = () => edit()
  window.addEventListener(
    'keydown',
    (e) => {
      // The dialog makes the page inert, but window shortcuts still see
      // its keys. Keep native Tab, Enter, Space and Escape on the dialog.
      if (confirm.open) {
        e.stopImmediatePropagation()
        return
      }
      if (e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape' && (!busy || document.body.classList.contains('at-door'))) {
        e.preventDefault()
        e.stopImmediatePropagation()
        back()
      }
      if (e.key === 'F11' && !port) {
        e.preventDefault()
        void toggle()
      }
    },
    true
  )
  window.addEventListener(
    'pagehide',
    () => {
      updates?.stop()
      system.dispose()
      void game?.stop()
    },
    { once: true }
  )
  screenState()
}
void start().catch(() => {
  document.body.classList.remove('at-door')
  el('boot').hidden = false
  el('loading').textContent = '本机服务不可用，请重新打开应用。'
  el('reload').hidden = false
  el('reload').onclick = () => location.reload()
})
