import { command, textInput } from '../../src/bindings.ts'
import backdrop from './login-garden.jpg'
import { paint } from '../../src/icons.ts'
import { probe } from './network/version.ts'
import type { MultiplayerPlatform } from './platform/contracts.ts'
import type { Monitor } from './monitor.ts'
import { rememberedLogin } from './auth/remember.ts'
import { nicknameError } from './session/nickname.ts'

export type SaveLogin = (notify: (text: string) => void) => void
type Actions = {
  login: (user: string, password: string, save?: SaveLogin) => void
  rename: (name: string) => boolean
  cancel: () => void
}

export function createDoor(stats: Monitor, platform: MultiplayerPlatform, actions: Actions) {
  const scene = document.createElement('div')
  scene.id = 'lobby-scene'
  scene.style.setProperty('--garden-photo', 'url("' + backdrop + '")')
  const dialog = document.createElement('dialog')
  dialog.id = 'room-dialog'
  dialog.setAttribute('aria-labelledby', 'room-title')
  dialog.innerHTML =
    '<form id="room-form" method="post">' +
    '<div id="room-brand"><span>2027</span><strong>联机版</strong><small id="room-state" role="status"></small></div>' +
    '<div class="room-line"><div class="room-duo" aria-hidden="true"><i></i><i></i></div><h2 id="room-title"></h2><button type="button" id="room-back" aria-label="关闭">×</button></div>' +
    '<p id="room-sub"></p>' +
    '<fieldset id="room-login">' +
    '<label>账号<input name="account" autocomplete="username" spellcheck="false" autocapitalize="none" required minlength="3" maxlength="24" placeholder="输入游戏账号"></label>' +
    '<label>密码<input type="password" name="password" autocomplete="current-password" required maxlength="256" placeholder="输入密码"></label>' +
    '<div id="room-preferences"><label><input id="room-remember" type="checkbox" autocomplete="off">记住密码</label>' +
    '<small id="room-device" role="status"></small><button type="button" id="room-forget" hidden>清除已保存的密码</button></div></fieldset>' +
    '<label id="room-rename" hidden>显示昵称<input name="nickname" spellcheck="false" autocomplete="off" aria-required="true" aria-describedby="room-sub room-error" maxlength="24" placeholder="输入昵称"></label>' +
    '<p id="room-error" role="status" hidden></p>' +
    '<div class="room-actions"><button type="button" id="room-cancel" hidden>取消</button><button type="submit" id="room-submit" disabled>登录并进入</button></div></form>'
  document.body.append(scene, dialog)
  const el = <T extends HTMLElement = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!
  paint(el('.room-duo i'), 'fox')
  paint(el('.room-duo i+i'), 'rabbit')
  const form = el<HTMLFormElement>('form')
  const submit = el<HTMLButtonElement>('#room-submit')
  const fields = el<HTMLFieldSetElement>('#room-login')
  const account = el<HTMLInputElement>('[name=account]')
  const password = el<HTMLInputElement>('[name=password]')
  const nickname = el<HTMLInputElement>('[name=nickname]')
  const saved = rememberedLogin(form, account, password, platform.credentials)
  const error = el('#room-error')
  const status = el('#room-state')
  let checking: AbortController | undefined
  let editing = false
  let compatible = false

  function message(text: string) {
    error.hidden = !text
    error.textContent = text
  }
  function state(text: string) {
    stats.status = status.textContent = text
    delete status.dataset.ready
  }
  function ready(text = '') {
    state('服务器在线')
    status.dataset.ready = 'true'
    fields.disabled = submit.disabled = false
    submit.type = 'submit'
    submit.onclick = null
    submit.textContent = '登录并进入'
    message(text)
  }
  function problem(text: string, reload = false) {
    state(reload ? '请刷新页面' : '连接失败')
    fields.disabled = submit.disabled = false
    submit.type = 'button'
    submit.textContent = reload ? '刷新页面' : '重新连接'
    submit.onclick = () => (reload ? location.reload() : void check())
    message(text)
  }
  async function check(text = '', closing = Promise.resolve(true)) {
    checking?.abort()
    checking = new AbortController()
    const { signal } = checking
    compatible = false
    state('正在连接…')
    message(text)
    submit.disabled = true
    submit.textContent = '正在连接…'
    const [result, closed] = await Promise.all([probe(platform.server.origin, signal), closing])
    if (signal.aborted) return
    if (result.status === 'outdated' || result.status === 'catalog') {
      const reason = result.status === 'outdated' ? '通信协议不兼容' : '游戏数据版本不一致'
      return problem(
        reason + (platform.home ? '，请返回启动页检查更新或更换服务器。' : '，请刷新页面或联系管理员。'),
        !platform.home
      )
    }
    if (result.status !== 'ready') return problem('暂时无法连接服务器，请检查网络后重试。')
    compatible = true
    ready(closed ? text : '已在本机退出，服务器暂未确认注销。')
  }
  function open(rename: boolean) {
    editing = rename
    dialog.setAttribute('closedby', rename ? 'closerequest' : 'none')
    message('')
    el('#room-title').textContent = rename ? '修改昵称' : '芙芙的跨年夜'
    el('#room-sub').textContent = rename
      ? '可用 1–12 个汉字、英文字母或数字。请勿填写 QQ 号或连续 5 位数字。'
      : platform.home
        ? platform.server.origin
        : '使用分配给你的游戏账号登录。'
    el('#room-cancel').hidden = !rename
    el('#room-back').hidden = !rename && !platform.home
    el('#room-back').setAttribute('aria-label', rename ? '关闭' : '返回启动页')
    if (platform.home) {
      account.autocomplete = 'off'
      password.autocomplete = 'off'
    }
    fields.hidden = fields.disabled = rename
    el('#room-rename').hidden = nickname.disabled = !rename
    document.exitPointerLock?.()
    if (!dialog.open) dialog.showModal()
  }
  function show(text = '', closing?: Promise<boolean>) {
    document.body.classList.add('at-door')
    scene.hidden = false
    nickname.value = ''
    void saved.restore()
    open(false)
    // Touch users may only want to select a saved account or go back.
    if (platform.home && matchMedia('(pointer: coarse)').matches) dialog.focus({ preventScroll: true })
    else account.focus()
    void check(text, closing)
  }
  function renamed(reason: string) {
    if (!editing) return
    message(reason)
    submit.disabled = false
    submit.textContent = '保存昵称'
  }
  function edit(name: string) {
    open(true)
    renamed('')
    nickname.value = name
    nickname.focus()
    nickname.select()
  }
  function hide() {
    checking?.abort()
    editing = false
    scene.hidden = true
    if (dialog.open) dialog.close()
    document.body.classList.remove('at-door')
    saved.clearFields()
    nickname.value = ''
  }
  const cancel = () => {
    if (editing) actions.cancel()
    else platform.home?.()
  }
  el('#room-back').onclick = el('#room-cancel').onclick = cancel
  // Some browsers can force-close on repeated Escape even when cancel was prevented.
  dialog.onkeydown = (e) => {
    if (e.key === 'Escape') e.preventDefault()
    if (editing && !textInput(e) && !e.ctrlKey && !e.altKey && !e.metaKey && command(e, 'door') === 'KeyX') {
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) cancel()
    }
  }
  dialog.onclose = () => {
    if (!scene.hidden && !dialog.open) dialog.showModal()
  }
  dialog.oncancel = (e) => e.preventDefault()
  form.oninput = () => {
    if (!submit.disabled && submit.type === 'submit') message('')
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    if (submit.disabled || submit.type !== 'submit') return
    message('')
    if (editing) {
      const value = nickname.value.trim()
      const reason = nicknameError(value)
      if (reason) return message(reason)
      if (!actions.rename(value)) return message('连接中断，请稍后再试。')
      if (editing) {
        submit.disabled = true
        submit.textContent = '正在保存…'
      }
      return
    }
    if (!compatible) return
    const user = account.value.trim()
    if (!/^[A-Za-z0-9_]{3,24}$/.test(user)) return message('请输入分配给你的游戏账号。')
    state('联机登录中')
    fields.disabled = submit.disabled = true
    submit.textContent = '正在登录…'
    actions.login(user, password.value, saved.prepare(user))
    password.value = ''
  }
  return {
    show,
    hide,
    back() {
      if (!dialog.open) return false
      cancel()
      return true
    },
    settled: saved.settled,
    edit,
    renamed,
    ready,
    problem,
    loading() {
      submit.textContent = '正在加载花园…'
    },
  }
}
