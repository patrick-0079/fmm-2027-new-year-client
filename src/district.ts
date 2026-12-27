import { plaque } from './signs.ts'
import type { StarTrail } from './core/trials.ts'
import { Timeline, type SceneRead } from './core/timeline.ts'
import * as T from 'three'
import {
  type Part,
  type Build,
  BEAM,
  WOOD,
  SOFT,
  SNOW,
  LEAF,
  R,
  snow,
  pine,
  oak,
  walnut,
  gold,
  pink,
  cream,
  star,
  model,
} from './blocks.ts'
import { type Zone, seeded, TOWN, origins } from './rules.ts'
import { tint, type Uniforms, blockMaterial } from './lighting.ts'
import { paperLamp } from './festive.ts'
import { flower, blossoms } from './props.ts'

export interface State extends SceneRead {
  wall: number
  illumination: number
  view?: Readonly<T.Vector3>
  collected?: ReadonlySet<string>
  trail?: Readonly<StarTrail>
  t: number
  dt: number
  x: number
  z: number
  hour: number
  day: number
  slow: boolean
}
type Animate = (frame: State) => void
export class Motion {
  updates: Animate[] = []
  pieces = new Set<string>()
  readonly timeline: Timeline
  state: State = {
    wall: 0,
    illumination: Infinity,
    t: 0,
    dt: 0,
    x: 0,
    z: 0,
    hour: 0,
    day: 0,
    slow: false,
    age: (key) => this.timeline.age(key),
    count: (key) => this.timeline.count(key),
  }
  update(t: number, dt: number, x: number, z: number, hour: number, day: number, slow: boolean) {
    Object.assign(this.state, { t, dt, x, z, hour, day, slow })
    for (const fn of this.updates) fn(this.state)
  }
  b: Build
  scene: T.Scene
  constructor(build: Build, scene: T.Scene, timeline = new Timeline()) {
    this.timeline = timeline
    this.b = build
    this.scene = scene
  }
  private jobs: ((material: T.Material) => void)[] = []
  init(u: Uniforms) {
    const mat = blockMaterial(u)
    mat.defines.MOVING = 1
    for (const add of this.jobs) add(mat)
    this.jobs.length = 0
  }
  surface(p: Part, draw: () => T.BufferGeometry) {
    this.jobs.push((mat) => {
      const mesh = new T.Mesh(draw(), mat)
      mesh.position.set(p.x, p.y, p.z)
      mesh.rotation.y = p.angle
      mesh.layers.enable(1)
      this.scene.add(mesh)
    })
  }
  moving(p: Part, draw: (q: Part) => void, update?: (mesh: T.Mesh, state: State) => void) {
    this.jobs.push((mat) => {
      const mesh = model(mat, draw)
      mesh.position.set(p.x, p.y, p.z)
      mesh.rotation.y = p.angle
      this.scene.add(mesh)
      if (update) this.updates.push((frame) => update(mesh, frame))
    })
  }
  label(p: Part, caption: string, width: number, fg = '#fff2c4', bg = '#4b2f40') {
    if (typeof document === 'undefined') return
    const sign = plaque(caption, width, fg, bg)
    sign.position.set(p.x, p.y, p.z)
    sign.rotation.y = p.angle
    this.scene.add(sign)
  }
}

