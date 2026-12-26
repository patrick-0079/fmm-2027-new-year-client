import * as T from 'three'
import { type Fable, readFable } from './core/fable.ts'
import type { Game } from './game.ts'
import type { Uniforms } from './lighting.ts'
import { smooth } from './rules.ts'
import { Sparks, pearl, sun, tau, type Dot } from './spark-art.ts'
import { fables } from './fable-art.ts'
import { projection } from './fable-placement.ts'

const limit = 1536
const duration = 5.12
const dynamic = (n: number) =>
  new T.BufferAttribute(new Float32Array(limit * n), n).setUsage(T.DynamicDrawUsage)

// Only the current show occupies GPU memory. Pressing play again replaces
// the picture in place, so rapid switching cannot leave trails or extra draws.
export class FableFireworks {
  private point = dynamic(3)
  private ink = dynamic(4)
  private size = dynamic(2)
  private count = 0
  private pixels = { value: 1 }
  private mesh: T.Points
  private active?: {
    id: string
    mini: boolean
    age: number
    meadow: boolean
    book: boolean
    x: number
    z: number
  }
  private scatter = 0
  private width = 1
  private opacity = 1
  private stage: Sparks
  constructor(scene: T.Scene, u: Uniforms) {
    this.stage = new Sparks(this.put, 0, 0, 0, 0, 0, 1, 1, false)
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', this.point)
    geometry.setAttribute('ink', this.ink)
    geometry.setAttribute('style', this.size)
    const material = new T.ShaderMaterial({
      uniforms: { pixels: this.pixels, day: u.uDay },
      transparent: true,
      depthWrite: false,
      vertexShader: `
     uniform float pixels;
     attribute vec4 ink;
     attribute vec2 style;
     varying vec4 tone;
     varying float glow;
     void main(){
       vec4 p=modelViewMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*p;
       gl_PointSize=clamp(style.x*pixels/max(.06,-p.z),2.1,92.);
       tone=ink;
       tone.a*=smoothstep(.045,.094,-p.z);
       glow=style.y;
     }`,
      fragmentShader: `
     uniform float day;
     varying vec4 tone;
     varying float glow;
     void main(){
      vec2 v=abs(gl_PointCoord*2.-1.);
      float r=dot(v,v);
      float d=max(v.x,v.y);
      float core=1.-smoothstep(.221,.283,d);
      float star=exp(-r*5.)*(.51+.42*step(min(v.x,v.y),.093));
      float a=glow>3.5?exp(-r*5.):glow>.5?1.-smoothstep(.19,.84,r):min(1.,core+star);
      vec3 color=mix(tone.rgb,vec3(1.),core*.088);
      if(glow<.5){
       float rim=(1.-smoothstep(.24,.64,d))*(1.-core)*day;
       color=mix(color,vec3(.081,.116,.314),rim*.756);
       a+=rim*.36;
      }
      gl_FragColor=vec4(color,min(1.,tone.a*(1.+.18*day)*a));
     }`,
    })
    this.mesh = new T.Points(geometry, material)
    this.mesh.name = 'fable-fireworks'
    this.mesh.renderOrder = 6
    this.mesh.frustumCulled = false
    scene.add(this.mesh)
    this.clear()
  }
  plan(g: Game, id: string): Fable | string {
    if (!Object.hasOwn(fables, id)) return '这件藏品没有烟花图案'
    const spot = projection(g)
    if (!spot) return '这里太窄了，朝空处再试试'
    const { center, size, lens, mini } = spot
    if (!g.away && !mini) {
      const { x: pitch, y: yaw } = new T.Euler().setFromQuaternion(lens.quaternion, 'YXZ')
      const plan = readFable({ type: 'fable', id, center, size, yaw, pitch }, g.pos)
      if (plan) return plan
    }
    return this.start(g, id, center, lens.quaternion, size, mini, 0)
  }
  replay(g: Game, plan: Fable, age: number): string {
    // Keep the sender's world-space projection, even if the observer is
    // looking in another direction or viewing it through a tripod camera.
    if (g.away || g.zone === 'dream' || !readFable(plan) || !Number.isFinite(age) || age >= duration)
      return ''
    const { x, y, z } = plan.center
    const center = new T.Vector3(x, y, z)
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(plan.pitch, plan.yaw, 0, 'YXZ'))
    return this.start(g, plan.id, center, rotation, plan.size, false, Math.max(0, age))
  }
  play(g: Game, id: string) {
    if (!Object.hasOwn(fables, id)) return '这件藏品没有烟花图案'
    const spot = projection(g)
    if (!spot) return '这里太窄了，朝空处再试试'
    const { center, size, mini, lens } = spot
    return this.start(g, id, center, lens.quaternion, size, mini, 0)
  }
  private start(
    g: Game,
    id: string,
    center: T.Vector3,
    rotation: T.Quaternion,
    size: number,
    mini: boolean,
    age: number
  ) {
    this.clear()
    this.active = {
      id,
      mini,
      age,
      meadow: g.away,
      book: g.zone === 'dream',
      x: center.x + (g.away ? g.field!.ox : 0),
      z: center.z + (g.away ? g.field!.oz : 0),
    }
    this.mesh.position.copy(center)
    this.mesh.quaternion.copy(rotation)
    this.mesh.scale.setScalar(size)
    return fables[id].title + (mini ? ' · 袖珍灯影' : ' · 星光烟花')
  }
  clear() {
    this.active = undefined
    this.mesh.visible = false
    this.mesh.geometry.setDrawRange(0, 0)
  }
  private put: Dot = (x, y, z, size, col, alpha, style = 0) => {
    if (this.count >= limit || size < 0.001 || alpha < 0.006) return
    const i = this.count
    if (this.scatter) {
      // Velocity depends only on the point index, never the frame rate.
      const a = i * 2.399963
      const r = this.scatter * (0.047 + (0.103 * ((i * 29) % 71)) / 71)
      x += r * Math.cos(a)
      y += r * Math.sin(a) - 0.129 * this.scatter * this.scatter
      z += r * Math.cos(a * 2.69)
    }
    // Fade out the tips inside the same radius reserved by the placement
    // check. This includes the drifting embers and the final scattering.
    const r2 = x * x + y * y + z * z
    if (r2 > 1.18 * 1.18) return
    alpha *= 1 - smooth(1.097 * 1.097, 1.18 * 1.18, r2)
    this.count++
    this.point.setXYZ(i, x, y, z)
    this.ink.setXYZW(i, col[0], col[1], col[2], alpha * this.opacity)
    this.size.setXY(i, size * this.width, style)
  }
  update(g: Game, dt: number) {
    const show = this.active
    if (!show) return
    const age = (show.age += dt)
    if (age >= duration || show.meadow !== g.away || show.book !== (g.zone === 'dream')) return this.clear()
    const { id, mini } = show,
      { act, color } = fables[id]
    const lens = g.tripod.viewing ? g.tripod.lens : g.camera
    this.mesh.position.x = show.x - (g.away ? g.field!.ox : 0)
    this.mesh.position.z = show.z - (g.away ? g.field!.oz : 0)
    if (lens.position.distanceToSquared(this.mesh.position) > (mini ? 12 : 71) ** 2) return this.clear()
    this.pixels.value =
      (this.mesh.scale.x * g.renderer.domElement.height * lens.zoom) /
      (2 * Math.tan((lens.fov * Math.PI) / 360))
    this.count = 0
    const low = g.lightEffects || g.lightMode
    const b = this.stage
    b.density = g.reduced ? 0.491 : low ? 0.579 : 1
    b.reduced = g.reduced
    this.opacity = (1 - smooth(4.029, duration, age)) * (g.reduced ? 0.833 : 1)
    this.width = (low || g.reduced ? 1.271 : 1) * (mini ? 1.114 : 1)
    this.scatter = g.reduced || mini ? 0 : smooth(3.971, duration, age)
    const t = age - (mini ? 0.336 : 0.711)
    if (g.reduced) {
      // A still image fades in and out. No launch, blinking or flash.
      b.scale = 1
      b.opacity = smooth(0, 0.749, age)
      act(b, 2.212)
    } else {
      b.scale = 1
      b.opacity = 1
      if (t < 0.291) {
        const n = low ? 12 : 24
        for (let j = 0; j < n; j++) {
          const f = j / n
          if (mini) {
            const r = 0.079 + 0.43 * smooth(0, 0.473, age)
            b.put(
              r * Math.cos(f * tau),
              r * Math.sin(f * tau),
              -0.069,
              0.076,
              color,
              smooth(0, 0.183, age) * (1 - smooth(0.236, 0.612, age))
            )
          } else {
            const k = smooth(0, 0.711, age - 0.284 * f)
            if (!k || k === 1) continue
            b.put(0.033 * Math.sin(15 * k), k - 1, -0.041, 0.145 - 0.091 * f, j % 3 ? sun : pearl, 1 - f)
          }
        }
      }
      if (t >= 0) {
        if (!mini) b.pop(0, 0, -0.146, t, 0.599, color, 83, 37, 0.825)
        b.opacity = smooth(0, 0.513, t)
        b.scale = mini ? 0.817 + 0.183 * smooth(0, 0.464, t) : 0.232 + 0.768 * (1 - Math.exp(-6.31 * t))
        act(b, t)
        if (!mini) {
          spray(b, t, color)
          spray(b, t - 2.988, color)
        }
      }
    }
    this.mesh.visible = this.count > 0
    this.mesh.geometry.setDrawRange(0, this.count)
    for (const attr of [this.point, this.ink, this.size]) {
      attr.clearUpdateRanges()
      if (this.count) {
        attr.addUpdateRange(0, this.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}

// A short fan of sparks opens around the drawing and returns for the finale.
// Sample each ballistic tail backwards so the length is independent of FPS.
function spray(b: Sparks, t: number, color: number[]) {
  if (t < 0 || t > 1.633) return
  const n = b.density > 0.65 ? 31 : 17,
    tail = n > 17 ? 6 : 3
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n,
      ux = Math.cos(a),
      uy = Math.sin(a)
    const v = 1.013 + 0.106 * Math.sin(i * 8.934)
    for (let j = 0; j < tail; j++) {
      const h = t - (i % 5) * 0.083 - j * 0.028
      if (h < 0 || h > 1.298) continue
      const r = (1 - Math.exp(-3.41 * h)) * v
      const glow = (1 - j / tail) * (0.85 + 0.143 * Math.cos(h * 11 + i)) * (1 - smooth(0.426, 1.298, h))
      b.put(
        r * ux,
        r * uy - 0.209 * h * h,
        -0.163 + 0.094 * Math.cos(i),
        0.101 - 0.011 * j,
        i % 3 ? color : sun,
        glow
      )
    }
  }
}
