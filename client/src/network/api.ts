import { media, apiFrame, apiValue } from '../protocol/binary.ts'

import { canonicalOrigin } from './target.ts'
import { compatibilityHeaders, probe, protocol } from './version.ts'

const incompatible = () => new ApiError(412, '客户端与服务器版本不兼容')

export class ApiError extends Error {
  readonly status: number
  readonly retryMs: number
  constructor(status: number, text: string, retryMs = 0) {
    super(text)
    this.retryMs = retryMs
    this.status = status
  }
}
export class Session {
  private readonly backend: string
  constructor(origin: string) {
    this.backend = canonicalOrigin(origin)
  }
  private token = ''
  // Memory only. Never placed in URLs, persistent storage or diagnostics.
  private recovery = ''
  private lifetime = new AbortController()
  private async request(path: 'login' | 'ticket' | 'logout', body: object, session = '') {
    const timeout = AbortSignal.timeout(path === 'login' ? 8000 : 3500)
    const response = await fetch(this.backend + '/api/' + path, {
      method: 'POST',
      mode: 'cors',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers: {
        'Content-Type': media,
        ...(path === 'logout' ? {} : compatibilityHeaders),
        ...(session ? { Authorization: 'Bearer ' + session } : {}),
      },
      body: apiFrame(body),
      keepalive: path === 'logout',
      signal: path === 'logout' ? timeout : AbortSignal.any([this.lifetime.signal, timeout]),
    })
    if (!response.ok) {
      if (response.status === 412) throw incompatible()
      const body = await apiValue(response).catch(() => undefined)
      const retryMs =
        typeof body?.retryAfter === 'number' ? Math.min(30_000, Math.max(0, body.retryAfter * 1000)) : 0
      throw new ApiError(
        response.status,
        response.status === 409
          ? '花园已满，请稍后再试'
          : response.status === 429
            ? '请求太频繁，请稍后重试'
            : response.status === 401
              ? '登录失效，请重新登录'
              : response.status === 503
                ? '服务器暂忙，请稍后重试'
                : '暂时无法连接花园',
        retryMs
      )
    }
    return apiValue(response)
  }
  async login(account: string, password: string) {
    const { loginProof, failMessage } = await import('../auth/channel.ts')
    const client = await loginProof(account, password)
    const { challenge, response } = await this.request('login', client.request)
    if (typeof challenge !== 'string' || typeof response !== 'string') throw new ApiError(401, failMessage)
    let proof: string
    try {
      proof = client.finish(response)
    } catch {
      throw new ApiError(401, failMessage)
    }
    this.accept(await this.request('login', { challenge, proof }))
  }
  private accept({ token, resume }: Record<string, unknown>) {
    if (this.lifetime.signal.aborted || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
      throw new ApiError(401, '请重新登录')
    this.token = token
    this.recovery = typeof resume === 'string' && /^[a-f0-9]{64}$/.test(resume) ? resume : ''
  }
  private async ticket(reconnecting: boolean) {
    try {
      return await this.request('ticket', {}, this.token)
    } catch (e) {
      if (
        !reconnecting ||
        !(e instanceof ApiError) ||
        e.status !== 401 ||
        !this.recovery ||
        this.lifetime.signal.aborted
      )
        throw e
      const proof = this.recovery
      const replacement = await this.request('login', { resume: proof })
      if (this.recovery !== proof || this.lifetime.signal.aborted) throw new ApiError(401, '登录已取消')
      this.accept(replacement)
      return this.request('ticket', {}, this.token)
    }
  }
  async open(reconnecting = false) {
    if (!this.token) throw new ApiError(401, '请重新登录')
    // A restarted endpoint can be running a different build. Check before
    // sending a session token or attempting to rotate a recovery credential.
    if (reconnecting) {
      const { status } = await probe(this.backend, this.lifetime.signal)
      if (status === 'offline') throw new ApiError(503, '暂时无法连接花园')
      if (status !== 'ready') throw incompatible()
    }
    const { ticket } = await this.ticket(reconnecting)
    if (!this.token || typeof ticket !== 'string' || !/^[a-f0-9]{64}$/.test(ticket))
      throw new ApiError(401, '入场凭证失效')
    const socket = new WebSocket(this.backend.replace(/^http/, 'ws') + '/ws', [protocol, 'ticket.' + ticket])
    socket.binaryType = 'arraybuffer'
    return socket
  }
  async close() {
    this.lifetime.abort()
    const token = this.token
    this.token = ''
    this.recovery = ''
    if (!token) return true
    try {
      await this.request('logout', {}, token)
      return true
    } catch (error) {
      return error instanceof ApiError && error.status === 401
    }
  }
}