// Landmark lanterns use the district colour and a small silhouette. There
// is no lettering to search for while running or turning a mobile camera.
export function route(_m: Motion, p: Part, id: Zone) {
  const lacquer = id === 'garden' ? 0xb63859 : id === 'town' ? 0xc93a3e : id === 'hill' ? 0x644283 : 0x206663
  const mark =
    id === 'hill'
      ? ['..###', '.#...', '##...', '##..#', '.###.']
      : id === 'courage'
        ? ['..#..', '.###.', '..#..', '#####', '..#..']
        : star
  p.solid(0, 0.173, 0, 0.875, 0.346, 0.834, walnut, WOOD)
  p.solid(0, 0.395, 0, 0.923, 0.143, 0.871, oak, WOOD)
  p.solid(0, 0.899, 0, 0.524, 1.048, 0.506, lacquer, BEAM)
  p.solid(0, 1.447, 0, 0.767, 0.096, 0.722, gold)
  paperLamp(p.at(0, 1.879, 0), 0.928)
  p.solid(0, 2.344, 0, 0.973, 0.151, 0.948, lacquer, WOOD)
  p.solid(0, 2.477, 0, 1.024, 0.127, 0.987, snow, SNOW)
  p.solid(0, 2.589, 0, 0.652, 0.096, 0.684, snow, SNOW)
  for (let i = 0; i < 4; i++) p.at(0, 0, 0, i * R).glyph(mark, 0, 0.91, 0.261, 0.062, 0.037, cream, 8)
  p.light(0, 1.45, 0.364, 3.263, 1.283)
  blossoms(p.at(0, 0, 0.52), 0.91, 0.87, false)
}
export function routes(m: Motion, zone: Zone) {
  const p = m.b.root
  if (zone === 'garden') {
    snowman(m, p.at(-7.645, 0, 7.483, 1.86), 'snow1', 0.874)
    snowman(m, p.at(5.434, 0, -4.726, -0.724), 'snow2')
    route(m, p.at(3.84, 0, 13.831, Math.PI - 0.22), 'town')
    route(m, p.at(14.071, 0, -10.342, -0.344), 'courage')
    route(m, p.at(-14.865, 0, 3.031, 0.626), 'hill')
  }
  if (zone === 'courage') snowman(m, p.at(2.843, 0, 5.416, -0.784), 'snow3', 0.78)
  if (zone === 'town') route(m, p.at(3.21, 0, TOWN.front - 0.94, 0.134), 'garden')

  if (zone === 'courage') route(m, p.at(-18.351, 0, -6.042, 2.409), 'garden')
}

export function deciduous(p: Part, h: number, c: number, flowers = true) {
  const s = h / 5
  p.box(0, h * 0.314, 0, 0.515 * s, h * 0.63, 0.534 * s, pine, BEAM)
  for (const side of [-1, 1]) {
    p.bar(0, 1.551 * s, 0, side * s * 1.069, s * 2.97, 0.338 * side * s, 0.248 * s, pine, BEAM)
    p.block(0.535 * side * s, 0.169 * side * s, 0.524 * s, 0.356 * s, 2.586 * s, 2.038 * s)
    p.box(side * 0.311 * s, 0.236 * s, 0, 0.46 * s, 0.473 * s, 0.481 * s, walnut, BEAM)
  }
  for (let j = 0; j < 11; j++) {
    const a = j * 2.39,
      dist = j === 0 ? 0 : (0.58 + p.rnd() * 0.813) * s
    const y = h * (0.835 - (0.191 * dist) / s + p.rnd() * 0.121)
    const v = p.at(Math.cos(a) * dist, y, Math.sin(a) * dist)
    const w = (1.062 + p.rnd() * 0.905) * s
    const leaf = tint(c, 0.789 + p.rnd() * 0.346)
    v.block(0, 0, w, 0.886 * w, 0.358 * w, -0.459 * w)
    v.block(0, 0, 0.875 * w, 0.74 * w, 0.559 * w + 0.0615 * s, 0.35 * w)
    v.box(0, 0, 0, w, w * 0.695, w * 0.886, leaf, LEAF)
    v.box(0, 0.375 * w, 0, w * 0.875, w * 0.258, w * 0.74, tint(leaf, 1.16), LEAF)
    v.box(0, 0.559 * w, 0, w * 0.854, 0.123 * s, w * 0.725, snow, SNOW)
    v.box(0.221 * w, 0.513 * w, 0.321 * w, w * 0.232, 0.158 * s, 0.12 * w, 0xe1e9ff, SNOW)
    v.box(0, -0.343 * w, 0, w * 0.715, w * 0.243, w * 0.718, tint(leaf, 0.768), LEAF)
    if (flowers) {
      flower(v, w * 0.197, 0.23, w * 0.454, s * 0.13, p.rnd() > 0.5 ? cream : pink)
      flower(v.at(0, 0, 0, R), w * 0.296, -0.132, w * 0.489, s * 0.123, pink)
    }
  }
  p.block(0, 0, 0.515 * s, 0.534 * s, h * 0.63)
  p.block(0, 0, 1.082 * s, 0.481 * s, 0.473 * s)
}

