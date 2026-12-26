import { clientVersion } from '../client/src/network/version.ts'
import type { Device, DeviceEvent, DeviceInfo, NativePort, SystemCommand } from './platform.ts'

type WebMessage = {
  postMessage(message: string): void
  onmessage?: (event: MessageEvent<string>) => void
}
declare global {
  interface Window {
    fmmNative?: NativePort
    FmmSystem?: WebMessage
  }
}

// Android exposes this channel only to the local app origin. Unrecognized,
// late and duplicate replies cannot resolve another request.
function webMessageChannel(channel: WebMessage): NativePort {
  let sequence = 0
  const pending = new Map<number, { finish: (response?: string) => void }>()
  channel.onmessage = ({ data }) => {
    if (typeof data !== 'string') return
    try {
      const { id, ok, value } = JSON.parse(data)
      pending.get(id)?.finish(ok === true && typeof value === 'string' ? value : undefined)
    } catch {
      /* Discard malformed messages. */
    }
  }
  return {
    request(command) {
      return new Promise((resolve, reject) => {
        const id = ++sequence
        function finish(value?: string) {
          clearTimeout(timer)
          pending.delete(id)
          if (value === undefined) reject(Error('设备未完成请求。'))
          else resolve(value)
        }
        const timer = window.setTimeout(
          () => finish(),
          command.action === 'photo' && !command.automatic ? 60000 : 12000
        )
        pending.set(id, { finish })
        try {
          channel.postMessage(JSON.stringify({ ...command, id }))
        } catch {
          finish()
        }
      })
    },
    listen(receive) {
      const handler = (event: Event) => receive((event as CustomEvent<DeviceEvent>).detail)
      window.addEventListener('fmm-device', handler)
      return () => window.removeEventListener('fmm-device', handler)
    },
  }
}

function encode(blob: Blob) {
  if (blob.size > 16 * 1024 * 1024 || blob.type !== 'image/png') throw Error('只能导出不超过 16 MiB 的 PNG。')
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function device(action: (event: DeviceEvent) => void) {
  const port = window.fmmNative ?? (window.FmmSystem && webMessageChannel(window.FmmSystem))
  const info: DeviceInfo = {
    runtime: 'browser',
    version: clientVersion,
    fullscreen: !!document.fullscreenElement,
    touch: navigator.maxTouchPoints > 0,
    suspended: document.hidden,
  }
  if (port) {
    const platform = JSON.parse(await port.request({ action: 'info' }))
    if (
      !['android', 'windows'].includes(platform.runtime) ||
      !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(platform.version)
    )
      throw Error('无法验证客户端版本。')
    info.runtime = platform.runtime
    info.version = platform.version
    info.fullscreen = platform.fullscreen === true
    info.suspended = platform.suspended === true
  } else if (!['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)) {
    throw Error('无法连接本机系统服务。请重新打开客户端。')
  }

  const screenListeners = new Set<() => void>(),
    activeListeners = new Set<() => void>()
  let gameBack: (() => boolean) | undefined
  let pendingPhoto: Promise<void> | undefined
  const listeners = new AbortController()
  function event(name: DeviceEvent) {
    if (name === 'fullscreen' || name === 'windowed') {
      info.fullscreen = name === 'fullscreen'
      screenListeners.forEach((f) => f())
    }
    if (name === 'pause' || name === 'resume') {
      info.suspended = name === 'pause'
      if (info.suspended) document.exitPointerLock?.()
      activeListeners.forEach((f) => f())
    }
    action(name)
  }
  const unsubscribe = port?.listen(event)
  document.addEventListener(
    'fullscreenchange',
    () => {
      if (!port) event(document.fullscreenElement ? 'fullscreen' : 'windowed')
    },
    { signal: listeners.signal }
  )
  document.addEventListener(
    'visibilitychange',
    () => {
      if (!port) event(document.hidden ? 'pause' : 'resume')
    },
    { signal: listeners.signal }
  )
  const toggle = async () => {
    if (port) {
      const result = await port.request({ action: 'fullscreen' })
      event(result === 'true' ? 'fullscreen' : 'windowed')
    } else if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }
  const system: Device = {
    info,
    get pendingPhoto() {
      return pendingPhoto
    },
    back: () => gameBack?.() ?? false,
    host(scope) {
      return {
        scope,
        native: !!port,
        onBack(handle) {
          gameBack = handle
        },
        onPhotoSave(pending) {
          pendingPhoto = pending
          const clear = () => {
            if (pendingPhoto === pending) pendingPhoto = undefined
          }
          void pending.then(clear, clear)
        },
        activity: { suspended: () => info.suspended, changed: (fn) => activeListeners.add(fn) },
        screen: {
          handheld: info.runtime === 'android',
          fullscreen: () => info.fullscreen,
          toggle,
          changed: (fn) => screenListeners.add(fn),
        },
        savePhoto: port
          ? async (photo, name, mode) => {
              const command: SystemCommand = {
                action: 'photo',
                automatic: mode === 'automatic',
                name,
                value: await encode(photo),
              }
              return (await port.request(command)) === 'true'
            }
          : undefined,
      }
    },
    async exit() {
      if (port) await port.request({ action: 'exit' })
      else window.close()
    },
    dispose() {
      gameBack = undefined
      listeners.abort()
      unsubscribe?.()
      screenListeners.clear()
      activeListeners.clear()
    },
  }
  return { system, port, toggle }
}
