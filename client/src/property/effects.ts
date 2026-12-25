import * as T from 'three'
import { randomSource } from '../snow/rink.ts'
import type { Glow } from './models.ts'
import type { News, Region } from './protocol.ts'

// Small additive quads in one batch. The power-cut event can disable them
// without touching any of the board geometry or world lighting.
export function glowBatch(lamps: Glow[]) {
  const v: number[] = [],
    uv: number[] = [],
    sizes: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  lamps.forEach(([x, y, z, s, c], i) => {
    const color = new T.Color(c)
    for (let q = 0; q < 4; q++) {
      v.push(x, y, z)
      colors.push(color.r, color.g, color.b)
      uv.push((q % 2) - 0.5, Math.floor(q / 2) - 0.5)
      sizes.push(s)
    }
    const q = i * 4
    indices.push(q, q + 1, q + 2, q + 1, q + 3, q + 2)
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('tone', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('s', new T.Float32BufferAttribute(sizes, 1))
  g.setIndex(indices)
  return new T.Mesh(
    g,
    new T.ShaderMaterial({
      vertexShader: `attribute float s;attribute vec3 tone; varying vec2 p;varying vec3 c;
  void main(){c=tone;p=uv;vec4 v=modelViewMatrix*vec4(position,1.);v.xy+=uv*s;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `varying vec2 p;varying vec3 c;
  void main(){float d=clamp(1.-2.*length(p),0.,1.);gl_FragColor=vec4(c,d*d*.64);
  #include <colorspace_fragment>
  }`,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
  )
}
export function clock() {
  const c = document.createElement('canvas')
  c.width = 448
  c.height = 128
  const ctx = c.getContext('2d')!,
    tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  const m = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
  const tag = new T.Sprite(m)
  tag.scale.set(3.75, 1.07, 1)
  tag.position.set(0, 4.81, -0.63)
  tag.renderOrder = 5
  let last = ''
  function set(text: string, warn: boolean) {
    const id = text + warn
    if (last === id) return
    last = id
    ctx.clearRect(0, 0, 448, 128)
    ctx.beginPath()
    ctx.roundRect(6, 6, 436, 116, 38)
    ctx.fillStyle = warn ? '#902843' : '#1a1836'
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = warn ? '#ff8d90' : '#ffc875'
    ctx.stroke()
    ctx.fillStyle = '#fff3b7'
    ctx.font = '900 86px "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 224, 57, 402)
    for (const x of [48, 400]) {
      ctx.save()
      ctx.translate(x, 64)
      ctx.rotate(Math.PI / 4)
      ctx.fillRect(-9, -9, 18, 18)
      ctx.restore()
    }
    tex.needsUpdate = true
  }
  return {
    tag,
    set,
    dispose() {
      tex.dispose()
      m.dispose()
      tag.removeFromParent()
    },
  }
}

const burstPalette = [0xffcd5b, 0xff638d, 0xfff3bb, 0x65f6ff, 0xc295ff, 0xff9744]
export class Sparkles {
  private weather: T.Points<T.BufferGeometry, T.PointsMaterial>
  private bursts: T.Points<T.BufferGeometry, T.PointsMaterial>
  private seeds = Array.from({ length: 1400 }, () => 0)
  private map: Region
  constructor(scene: T.Scene, map: Region) {
    this.map = map
    const rng = randomSource(321)
    this.seeds = this.seeds.map(() => rng())
    const points = (n: number, color: number, vertexColors: boolean) => {
      const g = new T.BufferGeometry()
      g.setAttribute(
        'position',
        new T.BufferAttribute(new Float32Array(3 * n), 3).setUsage(T.DynamicDrawUsage)
      )
      if (vertexColors)
        g.setAttribute(
          'color',
          new T.BufferAttribute(new Float32Array(3 * n), 3).setUsage(T.DynamicDrawUsage)
        )
      const node = new T.Points(
        g,
        new T.PointsMaterial({
          size: 3,
          color,
          vertexColors,
          transparent: true,
          sizeAttenuation: false,
          opacity: 0.88,
          depthWrite: false,
        })
      )
      node.frustumCulled = false
      scene.add(node)
      return node
    }
    this.weather = points(300, map === 'meadow' ? 0xffe497 : 0xffffff, false)
    this.bursts = points(900, 0xffffff, true)
  }
  draw(t: number, age: number, event: News | undefined, won: boolean, low: boolean, storm: boolean) {
    const r = this.seeds,
      field = this.map === 'meadow'
    const weather = this.weather,
      wind = storm ? 3.2 : 1
    const n = low ? 54 : storm ? 300 : field ? 105 : 165
    const a = weather.geometry.attributes.position
    weather.geometry.setDrawRange(0, n)
    weather.material.size = field ? 2.9 : storm ? 3.3 : 1.93
    weather.material.opacity = field ? 0.87 : storm ? 0.8 : 0.6
    for (let i = 0; i < n; i++) {
      const x = r[i] * 38 - 19,
        z = r[i + 300] * 28 - 14,
        k = r[i + 600] * 21
      const y = field
        ? Math.sin(t * 0.9 + k) * 0.84 + 1.17 + r[i] * 2
        : 13 - ((k + t * wind * (0.54 + r[i + 900])) % 15)
      a.setXYZ(i, x + Math.sin(k + t * 0.6) * wind + (storm ? y * 0.49 : 0), y, z + Math.sin(k + t * 0.45))
    }
    a.needsUpdate = true
    const points = this.bursts
    const fire = won || event === 'fireworks' || event === 'fair'
    const active = won || (!!event && age >= 0 && age < 4.8)
    points.visible = (!!active && event !== 'dark') || won
    if (!points.visible) return
    const pos = points.geometry.attributes.position,
      color = points.geometry.attributes.color
    const base = new T.Color()
    let count = 0
    const add = (x: number, y: number, z: number, c: number, alpha = 1) => {
      pos.setXYZ(count, x, y, z)
      base.setHex(c).multiplyScalar(alpha)
      color.setXYZ(count, base.r, base.g, base.b)
      count++
    }
    const span = low ? 26 : 72
    if (fire) {
      points.material.size = low ? 2.6 : won ? 4.25 : 3.6
      for (let k = 0; k < 6; k++) {
        const s = won ? t : age
        const tau = (s + 0.63 * k) % 2.3
        const x = (k % 2 ? -1 : 1) * (won ? 0.83 + 1.98 * (k % 3) : 2.3 + 2.08 * (k % 3)),
          z = won ? -1.94 - (k % 3) * 0.72 : -3 - (k % 3) * 1.69
        const y = won ? 4.69 + (k % 3) * 0.24 : 6.49
        if (tau < 0.61) {
          add(x, 1 + (tau * (y - 1)) / 0.61, z, 0xffde80)
          continue
        }
        const sec = tau - 0.61
        for (let i = 0; i < span; i++) {
          const yaw = i * 2.4 + jitter(k),
            dy = 1 - (i * 2) / span,
            dx = Math.sqrt(1 - dy * dy)
          const d = (1 - Math.exp(-2.92 * sec)) * (won ? 1.17 + 0.46 * r[i + k] : 1.85 + 0.76 * r[i + k])
          add(
            x + dx * d * Math.sin(yaw),
            y + dy * d - 1.54 * sec * sec,
            z + dx * d * Math.cos(yaw),
            burstPalette[(k + (i % 7 === 0 ? 1 : 0)) % 6],
            1.3 - sec * 0.61
          )
        }
      }
    } else {
      points.material.size = event === 'red' ? 6 : 4.1
      for (let i = 0; i < span * 2; i++) {
        const x = r[i] * 30 - 15,
          z = r[240 + i] * 21 - 10.5,
          s = (r[i + 480] * 4 + age * 1.7) % 3
        const y = 10 - 3.84 * s
        if (event === 'stars') {
          for (let j = 0; j < 5; j++) add(x - s + j * 0.06, y + 0.154 * j, z, 0xffdf90, 1.5 - j * 0.28)
        } else
          add(
            x + 0.4 * Math.sin(s * 4 + i),
            y,
            z,
            event === 'red' ? (i % 4 ? 0xff3f54 : 0xffde81) : burstPalette[i % 6]
          )
      }
    }
    pos.needsUpdate = true
    color.needsUpdate = true
    points.geometry.setDrawRange(0, count)
  }
}
const jitter = (k: number) => k * 0.179
