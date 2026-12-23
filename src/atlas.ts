import * as T from 'three'
import type { Game } from './game.ts'
import { byId } from './input.ts'
import { hearth } from './camp.ts'
import './atlas.css'

type Tile = { image: HTMLCanvasElement; x: number; z: number; span: number; id: string }

// Draw the actual instanced blocks from above, without the perspective camera's
// fog, character cutaways, LOD or night filter. Reuse geometry, never the
// game's live scene transforms or render target.
function photograph(game: Game, id: string): Tile {
  const field = game.away
  const x = field ? game.pos.x : 5,
    z = field ? game.pos.z : 24,
    span = field ? 64 : 132
  const side = field ? 1024 : 1536
  const render = game.renderer
  const top = new T.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0.1, 260)
  top.position.set(x, 160, z)
  top.up.set(0, 0, -1)
  top.lookAt(x, 0, z)
  const target = new T.WebGLRenderTarget(side, side, { depthBuffer: true })
  const model = new T.Scene()
  const blocks = new T.ShaderMaterial({
    defines: field ? {} : { GARDEN: 1 },
    vertexShader: `
      attribute vec4 offset, extent, paint;
      varying vec4 v;
      void main() {
        mat3 rot=mat3(offset.w,0.,-extent.w,0.,1.,0.,extent.w,0.,offset.w);
        vec4 p=modelMatrix*vec4(rot*(position*extent.xyz)+offset.xyz,1.);
        vec3 tint=paint.rgb;
        #ifdef GARDEN
        if (p.y < -.08 && ((abs(p.x-18.2)<2.305 && abs(p.z+10.)<28.5) || (abs(p.x-52.)<2.525 && abs(p.z+2.5)<22.))) tint=vec3(.27,.68,.86);
        #endif
        v=vec4(tint,clamp((p.y+6.)/32.,.01,1.));
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      varying vec4 v;
      void main(){ gl_FragColor=v; }`,
  })
  const counts = new Map<T.InstancedBufferGeometry, number>()
  const source = field ? [game.field!.scene] : Array.from(game.districts.values(), (d) => d.scene)
  const savedTarget = render.getRenderTarget(),
    color = render.getClearColor(new T.Color()),
    alpha = render.getClearAlpha()
  const pixels = new Uint8Array(side * side * 4)
  try {
    for (const world of source) {
      world.updateWorldMatrix(true, true)
      world.traverse((m) => {
        if (!(m instanceof T.Mesh)) return
        const g = m.geometry
        if (
          !(g instanceof T.InstancedBufferGeometry) ||
          !g.attributes.paint ||
          !g.attributes.extent ||
          !g.attributes.offset
        )
          return
        if (!counts.has(g)) counts.set(g, g.instanceCount)
        g.instanceCount = g.attributes.offset.count
        const mesh = new T.Mesh(g, blocks)
        mesh.matrixAutoUpdate = false
        mesh.matrix.copy(m.matrixWorld)
        model.add(mesh)
      })
    }
    render.setRenderTarget(target)
    render.setClearColor(0, 0)
    render.clear()
    render.render(model, top)
    render.readRenderTargetPixels(target, 0, 0, side, side, pixels)
  } finally {
    for (const [g, count] of counts) g.instanceCount = count
    render.setRenderTarget(savedTarget)
    render.setClearColor(color, alpha)
    target.dispose()
    blocks.dispose()
  }
  const image = document.createElement('canvas')
  image.width = image.height = side
  const ctx = image.getContext('2d')!
  const data = ctx.createImageData(side, side)
  // Height in alpha lets the map show roof edges and tree shadows even at
  // noon. Flip the WebGL rows at the same time, so north is negative Z.
  const stride = side * 4
  for (let row = 0; row < side; row++) {
    let dst = (side - 1 - row) * stride
    for (let col = 0, src = row * stride; col < side; col++, src += 4, dst += 4) {
      const h = pixels[src + 3]
      if (!h) continue
      const ray = src + 3 + stride - 4
      const neighbor = row < side - 1 && col > 0 ? pixels[ray] : h
      let shade = neighbor > h + 2 ? 0.68 : neighbor < h - 2 ? 1.08 : 1
      if (row < side - 13 && col >= 12) {
        if (pixels[ray + 3 * (stride - 4)] > h + 5) shade *= 0.84
        else if (pixels[ray + 11 * (stride - 4)] > h + 19) shade *= 0.91
      }
      const lift = Math.min(12, Math.max(0, h - 48) * 0.14)
      data.data[dst] = pixels[src] * shade + lift
      data.data[dst + 1] = pixels[src + 1] * shade + lift
      data.data[dst + 2] = pixels[src + 2] * (0.55 + 0.45 * shade) + 7
      data.data[dst + 3] = 255
    }
  }
  ctx.putImageData(data, 0, 0)
  return { image, x, z, span, id }
}

