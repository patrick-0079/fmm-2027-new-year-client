import type { GameHost } from '../../../src/host.ts'

export interface LoginRecord {
  open(): Promise<{ user: string; secret: string }>
}

export interface Credentials {
  read(): Promise<LoginRecord | undefined>
  forget(): Promise<void>
  // Seal immediately. The returned function commits the sealed record only
  // once the server has accepted a login and sent the first welcome frame.
  prepare(user: string, password: string): Promise<() => Promise<void>>
}

export interface ServerTarget {
  origin: string
  label?: string
}

export interface MultiplayerPlatform {
  server: Readonly<ServerTarget>
  credentials?: Credentials
  onAuthenticated?: (user: string) => Promise<void>
  home?: (notice?: string) => void
}

export type LaunchOptions =
  { mode: 'solo'; host?: GameHost } | { mode: 'online'; platform: MultiplayerPlatform }

export interface GameHandle {
  // Give the current room first refusal before a host leaves the game.
  back?(): boolean
  // Voluntary navigation waits for personal saves. Teardown itself cannot wait for user input.
  requestExit?(proceed: () => void): void
  stop(): Promise<void>
}
