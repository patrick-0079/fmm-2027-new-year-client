import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { launch, watch } from './browser-support.mjs'
import { Room } from './room-fixture.ts'
import { buds, sightDistance } from '../src/core/trials.ts'
import { layout } from '../scripts/catalog.mjs'
const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5243, hmr: false, watch: null },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await launch()
  const host = new Room(layout().districts, () => true)
  const clients = [],
    errors = []
  for (const id of [11, 22]) host.join(id, Date.now())
  for (const id of [11, 22]) {
    const page = await browser.newPage({ viewport: { width: 1024, height: 668 } })
    errors.push(watch(page))
    page.setDefaultTimeout(12000)
    await page.addInitScript(() => {
      window.addEventListener('fmm:ready', ({ detail: api }) => {
        window.out = []
        window.done = []
        window.trials = []
        window.moves = 0
        window.samples = []
        window.lights = []
        window.port = api
        window.offClock = api.clock(Date.now)
        window.epoch = api.now()
        api.setScene('garden', [{ key: 'hoopsWin', count: 1, at: epoch }])
        window.off = [
          api.on('change', (m) => {
            out.push(m)
            done.push(null)
          }),
          api.on('input', () => {
            moves++
          }),
          api.on('pose', (p) => {
            samples.push(p)
          }),
          api.on('challenge', (e) => trials.push(e)),
          api.on('align', (e, c) => lights.push([e.target, c.actor, c.scope])),
          api.handle('action', (m, finish) => {
            out.push(m)
            done.push(finish)
          }),
        ]
      })
    })
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForFunction(() => window.game?.sources.size === 5 && window.out?.length >= 2, null, {
      timeout: 50000,
    })
    const clockCheck = await page.evaluate(() => {
      const initial = port.readScene('garden').find((m) => m.key === 'hoopsWin')
      const p = port.readPose()
      const joined = port.setPose('clock-probe', p)
      offClock()
      const local = port.now()
      const resumed = port.setPose('clock-probe', p, local + 1)
      port.remove('clock-probe')
      port.clock(Date.now)
      offClock()
      port.setScene('garden', [])
      return [epoch > 1e12, initial?.at === epoch, joined, local < 1e8, resumed, port.now() >= epoch]
    })
    assert.deepEqual(clockCheck, Array(6).fill(true))
    clients.push({ id, page })
  }
  const [a, b] = clients.map((c) => c.page)
  const flush = async () => {
    const sent = []
    for (const { id, page } of clients) {
      const [pose, cmds] = await page.evaluate(() => [port.readPose(), out.splice(0)])
      if (pose) {
        host.pose(id, pose, Date.now())
        for (const client of clients)
          if (client.id !== id) await client.page.evaluate(([id, pose]) => port.setPose(id, pose), [id, pose])
      }
      for (const command of cmds) {
        const packet = host.handle(id, command, Date.now())
        assert.ok(packet, 'host rejected ' + id + ' ' + JSON.stringify(command))
        sent.push([id, command.type])
        for (const { page: peer } of clients) {
          if (peer === page) {
            const result = await peer.evaluate((e) => {
              const decision = done.shift()
              if (!decision) return null
              return [decision.accept(e), decision.accept(e)]
            }, packet.event)
            if (!result) assert.ok(['held', 'dress', 'rise', 'presence'].includes(command.type))
            else assert.deepEqual(result, [true, false])
          } else {
            assert.equal(await peer.evaluate((p) => port.apply(p.actor, p.event), packet), true)
          }
        }
      }
    }
    return sent
  }
  assert.equal((await flush()).length, 4)
  assert.deepEqual(await a.evaluate(() => port.catalog().challenges), layout().challenges)
  await a.evaluate(() => {
    window.returnView = port.readPose()
    window.resume1 = port.suspendInput()
    window.resume2 = port.suspendInput()
    resume1()
  })
  await a.keyboard.down('w')
  await a.waitForTimeout(170)
  await a.keyboard.up('w')
  assert.ok(
    await a.evaluate(() => {
      const here = port.readPose()
      resume2()
      return (
        Math.hypot(here.x - returnView.x, here.z - returnView.z) < 0.01 &&
        port.correctPose({ ...here, z: here.z - 0.42 }) &&
        !port.correctPose({ ...here, x: -600 }) &&
        Math.abs(port.readPose().z - here.z + 0.42) < 0.01
      )
    })
  )
  await a.evaluate(() => {
    const p = port.readPose()
    port.setPose('projection', { ...p, z: p.z - 3 })
  })
  await a.waitForFunction(() => !!port.project('projection'))
  assert.ok(
    await a.evaluate(() => {
      const { x, y } = port.project('projection')
      return (
        x >= 0 &&
        x <= 1 &&
        y >= 0 &&
        y <= 1 &&
        port.remove('projection') &&
        port.project('projection') === undefined
      )
    })
  )
  const go = (page, id) =>
    page.evaluate((id) => {
      const a = game.play.catalog.actions.get(id)
      game.teleport(a.x + Math.sin(a.angle) * 1.3, a.z + Math.cos(a.angle) * 1.3, a.angle, -0.12, 0)
      game.watchAction = ''
      return game.near()?.id
    }, id)
  for (const { page } of clients) assert.equal(await go(page, 'snow1'), 'snow1')
  await a.keyboard.press('e')
  assert.equal(
    await a.evaluate(() => game.motion.state.count('snow1')),
    0,
    'no client-side mutation before confirmation'
  )
  assert.deepEqual(await flush(), [[11, 'interact']])
  for (const { page } of clients) assert.equal(await page.evaluate(() => game.motion.state.count('snow1')), 1)
  assert.equal(await b.evaluate(() => document.getElementById('speech').hidden), true)
  assert.equal(await a.evaluate(() => document.getElementById('speech').hidden), false)
  console.log('PASS 双客户端确认后互动、拒绝重复包、旁人无对话弹窗')
  await a.evaluate(() => game.play.act(game.play.catalog.actions.get('ribbon')))
  assert.equal(await a.evaluate(() => game.pieces.has('ribbon')), true)
  assert.equal(await b.evaluate(() => game.pieces.has('ribbon')), false)
  assert.deepEqual(await flush(), [])
  const seat = 'seat0-0'
  await a.evaluate((id) => {
    const p = game.play.catalog.actions.get(id)
    game.teleport(p.x, p.z + 0.68, p.angle, 0, 0.16)
    game.play.act(p)
  }, seat)
  assert.deepEqual(await flush(), [[11, 'sit']])
  assert.equal(await a.evaluate(() => game.seated?.id), seat)
  assert.equal(
    await b.evaluate(() => [...game.session.roster.values()].find((p) => p.actor !== 1).seat),
    seat + '/0'
  )
  assert.equal(await b.evaluate(() => game.seated), null)
  await a.keyboard.down('w')
  await a.waitForFunction(() => !game.seated)
  await a.keyboard.up('w')
  assert.deepEqual(await flush(), [[11, 'rise']])
  assert.equal(await b.evaluate(() => game.session.occupied('seat0-0/0')), false)
  await a.evaluate(() => {
    game.wardrobe.toggle('clip')
    game.pack.equip('snowball')
    game.play.sync()
  })
  assert.deepEqual(await flush(), [
    [11, 'dress'],
    [11, 'held'],
  ])
  assert.deepEqual(
    await b.evaluate(() => {
      const other = [...game.session.roster.values()].find((p) => p.actor !== 1)
      return [other.hand, other.dress.look.pin, game.wardrobe.look.pin === 'clip', game.pack.hand]
    }),
    ['snowball', 'clip', false, null]
  )
  console.log('PASS 双方座位同步、移动自动起身、远端穿搭和手持物更新、个人收集不外发')
  for (const { page } of clients) {
    await page.evaluate(() => {
      game.teleport(-3.912, 7.623, 0, -0.15)
      game.first = true
    })
  }
  await a.evaluate(() => {
    game.camera.position.set(-3.912, 1.61, 7.623)
    game.camera.lookAt(-6.489, 1, 5.933)
    game.yaw = game.camera.rotation.y
    game.play.launch('snowball')
  })
  assert.deepEqual(await flush(), [[11, 'launch']])
  await a.waitForFunction(() => out.some((m) => m.type === 'impact'))
  assert.deepEqual(await flush(), [[11, 'impact']])
  await b.waitForFunction(() => !game.toys.active.length)
  assert.deepEqual(await flush(), [])
  assert.equal(await b.evaluate(() => game.session.scenes.garden.count('snow1')), 2)
  assert.equal(
    await b.evaluate((snapshot) => port.setScene('garden', snapshot), host.state.snapshot().scenes.garden),
    true
  )
  const bud = buds[0]
  assert.equal(
    await b.evaluate(() =>
      port.apply('ghost', {
        type: 'align',
        target: 'budX',
        zone: 'courage',
        at: 0,
        outcome: 'win',
        changes: [],
      })
    ),
    false
  )
  assert.equal(await b.evaluate(() => game.session.roster.size), 2)
  await a.evaluate(
    ({ b, d }) => {
      game.go('courage', b.x + b.sn * d, b.z + b.cs * d, b.angle, Math.atan2(b.starY - 1.53, d))
      game.pack.equip('camera')
      game.first = true
    },
    { b: bud, d: sightDistance }
  )
  await a.waitForFunction(() => out.some((e) => e.type === 'align'))
  await a.waitForTimeout(420)
  assert.equal(await a.evaluate(() => port.readScene('courage').length), 0)
  assert.deepEqual(await flush(), [
    [11, 'held'],
    [11, 'align'],
  ])
  assert.deepEqual(await a.evaluate(() => lights), [[bud.id, null, 'room']])
  assert.deepEqual(await b.evaluate(() => lights), [[bud.id, 11, 'room']])
  assert.deepEqual(await b.evaluate(() => trials), [])
  assert.deepEqual(await a.evaluate(() => trials), [
    { game: 'focus', type: 'challenge', phase: 'step', current: 1, total: 3 },
  ])
  assert.deepEqual(
    await a.evaluate(() => port.readScene('courage')),
    await b.evaluate(() => port.readScene('courage'))
  )
  await a.evaluate(() => game.travel(true))
  await a.waitForFunction(() => samples.length > 1 && samples.at(-1) === undefined)
  assert.deepEqual(await flush(), [[11, 'presence']])
  const paused = await a.evaluate(() => moves)
  await a.waitForTimeout(152)
  assert.equal(await a.evaluate(() => moves), paused)
  assert.equal(
    await b.evaluate(
      () => [...game.session.roster.values()].find((p) => p.actor !== game.session.actor)?.visible
    ),
    false
  )
  await a.evaluate(() => game.travel())
  await a.waitForFunction(() => !!samples.at(-1))
  assert.deepEqual(await flush(), [[11, 'presence']])
  assert.ok((await a.evaluate(() => moves)) > paused)
  assert.equal(
    await b.evaluate(
      () => [...game.session.roster.values()].find((p) => p.actor !== game.session.actor)?.visible
    ),
    true
  )
  console.log('PASS 对焦延迟确认、远端开花与个人挑战隔离、花海不外发位置和操作')
  assert.ok(
    await a.evaluate(() => {
      for (const stop of off) stop()
      port.clearPeers()
      const n = game.session.scenes.garden.count('snow1')
      game.play.act(game.play.catalog.actions.get('snow1'))
      return game.session.roster.size === 1 && game.session.scenes.garden.count('snow1') === n + 1
    })
  )
  assert.equal(await a.evaluate(() => game.pieces.has('ribbon')), true)
  assert.deepEqual(errors.flat(), [])
  console.log('PASS 雪球复现、单次命中、快照恢复、无反馈循环')
} finally {
  await browser?.close()
  await server.close()
}
