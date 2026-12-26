// A document owns exactly one game. Inject capabilities before loading the
// engine so an album, save or delayed callback can never switch owners.
export type GameHost = {
  scope: string
  native?: boolean
  // Return false only when the host should handle navigation itself.
  onBack?: (handle: () => boolean) => void
  // Let the host finish a capture before it unloads the current profile.
  onPhotoSave?: (pending: Promise<void>) => void
  savePhoto?: (photo: Blob, name: string, mode: 'automatic' | 'export') => Promise<boolean>
  screen?: {
    handheld?: boolean
    fullscreen: () => boolean
    toggle: () => Promise<void>
    changed: (listener: () => void) => void
  }
  activity?: {
    suspended: () => boolean
    changed: (listener: () => void) => void
  }
}
let host: Readonly<GameHost> | undefined
export function installHost(value: GameHost) {
  if (host) throw Error('游戏已经启动，请先退出当前游戏')
  if (!/^[a-z0-9_-]{1,80}$/.test(value.scope)) throw Error('存档标识无效')
  host = Object.freeze({ ...value })
}
export function getHost() {
  return host
}
export function storageKey(key: string) {
  return (host ? 'fufu2027.profile.' + host.scope + '.' : 'fufu2027.') + key
}
