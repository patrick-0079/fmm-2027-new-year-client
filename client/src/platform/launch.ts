import type { LaunchOptions, GameHandle } from './contracts.ts'
import { installHost } from '../../../src/host.ts'
import { canonicalOrigin } from '../network/target.ts'

let launched = false
export async function launch(options: LaunchOptions): Promise<GameHandle> {
  if (launched) throw Error('请先退出当前游戏。')
  launched = true
  if (options.mode === 'solo') {
    if (options.host) installHost(options.host)
    const { boot } = await import('../../../src/start.ts')
    let pause: (() => void) | undefined
    void boot({
      exposeHooks: false,
      ready(_hooks, activity) {
        pause = () => activity.setPaused(true)
      },
    })
    return {
      async stop() {
        pause?.()
      },
    }
  }
  const { platform } = options
  const origin = canonicalOrigin(platform.server.origin)
  const { multiplayer } = await import('../multiplayer.ts')
  return multiplayer({ ...platform, server: Object.freeze({ ...platform.server, origin }) })
}
