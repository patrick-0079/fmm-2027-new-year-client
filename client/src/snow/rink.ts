// A batched voxel scene. Its playable dimensions and hard cover come
// directly from the Rust collision map, including all silhouettes and gaps.
import * as T from 'three'
import { mosaic, terraces } from './landmarks.ts'
import { skyline, themes } from './skyline.ts'
import { rink } from './layout.ts'
export { rink }
const pink = [0xc73865, 0xfc7594, 0x893655, 0xffbdba]
const blue = [0x2477bc, 0x53d6ef, 0x295286, 0xafeeff]
const snow = 0xf7fbff,
  shade = 0xc0d3ed,
  night = 0x454671,
  gold = 0xffb657,
  light = 0xffeb9d
export const teams = [0xdac3ff, 0xff314a, 0x078cff]
export function randomSource(seed = 2027) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
type Cube = [number, number, number, number, number, number, number, number, number]
type Stamp = [number, number, number, number, number, number]
export class Blocks {
  private cubes: Cube[] = []
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    bright = 1,
    angle = 0
  ) {
    this.cubes.push([x, y, z, w, h, d, color, bright, angle])
  }
  build() {
    const geo = new T.BoxGeometry()
    const face = geo.getAttribute('normal')
    const colors = []
    for (let i = 0; i < face.count; i++) {
      const tint =
        face.getY(i) > 0.5
          ? 0xffffff
          : face.getY(i) < -0.5
            ? 0x97a3c7
            : face.getZ(i) > 0.5
              ? 0xced6f5
              : face.getX(i) < -0.5
                ? 0xe8eeff
                : 0xdde4fa
      colors.push(...new T.Color(tint).toArray())
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const mesh = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ vertexColors: true }), this.cubes.length)
    const m = new T.Object3D(),
      c = new T.Color()
    for (const [i, [x, y, z, w, h, d, color, b, angle]] of this.cubes.entries()) {
      m.position.set(x, y, z)
      m.scale.set(w, h, d)
      m.rotation.y = angle
      m.updateMatrix()
      mesh.setMatrixAt(i, m.matrix)
      mesh.setColorAt(i, c.setHex(color).multiplyScalar(b))
    }
    mesh.computeBoundingSphere()
    return mesh
  }
}

const flake = [
  '....#....',
  '.#..#..#.',
  '..#.#.#..',
  '...###...',
  '#########',
  '...###...',
  '..#.#.#..',
  '.#..#..#.',
  '....#....',
]
const heart = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']
function pixel(lines: string[], step: number, place: (x: number, y: number) => void) {
  lines.forEach((s, row) =>
    [...s].forEach((v, i) => {
      if (v === '#') place((i - (s.length - 1) / 2) * step, ((lines.length - 1) / 2 - row) * step)
    })
  )
}
export function snowman(scarf = 0xeb577c, hat = 0x364677) {
  const m = new Blocks(),
    q = m.box.bind(m)
  q(0, 0.39, 0, 0.86, 0.78, 0.79, 0xe4f2ff)
  q(0, 0.88, 0, 0.73, 0.4, 0.68, snow)
  q(0, 1.29, 0, 0.8, 0.63, 0.74, snow)
  q(0, 1.015, 0, 0.89, 0.14, 0.83, scarf)
  q(0.205, 0.84, 0.435, 0.16, 0.37, 0.095, scarf)
  q(0.205, 0.69, 0.44, 0.17, 0.055, 0.1, light)
  for (const side of [-1, 1]) {
    q(0.17 * side, 1.35, 0.38, 0.073, 0.105, 0.046, 0x303555)
    q(0.263 * side, 1.251, 0.378, 0.116, 0.049, 0.032, 0xffadc3)
    q(side * 0.55, 0.87, 0, 0.4, 0.08, 0.08, 0x8f5752)
    q(side * 0.71, 0.95, 0, 0.08, 0.21, 0.08, 0x8f5752)
  }
  q(0, 1.26, 0.452, 0.115, 0.11, 0.185, 0xff8a3a)
  for (let i = 0; i < 3; i++) q(0, 0.82 - 0.231 * i, i === 0 ? 0.35 : 0.405, 0.08, 0.08, 0.05, night)
  q(0, 1.61, 0, 0.93, 0.11, 0.86, hat)
  q(0, 1.75, 0, 0.68, 0.25, 0.61, hat)
  q(0, 1.703, 0, 0.69, 0.085, 0.62, scarf)
  q(0, 1.91, 0, 0.21, 0.13, 0.21, light)
  return m.build()
}
export function crown() {
  const m = new Blocks()
  m.box(0, 0, 0, 0.68, 0.112, 0.62, gold)
  for (let i = -1; i <= 1; i++)
    for (const sign of [-1, 1]) {
      m.box(i * 0.28, 0.08, sign * 0.24, 0.117, 0.19, 0.118, light)
      m.box(i * 0.28, 0.19, sign * 0.24, 0.069, 0.066, 0.069, i === 0 ? 0xff7c98 : 0x91eaff)
    }
  return m.build()
}
export function disposeObject(root: T.Object3D) {
  const geo = new Set<T.BufferGeometry>(),
    mats = new Set<T.Material>()
  root.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose()
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Line) {
      geo.add(o.geometry)
      if (Array.isArray(o.material)) o.material.forEach((v) => mats.add(v))
      else mats.add(o.material)
    }
  })
  geo.forEach((g) => g.dispose())
  mats.forEach((m) => m.dispose())
  root.removeFromParent()
  root.clear()
}