export function outskirts(p: Part, zone: Zone) {
  const town = zone === 'town'
  // Boundary openings are matched by the connecting paths in terrain.ts.
  for (let i = 0; i < 4; i++) {
    const width = town ? TOWN.width : 21
    const depth = town ? (TOWN.front + TOWN.back) / 2 : 17
    const center = town ? TOWN.front - depth : 0
    const side = p.at(0, 0, center, i * R),
      d = i % 2 ? width : depth,
      w = (i % 2 ? depth : width) * 2
    const sideEntry = origins.town.z - TOWN.sideZ
    const gap = town ? [0, center - sideEntry, 99, sideEntry - center][i] : [-12, 99, 99, -8.4][i]
    for (let j = 0; j < Math.ceil(w); j++) {
      const x = w * ((j + 0.5) / Math.ceil(w) - 0.5)
      if (Math.abs(x - gap) < 2.19) continue
      if (
        zone === 'courage' &&
        ((i === 0 && Math.abs(x - 16) < 2.1) || (i === 1 && Math.abs(Math.abs(x) - 9) < 2.1))
      )
        continue
      const q = side.at(x, 0, d)
      if (town) {
        q.block(0, 0, 1.015, 0.289, 0.906, -0.02, false)
        q.block(0, 0, 0.141, 0.157, 1.601, 0.88, false)
        q.box(0, 0.473, 0, 1.012, 0.58, 0.224, 0xe8c498)
        q.box(0, 0.891, 0, 0.141, 1.42, 0.157, cream)
        q.box(0, 0.841, 0, 1.012, 0.117, 0.296, snow, SNOW)
      } else {
        const v = 0.451 + p.rnd() * 0.518
        q.block(0, 0, 1.06, 0.89, v + 0.236, -0.02, false)
        q.box(0, v * 0.494, 0, 1.078, v, 0.873, 0x527f34, LEAF)
        q.box(0, v, 0, 1.057, 0.256, 0.89, 0x709c42, LEAF)
        q.box(0, v + 0.162, 0, 1.06, 0.148, 0.91, snow, SNOW)
        flower(q, 0.243, v + 0.256, 0, 0.139, j % 3 ? cream : pink, true)
      }
    }
  }
}
export function field(
  p: Part,
  road: number,
  path: (x: number, z: number) => boolean,
  gap?: (x: number, z: number) => boolean,
  town = false
) {
  const radius = town ? Math.round(TOWN.width / 0.6) : 35
  const back = town ? Math.round(TOWN.back / 0.6) : 29
  const front = town ? Math.round(TOWN.front / 0.6) : 29
  for (let i = -radius; i < radius; i++) {
    for (let j = -back; j < front; j++) {
      const x = i * 0.6 + 0.3,
        z = j * 0.6 + 0.3
      if (gap?.(x, z)) continue
      const paved = path(x, z)
      p.box(
        x,
        -0.123 + (paved ? 0.123 : 0.098) * 0.05,
        z,
        paved ? 0.596 : 0.6,
        0.235,
        0.6,
        tint(paved ? road : 0xd3dff9, 0.96 + p.rnd() * 0.067),
        paved ? 0 : SNOW
      )
      if (!paved && p.rnd() < 0.24)
        p.box(x, 0.018, z, 0.138 + p.rnd() * 0.36, 0.069 + p.rnd() * 0.058, 0.246, snow, SNOW)
    }
  }
}

