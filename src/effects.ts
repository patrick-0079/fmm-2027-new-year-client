import { activityIds } from './core/scene-events.ts'
import { hearth } from './camp.ts'
import * as T from 'three'
import { type Action } from './blocks.ts'
import { type Game } from './game.ts'
import { FLOOR, THIRD, HOUSE_Z, seeded, smooth } from './rules.ts'
import { color3 } from './lighting.ts'
import { isPiece } from './bell.ts'
import { surface } from './surfaces.ts'

// Pixel motes, steam and sparkler embers share a single dynamic draw call.
// Positions of the older embers are integrated in world space, so a moving
// wand leaves a curved train of particles under gravity.
type Ember = { p: T.Vector3; v: T.Vector3; life: number; max: number; size: number }
const limit = 6144
const peach = color3(0xff9eac),
  hot = color3(0xffdc83),
  cream = color3(0xffedcf),
  light = color3(0xfffbdf)
const dust = color3(0xc4dcff),
  aqua = color3(0xaaf1ec)
const palettes = [peach, hot, light, aqua]
export class Details {
  private vertex = new T.BufferAttribute(new Float32Array(limit * 3), 3).setUsage(T.DynamicDrawUsage)
  private ink = new T.BufferAttribute(new Float32Array(limit * 4), 4).setUsage(T.DynamicDrawUsage)
  private style = new T.BufferAttribute(new Float32Array(limit * 2), 2).setUsage(T.DynamicDrawUsage)
  private count = 0
  private maxCount = limit
  private sparkPixels = { value: 74 }
  budget(share = limit) {
    this.maxCount = Math.min(limit, this.count + share)
  }
  private active?: Action
  private started = -1
  private embers: Ember[] = []
  private cursor = new T.Vector3()
  private carry = 0
  private pixels = { value: 720 }
  private mesh: T.Points
  private prints: T.InstancedMesh
  private printIndex = 0
  private tracks: { x: number; y: number; z: number; angle: number; t: number }[] = []
  private footDistance = 0
  private temp = new T.Object3D()
  private rng = seeded(671)
  private lastPos = new T.Vector3()
  private originX = 0
  private originZ = 0
  constructor(scene: T.Scene) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', this.vertex)
    geo.setAttribute('ink', this.ink)
    geo.setAttribute('style', this.style)
    const mat = new T.ShaderMaterial({
      uniforms: { pixels: this.pixels, sparkPixels: this.sparkPixels },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float pixels,sparkPixels;attribute vec4 ink;attribute vec2 style;
        varying vec4 rgba;varying float mode;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          bool ember=style.y<.5||(style.y>2.5&&style.y<3.5);
          gl_PointSize=clamp(style.x*pixels/max(.08,-p.z),1.3,ember?sparkPixels:122.);
          rgba=ink;mode=style.y;
          if(ember)rgba.a*=smoothstep(.045,.32,-p.z);
        }`,
      fragmentShader: `
        varying vec4 rgba;varying float mode;
        void main(){
          vec2 p=gl_PointCoord*2.-1.;
          float alpha=rgba.a;
          if(mode<.5){
            vec2 q=abs(p);
            alpha*=.77*step(max(q.x,q.y),.238)+.22*exp(-dot(p,p)*6.)+.373*step(min(q.x,q.y),.093)*(1.-max(q.x,q.y));
          }else if(mode<1.5){
            vec2 q=floor(p*5.+.5)/5.;
            alpha*=max(0.,1.-dot(q,q));
          }else if(mode>3.5){
            alpha*=exp(-dot(p,p)*4.76);
          }else if(mode<2.5){
            vec2 q=floor(gl_PointCoord*vec2(7.,6.));
            float x=abs(q.x-3.);
            if((q.y==0.&&(x<.2||x>2.))||(q.y>2.&&x>5.-q.y))discard;
          }
          gl_FragColor=vec4(rgba.rgb,alpha);
        }`,
    })
    this.mesh = new T.Points(geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    scene.add(this.mesh)
    const mark = new T.PlaneGeometry(0.172, 0.247)
    mark.rotateX(-Math.PI / 2)
    this.prints = new T.InstancedMesh(
      mark,
      new T.MeshBasicMaterial({
        color: 0x49608b,
        transparent: true,
        opacity: 0.37,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
        depthWrite: false,
      }),
      36
    )
    this.prints.count = 0
    this.prints.frustumCulled = false
    scene.add(this.prints)
  }
  start(action: Action, t: number) {
    this.active = { ...action }
    this.started = t
  }
  clear() {
    this.embers.length = this.tracks.length = 0
    this.carry = this.footDistance = 0
    this.active = undefined
    this.prints.count = 0
  }
  dot(x: number, y: number, z: number, size: number, c: number[], opacity: number, type = 0) {
    if (this.count >= this.maxCount || opacity < 0.008 || size < 0.001) return
    this.vertex.setXYZ(this.count, x, y, z)
    this.ink.setXYZW(this.count, c[0], c[1], c[2], opacity)
    this.style.setXY(this.count++, size, type)
  }
  private reactions(t: number) {
    const q = this.active
    if (!q) return
    const age = t - this.started
    if (age > 2.58) {
      this.active = undefined
      return
    }
    const { id, x, y, z } = q
    if (
      id === 'fox' ||
      id === 'bunny' ||
      id.startsWith('lamb') ||
      id === 'cake' ||
      id === 'rabbit' ||
      id === 'bear'
    ) {
      for (let i = 0; i < 3; i++) {
        const a = age - 0.25 * i
        if (a < 0) continue
        const h = id === 'fox' ? 0.364 : id === 'cake' ? 0.252 : 0.585
        this.dot(
          x + 0.162 * Math.sin(i * 2.513 + a * 2.113),
          y + h + a * 0.403,
          z + 0.12,
          0.117 + 0.041 * i,
          i === 1 ? hot : peach,
          smooth(0, 0.166, a) * (1 - smooth(0.981, 1.844, a)),
          2
        )
      }
    } else if (
      id.startsWith('hoop') ||
      id.startsWith('tone') ||
      id === 'musicbox' ||
      activityIds.has(id) ||
      id === 'windmill' ||
      id === 'fortune' ||
      id === 'gift' ||
      isPiece(id) ||
      id === 'craft' ||
      id === 'tree' ||
      id === 'wreath' ||
      id === 'lily' ||
      id === 'water' ||
      id.startsWith('snow')
    ) {
      for (let i = 0; i < 32; i++) {
        const a = age - (i % 11) * 0.044
        if (a < 0) continue
        const r = 0.122 + 0.683 * (1 - Math.exp(-a * 2.33))
        const angle = i * 2.4 + a * 0.95
        this.dot(
          x + Math.sin(angle) * r,
          y + 0.094 + a * (0.574 + 0.051 * (i % 9)),
          z + Math.cos(angle) * r,
          0.059 + 0.054 * Math.sin(a * 9.11 + i),
          palettes[i % 4],
          1 - smooth(0.474, 1.671, a)
        )
      }
    } else if (id === 'cocoa') {
      const shift = 0.274 * smooth(0.44, 1.17, age)
      for (let j = 0; j < 18; j++) {
        const a = age - j * 0.095 - 0.368
        if (a < 0 || a > 0.993) continue
        const angle = j * 2.319
        this.dot(
          x + Math.sin(q.angle) * shift + 0.081 * Math.sin(angle + a * 1.839),
          y + 0.133 + a * 0.712,
          z + Math.cos(q.angle) * shift + 0.063 * Math.cos(angle),
          0.089 + 0.138 * a,
          cream,
          0.451 * (1 - a),
          1
        )
      }
    } else if (id === 'baker') {
      for (let i = -1; i <= 1; i++)
        for (let j = 0; j < 6; j++) {
          const a = age - 0.078 * j
          if (a > 0)
            this.dot(
              x + 0.243 * i + a * 0.14,
              y + 0.94 + 0.47 * a,
              z - 0.68,
              0.063 + 0.089 * a,
              cream,
              0.45 * (1 - smooth(0, 1.476, a)),
              1
            )
        }
    }
  }
  private sparkler(g: Game, dt: number) {
    if (g.spark > 0 && !g.hideActor && (g.hero.wand.visible || g.hero.wandFirst.visible)) {
      const wand = g.hero.wand.visible ? g.hero.wand : g.hero.wandFirst
      const p = wand.localToWorld(this.cursor.set(0, 0.537, 0))
      const scale = g.hero.wand.visible ? 1 : 0.573
      g.u.uWand.value.set(p.x, p.y, p.z, (0.915 + 0.093 * Math.sin(g.time * 33)) * Math.min(1, g.spark * 2))
      this.dot(p.x, p.y, p.z, 0.307 * scale, light, 0.933)
      this.carry += dt * (g.reduced ? 10 : 102)
      while (this.carry >= 1) {
        const a = this.rng() * Math.PI * 2,
          r = (0.483 + this.rng() * 0.978) * scale
        const life = 0.123 + this.rng() * 0.468
        this.embers.push({
          p: p.clone(),
          v: new T.Vector3(Math.cos(a) * r, (this.rng() - 0.23) * 2.491 * scale, Math.sin(a) * r),
          max: life,
          life,
          size: (0.023 + 0.044 * this.rng()) * scale,
        })
        this.carry--
      }
    } else g.u.uWand.value.w = 0
    for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i]
      if ((e.life -= dt) <= 0) {
        this.embers.splice(i, 1)
        continue
      }
      e.v.y -= 4.572 * dt
      e.p.addScaledVector(e.v, dt)
      const ratio = e.life / e.max
      this.dot(e.p.x, e.p.y, e.p.z, e.size, ratio > 0.61 ? light : hot, Math.sqrt(ratio))
    }
  }
  private footsteps(g: Game, dt: number) {
    const p = g.pos
    const ox = g.away ? g.field!.ox : 0,
      oz = g.away ? g.field!.oz : 0
    if (this.originX !== ox || this.originZ !== oz) {
      const dx = this.originX - ox,
        dz = this.originZ - oz
      this.lastPos.x += dx
      this.lastPos.z += dz
      for (const m of this.tracks) {
        m.x += dx
        m.z += dz
      }
      for (const e of this.embers) {
        e.p.x += dx
        e.p.z += dz
      }
      if (this.active) {
        this.active.x += dx
        this.active.z += dz
      }
      this.originX = ox
      this.originZ = oz
    }
    const movement = p.distanceTo(this.lastPos)
    const snow = surface(g.worldX, g.worldZ, g.away) === 'snow'
    if (!g.reduced && !g.hideActor && g.grounded && !g.seated && snow && movement < 1.13) {
      this.footDistance += Math.min(g.speed * dt, movement)
      if (this.footDistance > 1.079) {
        this.footDistance = 0
        const side = this.printIndex++ % 2 === 0 ? 0.134 : -0.134
        const rot = g.hero.root.rotation.y
        const x = p.x + Math.cos(rot) * side - 0.14 * Math.sin(rot),
          z = p.z - Math.sin(rot) * side - 0.14 * Math.cos(rot)
        const y = g.away ? g.field!.floor(x, z) : p.y
        if (this.tracks.length >= 36) this.tracks.shift()
        this.tracks.push({ t: g.time, x, z, y: y + (g.away ? 0.009 : 0.015), angle: rot })
      }
    }
    this.lastPos.copy(p)
    let n = 0
    for (const m of this.tracks) {
      const a = g.time - m.t
      if (a >= 12 || g.hideActor) continue
      this.temp.position.set(m.x, m.y, m.z)
      this.temp.rotation.y = m.angle
      this.temp.scale.setScalar(1 - smooth(5, 12, a))
      this.temp.updateMatrix()
      this.prints.setMatrixAt(n++, this.temp.matrix)
      if (a < 0.398)
        for (let i = 0; i < 8; i++) {
          const r = (0.27 + 0.051 * i) * a
          this.dot(
            m.x + Math.sin(i * 4.47) * r,
            m.y + 0.07 + (0.64 + i * 0.127) * a - a * a * 3.84,
            m.z + Math.cos(i * 4.47) * r,
            0.029,
            dust,
            0.8 * (1 - a / 0.398),
            3
          )
        }
    }
    this.prints.count = n
    if (n) this.prints.instanceMatrix.needsUpdate = true
  }
  private fieldLights(g: Game) {
    // Mist swallows the last few sparks before their tile can be unloaded.
    const fadeDistance = g.lightMode ? 18 : 27
    const t = g.reduced ? 0 : g.time
    for (const q of g.build.actions) {
      const d = Math.hypot(q.x - g.pos.x, q.z - g.pos.z)
      if (d >= fadeDistance) continue
      const near = (1 - smooth(fadeDistance * 0.44, fadeDistance, d)) * smooth(0.37, 1.35, d)
      const pulse = 0.76 + 0.24 * Math.sin(((q.x + this.originX) % 8192) * 0.343 + t * 1.327)
      if (q.id.startsWith('jelly')) {
        this.dot(q.x, q.y + 0.012, q.z, 2.127, aqua, (0.304 - 0.224 * g.clockView.day) * pulse * near, 4)
        if (g.reduced) continue
        for (let i = 0; i < 5; i++) {
          const a = (i * 0.2 + t * 0.299) % 1
          this.dot(
            q.x + 0.426 * Math.sin(i * 2.77 + a * 2.63),
            q.y - 0.496 - a * 0.676,
            q.z + 0.323 * Math.cos(i * 1.575 + a * 4.17),
            0.056 + 0.029 * pulse,
            aqua,
            0.476 * near * Math.sin(a * 3.1416)
          )
        }
      } else if (q.id === 'echo' && d < 19) {
        this.dot(q.x, q.y, q.z, 2.272, aqua, 0.37 * near * pulse, 4)
        for (let i = 0; i < 14; i++) {
          const a = (t * 0.291 + i / 14) % 1
          this.dot(
            q.x + 0.36 * Math.cos(i * 4.79),
            q.y + a * 1.423,
            q.z + 0.38 * Math.sin(i * 4.79),
            0.116,
            i % 2 ? aqua : light,
            near * Math.sin(a * Math.PI)
          )
        }
      } else if (q.id === 'wreath' && d < 17) {
        this.dot(q.x, q.y, q.z, 1.632, hot, 0.195 * near * pulse, 4)
        if (g.reduced) continue
        for (let i = 0; i < 8; i++) {
          const v = i * 2.396 + t * 0.194
          const a = (i * 0.368 + t * 0.265) % 1
          this.dot(
            q.x + Math.sin(v) * 0.894,
            q.y - 0.171 + a * 0.853,
            q.z + Math.cos(v) * 0.894,
            0.056 + 0.074 * a,
            light,
            0.766 * near * Math.sin(a * Math.PI)
          )
        }
      }
    }
  }
  private fireflies(g: Game) {
    const t = g.motion.state.age('firefly')
    if (t < 0.154 || t >= 18) return
    const x = hearth.x + 2.19 - g.field!.ox,
      z = hearth.z - 1.73 - g.field!.oz
    for (let i = 0; i < (g.reduced ? 5 : 16); i++) {
      const u = t - 0.168 - i * 0.031
      if (u <= 0) continue
      const phase = i * 2.399
      const k = smooth(0.126, 1.677, u)
      const a = phase + (g.reduced ? 0.24 : 0.772) * u
      const r = 1.171 + 0.694 * Math.sin(phase + u * 0.836)
      const px = x + (g.pos.x - x + Math.cos(a) * r) * k,
        pz = z + (g.pos.z - z + Math.sin(a) * r) * k,
        py = 1.068 + (g.pos.y + 0.27 + Math.sin(a * 2.14) * 0.689) * k + 0.368 * Math.sin(k * Math.PI)
      const alpha = (1 - smooth(15.89, 18, t)) * (0.762 + 0.216 * Math.sin(u * 2.97 + i))
      const ink = i % 3 ? hot : aqua
      this.dot(px, py, pz, 0.087, ink, alpha)
      this.dot(px, py, pz, 0.374, ink, alpha * 0.316, 4)
    }
  }
  update(g: Game, dt: number, ambient = g.time) {
    this.pixels.value = g.renderer.domElement.height
    this.count = 0
    this.maxCount = limit
    // Bound fill rate while walking through overlapping showers, especially at high DPR.
    const playing = g.toys.active.length
    this.sparkPixels.value = g.lightMode
      ? playing >= 4
        ? 24
        : 46
      : playing >= 5
        ? 32
        : playing >= 2
          ? 49
          : 74
    this.footsteps(g, dt)
    this.sparkler(g, dt)
    const lantern = g.u.uLantern.value
    if (g.lamp) {
      const h = g.hero
      const hand = h.lampFirst.visible
        ? h.lampFirst
        : h.lamp.visible
          ? h.lamp
          : h.toolFirst.visible
            ? h.toolFirst
            : h.tool
      const source = hand.localToWorld(this.cursor.set(0, -0.15, 0))
      lantern.set(source.x, source.y, source.z, 1.942)
      if (!g.hideActor && !h.lampFirst.visible && !h.toolFirst.visible)
        this.dot(source.x, source.y, source.z, 1.74, hot, 0.324, 4)
    } else lantern.w = 0
    if (g.away) {
      this.fieldLights(g)
      this.fireflies(g)
    }
    if (!g.reduced) {
      this.reactions(g.time)
      if (g.indoors) {
        for (const s of [-1, 1])
          for (let j = 0; j < 8; j++) {
            const a = (ambient * 0.461 + j * 0.125) % 1
            this.dot(
              0.392 + s * 0.791 + 0.054 * Math.sin(a * 6.732 + ambient),
              FLOOR + 0.905 + a * 0.456,
              HOUSE_Z - 4.85,
              0.059 + a * 0.089,
              cream,
              0.27 * (1 - a),
              1
            )
          }
      }
      if (!g.away && g.zone === 'garden' && !g.indoors) {
        for (let j = 0; j < 15; j++) {
          const a = (ambient * 0.135 + j / 15) % 1
          this.dot(
            -4.68 - 0.96 * a + 0.245 * Math.sin(a * 12),
            FLOOR + THIRD + 7.901 + a * 3.415,
            HOUSE_Z - 6.216 + 0.774 * a,
            0.389 + 0.782 * a,
            dust,
            0.132 * (1 - a),
            1
          )
        }
      }
    }
    g.wonders.present(g)
    g.toys.present(g)
    this.mesh.geometry.setDrawRange(0, this.count)
    this.mesh.visible = this.count > 0
    if (this.count)
      for (const a of [this.vertex, this.ink, this.style]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, this.count * a.itemSize)
        a.needsUpdate = true
      }
  }
}
