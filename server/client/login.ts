import { fromSolo, returnSolo } from './return.ts'
import { loginProof, failMessage } from '../shared/channel.ts'
import { deviceNotice } from '../.engine/src/rules.ts'
import { paintAll } from '../.engine/src/icons.ts'
import { request, ApiError } from './api.ts'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
get('returnSolo').onclick = returnSolo
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.isComposing && !e.repeat && !submit.disabled) returnSolo()
})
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
window.addEventListener('resize', guidance)
get('serverType').textContent = location.protocol === 'https:' ? '加密连接' : '本机连接'
get('reveal').onclick = () => {
  password.type = password.type === 'password' ? 'text' : 'password'
  get('reveal').textContent = password.type === 'password' ? '显示' : '隐藏'
}
error.textContent = sessionStorage.getItem('mp-feedback') ?? ''
sessionStorage.removeItem('mp-feedback')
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
    const client = await proof
    const challenge = await request('login', client.request)
    const finish = client.finish(challenge.response)
    await request('login', { challenge: challenge.challenge, proof: finish })
    get('submitLabel').textContent = '正在进入花园…'
    location.replace('/index.html' + (fromSolo ? '?from=solo' : ''))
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
