export class ApiError extends Error {
  constructor(
    readonly status: number,
    text: string
  ) {
    super(text)
  }
}

// The launcher supplies a build-time origin. Credentials never cross a
// navigation, enter web storage or become part of a request URL.
const source = window.frameElement?.getAttribute('data-api')
if (!source || new URL(source).origin !== source) throw Error('缺少联机服务器地址')
export const backend = source
let token = ''
const lifetime = new AbortController()
async function request(path: 'login' | 'ticket' | 'logout', body: object, session = '') {
  const timeout = AbortSignal.timeout(path === 'login' ? 10000 : 3500)
  const response = await fetch(backend + '/api/' + path, {
    method: 'POST',
    mode: 'cors',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: 'Bearer ' + session } : {}),
    },
    body: JSON.stringify(body),
    keepalive: path === 'logout',
    signal: path === 'logout' ? timeout : AbortSignal.any([lifetime.signal, timeout]),
  })
  const data = await response.json()
  if (!response.ok) throw new ApiError(response.status, data.error)
  return data
}
export async function authenticate(client: { request: object; finish: (response: string) => string }) {
  const challenge = await request('login', client.request)
  const proof = client.finish(challenge.response)
  const data = await request('login', { challenge: challenge.challenge, proof })
  if (lifetime.signal.aborted || !/^[a-f0-9]{64}$/.test(data.token)) throw Error('登录已失效')
  token = data.token
}

export async function openSocket() {
  if (!token) throw new ApiError(401, '请重新登录')
  const { ticket } = await request('ticket', {}, token)
  if (!token || !/^[a-f0-9]{64}$/.test(ticket)) throw Error('入场凭证失效')
  return new WebSocket(backend.replace(/^http/, 'ws') + '/ws', ['fmm-v1', 'ticket.' + ticket])
}
export function logout() {
  lifetime.abort()
  const previous = token
  token = ''
  if (previous) return request('logout', {}, previous).catch(() => {})
}
window.addEventListener('pagehide', logout, { once: true })
window.frameElement?.addEventListener('fmm:dispose', logout, { once: true })
