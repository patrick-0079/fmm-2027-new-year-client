declare const __FMM_API_ORIGIN__: string
const backend = __FMM_API_ORIGIN__
// Availability is the only pre-login network activity. No credentials, player
// data or script content are exchanged until the player submits the form.
export async function probe(signal: AbortSignal) {
  for (let i = 0; i < 2 && !signal.aborted; i++) {
    try {
      const response = await fetch(backend + '/api/login', {
        method: 'HEAD',
        mode: 'cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(i ? 2600 : 1900)]),
      })
      if (response.status === 204 && response.headers.has('x-fmm-protocol')) {
        return response.headers.get('x-fmm-protocol') === 'fmm-v4' ? true : 'outdated'
      }
    } catch {
      /* Network failure or decommissioned service. */
    }
  }
  return false
}
export class ApiError extends Error {
  readonly status: number
  constructor(status: number, text: string) {
    super(text)
    this.status = status
  }
}
export class Session {
  private token = ''
  private lifetime = new AbortController()
  private async request(path: 'login' | 'ticket' | 'logout', body: object, session = '') {
    const timeout = AbortSignal.timeout(path === 'login' ? 8000 : 3500)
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
      signal: path === 'logout' ? timeout : AbortSignal.any([this.lifetime.signal, timeout]),
    })
    if (!response.ok)
      throw new ApiError(
        response.status,
        response.status === 409
          ? '花园已满，请稍后再试'
          : response.status === 429
            ? '请求太频繁，请稍后重试'
            : response.status === 401
              ? '登录失效，请重新登录'
              : '暂时无法连接花园'
      )
    return response.json()
  }
  async login(account: string, password: string) {
    const { loginProof, failMessage } = await import('./channel.ts')
    const client = await loginProof(account, password)
    const { challenge, response } = await this.request('login', client.request)
    let proof: string
    try {
      proof = client.finish(response)
    } catch {
      throw new ApiError(401, failMessage)
    }
    const { token } = await this.request('login', { challenge, proof })
    if (this.lifetime.signal.aborted || !/^[a-f0-9]{64}$/.test(token)) throw new ApiError(401, '请重新登录')
    this.token = token
  }
  async open() {
    if (!this.token) throw new ApiError(401, '请重新登录')
    const { ticket } = await this.request('ticket', {}, this.token)
    if (!this.token || !/^[a-f0-9]{64}$/.test(ticket)) throw new ApiError(401, '入场凭证失效')
    const socket = new WebSocket(backend.replace(/^http/, 'ws') + '/ws', ['fmm-v4', 'ticket.' + ticket])
    socket.binaryType = 'arraybuffer'
    return socket
  }
  async close() {
    this.lifetime.abort()
    const token = this.token
    this.token = ''
    if (!token) return true
    try {
      await this.request('logout', {}, token)
      return true
    } catch (error) {
      return error instanceof ApiError && error.status === 401
    }
  }
}
