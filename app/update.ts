import type { DeviceInfo, NativePort, UpdateCommand } from './platform.ts'
import { button } from './layout.ts'

const labels = {
  idle: '检查官方发布的稳定版本。',
  checking: '正在检查更新…',
  current: '已是最新版本。',
  available: '有新版本可用。',
  downloading: '正在下载更新…',
  verifying: '正在核对安装包…',
  ready: '校验通过。',
  permission: '请在系统设置中允许本应用安装更新，返回后再确认安装。',
  opening: '正在打开系统安装程序…',
  opened: '请按系统提示完成安装。如果取消了安装，可以重试。',
  offline: '暂时连接不上更新服务。可以稍后重试或继续离线游玩。',
  failed: '未能完成更新，请检查网络和可用空间后重试。',
  invalid: '版本信息或安装包校验不通过，已停止更新。',
  cancelled: '已取消下载。',
}
type State = { phase: keyof typeof labels; version?: string; size?: number; received?: number }
const preference = 'fmm.updates.automatic'
const lastCheck = 'fmm.updates.last'
const mb = (bytes: number) => (bytes / 1048576).toFixed(1) + ' MiB'

export function updatePanel(root: HTMLElement, info: DeviceInfo, port: NativePort) {
  const dialog = document.createElement('dialog')
  dialog.id = 'update-dialog'
  dialog.setAttribute('aria-labelledby', 'update-title')
  dialog.innerHTML = `
    <h2 id="update-title">客户端更新</h2>
    <small></small>
    <strong role="status"></strong>
    <progress aria-label="更新下载进度" hidden></progress>
    <p></p>
    <label><input type="checkbox">启动时自动检查更新</label>
    <div class="welcome-answers"></div>`
  const entry = button('检查更新', show)
  entry.id = 'check-update'
  root.querySelector('#welcome-version')!.after(entry)
  const note = dialog.querySelector('p')!
  const title = dialog.querySelector('strong')!
  const auto = dialog.querySelector('input')!
  const progress = dialog.querySelector('progress')!
  const close = button('关闭', dismiss)
  const action = button('检查更新', proceed, 'welcome-action')
  dialog.querySelector('.welcome-answers')!.append(close, action)
  dialog.querySelector('small')!.textContent = '当前版本  v' + info.version + '  ·  GitHub Releases'
  document.body.append(dialog)
  let state: State = { phase: 'idle' }
  let timer = 0
  let sequence = 0
  let stopped = false
  let pending = false
  const downloading = () => state.phase === 'downloading' || state.phase === 'verifying'

  function render() {
    const { phase, version, size, received } = state
    const next = version && size ? 'v' + version + '  ·  ' + mb(size) : ''
    const active = downloading()
    entry.textContent =
      phase === 'available' || phase === 'ready' || phase === 'permission' ? '更新到 v' + version : '检查更新'
    entry.classList.toggle('available', entry.textContent !== '检查更新')
    title.textContent = labels[phase]
    note.textContent = next || '仅检查公开版本信息，不发送账号、存档或游戏服务器地址。'
    if (phase === 'ready')
      note.textContent =
        next +
        (info.runtime === 'windows'
          ? '。确认后将关闭游戏并打开 Windows 安装向导。'
          : '。确认后将打开系统安装程序。')
    progress.hidden = !active
    if (active && size) {
      progress.max = size
      progress.value = received ?? 0
      note.textContent = 'v' + version + '  ·  ' + mb(progress.value) + ' / ' + mb(size)
    }
    action.hidden = active || phase === 'checking' || phase === 'opening'
    action.textContent =
      phase === 'available'
        ? '下载更新'
        : phase === 'ready' || phase === 'opened'
          ? '确认安装'
          : phase === 'permission'
            ? '打开设置'
            : '重新检查'
    close.textContent = active ? '取消下载' : phase === 'ready' || phase === 'available' ? '稍后再说' : '关闭'
    close.disabled = phase === 'opening'
    if (dialog.open && action.hidden && document.activeElement === action) close.focus()
  }
  async function request(command: UpdateCommand) {
    clearTimeout(timer)
    const id = ++sequence
    pending = true
    action.disabled = true
    if (command === 'updateCheck') {
      state = { phase: 'checking' }
      render()
    }
    try {
      const result: State = JSON.parse(await port.request({ action: command }))
      if (id !== sequence) return
      if (!result || !Object.hasOwn(labels, result.phase)) throw Error()
      state = result
      if (result.phase === 'current' || result.phase === 'available') {
        try {
          localStorage.setItem(lastCheck, String(Date.now()))
        } catch {
          /* Optional cache. */
        }
      }
    } catch {
      if (id !== sequence) return
      state = { phase: 'failed' }
    }
    pending = false
    action.disabled = false
    render()
    if (state.phase === 'checking' || downloading() || state.phase === 'opening')
      timer = window.setTimeout(() => void request('updateStatus'), 400)
  }
  function show() {
    if (stopped || dialog.open) return
    render()
    dialog.showModal()
    close.focus()
    if (!pending && !['available', 'checking', 'ready', 'permission', 'opened'].includes(state.phase))
      void request('updateCheck')
  }
  function proceed() {
    if (pending || stopped || !dialog.open) return
    if (state.phase === 'available') void request('updateDownload')
    else if (state.phase === 'permission') void request('updatePermission')
    else if (state.phase === 'ready' || state.phase === 'opened') void request('updateInstall')
    else void request('updateCheck')
  }
  function cancel() {
    clearTimeout(timer)
    sequence++
    pending = false
    action.disabled = false
    state = { phase: 'idle' }
    void port.request({ action: 'updateCancel' }).catch(() => {})
  }
  function dismiss() {
    if (!dialog.open || state.phase === 'opening') return false
    if (pending || downloading() || state.phase === 'checking') cancel()
    dialog.close()
    return true
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    dismiss()
  }
  auto.onchange = () => {
    try {
      localStorage.setItem(preference, auto.checked ? '1' : '0')
    } catch {
      auto.checked = false
      note.textContent = '无法保存偏好，仍可手动检查更新。'
    }
  }
  function resumed() {
    if (!stopped && dialog.open && state.phase === 'permission' && !pending) void request('updateStatus')
  }
  window.addEventListener('focus', resumed)
  window.addEventListener('fmm-device', resumed)
  try {
    auto.checked = localStorage.getItem(preference) === '1'
    const elapsed = Date.now() - Number(localStorage.getItem(lastCheck))
    if (auto.checked && (elapsed < 0 || elapsed >= 86400000)) void request('updateCheck')
  } catch {
    /* A private or offline launch is always allowed. */
  }
  return {
    back: () => {
      if (!dialog.open) return false
      dismiss()
      return true
    },
    stop() {
      if (stopped) return
      stopped = true
      window.removeEventListener('focus', resumed)
      window.removeEventListener('fmm-device', resumed)
      if (state.phase !== 'opening' && state.phase !== 'opened' && (pending || state.phase !== 'idle'))
        cancel()
      else {
        clearTimeout(timer)
        sequence++
      }
    },
  }
}
