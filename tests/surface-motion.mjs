import { createServer } from 'vite'
import { launch, watch } from './browser-support.mjs'
import assert from 'node:assert/strict'

// Reproject fixed points on the exposed planks and the blue walk's elbow.
// Preserve the real vertex/depth path. Read just the winning paint, without
// counting passing riders, falling snow, shifting shadows or pixel grain.
function measureSurfaces() {
  const district = game.districts.get('ridge').scene
  const camera = game.camera.clone(),
    renderer = game.renderer
  const scene = new district.constructor()
  let material
  for (const o of district.children) {
    if (
      !o.isMesh ||
      !o.geometry.attributes.paint ||
      (o.matrixAutoUpdate && o.geometry.attributes.position.count <= 24)
    )
      continue
    if (!material) {
      material = new o.material.constructor({
        vertexShader: o.material.vertexShader,
        fragmentShader: 'varying vec4 vPaint; void main(){gl_FragColor=vec4(vPaint.rgb,1.);}',
      })
      scene.overrideMaterial = material
    }
    const obj = o.clone()
    obj.visible = true
    scene.add(obj)
  }
  const gl = renderer.getContext(),
    W = gl.drawingBufferWidth,
    H = gl.drawingBufferHeight
  const bytes = new Uint8Array(4 * W * H),
    frames = 27

  const rows = []
  function sweep(label, focus, at, spots, classify) {
    const visited = spots.map(() => new Set())
    const count = spots.map(() => 0)
    let reads = 0
    for (let i = 0; i < frames; i++) {
      const t = i / (frames - 1)
      camera.position.set(...at(t))
      camera.lookAt(...focus)
      camera.updateMatrixWorld(true)
      renderer.render(scene, camera)
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
      for (const [j, p] of spots.entries()) {
        const { x, y, z } = camera.position
          .clone()
          .set(...p)
          .project(camera)
        const u = Math.floor((W * (x + 1)) / 2),
          v = Math.floor((H * (y + 1)) / 2)
        if (z > 1 || z < -1 || u < 1 || u >= W - 1 || v < 1 || v >= H - 1) continue
        const k = 4 * (v * W + u)
        const kind = classify(bytes[k], bytes[k + 1], bytes[k + 2])
        if (!kind) continue
        reads++
        visited[j].add(kind)
        count[j]++
      }
    }
    const valid = count.filter((n) => n >= 20).length
    const swapped = visited.filter((s, i) => s.size > 1 && count[i] >= 20).length
    rows.push({ label, spots: spots.length, valid, reads, swapped })
  }
  const deck = []
  for (let i = -4; i <= 4; i++)
    for (let k = 0; k < 17; k++)
      for (let t = -3; t <= 3; t++) {
        const r = 1.67 + k * 0.165,
          a = (Math.PI / 12) * (i + t * 0.102)
        deck.push([64 + Math.sin(a) * r, 0.21, 73 + Math.cos(a) * r])
      }
  sweep(
    'carousel',
    [64, 0.21, 75.75],
    (t) => [62.1 + t * 3.8, 2.17 + t * 0.96, 78.83 + 0.31 * Math.cos(t * 4)],
    deck,
    (r, g, b) => (r > 210 && g >= 225 && b >= 190 ? 1 : r > 211 && g > 130 && g < 158 && b < 144 ? 2 : 0)
  )
  const corner = []
  for (let i = -18; i <= 18; i++) {
    const dx = i * 0.05
    // Leave the star inlay and the recessed grout out of the samples.
    if (Math.abs(dx) < 0.59) continue
    for (let j = 0; j < 12; j++) {
      const dz = 0.14 + 0.062 * j
      if ([0.101, 0.303, 0.505].some((v) => Math.abs(dz - v) < 0.047)) continue
      corner.push([73.91 + dx, 0.035, 61.86 + dz])
    }
  }
  sweep(
    'junction',
    [73.91, 0.035, 62.3],
    (t) => [72.9 + t * 2.05, 2.7 - t * 0.62, 66.23 + 2.39 * Math.sin(Math.PI * t)],
    corner,
    (r, g, b) => (r - b > 51 && r - b < 94 && g > 124 && g < 197 ? 1 : b - r > 47 && r > 112 ? 2 : 0)
  )
  material.dispose()
  return { frames, width: W, height: H, depth: gl.getParameter(gl.DEPTH_BITS), rows }
}
const site = await createServer({
  mode: 'debug',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5295, hmr: false, watch: null, strictPort: true },
})
let browser
try {
  await site.listen()
  browser = await launch()
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = watch(page)
  const origin = site.resolvedUrls.local[0]
  await page.route('**/*', (r) =>
    new URL(r.request().url()).origin === new URL(origin).origin ? r.continue() : r.abort()
  )
  await page.goto(origin)
  await page.waitForFunction(() => window.game?.worldLoaded, null, { timeout: 60000 })
  await page.evaluate(() => {
    game.quality = 'high'
    game.reduced = true
    game.resize()
    game.teleport(64, 78, 0, -0.44, 1.33)
  })
  await page.waitForFunction(() => window.game?.districts.get('ridge')?.scene?.children?.length > 10)
  await page.evaluate(async () => {
    for (let i = 0; i < 8; i++) await new Promise((resolve) => requestAnimationFrame(resolve))
  })
  const score = await page.evaluate(measureSurfaces)
  for (const row of score.rows) {
    assert.ok(row.valid > row.spots * 0.65, row.label + ' sample coverage')
    assert.equal(row.swapped, 0, row.label + ' changed paint')
  }
  assert.deepEqual(errors, [])
  console.log('PASS 横移镜头下的转盘与路口材质', score)
} finally {
  await browser?.close()
  await site.close()
}
