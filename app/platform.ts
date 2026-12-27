import type { GameHost } from '../src/host.ts'
import type { Credentials, ServerTarget } from '../client/src/platform/contracts.ts'

export type Runtime = 'browser' | 'windows' | 'android'
export type DeviceEvent = 'back' | 'pause' | 'resume' | 'fullscreen' | 'windowed' | 'quit'

export interface DeviceInfo {
  runtime: Runtime
  version: string
  fullscreen: boolean
  touch: boolean
  suspended: boolean
}

export type SystemCommand =
  | { action: UpdateCommand }
  | { action: 'info' | 'fullscreen' | 'exit' }
  | { action: 'protect' | 'unprotect'; value: string }
  | { action: 'photo'; name: string; value: string; automatic: boolean }

// Native code owns the release endpoint, paths, digest and installer.
export type UpdateCommand =
  'updateCheck' | 'updateStatus' | 'updateDownload' | 'updateCancel' | 'updateInstall' | 'updatePermission'

// A narrow message channel. Hosts serve the bundled UI and accept commands
// only from its main frame. No generic file, process, URL or network access.
export interface NativePort {
  request(command: SystemCommand): Promise<string>
  listen(receive: (event: DeviceEvent) => void): () => void
}

export interface Device {
  info: Readonly<DeviceInfo>
  readonly pendingPhoto?: Promise<void>
  host(scope: string): GameHost
  back(): boolean
  exit(): Promise<void>
  dispose(): void
}

export interface ServerList {
  all(): ServerTarget[]
  put(server: ServerTarget): Promise<ServerTarget>
  remove(origin: string): Promise<void>
}

export interface Accounts {
  names(origin: string): Promise<string[]>
  select(origin: string, user?: string): Credentials
  remove(origin: string, user?: string): Promise<void>
}