export function spriteSwarm(m: Motion, meadow: boolean) {
  const rng = seeded(341)
  const group = m.b.root
  const geo = new T.BufferGeometry()
  const pos: number[] = []
  for (let i = 0; i < (meadow ? 420 : 168); i++)
    pos.push(rng() * 38 - 19, rng() * 1.86 + 0.36, rng() * 31 - 15)
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 }, day: { value: 0 } },
    vertexShader: `
      uniform float time,day;varying float opacity;
      void main(){
        vec3 p=position;
        p+=.474*vec3(sin(time*.655+p.y*8.),.6*cos(time*1.2+p.x),sin(p.x+time*.45));
        vec4 q=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*q;
        gl_PointSize=clamp(115./max(.1,-q.z),3.,21.);
        opacity=(.53+.5*sin(time*1.535+p.x*4.563))*(1.-day*.867);
      }`,
    fragmentShader: `
      varying float opacity;
      void main(){
        vec2 p=gl_PointCoord-.5;
        float a=.6*exp(-dot(p,p)*23.)+.62*step(max(abs(p.x),abs(p.y)),.121);
        gl_FragColor=vec4(1.,.865,.392,a*opacity);
      }`,
  })
  m.scene.add(new T.Points(geo, mat))
  m.updates.push(({ t, day, slow }) => {
    mat.uniforms.time.value = slow ? 0 : t % (400 * Math.PI)
    mat.uniforms.day.value = day
  })
  for (let i = 0; i < (meadow ? 9 : 4); i++) {
    const p = group.at(rng() * 32 - 16, 1, rng() * 27 - 13)
    for (const side of [-1, 1]) {
      m.moving(
        p,
        (q) => {
          q.box(side * 0.1, 0, 0, 0.2, 0.038, 0.207, side === 1 ? 0xffabdf : 0xffdb84, SOFT)
          q.box(side * 0.09, 0, 0.124, 0.136, 0.033, 0.117, 0xf76caa)
          q.cube(side * 0.156, 0.016, -0.034, 0.045, cream)
        },
        (mesh, { t, slow }) => {
          const time = slow ? 0 : t + i
          mesh.position.set(
            p.x + Math.cos(time * 0.788),
            p.y + 0.253 * Math.sin(time * 2.235),
            p.z + Math.sin(time * 0.544)
          )
          mesh.rotation.order = 'YXZ'
          mesh.rotation.y = time * 0.7
          mesh.rotation.z = side * (0.51 + 0.54 * Math.sin(time * 15.888))
        }
      )
    }
  }
}

export function traveler(m: Motion, p: Part, id: string, name: string, hat: number, beard = false) {
  const hair = beard ? 0xeee7da : 0x784537
  const coat = beard ? 0x487754 : 0xdf5e75
  p.block(0, 0, 0.737, 0.541, 1.684)
  p.action(id, '和' + name + '聊聊', 0, 1.359, 0, 2.145)
  m.moving(
    p,
    (q) => {
      q.box(0, 0.717, 0, 0.537, 0.568, 0.382, coat, SOFT)
      q.box(0, 0.982, 0, 0.589, 0.124, 0.417, cream, SOFT)
      for (const i of [-1, 1]) {
        q.box(i * 0.142, 0.256, 0, 0.224, 0.484, 0.255, 0x444e68)
        q.box(i * 0.142, 0.093, 0.037, 0.242, 0.181, 0.348, walnut)
        q.box(i * 0.366, 0.771, 0, 0.184, 0.452, 0.216, hat)
        q.cube(i * 0.366, 0.492, 0, 0.179, 0xffcb9c)
        q.box(i * 0.113, 0.76, 0.198, 0.064, 0.423, 0.033, 0xac6b45)
        q.cube(i * 0.113, 0.749, 0.226, 0.052, gold)
      }
    },
    (mesh, { x, z, dt }) => {
      const a = Math.hypot(x - p.x, z - p.z) < 4 ? Math.atan2(x - p.x, z - p.z) : p.angle
      const d = a - mesh.rotation.y
      mesh.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 7))
    }
  )
  m.moving(
    p.at(0, 1.296, 0),
    (q) => {
      q.box(0, 0, 0, 0.619, 0.554, 0.493, 0xffc599, SOFT)
      q.box(0, 0.132, -0.115, 0.652, 0.367, 0.354, hair, SOFT)
      q.box(0, 0.187, 0, 0.641, 0.118, 0.535, hair, SOFT)
      q.box(0, 0.276, 0, 0.847, 0.116, 0.754, hat)
      q.box(0, 0.384, 0, 0.539, 0.18, 0.491, hat)
      q.box(0, 0.364, 0, 0.555, 0.079, 0.504, coat)
      flower(q, 0.2, 0.341, 0.269, 0.064, pink)
      for (const i of [-1, 1]) {
        q.box(i * 0.137, -0.015, 0.259, 0.055, 0.087, 0.023, 0x422d36)
        q.box(i * 0.294, 0.046, 0.147, 0.073, 0.234, 0.212, hair)
        q.box(i * 0.184, -0.106, 0.255, 0.086, 0.033, 0.024, 0xff8495)
      }
      if (beard) {
        q.box(0, -0.208, 0.207, 0.573, 0.148, 0.181, hair)
        q.box(0, -0.278, 0.239, 0.329, 0.136, 0.143, hair)
      } else q.box(0, -0.151, 0.249, 0.09, 0.033, 0.024, 0xb84454)
    },
    (mesh, { t, x, z, dt, slow }) => {
      const a = Math.hypot(x - p.x, z - p.z) < 4 ? Math.atan2(x - p.x, z - p.z) : p.angle
      const d = a - mesh.rotation.y
      mesh.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-dt * 7))
      mesh.rotation.z = slow ? 0 : 0.068 * Math.sin(t * 2.51)
    }
  )
}

