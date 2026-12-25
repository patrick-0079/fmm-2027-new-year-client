// Shared integration harness. A production frontend owns its own entry.
import { multiplayer } from './multiplayer.ts'
declare const __FMM_API_ORIGIN__: string

multiplayer({ server: { origin: __FMM_API_ORIGIN__ } })
