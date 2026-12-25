// A transparent regression check for z-fighting. Render the same opaque
// instance batch in both orders, then compare GPU pixels at several angles.
import { createServer } from 'vite'
import { launch } from '../../tests/browser-support.mjs'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const root = 'artifacts/property'
await mkdir(root, { recursive: true })
const server = await createServer({
  configFile: false,
  cacheDir: 'tmp/property-render-cache',
  server: { host: '127.0.0.1', port: 4396, strictPort: true, hmr: false, watch: null },
  logLevel: 'error',
  optimizeDeps: { include: ['three'] },
  plugins: [
    {
      name: 'depth-test',
      resolveId(id) {
        if (id === '/scene.js') return id
      },
      load(id) {
        if (id === '/scene.js') return "export * from 'three' "
      },
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          if (req.url !== '/depth-test') return next()
          res.setHeader('Content-Type', 'text/html')
          res.end('<style>body{margin:0}</style>')
        })
      },
    },
  ],
})
await server.listen()
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', (e) => console.error(e))
  await page.goto(server.resolvedUrls.local[0] + 'depth-test')
  await page.evaluate(async () => {
    const [{ horizon }, { Blocks }, T, { span }] = await Promise.all([
      import('/client/src/property/models.ts'),
      import('/client/src/snow/rink.ts'),
      import('/scene.js'),
      import('/client/src/property/stage.ts'),
    ])
    const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    const gl = renderer.getContext()
    const width = innerWidth,
      height = innerHeight
    renderer.setSize(width, height)
    document.body.append(renderer.domElement)
    const scene = new T.Scene()
    const camera = new T.OrthographicCamera(-18, 18, 12, -12, 0.12, 145)
    window.checkShore = (map) => {
      const blocks = []
      horizon({ box: (...args) => blocks.push(args) }, map, [])
      const hue = map === 'town' ? 0x484885 : map === 'meadow' ? 0x625897 : 0x687cbd
      scene.background = new T.Color(hue)
      scene.fog = new T.Fog(hue, 45, 74)
      const dims = { town: [50, 40], meadow: [55, 35], ice: [45, 45] }[map]
      const board = { tiles: [{ x: dims[0], z: dims[1] }] }
      const batch = (items) => {
        const b = new Blocks()
        items.forEach((args) => b.box(...args))
        const mesh = b.build()
        mesh.material.color.setScalar(0.58)
        scene.add(mesh)
        return mesh
      }
      const normal = batch(blocks),
        reverse = batch([...blocks].reverse())
      const draw = (a, b, flip) => {
        normal.visible = !flip
        reverse.visible = flip
        renderer.render(scene, camera)
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, flip ? b : a)
      }
      const a = new Uint8Array(width * height * 4),
        b = new Uint8Array(a.length)
      const samples = []
      for (const [yaw, pitch, zoom, dx, dz] of [
        [-0.146, 0.886, 0.8, 0, 0],
        [0.775, 0.83, 1, -5.1, 6.5],
        [0.04, 1.1, 0.96, 0, 0],
        [0.5, 0.76, 1.04, 10, 8],
        [-0.146, 0.886, 1.016, 0, 0.91],
      ]) {
        const size = span(board, width, height, yaw, pitch) / zoom
        const shift = 0.026 * size
        camera.top = size / 2 - shift
        camera.bottom = -size / 2 - shift
        camera.left = (-size * width) / height / 2
        camera.right = -camera.left
        camera.position
          .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
          .multiplyScalar(35)
          .add(new T.Vector3(dx, 0, dz))
        camera.lookAt(dx, 0, dz)
        camera.updateProjectionMatrix()
        draw(a, b, false)
        draw(a, b, true)
        let changes = 0,
          corner = 0,
          max = 0
        for (let j = 0; j < a.length; j += 4) {
          const diff = Math.max(
            Math.abs(a[j] - b[j]),
            Math.abs(a[j + 1] - b[j + 1]),
            Math.abs(a[j + 2] - b[j + 2])
          )
          if (diff < 3) continue
          changes++
          max = Math.max(max, diff)
          if ((j / 4) % width < width * 0.25 && j / 4 < width * height * 0.32) corner++
        }
        samples.push({ changes, corner, max })
      }
      draw(a, b, false)
      for (const m of [normal, reverse]) {
        scene.remove(m)
        m.geometry.dispose()
        m.material.dispose()
        m.dispose()
      }
      return { blocks: blocks.length, samples }
    }
  })
  let worst = 0
  for (const map of ['town', 'meadow', 'ice']) {
    const sample = await page.evaluate((m) => window.checkShore(m), map)
    console.log(map, JSON.stringify(sample))
    await page.screenshot({ path: root + '/shore-' + map + '.png' })
    worst = Math.max(worst, ...sample.samples.map((s) => s.changes))
  }
  assert(worst < 50, 'large depth-order dependent patches in the scenery ' + worst)
} finally {
  await browser.close()
  await server.close()
}
