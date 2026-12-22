import type { Message, Pose } from './types.ts'
import { request, ApiError } from './api.ts'

export function connection(hooks: {
  message: (msg: Message) => void
  snapshot: (at: number, poses: Pose[]) => void
  controls: () => object
  waiting: (text: string) => void
  ended: (reason: string) => void
  latency: (ms: number) => void
}) {
  let view: string | undefined
  let current: WebSocket | undefined
  let offset = Date.now() - performance.now()
  let active = false,
    stopped = false,
    attempt = 0
  let retry = 0,
    epoch = 0,
    received = 0
  const samples: { lag: number; offset: number }[] = []
  const now = () => performance.now() + offset

  function send(msg: object) {
    if (!active || current?.readyState !== WebSocket.OPEN) return false
    current.send(JSON.stringify(msg))
    return true
  }
  const ping = () => send({ type: 'ping', sent: performance.now() })
  let previousInput = '',
    lastInput = -Infinity
  function input(force = false) {
    if (!active || current?.readyState !== WebSocket.OPEN) return
    const data = { type: 'pose', ...hooks.controls() }
    const encoded = JSON.stringify(data)
    const t = performance.now()
    if (!force && encoded === previousInput && t - lastInput < 2000) return
    current.send(encoded)
    lastInput = t
    previousInput = encoded
  }

  // TCP can take minutes to signal a dead route. Detach a silent socket
  // immediately so offline controls and retries never wait for onclose.
  function abandon(ws: WebSocket) {
    if (stopped || ws !== current) return
    epoch++
    current = undefined
    ws.close()
    reconnect()
  }
  const periodic = window.setInterval(() => {
    if (!active || !current) return
    if (performance.now() - received > 8000) return abandon(current)
    if (current.bufferedAmount < 16384 && !document.hidden) input()
  }, 50)
  const heartbeat = window.setInterval(ping, 5000)
  document.addEventListener('visibilitychange', ping)
  function stop() {
    stopped = true
    active = false
    epoch++
    clearInterval(periodic)
    clearInterval(heartbeat)
    clearTimeout(retry)
    document.removeEventListener('visibilitychange', ping)
    current?.close()
  }
  function end(message: string) {
    stop()
    hooks.ended(message)
  }
  function reconnect() {
    if (stopped) return
    active = false
    if (++attempt > 5) return end('联机服务器暂时不可用')
    hooks.waiting('连接中断，正在重连 · ' + attempt + '/5')
    retry = window.setTimeout(open, Math.min(5000, 500 * 2 ** (attempt - 1)) + Math.random() * 200)
  }

  async function open() {
    const seq = ++epoch
    let ticket: string
    try {
      const grant = await request('ticket', { view })
      if (stopped || seq !== epoch) return
      ticket = grant.ticket
      view = grant.view
    } catch (e) {
      if (seq !== epoch) return
      if (e instanceof ApiError && e.status < 500) return end(e.message)
      return reconnect()
    }
    if (stopped || seq !== epoch) return
    const ws = (current = new WebSocket(
      (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/ws'
    ))
    const timeout = window.setTimeout(() => {
      if (!active && seq === epoch) abandon(ws)
    }, 6000)
    const poses = new Map<number, Pose>()
    ws.binaryType = 'arraybuffer'
    ws.onopen = () => {
      if (seq !== epoch || stopped) return ws.close()
      ws.send(JSON.stringify({ type: 'hello', ticket }))
    }
    ws.onclose = (event) => {
      clearTimeout(timeout)
      if (stopped || seq !== epoch) return
      current = undefined
      if (event.code >= 4000 || event.code === 1008) return end(event.reason || '请重新登录。')
      reconnect()
    }
    ws.onmessage = (event) => {
      if (seq !== epoch || stopped) return
      received = performance.now()
      if (event.data instanceof ArrayBuffer) {
        const view = new DataView(event.data)
        if (!active || view.byteLength < 8 || (view.byteLength - 8) % 10) return
        for (let i = 8; i < view.byteLength; i += 10) {
          const bits = view.getUint16(i, true),
            id = bits & 1023
          poses.set(id, {
            id,
            x: view.getInt16(i + 2, true) / 100,
            z: view.getInt16(i + 4, true) / 100,
            y: view.getInt16(i + 6, true) / 100,
            yaw: (view.getInt16(i + 8, true) * Math.PI) / 32767,
            crouching: !!(bits & 1024),
            grounded: !!(bits & 2048),
          })
        }
        return hooks.snapshot(view.getFloat64(0, true), [...poses.values()])
      }
      const msg: Message = JSON.parse(event.data)
      if (msg.type === 'join') poses.set(msg.player.id, msg.player)
      if (msg.type === 'leave') poses.delete(msg.id)
      if (msg.type === 'welcome') {
        clearTimeout(timeout)
        for (const p of msg.players) poses.set(p.id, p)
        previousInput = ''
        active = true
        attempt = 0
        samples.length = 0
        offset = msg.now - received
        ping()
      }
      if (msg.type === 'pong') {
        const lag = received - msg.sent
        samples.push({ lag, offset: msg.now - received + lag / 2 })
        if (samples.length > 5) samples.shift()
        offset = samples.reduce((a, b) => (a.lag < b.lag ? a : b)).offset
        return hooks.latency(Math.round(lag))
      }
      if (!active && msg.type === 'error') return end(msg.error)
      hooks.message(msg)
    }
  }
  return {
    stop,
    open,
    now,
    async logout() {
      if (view) await request('logout', { view })
      else {
        const status = await fetch('/login', {
          method: 'HEAD',
          cache: 'no-store',
          signal: AbortSignal.timeout(2400),
        })
        if (!status.ok) throw Error('花园暂不可用')
      }
    },
    command(body: object) {
      // Capture the latest camera direction even if Use arrived between input ticks.
      input(true)
      return send({ ...body, key: crypto.randomUUID() })
    },
  }
}
