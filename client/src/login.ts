import { returnSolo } from './return.ts'
import { loginProof, failMessage } from '../.engine/shared/channel.ts'
import { deviceNotice } from '../.engine/src/rules.ts'
import { paintAll } from '../.engine/src/icons.ts'
import { authenticate, backend, ApiError } from './api.ts'
import html from './login.html?raw'
import styles from './style.css?inline'
import art from './login-garden.jpg?url'

const style = document.createElement('style')
style.textContent = styles
document.head.append(style)
document.body.style.background = '#10142a url("' + art + '") center center/cover fixed no-repeat'
document.body.innerHTML = html
const events = new AbortController()

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
get('returnSolo').onclick = returnSolo
window.addEventListener(
  'keydown',
  (e) => {
    if (e.key === 'Escape' && !e.isComposing && !e.repeat) returnSolo()
  },
  { signal: events.signal }
)
const password = get<HTMLInputElement>('password')
const submit = get<HTMLButtonElement>('submit')
const error = get('authError')
paintAll()
function guidance() {
  const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0
  const warning = deviceNotice(
    innerWidth,
    innerHeight,
    touch,
    touch && Math.min(screen.width, screen.height) < 550
  )
  const text = {
    phone: '建议用电脑或横屏平板游玩。',
    rotate: '请把平板转为横屏。',
    narrow: '窗口偏窄，拉宽一些可以看到更多景色。',
    wide: '窗口较宽，适当增加高度体验更好。',
  }
  get('device').hidden = !warning
  get('device').textContent = warning ? text[warning] : ''
}
guidance()
window.addEventListener('resize', guidance, { signal: events.signal })
get('serverType').textContent = backend.startsWith('https:') ? '加密连接' : '本机连接'
get('reveal').onclick = () => {
  password.type = password.type === 'password' ? 'text' : 'password'
  get('reveal').textContent = password.type === 'password' ? '显示' : '隐藏'
}
if (!window.isSecureContext || !crypto.subtle) {
  error.textContent = '请使用游戏的 HTTPS 地址登录。'
  submit.disabled = true
}
get<HTMLFormElement>('auth').onsubmit = async (event) => {
  event.preventDefault()
  if (submit.disabled) return
  error.textContent = ''
  submit.disabled = true
  get('submitLabel').textContent = '正在验证…'
  const account = get<HTMLInputElement>('account').value.trim()
  const proof = loginProof(account, password.value)
  password.value = ''
  password.type = 'password'
  get('reveal').textContent = '显示'
  try {
    // Fetch the game from this frontend before completing login. If that
    // download fails, the original solo scene is still available underneath.
    const [client, game] = await Promise.all([proof, import('./main.ts')])
    await authenticate(client)
    if (!window.frameElement?.isConnected) return
    events.abort()
    game.startOnline()
  } catch (e) {
    error.textContent =
      e instanceof ApiError || (e instanceof Error && e.message === failMessage)
        ? e.message
        : '暂时连不上花园。请稍后重试，或返回单机模式。'
    password.focus()
    submit.disabled = false
    get('submitLabel').textContent = '进入花园'
  }
}
window.frameElement?.dispatchEvent(new Event('fmm:ready'))
get<HTMLInputElement>('account').focus({ preventScroll: true })