function atmosphere(scene: T.Scene, id: number) {
  const starfield = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    depthTest: false,
    vertexShader: `varying vec3 ray;
  void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
    fragmentShader: `varying vec3 ray;
  float hash(vec2 p){return fract(sin(dot(p,vec2(13.17,79.53)))*43758.5453);}
  void main(){
    vec3 d=normalize(ray);float h=max(d.y,0.);
    vec3 sky=mix(vec3(.91,.71,.83),vec3(.303,.386,.704),smoothstep(-.048,.24,h));
    sky=mix(sky,vec3(.069,.134,.382),smoothstep(.16,.76,h));
    float a=atan(d.z,d.x);
    float band=h-.29-.049*sin(5.*a)-.07*cos(a*2.);
    float aurora=exp(-abs(band)*8.)*smoothstep(-.02,.046,band);
    float curtains=.61+.26*sin(a*38.+h)+.11*cos(a*84.);
    sky+=aurora*curtains*mix(vec3(.12,.52,.29),vec3(.31,.09,.22),smoothstep(.01,.24,band));
    vec2 chart=vec2(a*62.,h*80.);
    float stars=hash(floor(chart));
    sky+=step(.981,stars)*step(length(fract(chart)-.5),.07+.056*stars)*smoothstep(.14,.32,h)*.86;
    float moon=length(d-normalize(vec3(1.,.377,-.26)));
    sky+=vec3(.31,.25,.15)*exp(-8.*moon);
    sky=mix(sky,vec3(1.,.962,.814),1.-smoothstep(.065,.068,moon));
    gl_FragColor=vec4(sky,1.);
  }`,
  })
  const dome = new T.Mesh(new T.SphereGeometry(1, 36, 20), starfield)
  dome.renderOrder = -100
  dome.frustumCulled = false
  scene.add(dome)
  scene.fog = new T.Fog(themes[id].fog, 30, 96)
}
function stamps(stamps: Stamp[], glow: boolean) {
  const geo = new T.PlaneGeometry(1, 1)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: glow ? T.AdditiveBlending : T.NormalBlending,
    vertexShader: `
    varying vec2 vUv;varying vec3 tint;
    void main(){vUv=uv;tint=instanceColor;
      vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
      ${glow ? 'p=modelViewMatrix*instanceMatrix[3];p.xy+=position.xy*instanceMatrix[0][0];' : ''}
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader: `
    varying vec2 vUv;varying vec3 tint;
    void main(){
      vec2 uv=abs(vUv*2.-1.);
      float opacity=${glow ? 'pow(max(0.,1.-length(uv)),3.)*.8' : '(1.-smoothstep(.43,1.,length(uv)))*.36'};
      gl_FragColor=vec4(tint,opacity);
      #include <colorspace_fragment>
    }`,
  })
  const mesh = new T.InstancedMesh(geo, mat, stamps.length)
  const obj = new T.Object3D()
  if (!glow) obj.rotation.x = -Math.PI / 2
  stamps.forEach(([x, y, z, w, d, c], i) => {
    obj.position.set(x, y, z)
    obj.scale.set(w, d, 1)
    obj.updateMatrix()
    mesh.setMatrixAt(i, obj.matrix)
    mesh.setColorAt(i, new T.Color(c))
  })
  mesh.frustumCulled = false
  mesh.renderOrder = glow ? 3 : 0
  return mesh
}

