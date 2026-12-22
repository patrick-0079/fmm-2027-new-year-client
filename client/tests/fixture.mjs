import { fixture as backend, connect, next } from '../../server/tests/fixture.mjs'
import { localSite } from '../ops/local.mjs'
import { createServer } from 'node:net'
import { once } from 'node:events'
export { identity, hostess, joinGame, origin, next, connect } from '../../server/tests/fixture.mjs'

// Serve real built files on a different origin from the API. No network mocks.
export async function fixture(users, capacity = 50) {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  const front = 'http://127.0.0.1:' + port
  await new Promise((done) => probe.close(done))
  const game = await backend(users, capacity, [front])
  let closeSite, stopped
  async function stopBackend() {
    stopped ??= game.close()
    await stopped
  }
  try {
    closeSite = await localSite(game.base, port)
    return {
      ...game,
      front,
      site: front + '/',
      stopBackend,
      async close() {
        try {
          await stopBackend()
        } finally {
          await closeSite()
        }
      },
    }
  } catch (e) {
    await stopBackend()
    throw e
  }
}

export async function room(tab) {
  await tab.frameLocator('iframe[name="garden"]').locator('#auth').waitFor({ state: 'visible' })
  return tab.frame({ name: 'garden' })
}
export async function enter(tab, site) {
  await tab.goto(site)
  await tab.click('#garden-link:visible')
  return room(tab)
}

// Use the normal reconnect reservation to start a temporary browser player
// at a known pose. No debug route or game patch.
export async function place(tab, game, x, y, z, yaw) {
  await tab.route(
    '**/api/ticket',
    async (route) => {
      const token = route.request().headers().authorization.slice(7)
      const bot = await connect(game.base, token, undefined, undefined, {}, game.front)
      const received = next(bot.ws, 'pong')
      bot.ws.send(JSON.stringify({ type: 'pose', x, y, z, yaw, grounded: true, crouching: false }))
      bot.ws.send(JSON.stringify({ type: 'ping', sent: 1 }))
      await received
      const gone = once(bot.ws, 'close')
      bot.ws.close()
      await gone
      await route.continue()
    },
    { times: 1 }
  )
}