export function snowman(m: Motion, p: Part, id: string, scale = 1) {
  const s = scale
  const bright = 0xfffaff
  for (const [y, w, h] of [
    [0.141, 0.842, 0.278],
    [0.438, 0.971, 0.35],
    [0.683, 0.751, 0.156],
    [1.051, 0.713, 0.567],
    [1.362, 0.57, 0.082],
  ]) {
    p.box(0, y * s, 0, w * s, h * s, w * s * 0.71, bright, SNOW)
    p.box(0, (y + 0.002) * s, 0, w * s * 0.714, h * s, w * s, bright, SNOW)
  }
  for (const i of [-1, 1]) {
    p.cube(i * 0.145 * s, 1.128 * s, 0.358 * s, 0.079 * s, 0x38283d)
    p.box(i * 0.211 * s, 1.041 * s, 0.358 * s, 0.08 * s, 0.037 * s, 0.022 * s, pink)
    p.bar(i * 0.389 * s, 0.544 * s, 0, i * 0.806 * s, 0.899 * s, 0, 0.061 * s, pine)
    p.bar(i * 0.663 * s, 0.784 * s, 0, i * 0.669 * s, 0.998 * s, 0, 0.049 * s, pine)
  }
  for (let j = 0; j < 3; j++) {
    p.cube(0, 1.048 * s, (0.362 + j * 0.082) * s, (0.15 - j * 0.039) * s, 0xff8033)
    p.cube(0, (0.328 + j * 0.128) * s, 0.49 * s, 0.073 * s, 0x453040)
  }
  p.box(0, 1.396 * s, 0, 0.878 * s, 0.106 * s, 0.878 * s, 0x4b426c)
  p.box(0, 1.591 * s, 0, 0.576 * s, 0.324 * s, 0.576 * s, 0x433555)
  p.box(0, 1.788 * s, 0, 0.57 * s, 0.071 * s, 0.574 * s, snow, SNOW)
  p.glyph(star, 0, 1.583 * s, 0.317 * s, 0.037 * s, 0.076 * s, gold)
  const hues = [0xe94367, 0x238d9a, 0x9963d6, 0xf79c43]
  for (let i = 0; i < hues.length; i++) {
    m.moving(
      p,
      (q) => {
        q.box(0, 0.795 * s, 0, 0.838 * s, 0.172 * s, 0.822 * s, hues[i], SOFT)
        q.box(0.216 * s, 0.595 * s, 0.48 * s, 0.194 * s, 0.498 * s, 0.106 * s, hues[i], SOFT)
        for (const y of [0.384, 0.478])
          q.box(0.216 * s, y * s, 0.538 * s, 0.196 * s, 0.049 * s, 0.014 * s, cream)
      },
      (mesh, state) => {
        mesh.visible = state.count(id) % 4 === i
      }
    )
  }
  p.block(0, 0, 0.917 * s, 0.91 * s, 1.823 * s).impact = id
  for (const i of [-1, 1])
    p.block(0.587 * i * s, 0, 0.436 * s, 0.098 * s, 0.99 * s, 0.577 * s, false).impact = id
  p.action(id, '给雪人换围巾', 0, 0.937 * s, 0.393 * s, 1.979)
}
