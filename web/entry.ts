import { multiplayer } from '../client/src/multiplayer.ts'
import { browserCredentials } from './credentials.ts'
declare const __FMM_API_ORIGIN__: string
multiplayer({ server: { origin: __FMM_API_ORIGIN__ }, credentials: browserCredentials })
