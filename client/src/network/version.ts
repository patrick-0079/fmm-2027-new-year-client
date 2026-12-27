import spec from '../../../protocol/version.json' with { type: 'json' }
import client from '../../package.json' with { type: 'json' }
import { canonicalOrigin } from './target.ts'

export const clientVersion = client.version
export const protocol = spec.protocol
export const compatibilityHeaders = Object.freeze({
  'X-FMM-Protocol': protocol,
  'X-FMM-Catalog': spec.catalogSha256,
  'X-FMM-Rink': spec.rinkSha256,
})
export type Compatibility = 'ready' | 'outdated' | 'catalog' | 'offline'
export function compatible(headers: Headers): Compatibility {
  if (!headers.has('x-fmm-protocol')) return 'offline'
  if (headers.get('x-fmm-protocol') !== protocol) return 'outdated'
  if (headers.get('x-fmm-catalog') !== spec.catalogSha256 || headers.get('x-fmm-rink') !== spec.rinkSha256)
    return 'catalog'
  return 'ready'
}

export async function probe(origin: string, signal: AbortSignal) {
  const backend = canonicalOrigin(origin)
  for (let i = 0; i < 2 && !signal.aborted; i++) {
    try {
      const response = await fetch(backend + '/api/login', {
        method: 'HEAD',
        mode: 'cors',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.any([signal, AbortSignal.timeout(i ? 2600 : 1900)]),
      })
      if (response.status === 204) {
        const status = compatible(response.headers)
        if (status !== 'offline') {
          const version = response.headers.get('x-fmm-server-version') ?? ''
          return { status, serverVersion: /^[\w.+-]{1,48}$/.test(version) ? version : '' }
        }
      }
    } catch {
      // A failed probe never initiates a challenge or transmits account data.
    }
  }
  return { status: 'offline' as const, serverVersion: '' }
}