export function atlas(game: Game) {
  const canvas = byId<HTMLCanvasElement>('atlas-view'),
    c = canvas.getContext('2d')!
  const page = byId('map-page')
  const scale = byId('map-scale')
  const panel = byId<HTMLDialogElement>('panel')
  let tile: Tile | undefined
  let zoom = 1,
    centerX = 0,
    centerZ = 0,
    next = 0
  let drag: { pointer: number; x: number; y: number } | undefined
  function clamp() {
    if (!tile) return
    const radius = tile.span * (1 - 1 / zoom) * 0.5
    centerX = Math.min(tile.x + radius, Math.max(tile.x - radius, centerX))
    centerZ = Math.min(tile.z + radius, Math.max(tile.z - radius, centerZ))
  }
  function change(n: number, x = 0.5, y = 0.5) {
    if (!tile) return
    const old = zoom
    zoom = Math.max(1, Math.min(4, zoom * n))
    const delta = tile.span * (1 / old - 1 / zoom)
    centerX += (x - 0.5) * delta
    centerZ += (y - 0.5) * delta
    clamp()
    next = 0
  }
  canvas.onwheel = (e) => {
    if (e.ctrlKey) return
    e.preventDefault()
    change(e.deltaY < 0 ? 1.25 : 0.8, e.offsetX / canvas.clientWidth, e.offsetY / canvas.clientHeight)
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY }
  }
  canvas.onpointermove = (e) => {
    if (!tile || drag?.pointer !== e.pointerId) return
    const k = tile.span / (zoom * canvas.clientWidth)
    centerX += (drag.x - e.clientX) * k
    centerZ += (drag.y - e.clientY) * k
    drag.x = e.clientX
    drag.y = e.clientY
    clamp()
    next = 0
  }
  canvas.onlostpointercapture = () => (drag = undefined)
  byId('atlas-plus').onclick = () => change(1.4)
  byId('atlas-minus').onclick = () => change(1 / 1.4)
  byId('atlas-center').onclick = () => {
    centerX = game.pos.x
    centerZ = game.pos.z
    clamp()
    next = 0
  }
  function tick(now: number) {
    if (now < next || !panel.open || page.hidden || !canvas.clientWidth) return
    next = now + 100
    const key = game.away ? 'm' + game.seed + ':' + game.field!.revision : 'g' + game.districts.size
    if (!tile || tile.id !== key) {
      tile = photograph(game, key)
      centerX = tile.x
      centerZ = tile.z
      zoom = 1
    }
    const size = canvas.clientWidth,
      dpr = Math.min(2, window.devicePixelRatio || 1)
    if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr)
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, size, size)
    const u = (size / tile.span) * zoom
    const px = (x: number) => size * 0.5 + (x - centerX) * u
    const py = (z: number) => size * 0.5 + (z - centerZ) * u
    c.imageSmoothingQuality = 'high'
    c.drawImage(tile.image, px(tile.x - tile.span / 2), py(tile.z - tile.span / 2), size * zoom, size * zoom)
    const span = u > 14 ? 5 : 10
    scale.style.width = u * span + 'px'
    scale.textContent = span + ' m'
    const label = (title: string, x: number, z: number) => {
      const a = px(x),
        b = py(z)
      if (
        a < 20 ||
        b < 12 ||
        a > size - 20 ||
        b > size - 10 ||
        Math.hypot(px(game.pos.x) - a, py(game.pos.z) - b) < 39
      )
        return
      c.font = 'bold ' + Math.max(11, Math.min(15, size / 44)) + 'px system-ui'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.lineJoin = 'round'
      c.lineWidth = 4
      c.strokeStyle = '#141e3fee'
      c.strokeText(title, a, b)
      c.fillStyle = '#fff6de'
      c.fillText(title, a, b)
    }
    if (game.away) label('花海营地', hearth.x - game.field!.ox, hearth.z - game.field!.oz - 5)
    else {
      label('初雪花园', 0, -21)
      label('勇气花园', 47, -15)
      label('月铃坡', -35, -20)
      label('迎新小镇', 0, 40)
    }
    for (const [id, p] of game.session.roster) {
      if (id === game.session.actor || !p.pose) continue
      const dot = p.pose.pose
      c.beginPath()
      c.arc(px(dot.x), py(dot.z), 4.5, 0, Math.PI * 2)
      c.fillStyle = '#66f6e1'
      c.fill()
      c.lineWidth = 2
      c.strokeStyle = '#153354'
      c.stroke()
    }
    c.save()
    c.translate(px(game.pos.x), py(game.pos.z))
    c.rotate(-game.yaw)
    c.beginPath()
    c.arc(0, 0, 15, 0, Math.PI * 2)
    c.fillStyle = '#211a40d9'
    c.fill()
    c.beginPath()
    c.moveTo(0, -12)
    c.lineTo(8, 9)
    c.lineTo(0, 6)
    c.lineTo(-8, 9)
    c.closePath()
    c.lineWidth = 2.5
    c.strokeStyle = '#fff7f1'
    c.stroke()
    c.fillStyle = '#ff4085'
    c.fill()
    c.restore()
  }
  return {
    open() {
      zoom = 1
      if (tile) {
        centerX = tile.x
        centerZ = tile.z
      }
      if (game.away) tile = undefined
      next = 0
      tick(performance.now())
    },
    tick,
  }
}