export function castle(scene: T.Scene, id = 0) {
  const m = new Blocks(),
    q = m.box.bind(m),
    rnd = randomSource(2027 + id),
    theme = themes[id]
  const halos: Stamp[] = [],
    shadows: Stamp[] = []
  const { halfWidth: X, halfDepth: Z } = rink
  atmosphere(scene, id)
  const cast = (x: number, z: number, w: number, d: number) => {
    shadows.push([x, 0.022, z, w * 1.34 + 0.66, d * 1.34 + 0.55, 0x384c83])
    shadows.push([x - 0.22, 0.021, z + 0.21, w * 1.51 + 1, d * 1.45 + 1, 0x6f72b1])
  }
  const lamp = (x: number, y: number, z: number, s = 0.33) => {
    q(x, y, z, s, s * 1.45, s, 0xffcf62, 1.35)
    q(x, y, z, s * 1.03, s * 0.86, s * 1.03, 0xffed9b, 1.4)
    for (const a of [-1, 1]) q(x, y + a * 0.75 * s, z, s * 1.28, s * 0.21, s * 1.28, 0x774157)
    q(x, y + 0.95 * s, z, s * 1.33, s * 0.24, s * 1.33, snow)
    halos.push([x, y, z, s * 8, s * 8, 0xffb44a])
  }
  const banner = (x: number, y: number, z: number, dir: number, p: number[]) => {
    q(x, y + 0.73, z, 0.078, 1.92, 0.078, 0x85516a)
    q(x, y + 1.7, z, 0.174, 0.17, 0.174, light, 1.3)
    for (let i = 0; i < 6; i++) {
      const t = 0.156 + i * 0.173
      q(
        x + Math.cos(i * 0.96) * 0.091,
        y + 1.23 + 0.054 * Math.sin(i * 1.1),
        z + t * dir,
        0.064,
        i === 5 ? 0.48 : 0.615,
        0.19,
        i === 0 ? p[1] : p[0]
      )
    }
    q(x + 0.021, y + 1.26, z + 0.54 * dir, 0.146, 0.183, 0.21, light)
  }
  // Blue spruce tiers, distant sugar mountains and warm cottage windows.
  for (let i = 0; i < 37; i++) {
    const a = (2 * Math.PI * i) / 37,
      r = 62 + rnd() * 15
    const h = 5 + Math.floor(rnd() * 12)
    for (let j = 0; j < h; j += 1.7) {
      const size = h * 1.15 - j + 2
      q(
        Math.cos(a) * r,
        1 + j,
        Math.sin(a) * r,
        size,
        2.1,
        size * 0.95,
        j > h * 0.63 ? 0xc6d2f1 : 0x737dae,
        1,
        a
      )
    }
  }
  for (let i = 0; i < 85; i++) {
    const a = i * 2.4,
      r = Math.min((X + 7) / Math.abs(Math.cos(a)), (Z + 11) / Math.abs(Math.sin(a))) + 12 * rnd(),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r
    const h = 2.6 + rnd() * 6
    q(x, h * 0.21, z, 0.18 * h, h * 0.42, 0.18 * h, 0x574461)
    for (let j = 0; j < 4; j++) {
      const s = (0.58 - 0.127 * j) * h,
        y = (0.32 + 0.172 * j) * h
      q(x, y, z, s, h * 0.165, s, 0x336077, 0.76 + rnd() * 0.4)
      q(x + 0.015, y + 0.103 * h, z, s * 0.97, h * 0.053, s * 0.98, 0xcbdaf5)
    }
    q(x, h * 0.99, z, h * 0.066, h * 0.14, h * 0.066, snow)
  }
  for (const side of [-1, 1])
    for (const x of [-21, -12, -4, 5, 13, 22]) {
      const z = side * (Z + 14 + rnd() * 1.3),
        h = 2 + rnd() * 2
      q(x, h / 2, z, 5, h, 3.45, 0x99586e)
      for (let j = 0; j < 6; j++) {
        const w = 5.95 - j * 0.91
        q(x, h + 0.37 * j, z, w, 0.4, 4.15, 0x344575)
        q(x, h + 0.37 * j + 0.19, z, w + 0.045, 0.155, 4.18, snow)
      }
      for (let j = -1; j <= 1; j++) {
        q(x + j * 1.6, h * 0.61, z - side * 1.752, 0.82, 1.11, 0.15, 0x73445c)
        q(x + j * 1.6, h * 0.61, z - side * 1.846, 0.65, 0.93, 0.064, 0xffbd6e, 1.4)
        q(x + j * 1.6, h * 0.61, z - side * 1.886, 0.082, 1, 0.045, 0x7b4b67)
        q(x + j * 1.6, h * 0.61, z - side * 1.886, 0.69, 0.07, 0.045, 0x7b4b67)
      }
    }
  // Subtle tiles, brittle ice seams and a central inlaid snowflake.
  q(0, -0.39, 0, 152, 0.7, 152, shade)
  for (let i = -X; i < X; i++)
    for (let j = -Z; j < Z; j++) {
      const ice =
        id === 1
          ? Math.abs(j + 0.5) < 2 || Math.abs(i + 0.5) < 2
          : id === 2
            ? Math.abs(j + 0.5) % 8 < 2
            : id === 3
              ? Math.abs(i + 0.5) % 12 < 3
              : id === 4
                ? Math.floor((i + X) / 3) % 2 === Math.floor((j + Z) / 3) % 2
                : i >= -2 && i < 2
      q(i + 0.5, -0.106, j + 0.5, 0.999, 0.212, 0.999, ice ? theme.ice : theme.snow, 0.93 + rnd() * 0.063)
      if (rnd() < 0.73)
        q(
          i + 0.12 + 0.74 * rnd(),
          0.002,
          j + 0.11 + 0.77 * rnd(),
          0.055 + rnd() * 0.11,
          0.004,
          0.047,
          rnd() < 0.61 ? 0xecf5ff : 0xc2d5f1
        )
    }
  for (const side of [-1, 1]) {
    const p = side < 0 ? pink : blue
    q(2 * side, 0.004, 0, 0.062, 0.009, 2 * Z, p[3])
    for (let j = -Z; j < Z; j++) q(side * (X - 2.43), 0.003, j + 0.5, 0.128, 0.008, 0.65, p[3])
    for (let i = -X; i < X; i++) q(i + 0.5, 0.003, side * (Z - 1.1), 0.85, 0.008, 0.107, 0xb8cfe8)
    pixel(heart, 0.137, (x, z) => q(side * (X - 4.3) + z * side, 0.009, x, 0.138, 0.012, 0.138, p[3]))
  }
  mosaic(id, q, 0, 0.013, 0, 0.318)
  terraces(id, q, cast)
  for (const s of [-1, 1]) for (const t of [-1, 1]) q(s * 1.71, 0.01, t * 1.71, 0.285, 0.014, 0.285, snow)
  // Each blocking prop fits the exact AABB used by the simulation. Frost
  // caps are included in its height. Neither decals nor flags add cover.
  for (const [i, [x, z, w, d, h]] of rink.blocks.entries()) {
    const pal = x < 0 ? pink : blue
    cast(x, z, w, d)
    const gift = id === 4 ? i % 4 < 2 : id === 0 && [4, 5, 10, 11, 26, 27].includes(i)
    if (gift) {
      q(x, h * 0.49, z, w - 0.05, h * 0.98, d - 0.05, pal[0])
      q(x, h * 0.41, z, w - 0.025, 0.084, d - 0.025, pal[1])
      q(x, h - 0.28, z, w - 0.019, 0.234, d - 0.019, pal[1])
      q(x, h / 2 - 0.065, z, 0.25, h - 0.15, d, light)
      q(x, h / 2 - 0.066, z, w, h - 0.15, 0.25, gold)
      q(x, h - 0.079, z, w, 0.133, d, snow)
      q(x, h - 0.014, z, 0.244, 0.028, 0.244, pal[0])
      for (const side of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          const r = side * (0.106 * j + 0.154),
            s = 0.12 + 0.06 * j
          q(x + r, h - 0.012, z, 0.106, 0.023, s, gold)
          q(x, h - 0.012, z + r, s, 0.022, 0.106, light)
        }
        const px = side * 0.48
        q(x + px, h - 0.57, z, 0.11, 0.113, d - 0.026, pal[3])
        q(x, h - 0.57, z + px, w - 0.026, 0.113, 0.11, pal[3])
        q(x + px, h - 0.205, z, 0.15, 0.176, d - 0.008, snow)
        q(x, h - 0.215, z + px, w - 0.008, 0.16, 0.205, snow)
        q(x + side * w * 0.33, 0.23, z, 0.049, 0.34, d - 0.018, pal[2])
        q(x, 0.23, z + side * d * 0.33, w - 0.018, 0.34, 0.049, pal[2])
      }
    } else {
      const nx = Math.ceil(w / 1.27),
        nz = Math.ceil(d / 1.3),
        ny = Math.ceil(h / 0.58)
      const ice = i % 6 === 0 || i % 6 === 1
      q(x, h * 0.48, z, w - 0.058, h * 0.96, d - 0.058, ice ? 0x64a4d1 : 0x93aed5)
      for (let j = 0; j < ny; j++)
        for (let a = 0; a < nx; a++)
          for (let b = 0; b < nz; b++) {
            q(
              x + ((a + 0.5) / nx - 0.5) * w,
              ((j + 0.5) * (h - 0.16)) / ny,
              z + ((b + 0.5) / nz - 0.5) * d,
              w / nx - 0.021,
              (h - 0.16) / ny - 0.02,
              d / nz - 0.021,
              ice ? theme.accent : theme.brick,
              0.9 + rnd() * 0.12
            )
          }
      q(x, h - 0.085, z, w, 0.17, d, snow)
      const accent = ice ? 0xe0fdff : id === 2 ? 0xffe99d : pal[1]
      q(x, h - 0.316, z, w + 0.008, 0.098, d + 0.008, accent)
      for (const side of [-1, 1]) {
        if (h > 2)
          pixel(flake, 0.087, (u, v) =>
            q(x + side * w * 0.502, h * 0.54 + v, z + u, 0.018, 0.089, 0.089, 0xfaffff)
          )
        for (let j = 0; j < Math.floor(w * 3); j++)
          q(
            x + (0.5 - rnd()) * (w - 0.12),
            h - 0.14,
            z + side * (d / 2 - 0.011),
            0.089,
            0.11 + rnd() * 0.23,
            0.042,
            snow
          )
      }
    }
  }

  for (const side of [-1, 1]) {
    const p = side < 0 ? pink : blue
    skyline(id, side, X, Z, q, lamp, rnd)
    // Fort wall, arched gatehouse, striped trim and a pennant on each tower.
    const face = (y: number, z: number, w: number, h: number, d: number, c: number, inset = 0) =>
      q(side * (X + w / 2 + inset), y, z, w, h, d, c)
    face(1.18, 0, 1.86, 2.36, Z * 2 + 1, p[2], 0.22)
    for (let i = -Z; i <= Z; i++) {
      if (Math.abs(i) < 2) continue
      for (let row = 0; row < 5; row++)
        face(0.238 + 0.47 * row, i, 0.51, 0.446, 0.972, row === 0 ? 0x8198c4 : 0xb4cce9, 0.09)
      face(2.39, i, 1.44, 0.17, 0.999, snow, 0.024)
      if (i % 2 === 0) {
        face(2.65, i, 1.11, 0.57, 0.95, shade, 0.061)
        face(2.95, i, 1.23, 0.12, 1, snow, 0.036)
      }
    }
    face(2.3, 0, 2.45, 4.6, 5.8, p[2], 0.018)
    face(1.57, 0, 0.1, 3.14, 3.04, 0x473653, -0.002)
    for (let j = -4; j <= 4; j++) {
      const y = 2.11 + (4 - Math.abs(j)) * 0.249
      face(y * 0.5, j * 0.31, 0.086, y, 0.289, j % 2 === 0 ? 0x84405b : 0x96506b, -0.027)
      face(y + 0.105, j * 0.31, 0.24, 0.196, 0.316, gold, -0.061)
      for (const y of [0.66, 1.74]) face(y, j * 0.31, 0.06, 0.107, 0.31, 0x55385a, -0.092)
    }
    for (const d of [-1, 1]) {
      face(2.32, d * 2.18, 0.254, 4.64, 1.18, p[0], -0.08)
      face(1.93, d * 2.18, 0.311, 3.25, 0.7, p[1], -0.122)
      face(2.26, d * 2.18, 0.356, 1.28, 0.74, p[2], -0.135)
      lamp(side * (X - 0.2), 2.27, d * 2.18, 0.379)
      face(0.9, d * 0.202, 0.25, 0.2, 0.2, light, -0.131)
    }
    face(3.87, 0, 0.37, 1.087, 3.75, p[0], -0.055)
    face(4.45, 0, 0.9, 0.2, 5.97, gold, -0.153)
    face(4.72, 0, 2.93, 0.38, 6.13, p[1], -0.21)
    face(4.96, 0, 3.08, 0.16, 6.21, snow, -0.295)
    for (let j = -3; j <= 3; j++) {
      face(5.22, j * 0.83, 1.35, 0.55, 0.59, p[0])
      face(5.53, j * 0.83, 1.48, 0.136, 0.63, snow, -0.066)
    }
    pixel(side < 0 ? heart : flake, 0.127, (z, y) => face(3.864 + y, z, 0.1, 0.131, 0.13, light, -0.16))
    for (let j = -9; j <= 9; j++) {
      const z = j * 0.276
      face(4.819, z, 0.15, 0.085, 0.182, snow, -0.225)
      if (j % 2 === 0) face(4.684, z, 0.153, 0.113, 0.119, light, -0.246)
    }
    for (const d of [-1, 1])
      for (let j = 0; j < 7; j++) {
        face(0.26 + j * 0.5, d * 1.533, 0.077, 0.46, 0.204, j % 2 === 0 ? snow : p[1], -0.106)
      }
    banner(side * (X + 0.88), 5.01, 0, 1, p)
    for (const d of [-1, 1]) {
      for (const j of [3.91, Z * 0.52, Z - 1.25]) {
        const z = j * d,
          h = j < 5 ? 5.55 : 3.5,
          w = j < 5 ? 2.26 : 1.97
        const cx = side * (X + w / 2)
        for (let r = 0; r < 11; r++) {
          q(cx, (h * (r + 0.5)) / 11, z, w, h / 11 - 0.012, w, r < 2 ? p[2] : r % 3 === 0 ? p[1] : p[0])
          if (r > 1)
            for (const s of [-1, 1]) {
              const y = (h * (r + 0.5)) / 11
              face(y, z + s * (w * 0.39), 0.123, h / 11 - 0.038, 0.29, r % 2 === 0 ? p[2] : p[1], -0.031)
              if (r === 3 || r === 7) face(y, z + s * 0.39, 0.129, 0.11, 0.126, p[3], -0.018)
            }
          if (r === 2 || r === 8) q(cx, (h * r) / 11, z, w + 0.155, 0.139, w + 0.155, light)
        }
        q(cx, h, z, w + 0.32, 0.53, w + 0.32, p[2])
        q(cx, h + 0.31, z, w + 0.41, 0.17, w + 0.41, snow)
        for (let k = -1; k <= 1; k++)
          for (const l of [-1, 1]) {
            q(cx + k * w * 0.39, h + 0.66, z + l * w * 0.372, 0.55, 0.64, 0.59, p[0])
            q(cx + k * w * 0.39, h + 1.02, z + l * w * 0.372, 0.61, 0.15, 0.65, snow)
          }
        for (let step = 0; step < 4; step++) {
          const size = w * (0.92 - 0.215 * step)
          q(cx, h + 0.56 + step * 0.354, z, size, 0.55, size, step % 2 ? p[2] : night)
          q(cx, h + 0.82 + step * 0.354, z, size + 0.008, 0.144, size + 0.008, snow)
        }
        banner(cx, h + 1.93, z, d, p)
        face(h * 0.59, z, 0.16, 1.37, 0.57, p[2], -0.077)
        face(h * 0.59, z, 0.13, 1.12, 0.31, 0xffcb76, -0.102)
        face(h * 0.59, z, 0.14, 0.091, 0.43, p[2], -0.123)
        halos.push([side * (X - 0.27), h * 0.59, z, 3, 3, 0xffbd54])
        for (const off of [-1, 1]) {
          q(cx, h * 0.54, z + off * w * 0.51, 0.55, 0.98, 0.1, p[2])
          q(cx, h * 0.54, z + off * w * 0.54, 0.29, 0.71, 0.08, 0xffcd75)
        }
      }
    }
    // Frost rail, garlands and bobble-hatted spectators along both sidelines.
    for (let i = -X; i <= X; i++) {
      const z = side * (Z + 0.34)
      q(i, 0.427, z, 0.991, 0.854, 0.68, i % 2 ? 0x91abd1 : 0xacc4e1)
      q(i, 0.91, z, 1, 0.17, 0.76, snow)
      if (i % 4 === 0) {
        q(i, 1.07, z, 0.544, 0.66, 0.58, night)
        lamp(i, 1.69, z, 0.389)
      }
      if (i % 7 === 0 && i !== 0) {
        const visitor = snowman(i < 0 ? pink[1] : blue[1])
        visitor.scale.setScalar(0.83)
        visitor.position.set(i, 1.05, z + side * 0.896)
        visitor.rotation.y = side === 1 ? Math.PI : 0
        scene.add(visitor)
      }
    }
    for (let j = -2; j <= 2; j++) {
      const x = j * 9.1,
        z = side * (Z + 1.83)
      for (const d of [-1, 1]) {
        q(x + 4.55 * d, 2.3, z, 0.16, 4.6, 0.16, 0x735073)
        lamp(x + 4.55 * d, 4.91, z, 0.34)
      }
      for (let k = 0; k <= 32; k++) {
        const u = k / 32 - 0.5,
          px = x + u * 9.1,
          y = 3.11 + 4.78 * u * u
        q(px, y, z, 0.29, 0.045, 0.05, 0x43405d)
        if (k % 2 === 1) {
          const c = [light, 0xff7f9b, 0x86ffff, 0xffc776][(k >> 1) % 4]
          q(px, y - 0.096, z, 0.137, 0.185, 0.147, c, 1.6)
          halos.push([px, y - 0.096, z, 1.19, 1.19, c])
        }
      }
    }
  }
  scene.add(m.build(), stamps(shadows, false), stamps(halos, true))
  const seeds = new Float32Array(1400 * 3)
  for (let i = 0; i < seeds.length; i++) seeds[i] = rnd()
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(seeds, 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `uniform float time;varying float opacity;void main(){
    vec3 p=(position-.5)*vec3(72.,0.,59.);p.y=fract(position.y-time*.077)*12.;
    p.x+=sin(time*.41+p.z)*.76;p.z+=cos(time*.34+p.y)*.47;
    vec4 v=modelViewMatrix*vec4(p,1.);
    opacity=.79*smoothstep(1.,6.,-v.z);
    gl_PointSize=clamp(35./(-v.z),1.,4.);
    gl_Position=projectionMatrix*v;
   }`,
    fragmentShader: `varying float opacity;void main(){gl_FragColor=vec4(.97,.985,1.,opacity);}`,
  })
  const flakes = new T.Points(g, material)
  flakes.frustumCulled = false
  scene.add(flakes)
  return (time: number, low: boolean, reduced: boolean) => {
    material.uniforms.time.value = time
    flakes.visible = !reduced
    g.setDrawRange(0, low ? 330 : 1400)
  }
}
