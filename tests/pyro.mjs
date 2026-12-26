import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { launch, output, watch } from './browser-support.mjs'
import { boxes, rockets, isLauncher, isDisplay } from '../src/inventory.ts'

const server = await createServer({
  mode: 'debug',
  server: { host: '127.0.0.1', port: 5237, hmr: false },
  logLevel: 'error',
})
let browser
await server.listen()
try {
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1136, height: 660 } })
  const errors = watch(page)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => window.game?.worldLoaded)
  await page.evaluate(() => {
    game.clock.set(Date.parse('2026-12-31T22:13:52+08:00'), Date.now())
    game.clock.pause(true, Date.now())
    game.first = true
    game.quality = 'high'
    // Particle feedback is independent of resolution. Keep screenshot cost
    // out of the two controlled slow windows at the end of this test.
    game.particles = 'high'
    game.resize()
  })
  for (const id of boxes) {
    await page.evaluate(
      ({ id, launch }) => {
        game.home()
        game.pack.equip(id)
        game.hideActor = false
        game.pitch = launch ? 0.436 : -0.247
      },
      { id, launch: isLauncher(id) }
    )
    await page.waitForFunction((id) => game.pack.hand === id && game.hero.toolFirst.visible, id)
    const amount = page.locator('#belt [data-item="' + id + '"] b')
    assert.equal(await amount.innerText(), '')
    await page.keyboard.press('q')
    await page.waitForFunction(
      (id) => (id === 'sparkler' ? game.spark > 0 : game.toys.active[0]?.id === id),
      id
    )
    assert.equal(await amount.innerText(), '')
    if (id === 'sparkler') continue
    const times =
      id === 'doublekick'
        ? [0.29, 0.819, 1.456]
        : id === 'milkfrog'
          ? [0.8, 2.5, 4.37, 6.236]
          : id === 'lion'
            ? [2.69]
            : id === 'wishlamp'
              ? [2.48]
              : id === 'pawprint'
                ? [3.344]
                : id === 'express'
                  ? [3.112]
                  : id === 'bluewhale'
                    ? [1.09, 5.127]
                    : id === 'airmail'
                      ? [1.09, 6.71]
                      : id === 'lucky'
                        ? [1.09, 5.78]
                        : ['medusa', 'nebula', 'chime'].includes(id)
                          ? [1.09, 4.6]
                          : id === 'crackers'
                            ? [0.29, 1.11, 1.87, 2.35]
                            : id === 'rosette'
                              ? [0.29, 0.98, 1.72]
                              : id === 'thunder'
                                ? [0.24, 1.131]
                                : rockets.includes(id)
                                  ? [1.09, id === 'willow' ? 3.37 : 2.744]
                                  : [2.534]
    const shots = await page.evaluate(
      async ({ id, times, rocket, hand, display }) => {
        const { neutral } = await import('/src/game.ts')
        const canvas = game.renderer.domElement
        game.hideActor = true
        const captured = []
        for (const t of times) {
          const toy = game.toys.active[0]
          // Use a zero-dt step for an exact simulation time on slow GPUs.
          game.pitch =
            id === 'doublekick'
              ? t < 0.39
                ? -0.326
                : 0.935
              : id === 'wishlamp'
                ? 0.133
                : hand
                  ? 0.436
                  : display
                    ? id === 'spiral' || id === 'fan'
                      ? 0.072
                      : -0.173
                    : rocket
                      ? t < 1.5
                        ? 0.72
                        : 1.14
                      : id === 'fountain'
                        ? -0.139
                        : id === 'thunder'
                          ? -0.244
                          : -0.418
          if (hand) {
            for (let i = 0; i < 34 && !toy.stage; i++) game.toys.update(game, 0.044)
            if (toy.stage !== 1) throw new Error('未到达目标')
          }
          toy.age = hand
            ? id === 'snap'
              ? 0.164
              : ['mic', 'foxwand', 'tidefan', 'treasure'].includes(id)
                ? 0.936
                : 0.407
            : t
          game.step(0, neutral(), Date.now())
          const { mesh, pos } = toy
          captured.push({
            image: canvas.toDataURL('image/jpeg', 0.94).split(',')[1],
            count: mesh.geometry.instanceCount,
            visible: mesh.visible,
            stage: toy.stage,
            center: [mesh.position.x - pos.x, mesh.position.z - pos.z],
            scale: mesh.scale.toArray(),
            dots: game.details.count,
          })
        }
        return captured
      },
      { id, times, rocket: rockets.includes(id), hand: isLauncher(id), display: isDisplay(id) }
    )
    for (const [i, { image, count, scale, center, dots }] of shots.entries()) {
      const jpeg = Buffer.from(image, 'base64')
      assert.ok(jpeg.length > 12500, id)
      await writeFile(output + 'pyro-' + id + '-' + i + '.jpg', jpeg)
      assert.deepEqual(center, [0, 0])
      if (id !== 'fountain') assert.deepEqual(scale, [1, 1, 1])
      if (i && ['crackers', 'thunder', 'rosette'].includes(id))
        assert.ok(
          count < shots[i - 1].count,
          id + ' ' + JSON.stringify(shots.map(({ count, stage }) => [count, stage]))
        )
      if (i > 0 && rockets.includes(id)) assert.ok(dots > 125 && shots[i].stage === 2)
    }
    console.log(
      id,
      shots.map((s) => [s.stage, s.count, s.dots])
    )
  }
  const high = await page.evaluate(async () => {
    const { neutral } = await import('/src/game.ts')
    const { shellHeight } = await import('/src/shells.ts')
    game.home()
    game.first = false
    game.wardrobe.wearSet('nova')
    game.pack.equip('sakura')
    game.hideActor = false
    game.pitch = 0.957
    game.step(0.1, neutral(), Date.now())
    const error = game.toys.launch(game, 'sakura')
    if (error) throw Error(error)
    const toy = game.toys.active[0]
    toy.age = 2.74
    game.step(0, neutral(), Date.now())
    const hat = game.pos.clone()
    hat.y += 2.3
    hat.z += 0.6
    const burst = toy.pos.clone()
    burst.y += shellHeight(1)
    return {
      hat: hat.project(game.camera).y,
      burst: burst.project(game.camera).y,
      image: game.renderer.domElement.toDataURL('image/jpeg', 0.94).split(',')[1],
    }
  })
  await writeFile(output + 'pyro-sky-view.jpg', Buffer.from(high.image, 'base64'))
  assert.ok(high.hat < -0.79 && Math.abs(high.burst) < 0.15, JSON.stringify([high.hat, high.burst]))
  const maximum = await page.evaluate(async () => {
    const { neutral } = await import('/src/game.ts')
    game.home()
    game.spark = 0
    const sky = ['sakura', 'comet', 'willow', 'frost', 'peony', 'willow', 'peony']
    let max = 0
    for (const id of sky) {
      game.step(0.65, neutral(), Date.now())
      const error = game.toys.launch(game, id)
      if (error) throw Error(error)
    }
    for (const q of game.toys.active) q.age = 2.5
    game.step(0, neutral(), Date.now())
    max = game.details.count
    // Keep the same seven shells, poses, seeds and time. Feed only frame
    // cost samples to the automatic quality controller.
    game.quality = 'auto'
    game.particles = 'auto'
    const initialLevel = game.effectLevel
    const measure = (fps, frames) => {
      for (let n = 0; n < frames; n++) game.adapt(1 / fps)
      game.step(0, neutral(), Date.now())
      return [game.effectLevel, game.details.count, game.toys.active.length]
    }
    const pressure = [measure(20, 36), measure(20, 36), measure(60, 720)]
    // The eighth launch replaces the oldest effect without a time gate.
    const cap = game.toys.launch(game, 'sakura')
    const after = game.toys.active.map((q) => q.id)
    game.toys.clear()
    return { max, cap, pressure, after, initialLevel }
  })
  assert.equal(maximum.initialLevel, 0)
  assert.ok(maximum.max < 6144 && maximum.max > 700, maximum.max)
  assert.equal(maximum.cap, '')
  assert.deepEqual(maximum.after, ['comet', 'willow', 'frost', 'peony', 'willow', 'peony', 'sakura'])
  assert.deepEqual(
    maximum.pressure.map(([level, , live]) => [level, live]),
    [
      [1, 7],
      [2, 7],
      [0, 7],
    ]
  )
  const [first, second, recovered] = maximum.pressure.map(([, n]) => n)
  assert.ok(second > 0 && second < first && first < maximum.max)
  assert.equal(recovered, maximum.max)
  console.log('自动粒子数量', maximum.max, first, second, recovered)
  assert.deepEqual(errors, [])
  console.log('PASS', boxes.length, '种烟花道具、逐帧形态和七组同场粒子上限', maximum.max)
} finally {
  await browser?.close()
  await server.close()
}
