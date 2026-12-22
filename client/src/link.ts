import type { Message, Pose } from './types.ts'
import { openSocket, ApiError } from './api.ts'
import { ServerClock } from './clock.ts'

export function connection(hooks: {
  message: (msg: Message) => void
  snapshot: (at: number, poses: Pose[], rewound: boolean) => void
  controls: () => object
  waiting: (text: string) => void
  ended: (reason: string) => void
  latency: (ms: number) => void
}) {
  let current: WebSocket | undefined
  const clock = new ServerClock()
  let active = false,
    stopped = false,
    attempt = 0
  let retry = 0,
    epoch = 0,
    received = 0
  const now = () => (active ? clock.now(performance.now()) : undefined)

  function send(msg: object) {
    if (!active || current?.readyState !== WebSocket.OPEN) return false
    current.send(JSON.stringify(msg))
    return true
  }
  let pingSent = -1
  const ping = () => {
    const sent = performance.now()
    if (send({ type: 'ping', sent })) pingSent = sent
  }
  const resume = () => {
    if (!document.hidden) ping()
  }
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
  document.addEventListener('visibilitychange', resume)
  function stop() {
    stopped = true
    active = false
    epoch++
    clearInterval(periodic)
    clearInterval(heartbeat)
    clearTimeout(retry)
    document.removeEventListener('visibilitychange', resume)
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
    let ws: WebSocket
    try {
      ws = await openSocket()
      if (stopped || seq !== epoch) return ws.close()
      current = ws
    } catch (e) {
      if (seq !== epoch) return
      if (e instanceof ApiError && e.status < 500) return end(e.message)
      return reconnect()
    }
    const timeout = window.setTimeout(() => {
      if (!active && seq === epoch) abandon(ws)
    }, 6000)
    const poses = new Map<number, Pose>()
    let helloSent = 0
    ws.binaryType = 'arraybuffer'
    ws.onopen = () => {
      if (seq !== epoch || stopped) return ws.close()
      if (ws.protocol !== 'fmm-v1') return end('服务器版本不匹配')
      helloSent = performance.now()
      ws.send(JSON.stringify({ type: 'hello' }))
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
        const at = view.getFloat64(0, true)
        if (!Number.isFinite(at)) return
        const rewound = clock.snapshot(at, received)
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
        return hooks.snapshot(at, [...poses.values()], rewound)
      }
      const msg: Message = JSON.parse(event.data)
      if (msg.type === 'join') poses.set(msg.player.id, msg.player)
      if (msg.type === 'leave') poses.delete(msg.id)
      if (msg.type === 'welcome') {
        clearTimeout(timeout)
        if (!Number.isFinite(msg.now)) return end('没有收到有效的服务器时间')
        for (const p of msg.players) poses.set(p.id, p)
        previousInput = ''
        active = true
        attempt = 0
        clock.welcome(msg.now, helloSent, received)
        ping()
      }
      if (msg.type === 'pong') {
        if (!active || msg.sent !== pingSent) return
        pingSent = -1
        const lag = received - msg.sent
        clock.pong(msg.now, msg.sent, received)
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
    command(body: object) {
      // Flush body pose before commands, including seat claims and item use.
      input(true)
      return send({ ...body, key: crypto.randomUUID() })
    },
  }
}
