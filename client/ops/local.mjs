import { preview } from 'vite'
import { buildSite } from './site.mjs'
import { mkdtempDisposable } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'

// Local hosting only. This module is never shipped to the game server.
export async function localSite(api, port) {
  const tmp = await mkdtempDisposable(join(tmpdir(), 'fmm-frontend-'))
  try {
    const outDir = buildSite(api, join(tmp.path, 'web'))
    const app = await preview({
      configFile: false,
      root: tmp.path,
      build: { outDir },
      preview: { host: '127.0.0.1', port, strictPort: true },
    })
    return async () => {
      const done = once(app.httpServer, 'close')
      app.httpServer.close()
      app.httpServer.closeAllConnections()
      await done
      await tmp.remove()
    }
  } catch (e) {
    await tmp.remove()
    throw e
  }
}
