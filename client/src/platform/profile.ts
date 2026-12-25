import { canonicalOrigin } from '../network/target.ts'

// Never include an address or account name in a storage key.
export async function profileScope(origin: string, user: string) {
  const input = JSON.stringify([canonicalOrigin(origin), user.toLowerCase()])
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return 'room_' + Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}
